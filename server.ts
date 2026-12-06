import { ready, dispatchOne } from './bridge.ts';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { auth, db, tables, uid, now, check, hash, roles, password, verify, M, secret, Store } from './db.ts';
import { seed, tick, escalate } from './domain.ts';
import { signature, receive, analyze, providers, remote } from './providers.ts';
import { act } from './actions.ts';
const port = Number(process.env.PORT || 4386), origin = process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:' + port;
const files: any = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
const requests = new Map<string, number>(), streams = new Map<string, Set<http.ServerResponse>>();
function refresh(id: string) { for (const r of streams.get(id) || [])
    r.write('data: update\n\n'); }
function log(s: Store, where: string, e: any, event?: string) {
    const message = e.status ? e.message : 'Unexpected error. Check server configuration.';
    s.put('error_log', { workflow_name: where, error_type: e.status || 'Internal', error_message: message, timestamp: now(), execution_id: event || null, retry_status: event ? 'Review' : 'Manual' });
    console.error(JSON.stringify({ at: now(), where, code: e.status || 500 }));
}
async function mail(user: any, purpose: string) {
    check(process.env.MAIL_WEBHOOK, 'Set MAIL_WEBHOOK to enable verification, invitations and resets');
    const token = uid() + uid();
    auth.prepare('INSERT INTO links VALUES(?,?,?,?)').run(hash(token), user.id, purpose, Date.now() + 3600000);
    await remote(process.env.MAIL_WEBHOOK!, {}, { email: user.email, purpose, url: origin + '/#' + purpose + '=' + token });
}
function snapshot(s: Store, u: any) {
    const admin = roles.slice(0, 2).includes(u.role), config = s.meta('ai') || { enabled: false, threshold: .6, limit: 500, language: 'English', tone: 'Friendly' };
    const entries = Object.fromEntries(tables.map(t => [t, s.all(t, t === 'messages' ? 'ORDER BY timestamp DESC' : t === 'error_log' ? 'ORDER BY timestamp DESC LIMIT 100' : '')]));
    const keys = auth.prepare('SELECT key FROM vault WHERE org=?').all(s.id).map(x => x.key);
    return { ...entries, liveReady: admin && !!u.verified && ready(s), user: u, team: auth.prepare('SELECT id,name,role FROM users WHERE org=?').all(s.id), ai: config, points: M.lead_scoring.points, workflows: M.workflows, instance: M.n8n_instance, states: s.meta('states') || {}, executions: s.meta('executions') || s.meta('demoHistory') || [], providers: Object.entries(providers).map(([name, fields]: any) => ({ name, fields, configured: fields.filter((k: string) => keys.includes(k)), checked: s.meta('checked:' + name) })), callbacks: admin ? ['whatsapp', 'n8n'].map(k => origin + '/api/webhooks/' + k + '/' + s.id) : [], audit: admin ? s.sql.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 300').all() : [], mail: !!process.env.MAIL_WEBHOOK };
}
export const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', origin), path = url.pathname, post = req.method === 'POST';
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
    function send(data: any, status = 200) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); }
    let s: Store | undefined;
    try {
        check([new URL(origin).host, '127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host || '') || port === 0, 'Invalid host', 403);
        if (Object.hasOwn(files, path)) {
            const [f, type] = files[path];
            res.setHeader('Content-Type', type + '; charset=utf-8');
            res.end(readFileSync(new URL('public/' + f, import.meta.url)));
            return;
        }
        const hook = path.match(/^\/api\/webhooks\/(whatsapp|n8n)\/([a-f0-9-]{36})$/);
        const key = req.socket.remoteAddress + ':' + Math.floor(Date.now() / 60000) + ':' + (path.startsWith('/api/auth') ? 'auth' : 'other');
        const count = (requests.get(key) || 0) + 1;
        requests.set(key, count);
        check(count <= (path.startsWith('/api/auth') ? 30 : 600), 'Too many requests', 429);
        if (post && !hook)
            check(req.headers['content-type']?.startsWith('application/json') && (!req.headers.origin || [origin, 'http://' + req.headers.host].includes(req.headers.origin)), 'Bad origin or format', 403);
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
            size += chunk.length;
            check(size < 1500000, 'Request too large', 413);
            chunks.push(chunk);
        }
        const raw = Buffer.concat(chunks);
        if (hook) {
            const [, kind, org] = hook;
            check(auth.prepare('SELECT id FROM org WHERE id=? AND demo=0').get(org), 'Unknown callback', 404);
            s = db(org);
            if (!post) {
                const token = secret(org, 'VERIFY_TOKEN');
                check(kind === 'whatsapp' && token && url.searchParams.get('hub.verify_token') === token && url.searchParams.get('hub.mode') === 'subscribe', 'Verification failed', 403);
                s.meta('challenged', true);
                res.setHeader('Content-Type', 'text/plain');
                res.end(url.searchParams.get('hub.challenge'));
                return;
            }
            check(signature(raw, secret(org, kind === 'n8n' ? 'CALLBACK_SECRET' : 'APP_SECRET'), req.headers['x-hub-signature-256']), 'Invalid signature', 403);
            const p = JSON.parse(raw.toString());
            check(p && typeof p === 'object', 'Invalid payload');
            s.sql.prepare("INSERT OR IGNORE INTO events VALUES(?,?,'pending',?)").run(hash(kind + raw.toString()), JSON.stringify({ kind, p }), now());
            send({ accepted: true });
            void worker();
            return;
        }
        const b = raw.length ? JSON.parse(raw.toString()) : {};
        const token = hash(req.headers.cookie?.match(/(?:^|; *)relay=([^;]+)/)?.[1] || '');
        const user: any = auth.prepare('SELECT u.id,u.org,u.name,u.email,u.role,u.verified,o.name AS organization,o.demo FROM users u JOIN org o ON u.org=o.id JOIN sessions z ON z.user=u.id WHERE z.token=? AND z.expires>?').get(token, Date.now());
        if (post && path.startsWith('/api/auth/')) {
            const a = path.split('/').pop(), email = String(b.email || '').trim().toLowerCase();
            let row: any = auth.prepare('SELECT * FROM users WHERE email=?').get(email);
            if (a === 'logout') {
                auth.prepare('DELETE FROM sessions WHERE token=?').run(token);
                res.setHeader('Set-Cookie', 'relay=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');
                send({});
                return;
            }
            if (a === 'forgot') {
                check(process.env.MAIL_WEBHOOK, 'Email delivery is not configured');
                if (row && !row.email.endsWith('@demo.invalid'))
                    void mail(row, 'reset').catch(() => { });
                send({});
                return;
            }
            if (a === 'verify') {
                check(user && !user.demo, 'Sign in first');
                await mail(user, 'verify');
                send({});
                return;
            }
            if (a === 'link') {
                const l: any = auth.prepare('SELECT * FROM links WHERE token=? AND expires>?').get(hash(b.token), Date.now());
                check(l, 'Link expired or invalid');
                if (l.purpose !== 'verify') {
                    auth.prepare('UPDATE users SET password=? WHERE id=?').run(password(b.password), l.user);
                    auth.prepare('DELETE FROM sessions WHERE user=?').run(l.user);
                }
                auth.prepare('UPDATE users SET verified=1 WHERE id=?').run(l.user);
                auth.prepare('DELETE FROM links WHERE user=?').run(l.user);
                send({});
                return;
            }
            if (a === 'invite') {
                check(user?.verified && !user.demo && roles.slice(0, 2).includes(user.role) && roles.slice(1).includes(b.role) && process.env.MAIL_WEBHOOK, 'Verified admin and email delivery required');
                check(!row && /^\S+@\S+\.\S+$/.test(email), 'Check email or existing membership');
                const id = uid();
                auth.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,0)').run(id, user.org, b.name, email, password(uid()), b.role);
                try {
                    await mail({ id, email }, 'reset');
                }
                catch (e) {
                    auth.prepare('DELETE FROM links WHERE user=?').run(id);
                    auth.prepare('DELETE FROM users WHERE id=?').run(id);
                    throw e;
                }
                send({});
                return;
            }
            if (a === 'signup' || a === 'demo') {
                const demo = a === 'demo', org = uid(), id = uid();
                check(demo || !row && /^\S+@\S+\.\S+$/.test(email) && b.name?.trim() && b.org?.trim(), 'Check details or use a different email');
                const pw = password(demo ? uid() : b.password);
                auth.prepare('INSERT INTO org VALUES(?,?,?,?)').run(org, demo ? 'Acme Studio' : b.org, +demo, now());
                auth.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,0)').run(id, org, demo ? 'Alex Morgan' : b.name, demo ? id + '@demo.invalid' : email, pw, 'Super Admin');
                s = db(org);
                if (demo)
                    s.tx(() => seed(s!));
                row = { id };
            }
            else
                check(a === 'login' && row && verify(b.password, row.password), 'Incorrect email or password', 401);
            const cookie = uid() + uid();
            auth.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(cookie), row.id, Date.now() + 86400000);
            res.setHeader('Set-Cookie', 'relay=' + cookie + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400' + (origin.startsWith('https:') ? '; Secure' : ''));
            send({});
            return;
        }
        check(user, 'Sign in required', 401);
        s = db(user.org);
        if (path === '/api/events') {
            res.writeHead(200, { 'Content-Type': 'text/event-stream' });
            res.write(': ready\n\n');
            if (!streams.has(s.id))
                streams.set(s.id, new Set());
            const set = streams.get(s.id)!;
            set.add(res);
            res.on('close', () => set.delete(res));
            return;
        }
        if (path === '/api/dashboard') {
            send(snapshot(s, user));
            return;
        }
        if (post && path === '/api/actions') {
            const result = await act(s, user, b);
            send({ result });
            refresh(s.id);
            return;
        }
        send({ error: 'Not found' }, 404);
    }
    catch (e: any) {
        if (s && (e.status >= 500 || !e.status || path.includes('/webhooks/')))
            log(s, path.split('/')[2], e);
        send({ error: e.status ? e.message : e instanceof SyntaxError ? 'Invalid JSON' : e.message?.includes('UNIQUE') ? 'Record already exists' : 'Request failed. Check server configuration.' }, e.status || 400);
    }
});
let busy = false;
export async function worker() {
    if (busy)
        return;
    busy = true;
    try {
        for (const org of auth.prepare('SELECT * FROM org').all()) {
            const s = db(String(org.id));
            let dirty = false;
            try {
                for (const ev of s.sql.prepare("SELECT * FROM events WHERE state='pending' ORDER BY created LIMIT 50").all()) {
                    try {
                        s.tx(() => { const { p, kind } = JSON.parse(String(ev.payload)); receive(s, p, kind); s.meta('checked:' + (kind === 'whatsapp' ? 'Meta Developer App' : 'n8n Cloud'), now()); s.sql.prepare("UPDATE events SET state='done',payload='{}' WHERE id=?").run(ev.id); });
                    }
                    catch (e) {
                        s.sql.prepare("UPDATE events SET state='failed' WHERE id=?").run(ev.id);
                        log(s, 'Webhook', e, String(ev.id));
                    }
                    dirty = true;
                }
                const n = s.sql.prepare('SELECT total_changes() n').get()?.n;
                s.tx(() => tick(s));
                if (!org.demo && await dispatchOne(s))
                    dirty = true;
                if (s.sql.prepare('SELECT total_changes() n').get()?.n !== n)
                    dirty = true;
                if (dirty)
                    refresh(s.id);
                for (const { k, v } of s.sql.prepare("SELECT * FROM meta WHERE k LIKE 'pending:%' LIMIT 5").all()) {
                    const id = String(k).slice(8);
                    s.sql.prepare('DELETE FROM meta WHERE k=?').run(k);
                    if (!s.meta('ai')?.enabled || s.get('conversations', id)?.human_active)
                        continue;
                    try {
                        await analyze(s, id);
                    }
                    catch (e) {
                        log(s, 'AI', e);
                        const c = s.get('customers', s.get('conversations', id).customer_id);
                        escalate(s, c, 'AI unavailable');
                    }
                    refresh(s.id);
                }
                if (!org.demo)
                    for (const [t, key, flag] of [['support_tickets', 'SUPPORT_BRIDGE', 'notified'], ['leads', 'SALES_URL', 'sales_notified']]) {
                        const url = secret(s.id, key);
                        if (!url)
                            continue;
                        for (const r of s.all(t, t === 'leads' ? 'WHERE lead_score>=60 AND COALESCE(sales_notified,0)=0' : "WHERE status='Escalated' AND COALESCE(notified,0)=0")) {
                            if (s.meta('attempt:' + r.id))
                                continue;
                            s.meta('attempt:' + r.id, true);
                            try {
                                await remote(url, {}, t === 'leads' ? { text: 'Qualified lead ' + r.id + ' · score ' + r.lead_score } : { workflowId: M.workflows.built[3].id, ticket_id: r.id, customer_id: r.customer_id, assigned_agent: r.assigned_agent, dry_run: true });
                                s.put(t, { id: r.id, [flag]: true });
                            }
                            catch (e) {
                                log(s, key, e);
                            }
                            refresh(s.id);
                        }
                    }
            }
            catch (e) {
                log(s, 'Scheduler', e);
            }
        }
    }
    finally {
        busy = false;
    }
}
if (process.env.RELAY_TEST !== '1') {
    server.on('error',(e:any) => {
        console.error(e.code === 'EADDRINUSE' ? 'Port already in use. Open ' + origin + ' or set PORT.' : 'Cannot start server.');
        process.exit(1);
    });
    server.listen(port, '127.0.0.1', () => { console.log('Relay · ' + origin); if (process.argv.includes('--open'))
        execFile('explorer.exe', [origin]); });
    setInterval(worker, 5000);
    setInterval(() => requests.clear(), 60000);
}
