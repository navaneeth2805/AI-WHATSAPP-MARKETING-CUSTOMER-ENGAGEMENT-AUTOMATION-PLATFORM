import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { randomUUID, randomBytes, createHash, scryptSync, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
export const M = JSON.parse(readFileSync(new URL('manifest.json', import.meta.url), 'utf8'));
import {fileURLToPath} from 'node:url';
export const root = process.env.RELAY_DATA || fileURLToPath(new URL('./data',import.meta.url));
mkdirSync(root, { recursive: true });
export const uid = randomUUID, now = () => new Date().toISOString(), hash = (s: string) => createHash('sha256').update(s).digest('hex');
export function check(ok: any, msg: string, status = 400): asserts ok { if (!ok)
    throw Object.assign(new Error(msg), { status }); }
export const auth = new DatabaseSync(root + '/accounts.sqlite');
auth.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS org(id TEXT PRIMARY KEY,name TEXT,demo INTEGER,created TEXT);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,org TEXT REFERENCES org(id),name TEXT,email TEXT UNIQUE,password TEXT,role TEXT,verified INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user TEXT REFERENCES users(id),expires INTEGER);
CREATE TABLE IF NOT EXISTS links(token TEXT PRIMARY KEY,user TEXT REFERENCES users(id),purpose TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS vault(org TEXT,key TEXT,value TEXT,PRIMARY KEY(org,key));`);
export function password(p: string, salt = randomBytes(16).toString('hex')) {
    check(typeof p === 'string' && p.length >= 10 && p.length <= 200, 'Use 10–200 characters for your password');
    return salt + ':' + scryptSync(p, salt, 64).toString('hex');
}
export function verify(p: string, stored: string) { return timingSafeEqual(Buffer.from(password(p, stored.split(':')[0])), Buffer.from(stored)); }
export function secret(org: string, key: string, value?: string) {
    const master = process.env.RELAY_MASTER_KEY;
    if (!master || master.length < 32) {
        check(!value, 'Set RELAY_MASTER_KEY (32+ characters) on the server first');
        return '';
    }
    const k = Buffer.from(hash(master), 'hex'), aad = Buffer.from(org + ':' + key);
    if (value) {
        const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv);
        c.setAAD(aad);
        const data = Buffer.concat([iv, c.update(value, 'utf8'), c.final(), c.getAuthTag()]);
        auth.prepare('INSERT INTO vault VALUES(?,?,?) ON CONFLICT(org,key) DO UPDATE SET value=excluded.value').run(org, key, data.toString('base64'));
        return '';
    }
    const r = auth.prepare('SELECT value FROM vault WHERE org=? AND key=?').get(org, key);
    if (!r)
        return '';
    const b = Buffer.from(String(r.value), 'base64'), d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12));
    d.setAAD(aad);
    d.setAuthTag(b.subarray(-16));
    return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString();
}
export const tables = Object.keys(M.data_tables).map(k => k.slice(5));
const columns = (t: string) => M.data_tables['wf16_' + t].columns as string[];
const key = (t: string) => t === 'suppression' ? 'customer_id' : columns(t)[0];
const refs: any = { customer_id: 'customers', conversation_id: 'conversations', campaign_id: 'campaigns' };
export function schema() {
    let sql = 'PRAGMA foreign_keys=ON; BEGIN; CREATE TABLE IF NOT EXISTS tenant(id TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT);';
    for (const t of tables) {
        const fields = columns(t).map(f => {
            const [n, type] = f.split(':');
            return n + ' ' + (type === 'boolean' ? 'INTEGER CHECK(' + n + ' IN (0,1))' : type === 'number' ? 'REAL' : 'TEXT') + (n === key(t) ? ' PRIMARY KEY NOT NULL' : '') + (refs[n] && refs[n] !== t ? ' REFERENCES wf16_' + refs[n] + '(' + n + ')' : '');
        });
        sql += '\nCREATE TABLE IF NOT EXISTS wf16_' + t + ' (' + fields.join(',') + ',organization_id TEXT NOT NULL REFERENCES tenant(id),extra TEXT NOT NULL DEFAULT \'{}\');';
        if (columns(t).includes('customer_id'))
            sql += 'CREATE INDEX IF NOT EXISTS ix_' + t + ' ON wf16_' + t + '(customer_id);';
    }
    return sql + `CREATE UNIQUE INDEX IF NOT EXISTS phone ON wf16_customers(whatsapp_user_id);
 CREATE UNIQUE INDEX IF NOT EXISTS mid ON wf16_messages(provider_message_id);
 CREATE INDEX IF NOT EXISTS activity ON wf16_messages(timestamp);
 CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,payload TEXT,state TEXT,created TEXT);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor TEXT,action TEXT,target TEXT,at TEXT);
 PRAGMA user_version=1; COMMIT;`;
}
const pool = new Map<string, Store>();
export function db(id: string) { if (!pool.has(id))
    pool.set(id, new Store(id)); return pool.get(id)!; }
export class Store {
    id: string;
    sql: DatabaseSync;
    constructor(id: string) {
        check(/^[a-f0-9-]{36}$/.test(id), 'Invalid tenant');
        this.id = id;
        this.sql = new DatabaseSync(root + '/' + id + '.sqlite');
        this.sql.exec('PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL;');
        if (!this.sql.prepare('PRAGMA user_version').get()?.user_version)
            this.sql.exec(schema());
        this.sql.prepare('INSERT OR IGNORE INTO tenant VALUES(?)').run(id);
        check(this.sql.prepare('SELECT id FROM tenant').get()?.id === id, 'Tenant mismatch', 403);
    }
    tx(fn: Function) { this.sql.exec('BEGIN IMMEDIATE'); try {
        const r = fn();
        this.sql.exec('COMMIT');
        return r;
    }
    catch (e) {
        this.sql.exec('ROLLBACK');
        throw e;
    } }
    meta(k: string, v?: any) { if (v !== undefined)
        this.sql.prepare('INSERT OR REPLACE INTO meta VALUES(?,?)').run(k, JSON.stringify(v)); return JSON.parse(String(this.sql.prepare('SELECT v FROM meta WHERE k=?').get(k)?.v || 'null')); }
    all(t: string, where = '', ...args: any[]) { check(tables.includes(t), 'Unknown table'); return this.sql.prepare('SELECT * FROM wf16_' + t + ' ' + where).all(...args).map((r: any) => { const { extra, organization_id, ...fields } = r; return { ...JSON.parse(extra), ...fields, id: r[key(t)] }; }); }
    get(t: string, id: string) { return this.all(t, 'WHERE ' + key(t) + '=?', id || '')[0]; }
    put(t: string, data: any) {
        check(tables.includes(t), 'Unknown table');
        const pk = key(t), id = data.id || data[pk] || uid(), row = { ...(this.get(t, id) || { created_at: now() }), ...data, [pk]: id, updated_at: now() };
        const names = columns(t).map(f => f.split(':')[0]), extra = Object.fromEntries(Object.entries(row).filter(([n]) => !names.includes(n) && !['id', 'organization_id', 'extra'].includes(n)));
        const vals = names.map(n => typeof row[n] === 'boolean' ? Number(row[n]) : row[n] ?? null);
        const ns = [...names, 'organization_id', 'extra'];
        this.sql.prepare('INSERT INTO wf16_' + t + ' (' + ns.join(',') + ') VALUES (' + ns.map(() => '?').join(',') + ') ON CONFLICT(' + pk + ') DO UPDATE SET ' + ns.map(n => n + '=excluded.' + n).join(',')).run(...vals, this.id, JSON.stringify(extra));
        return this.get(t, id);
    }
    remove(t: string, id: string) { check(tables.includes(t), 'Unknown table'); this.sql.prepare('DELETE FROM wf16_' + t + ' WHERE ' + key(t) + '=?').run(id); }
    audit(actor: string, action: string, target = '') { this.sql.prepare('INSERT INTO audit(actor,action,target,at) VALUES(?,?,?,?)').run(actor, action, target, now()); }
}
export const roles = ['Super Admin', 'Organization Admin', 'Marketing Manager', 'Sales Agent', 'Customer Support Agent', 'Viewer'];
export function allowed(role: string, t: string) {
    return roles.slice(0, 2).includes(role) || !!({ 'Marketing Manager': ['campaigns', 'templates', 'follow_ups', 'knowledge_base', 'customers', 'consent_log'], 'Sales Agent': ['customers', 'leads', 'messages', 'conversations', 'appointments', 'follow_ups', 'support_tickets'], 'Customer Support Agent': ['customers', 'messages', 'conversations', 'support_tickets', 'appointments'] } as any)[role]?.includes(t);
}
