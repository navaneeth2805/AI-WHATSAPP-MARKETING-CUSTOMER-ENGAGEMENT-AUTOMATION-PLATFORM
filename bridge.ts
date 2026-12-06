// Optional, org-pinned delivery adapter for a separately deployed, reviewed WF-16M gateway.
import { createHmac } from 'node:crypto';
import { Store, check, secret, M, now, auth, hash } from './db.ts';
import { deliver, day, eligible } from './domain.ts';
import { remote } from './providers.ts';
const workflow = M.workflows.built[2].id;
export function ready(s: Store) {
    const org = process.env.RELAY_LIVE_ORG;
    if (!org || org !== s.id || s.meta('demo') || !process.env.PUBLIC_ORIGIN?.startsWith('https://'))
        return false;
    const recent = (k: string) => Date.now() - Date.parse(s.meta('checked:' + k)) < day;
    const url = secret(s.id, 'SEND_BRIDGE');
    return Boolean(url && url.startsWith(M.n8n_instance + '/webhook/') && secret(s.id, 'BRIDGE_SIGNING_KEY').length >= 32 &&
        ['WHATSAPP_TOKEN', 'WABA_ID', 'PHONE_ID', 'APP_SECRET', 'VERIFY_TOKEN', 'N8N_KEY'].every(k => secret(s.id, k)) &&
        s.meta('states')?.[workflow] === true && recent('n8n Cloud') && recent('WhatsApp Cloud API') && recent('Meta Developer App') && s.meta('challenged'));
}
export function authorize(s: Store, u: any, id: string, confirmation: string) {
    check(['Super Admin', 'Organization Admin'].includes(u.role) && u.verified && !u.demo && ready(s), 'Live mode locked', 403);
    const p = s.get('campaigns', id);
    check(p?.status === 'Approved' && p.approval_status === 'Approved' && p.approved_by && confirmation === 'SEND ' + p.campaign_name, 'Review and confirm the approved campaign');
    const template = s.get('templates', p.template_name);
    check(template?.status === 'APPROVED' && template.category === 'Marketing' && template.body === p.approved_body, 'Template changed. Create a new draft.');
    check(Date.parse(p.scheduled_at) < Date.now() + day, 'Recheck system readiness closer to launch');
    s.audit(u.name, 'Live campaign confirmed', id);
    s.put('campaigns', { id, send_mode: 'LIVE', status: p.scheduled_at > now() ? 'Scheduled' : 'Running', confirmed_by: u.id, expires_at: new Date(Date.now() + day).toISOString() });
}
export async function dispatchOne(s: Store, call = remote) {
    const p = s.all('campaigns', "WHERE send_mode='LIVE' AND status IN ('Running','Scheduled') AND scheduled_at<=?", now())[0];
    if (!p)
        return false;
    const agent = auth.prepare('SELECT role,verified FROM users WHERE org=? AND id=?').get(s.id, p.confirmed_by || '');
    const template = s.get('templates', p.template_name);
    if (!ready(s) || !agent?.verified || !['Organization Admin', 'Super Admin'].includes(String(agent.role)) || p.expires_at <= now() || p.approval_status !== 'Approved' || template?.body !== p.approved_body || template.status !== 'APPROVED' || template.category !== 'Marketing') {
        s.put('campaigns', { id: p.id, status: 'Paused' });
        s.audit('System', 'Live delivery checks expired or failed', p.id);
        return true;
    }
    // Drain signed events first, including opt-outs.
    if (s.sql.prepare("SELECT 1 FROM events WHERE state!='done' LIMIT 1").get())
        return false;
    const ids = JSON.parse(p.audience);
    const customer = ids.find((id: string) => !s.meta('result:' + p.id + id));
    if (!customer) {
        s.put('campaigns', { id: p.id, status: 'Completed' });
        return true;
    }
    const key = 'result:' + p.id + customer, c = s.get('customers', customer);
    let message: any;
    try {
        s.tx(() => {
            check(eligible(s, c), 'Consent withdrawn');
            check(!s.get('messages', hash(customer + ':' + p.id)), 'Already attempted');
            message = deliver(s, customer, p.message, p.template_name, true, p.id, p.id, p.max_per_customer_per_week, true);
            s.meta(key, 'reserved');
        });
    }
    catch (e: any) {
        if (e.message === 'Rate limit reached')
            return false;
        if (!e.status)
            throw e;
        s.meta(key, 'blocked');
        s.put('campaigns', { id: p.id, blocked: (p.blocked || 0) + 1 });
        return true;
    }
    const envelope = { workflow_id: workflow, organization_id: s.id, phone_number_id: secret(s.id, 'PHONE_ID'), campaign_id: p.id, customer_id: c.id, to: c.whatsapp_user_id, template_name: p.template_name, language: template.language, body: template.body, variables: [c.display_name, p.message], idempotency_key: message.id, issued_at: now(), dry_run: false };
    const signature = createHmac('sha256', secret(s.id, 'BRIDGE_SIGNING_KEY')).update(JSON.stringify(envelope)).digest('hex');
    try {
        const reply = await call(secret(s.id, 'SEND_BRIDGE'), { 'X-Relay-Signature': 'sha256=' + signature }, envelope);
        check(reply.workflow_id === workflow && reply.idempotency_key === message.id && reply.status === 'sent' && typeof reply.provider_message_id === 'string' && reply.provider_message_id.startsWith('wamid.'), 'Unverified delivery result', 502);
        s.tx(() => {
            s.put('messages', { id: message.id, provider_message_id: reply.provider_message_id, provider_status: 'sent' });
            s.meta(key, 'sent');
            s.put('analytics', { event_type: 'sent', customer_id: customer, campaign_id: p.id, timestamp: now() });
        });
    }
    catch {
        s.put('messages', { id: message.id, provider_status: 'UNKNOWN_DO_NOT_RETRY' });
        s.meta(key, 'unknown');
        if (s.get('campaigns', p.id).status !== 'Cancelled')
            s.put('campaigns', { id: p.id, status: 'Paused' });
        s.put('error_log', { workflow_name: M.workflows.built[2].name, execution_id: message.id, error_message: 'Delivery uncertain. Reconcile with WF-16M before resuming.', retry_status: 'Do not retry', timestamp: now() });
    }
    return true;
}
