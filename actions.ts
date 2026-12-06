import { authorize } from './bridge.ts';
import { allowed, Store, check, now, uid, secret, auth, roles, M } from './db.ts';
import { conversation, escalate, lead, consent, eligible, deliver, inbound, stages, day } from './domain.ts';
import { connect, analyze, providers, remote, intents } from './providers.ts';
const fields: any = {
    customers: 'display_name phone_identifier company language customer_type interests assigned_agent crm_id notes',
    leads: 'customer_id lead_status source interest need budget timeline assigned_agent ' + Object.keys(M.lead_scoring.points).join(' '),
    appointments: 'customer_id appointment_type start_time end_time assigned_agent customer_confirmed proposed_slots_json',
    follow_ups: 'customer_id reason message scheduled_at max_attempts delay template_name is_marketing',
    campaigns: 'campaign_name objective segment template_name message scheduled_at max_per_customer_per_week cta landing_page',
    templates: 'template_name category language body header footer cta landing_page',
    support_tickets: 'customer_id issue category severity status assigned_agent notes',
    knowledge_base: 'category title content keywords product_id verified_price currency product_url status',
    conversations: 'assigned_agent notes'
};
function date(v: string) { check(Number.isFinite(Date.parse(v)), 'Invalid date'); return new Date(v).toISOString(); }
function integer(v: any, max = 100) { check(Number.isInteger(+v) && +v > 0 && +v <= max, 'Expected 1 to ' + max); return +v; }
export function audience(s: Store, seg: string) { return s.all('customers').filter(c => eligible(s, c) && (seg === 'All' || seg === c.customer_type || seg === c.lead_status || seg === 'High-value' && s.all('leads', 'WHERE customer_id=? AND lead_score>=60', c.id).length)).map(c => c.id); }
export function change(s: Store, u: any, p: any) {
    const { table: t, id, action: a, data: d = {} } = p;
    check(allowed(u.role, t), 'Permission denied', 403);
    const old = id ? s.get(t, id) : null;
    if (id)
        check(old, 'Record not found', 404);
    const x: any = {};
    for (const k of (fields[t] || '').split(' '))
        if (k && Object.hasOwn(d, k)) {
            const v = d[k];
            check(['string', 'boolean', 'number'].includes(typeof v) && String(v).length <= 6000, 'Invalid ' + k);
            x[k] = typeof v === 'string' ? v.trim() : v;
        }
    const c = s.get('customers', old?.customer_id || x.customer_id || d.customer_id || '');
    if (id)
        x.id = id;
    s.audit(u.name, t + ' · ' + a, id || d.customer_id || '');
    if (a === 'import' && t === 'customers') {
        check(Array.isArray(d.rows) && d.rows.length <= 1000, 'Limit 1,000 rows');
        for (const row of d.rows)
            change(s, u, { table: t, action: 'save', data: row });
        return;
    }
    if (a === 'delete') {
        check(old && (t === 'knowledge_base' || ['templates', 'campaigns'].includes(t) && old.status === 'Draft'), 'Only drafts and knowledge articles can be deleted');
        s.remove(t, id);
        return;
    }
    if (t === 'customers') {
        if (a === 'archive') {
            check(roles.slice(0, 2).includes(u.role), 'Administrator required', 403);
            check(old, 'Customer required');
            consent(s, old, false, 'Archive', 'Retention review requested');
            s.put(t, { id, archived: true });
            return;
        }
        if (a === 'chat') {
            check(old, 'Customer required');
            return conversation(s, old);
        }
        check(x.display_name && /^\+?\d{7,15}$/.test(x.phone_identifier), 'Enter name and international phone number');
        const phone = x.phone_identifier.replace('+', '');
        check(!old || old.whatsapp_user_id === phone, 'Phone is tied to consent history');
        return s.put(t, { ...(!old ? { marketing_opt_in: false, consent_status: 'Unknown' } : {}), ...x, whatsapp_user_id: phone, phone_identifier: '+' + phone });
    }
    if (t === 'consent_log') {
        check(c && !c.archived, 'Select an active customer');
        return consent(s, c, d.status === 'Opted in', d.consent_source, d.evidence);
    }
    if (t === 'templates') {
        check(!old || old.status === 'Draft', 'Only draft templates can be edited');
        check(/^[a-z0-9_]{1,100}$/.test(x.template_name) && x.body && x.language, 'Use a lowercase template name, language and body');
        check(old ? id === x.template_name : !s.get(t, x.template_name), 'Template name unavailable');
        return s.put(t, { ...x, status: 'Draft', requires_provider_approval: true, variables_json: JSON.stringify(x.body.match(/{{\d+}}/g) || []), cta_buttons_json: JSON.stringify(x.cta ? [{ text: x.cta, url: x.landing_page }] : []) });
    }
    if (t === 'knowledge_base') {
        check(x.title && x.content, 'Title and content required');
        if (x.verified_price === '')
            x.verified_price = null;
        if (x.verified_price != null)
            check(Number.isFinite(+x.verified_price) && +x.verified_price >= 0 && x.currency, 'Check price and currency');
        return s.put(t, x);
    }
    if (t === 'campaigns') {
        if (old?.send_mode === 'LIVE' && a === 'resume')
            check(roles.slice(0, 2).includes(u.role) && u.verified, 'Verified admin required');
        if (a === 'duplicate') {
            check(old, 'Campaign required');
            return s.put(t, { ...old, id: uid(), campaign_name: old.campaign_name + ' copy', status: 'Draft', approval_status: 'Pending', approved_by: null, send_mode: 'DRY_RUN', confirmed_by: null, fixture: false, audience: null, blocked: 0, created_at: now() });
        }
        if (a === 'save') {
            check(!old || old.status === 'Draft', 'Only drafts can be edited');
            check(x.campaign_name && x.objective && x.segment, 'Complete campaign details');
            return s.put(t, { ...x, scheduled_at: x.scheduled_at ? date(x.scheduled_at) : now(), max_per_customer_per_week: integer(x.max_per_customer_per_week || 1, 3), status: 'Draft', approval_status: 'Pending', send_mode: 'DRY_RUN', timezone: 'UTC' });
        }
        check(old, 'Campaign required');
        if (a === 'approve') {
            check(roles.slice(0, 2).includes(u.role) && old.status === 'Draft', 'Admin approval required');
            const template = s.get('templates', old.template_name);
            check(template?.category === 'Marketing' && template.status === (s.meta('demo') ? 'DEMO' : 'APPROVED'), 'Select an approved marketing template');
            check(!template.body.includes('{{2}}') || old.message?.trim(), 'Add a personalized offer before approval');
            check(!template.body.replaceAll('{{1}}','').replaceAll('{{2}}','').includes('{{'), 'This template needs unsupported variables');
            const ids = audience(s, old.segment);
            check(ids.length, 'No eligible customers');
            return s.put(t, { id, approval_status: 'Approved', approved_by: u.id, approved_body: template.body, status: 'Approved', audience: JSON.stringify(ids) });
        }
        check(a === 'launch' && old.status === 'Approved' || a === 'pause' && ['Scheduled', 'Running'].includes(old.status) || a === 'resume' && old.status === 'Paused' || a === 'cancel' && !['Completed', 'Cancelled'].includes(old.status), 'Invalid campaign transition');
        return s.put(t, { id, status: a === 'pause' ? 'Paused' : a === 'cancel' ? 'Cancelled' : old.scheduled_at > now() ? 'Scheduled' : 'Running' });
    }
    check(c && !c.archived, 'Active customer required');
    if (old)
        check(!x.customer_id || old.customer_id === x.customer_id, 'Customer cannot be changed');
    if (t === 'leads')
        return lead(s, c, x);
    if (t === 'messages') {
        if (a === 'simulate') {
            check(d.message?.trim(), 'Message required');
            check(s.meta('demo'), 'Demo only');
            return inbound(s, c.whatsapp_user_id, c.display_name, d.message, uid());
        }
        check(p.token, 'Missing idempotency key');
        return deliver(s, c.id, d.message, d.template_name, !!d.is_marketing, p.token);
    }
    if (t === 'conversations') {
        check(old, 'Conversation required');
        if (a === 'escalate')
            return escalate(s, c, d.issue || 'Agent requested', d.assigned_agent || undefined);
        if (a === 'resolve')
            return s.put(t, { id, conversation_status: 'Resolved', unread: 0 });
        if (a === 'read')
            return s.put(t, { id, unread: 0 });
        if (a === 'pause' || a === 'resume')
            return s.put(t, { id, human_active: a === 'pause', conversation_status: 'Open' });
        s.put('customers', { id: c.id, assigned_agent: x.assigned_agent });
        return s.put(t, x);
    }
    if (t === 'support_tickets') {
        check(x.issue && x.status && x.severity, 'Issue, severity and status required');
        const v = conversation(s, c);
        if (x.status === 'Escalated')
            s.put('conversations', { id: v.id, human_active: true, conversation_status: 'Escalated', assigned_agent: x.assigned_agent || 'Support queue' });
        s.put('customers', { id: c.id, support_status: x.status });
        return s.put(t, { ...x, conversation_id: v.id, resolved_at: ['Resolved', 'Closed'].includes(x.status) ? old?.resolved_at || now() : null });
    }
    if (t === 'appointments') {
        if (a === 'cancel' && old)
            return s.put(t, { id, status: 'Cancelled' });
        const start = date(x.start_time), end = date(x.end_time);
        check(end > start && x.appointment_type, 'Check time range');
        check(!s.all(t).some(r => r.id !== id && r.status !== 'Cancelled' && r.assigned_agent === x.assigned_agent && r.start_time < end && r.end_time > start), 'This agent has an overlapping appointment');
        return s.put(t, { ...x, start_time: start, end_time: end, status: x.customer_confirmed ? 'Calendar check needed' : 'Proposed', calendar_ref: null });
    }
    if (t === 'follow_ups') {
        if (['pause', 'resume', 'cancel'].includes(a)) {
            check(old && ['Scheduled', 'Paused'].includes(old.status), 'Inactive follow-up');
            return s.put(t, { id, status: a === 'cancel' ? 'Cancelled' : a === 'pause' ? 'Paused' : 'Scheduled' });
        }
        check(!old || !['Cancelled', 'Completed'].includes(old.status), 'Create a new follow-up');
        check(x.message && x.reason, 'Message and reason required');
        if (x.is_marketing)
            check(eligible(s, c), 'Marketing consent required');
        return s.put(t, { ...x, conversation_id: conversation(s, c).id, scheduled_at: date(x.scheduled_at), delay: integer(x.delay, 365), attempts: old?.attempts || 0, max_attempts: integer(x.max_attempts, 10), status: 'Scheduled', stop_reason: null });
    }
    check(false, 'Unsupported action');
}
export async function act(s: Store, u: any, p: any) {
    const { action: a, table: t, data: d = {}, id } = p, admin = roles.slice(0, 2).includes(u.role);
    if (a === 'live')
        return s.tx(() => authorize(s, u, id, d.confirmation));
    if (a === 'profile') {
        check(d.name?.trim(), 'Name required');
        auth.prepare('UPDATE users SET name=? WHERE id=?').run(d.name, u.id);
        if (admin && d.org)
            auth.prepare('UPDATE org SET name=? WHERE id=?').run(d.org, s.id);
        return;
    }
    if (a === 'analyze') {
        check(allowed(u.role, 'conversations'), 'Permission denied', 403);
        await analyze(s, id);
        return;
    }
    if (a === 'calendar') {
        check(allowed(u.role, 'appointments') && !u.demo, 'Calendar connection required');
        const r = s.get('appointments', id);
        check(r?.customer_confirmed && r.status === 'Calendar check needed', 'Customer confirmation required');
        const k = secret(s.id, 'CALENDAR_TOKEN'), calendar = secret(s.id, 'CALENDAR_ID');
        check(k && calendar, 'Connect Google Calendar first');
        const response = await remote('https://www.googleapis.com/calendar/v3/freeBusy', { Authorization: 'Bearer ' + k }, { timeMin: r.start_time, timeMax: r.end_time, items: [{ id: calendar }] });
        const slot = response.calendars[calendar];
        check(!slot?.errors && slot?.busy?.length === 0 && s.get('appointments', id).updated_at === r.updated_at, 'Slot unavailable or changed');
        s.put('appointments', { id, status: 'Confirmed', calendar_ref: calendar });
        return;
    }
    if (['ai', 'configure', 'connect', 'activate', 'deactivate', 'submit', 'role', 'invite', 'retry'].includes(a)) {
        check(admin, 'Administrator required', 403);
        s.audit(u.name, a, d.name || id || '');
        if (a === 'ai') {
            check(+d.threshold >= .6 && +d.threshold <= 1, 'Use a threshold from 0.6 to 1');
            s.meta('ai', { enabled: !!d.enabled, threshold: +d.threshold, model: d.model, tone: d.tone, language: d.language, instructions: d.instructions, limit: integer(d.limit, 4096), escalate: d.escalate ? [d.escalate] : [] });
            return;
        }
        if (a === 'retry') {
            check(s.sql.prepare("UPDATE events SET state='pending' WHERE id=? AND state='failed'").run(id).changes, 'Only failed inbound events can be retried');
            return;
        }
        if (a === 'role') {
            check(id !== u.id && roles.slice(1).includes(d.role), 'Invalid role change');
            auth.prepare("UPDATE users SET role=? WHERE id=? AND org=? AND role!='Super Admin'").run(d.role, id, s.id);
            return;
        }
        check(!u.demo && u.verified, 'Verify your account in a non-demo workspace first');
        if (a === 'configure') {
            check(providers[d.name]?.length, 'Unsupported integration');
            for (const key of providers[d.name])
                if (d[key]) {
                    check(typeof d[key] === 'string' && d[key].length <= 5000, 'Invalid configuration');
                    if (key.endsWith('URL'))
                        check(/^https:\/\/hooks\.slack\.com\/services\//.test(d[key]), 'Only Slack incoming webhook URLs are supported');
                    if (key.endsWith('BRIDGE'))
                        check(d[key].startsWith(M.n8n_instance + '/webhook/'), 'Use your manifest n8n webhook URL');
                    secret(s.id, key, d[key]);
                }
            s.meta('checked:' + d.name, null);
            if (['Meta Developer App', 'WhatsApp Cloud API'].includes(d.name))
                s.meta('challenged', false);
            if (d.name === 'n8n Cloud')
                s.meta('states', null);
            return;
        }
        await connect(s, d.name, a, id);
        return;
    }
    return s.tx(() => change(s, u, p));
}
