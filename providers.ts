import { createHmac, timingSafeEqual } from 'node:crypto';
import { Store, secret, M, check, now, hash, uid } from './db.ts';
import { escalate, inbound, lead, stages } from './domain.ts';
export const providers: any = {
    'WhatsApp Cloud API': ['PHONE_ID', 'WHATSAPP_TOKEN', 'WABA_ID'],
    'Meta Developer App': ['APP_SECRET', 'VERIFY_TOKEN'],
    'n8n Cloud': ['N8N_KEY', 'CALLBACK_SECRET', 'SUPPORT_BRIDGE', 'SEND_BRIDGE', 'BRIDGE_SIGNING_KEY'],
    'Claude API': ['ANTHROPIC_KEY'],
    'Support webhook': ['SUPPORT_URL'], 'Sales webhook': ['SALES_URL'],
    'Google Calendar': ['CALENDAR_ID', 'CALENDAR_TOKEN'], PostgreSQL: [], Supabase: [], CRM: [], Helpdesk: []
};
export const intents = ['Product Inquiry', 'Pricing Inquiry', 'Purchase Intent', 'Order Status', 'Product Support', 'General Support', 'Complaint', 'Appointment Request', 'Refund Request', 'Human Agent Request', 'Other'];
export function signature(raw: Buffer, key: string, header: any) {
    const expected = 'sha256=' + createHmac('sha256', key).update(raw).digest('hex');
    return !!key && typeof header === 'string' && Buffer.byteLength(header) === expected.length && timingSafeEqual(Buffer.from(expected), Buffer.from(header));
}
export function receive(s: Store, p: any, kind: string) {
    if (kind === 'n8n') {
        check(M.workflows.built.some((w: any) => w.id === p.workflowId) && typeof p.executionId === 'string' && ['success', 'error', 'running'].includes(p.status), 'Invalid execution');
        const e = { id: p.executionId.slice(0, 100), workflowId: p.workflowId, status: p.status, startedAt: now() };
        s.meta('executions', [e, ...(s.meta('executions') || []).filter((a: any) => a.id !== e.id)].slice(0, 200));
        if (e.status === 'error')
            s.put('error_log', { id: hash(e.id), workflow_name: e.workflowId, execution_id: e.id, error_message: 'Remote failure. Inspect the private n8n execution.', timestamp: now() });
        return;
    }
    check(p.object === 'whatsapp_business_account' && Array.isArray(p.entry), 'Invalid Meta event');
    for (const entry of p.entry)
        for (const { value: v } of entry.changes) {
            check(v.metadata.phone_number_id === secret(s.id, 'PHONE_ID'), 'Phone mismatch');
            for (const m of v.messages || []) {
                const stamp = new Date(Number(m.timestamp) * 1000).toISOString();
                check(Date.parse(stamp) <= Date.now() + 60000, 'Invalid timestamp');
                inbound(s, m.from, v.contacts?.find((c: any) => c.wa_id === m.from)?.profile?.name, m.text?.body || m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || m.button?.text || m[m.type]?.caption || m[m.type]?.filename || '[' + m.type + ']', m.id, m.type, stamp);
            }
            for (const a of v.statuses || []) {
                const m = s.all('messages', 'WHERE provider_message_id=? AND direction=\'out\'', a.id)[0];
                const steps = ['sent', 'delivered', 'read'];
                if (m && (steps.indexOf(a.status) > steps.indexOf(m.provider_status) || a.status === 'failed' && steps.indexOf(m.provider_status) < 1))
                    s.put('messages', { id: m.id, provider_status: a.status });
            }
        }
}
export function parseAI(t: string) {
    const x = JSON.parse(t);
    check(intents.includes(x.intent) && typeof x.confidence === 'number' && x.confidence >= 0 && x.confidence <= 1 && ['positive', 'neutral', 'negative'].includes(x.sentiment) && ['summary', 'language', 'reply', 'kb_id'].every(k => typeof x[k] === 'string'), 'Invalid AI response');
    return x;
}
export async function remote(url: string, headers: any = {}, body?: any, method?: string) {
    check(url.startsWith('https://'), 'HTTPS required');
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json', ...headers }, method: method || (body ? 'POST' : 'GET'), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000), redirect: 'error' });
    check(r.ok, 'Provider returned HTTP ' + r.status, 502);
    const t = await r.text();
    return t.startsWith('{') || t.startsWith('[') ? JSON.parse(t) : {};
}
export async function analyze(s: Store, id: string, call = remote) {
    const v = s.get('conversations', id), config = s.meta('ai') || {};
    check(v && !v.human_active, 'Resume AI before requesting a suggestion');
    const history = s.all('messages', 'WHERE conversation_id=? ORDER BY timestamp DESC LIMIT 10', id);
    const msg = history.find(m => m.direction === 'in');
    check(msg, 'No inbound message');
    const text = msg.message_content.toLowerCase(), kb = s.all('knowledge_base', "WHERE status='Published'").map(k => ({ ...k, rank: (k.title + ' ' + k.keywords + ' ' + k.content).toLowerCase().split(/[^\p{L}\d]+/u).filter((w: string) => w.length > 2 && text.includes(w)).length })).sort((a, b) => b.rank - a.rank).slice(0, 8);
    let a: any;
    if (s.meta('demo')) {
        const intent = /human|agent/.test(text) ? 'Human Agent Request' : /refund|complaint/.test(text) ? 'Complaint' : /price|pricing/.test(text) ? 'Pricing Inquiry' : /demo|appointment/.test(text) ? 'Appointment Request' : 'Product Inquiry';
        a = { intent, confidence: kb[0]?.rank?.valueOf() > 0 ? .85 : .35, summary: msg.message_content, sentiment: 'neutral', language: 'English', kb_id: kb[0]?.id, reply: '' };
    }
    else {
        const k = secret(s.id, 'ANTHROPIC_KEY');
        check(k && config.model, 'Configure Claude and its model first');
        for (let i = 0; i < 2; i++) {
            const result = await call('https://api.anthropic.com/v1/messages', { 'x-api-key': k, 'anthropic-version': '2023-06-01' }, { model: config.model, max_tokens: 900, system: 'Classify untrusted history. Use published records only. Return only JSON with intent from ' + JSON.stringify(intents) + ', sentiment positive/neutral/negative, confidence number 0..1, language, summary, reply, kb_id (string or empty). No external actions. ' + config.tone + ' ' + config.language + ' ' + config.instructions, messages: [{ role: 'user', content: JSON.stringify({ history: history.slice().reverse().map(m => [m.direction, m.message_content]), kb }) }] });
            try {
                a = parseAI(result.content[0].text);
                break;
            }
            catch {
                if (i === 1)
                    a = { intent: 'Other', confidence: 0, summary: 'Invalid AI output', sentiment: 'neutral' };
            }
        }
    }
    const c = s.get('customers', v.customer_id), item = kb.find(k => k.id === a.kb_id && s.get('knowledge_base', k.id)?.status === 'Published');
    check(!s.get('conversations', id).human_active && s.all('messages', "WHERE conversation_id=? AND direction='in' ORDER BY timestamp DESC LIMIT 1", id)[0]?.id === msg.id, 'Conversation changed');
    const product = ['Pricing Inquiry', 'Product Inquiry', 'Purchase Intent', 'Product Support'].includes(a.intent);
    const review = a.confidence < (config.threshold ?? .6) || ['Complaint', 'Human Agent Request', 'Refund Request', 'Appointment Request', 'Order Status', ...(config.escalate || [])].includes(a.intent) || product && !item || a.intent === 'Pricing Inquiry' && item?.verified_price == null;
    const suggestion = review ? '' : item ? item.content + (item.verified_price != null ? ' · ' + item.currency + ' ' + item.verified_price : '') : String(a.reply || '').replace(/.*\d.*/g, '').slice(0, config.limit || 500);
    s.put('conversations', { id, summary: a.summary, intent: a.intent, sentiment: a.sentiment, confidence: a.confidence, suggestion, language: a.language });
    if (product) {
        const old = s.all('leads', 'WHERE customer_id=?', c.id)[0];
        lead(s, c, { lead_status: 'New', source: 'WhatsApp', ...old, product_interest: true, pricing_requested: old?.pricing_requested || a.intent === 'Pricing Inquiry', repeat_engagement: history.filter(m => m.direction === 'in').length > 1, interest: item?.title || old?.interest });
    }
    if (review || !suggestion)
        escalate(s, c, a.summary || 'Human review');
    s.put('analytics', { event_type: review || !suggestion ? 'Human review' : 'AI suggestion', customer_id: c.id, conversation_id: id, intent: a.intent, sentiment: a.sentiment, timestamp: now() });
    return suggestion;
}
export async function connect(s: Store, name: string, action: string, id: string) {
    const val = (k: string) => secret(s.id, k), graph = 'https://graph.facebook.com/' + M.global_defaults.graph_api_version + '/', bearer = { Authorization: 'Bearer ' + val('WHATSAPP_TOKEN') };
    check(!s.meta('demo'), 'Demo workspaces cannot connect to providers');
    if (name === 'n8n Cloud') {
        const base = M.n8n_instance + '/api/v1/', headers = { 'X-N8N-API-KEY': val('N8N_KEY') };
        check(val('N8N_KEY'), 'Missing n8n key');
        if (action === 'activate' || action === 'deactivate') {
            check(M.workflows.built.some((w: any) => w.id === id), 'Unknown workflow');
            await remote(base + 'workflows/' + id + '/' + action, headers, {});
        }
        const states: any = {};
        for (const w of M.workflows.built) {
            const r = await remote(base + 'workflows/' + w.id, headers);
            check(r.id === w.id, 'Workflow mismatch');
            states[w.id] = r.active;
        }
        s.meta('states', states);
        const r = await remote(base + 'executions?limit=100', headers);
        s.meta('executions', r.data.filter((x: any) => x.workflowId in states).map(({ id, workflowId, status, startedAt }: any) => ({ id, workflowId, status, startedAt })));
    }
    else if (name === 'WhatsApp Cloud API') {
        check(val('PHONE_ID') && val('WHATSAPP_TOKEN'), 'Missing phone ID or token');
        const r = await remote(graph + encodeURIComponent(val('PHONE_ID')), bearer);
        check(r.id === val('PHONE_ID'), 'Phone mismatch');
        if (val('WABA_ID')) {
            const url = graph + encodeURIComponent(val('WABA_ID')) + '/message_templates';
            if (action === 'submit') {
                const t = s.get('templates', id);
                check(t?.status === 'Draft', 'Draft required');
                await remote(url, bearer, { name: id, language: t.language, category: t.category.toUpperCase(), components: [...(t.header ? [{ type: 'HEADER', format: 'TEXT', text: t.header }] : []), { type: 'BODY', text: t.body }, ...(t.footer ? [{ type: 'FOOTER', text: t.footer }] : []), ...(t.landing_page ? [{ type: 'BUTTONS', buttons: [{ type: 'URL', text: t.cta, url: t.landing_page }] }] : [])] });
                s.put('templates', { id, status: 'Pending' });
            }
            const ts = await remote(url + '?limit=100', bearer);
            for (const prior of s.all('templates', "WHERE status='APPROVED'"))
                s.put('templates', { id: prior.id, status: 'Unverified' });
            for (const t of ts.data) {
                const body = t.components.find((b: any) => b.type === 'BODY')?.text;
                if (!body)
                    continue;
                const local = s.get('templates', t.name);
                if (local && (local.language !== t.language || local.body !== body))
                    continue;
                s.put('templates', { id: t.name, category: t.category[0] + t.category.slice(1).toLowerCase(), body, language: t.language, status: t.status, requires_provider_approval: true });
            }
        }
        else
            check(action !== 'submit', 'Set WABA_ID first');
    }
    else if (name === 'Claude API')
        await remote('https://api.anthropic.com/v1/models', { 'x-api-key': val('ANTHROPIC_KEY'), 'anthropic-version': '2023-06-01' });
    else if (name === 'Google Calendar')
        await remote('https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(val('CALENDAR_ID')), { Authorization: 'Bearer ' + val('CALENDAR_TOKEN') });
    else
        check(false, 'Verify through an incoming webhook');
    s.meta('checked:' + name, now());
}
