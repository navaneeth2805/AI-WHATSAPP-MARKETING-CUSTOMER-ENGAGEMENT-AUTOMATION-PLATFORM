import { M, now, check, uid, hash, Store, secret } from './db.ts';
export const day = 86400000;
export const stages = ['New', 'Contacted', 'Qualified', 'Interested', 'Proposal', 'Converted', 'Lost'];
export function score(flags: any) {
    const breakdown = Object.fromEntries(Object.entries(M.lead_scoring.points).map(([k, v]) => [k, flags[k] ? v : 0]));
    const n = Object.values(breakdown).reduce((a: number, b: any) => a + b, 0) as number;
    return { lead_score: n, lead_category: n >= 80 ? 'HOT' : n >= 60 ? 'HIGH' : n >= 30 ? 'MEDIUM' : 'LOW', score_breakdown_json: JSON.stringify(breakdown) };
}
export function lead(s: Store, c: any, x: any) {
    check(stages.includes(x.lead_status), 'Invalid stage');
    const l = s.put('leads', { ...x, customer_id: c.id, company: c.company, ...score(x) });
    s.put('customers', { id: c.id, lead_status: l.lead_status, assigned_agent: l.assigned_agent || c.assigned_agent });
    if (l.lead_score >= 60 && !l.sales_notified)
        s.meta('sales:' + l.id, true);
    s.audit('CRM', l.lead_status + ' · ' + l.lead_score, l.id);
    return l;
}
export function conversation(s: Store, c: any) {
    return s.all('conversations', 'WHERE customer_id=?', c.id)[0] || s.put('conversations', { customer_id: c.id, started_at: now(), conversation_status: 'Open', message_count: 0, assigned_agent: c.assigned_agent });
}
export function optout(text: string) { return M.opt_out_keywords_exact_match.includes(text.normalize('NFKC').trim().replace(/\s+/gu, ' ').toUpperCase()); }
export function consent(s: Store, c: any, yes: boolean, source: string, evidence: string) {
    check(source?.trim() && evidence?.trim(), 'Consent source and evidence required');
    const status = yes ? 'Opted in' : 'Opted out';
    s.put('customers', { id: c.id, marketing_opt_in: yes, consent_status: status, ...(!yes ? { opt_out_timestamp: now() } : {}) });
    s.put('consent_log', { customer_id: c.id, status, consent_source: source, consent_type: 'Explicit', purpose: 'WhatsApp marketing', evidence, timestamp: now() });
    if (yes)
        s.remove('suppression', c.id);
    else {
        s.put('suppression', { customer_id: c.id, whatsapp_user_id: c.whatsapp_user_id, source, reason: status });
        stop(s, c.id, status, true);
    }
    s.audit(source, status, c.id);
}
function stop(s: Store, id: string, reason: string, marketing = false) {
    for (const f of s.all('follow_ups', 'WHERE customer_id=?', id))
        if ((!marketing || f.is_marketing) && ['Scheduled', 'Paused'].includes(f.status))
            s.put('follow_ups', { id: f.id, status: 'Cancelled', stop_reason: reason });
}
export function escalate(s: Store, c: any, issue: string, agent = 'Support queue') {
    const v = conversation(s, c);
    s.put('conversations', { id: v.id, human_active: true, assigned_agent: agent, conversation_status: 'Escalated', unresolved_complaint: true });
    s.put('customers', { id: c.id, support_status: 'Escalated', assigned_agent: agent });
    const old = s.all('support_tickets', "WHERE customer_id=? AND status='Escalated'", c.id)[0];
    return s.put('support_tickets', { id: old?.id, customer_id: c.id, conversation_id: v.id, issue, category: 'Complaint', severity: 'High', status: 'Escalated', assigned_agent: agent, notified: false });
}
export function inbound(s: Store, phone: string, name: string, text: string, mid: string, type = 'text', stamp = now()) {
    check(/^\d{7,15}$/.test(phone) && mid && typeof text === 'string', 'Invalid inbound message');
    if (s.all('messages', 'WHERE provider_message_id=?', mid).length)
        return;
    const old = s.all('customers', 'WHERE whatsapp_user_id=?', phone)[0];
    const c = s.put('customers', { ...(old || { display_name: name || phone, phone_identifier: '+' + phone, whatsapp_user_id: phone, first_interaction: stamp, consent_status: 'Unknown', marketing_opt_in: false }), last_interaction: stamp, archived: false });
    const v = conversation(s, c);
    s.put('messages', { customer_id: c.id, conversation_id: v.id, message_type: type, direction: 'in', message_content: text, timestamp: stamp, provider_message_id: mid, provider_status: 'received' });
    const out = optout(text);
    s.put('conversations', { id: v.id, lastInbound: [v.lastInbound || '', stamp].sort().pop(), conversation_status: v.human_active ? 'Escalated' : 'Open', unread: (v.unread || 0) + 1, message_count: v.message_count + 1, suggestion: '' });
    if (out) {
        consent(s, c, false, 'WhatsApp', text);
        s.sql.prepare('DELETE FROM meta WHERE k=?').run('pending:' + v.id);
    }
    stop(s, c.id, 'Customer replied');
    s.put('analytics', { customer_id: c.id, event_type: 'received', timestamp: stamp, conversation_id: v.id });
    if (!out && !v.human_active && s.meta('ai')?.enabled)
        s.meta('pending:' + v.id, mid);
    return c;
}
export function eligible(s: Store, c: any) { return !!(c && !c.archived && c.marketing_opt_in && c.consent_status === 'Opted in' && !s.get('suppression', c.id)); }
export function deliver(s: Store, customer: string, body: string, template: string, marketing: boolean, token: string, campaign?: string, cap = 3, reserve = false) {
    const c = s.get('customers', customer);
    check(c && !c.archived, 'Inactive customer');
    const v = conversation(s, c), t = template ? s.get('templates', template) : null;
    if (template)
        check(t && ['APPROVED', ...(s.meta('demo') ? ['DEMO'] : [])].includes(t.status), 'Provider-approved template required');
    if (marketing || t?.category === 'Marketing') {
        marketing = true;
        check(eligible(s, c), 'No marketing consent or customer suppressed');
        check(t?.category === 'Marketing', 'Approved marketing template required');
    }
    if (!t)
        check(v.lastInbound && Date.now() - Date.parse(v.lastInbound) < day, 'Outside the 24-hour reply window. Choose an approved template.');
    const content = t ? t.body.replaceAll('{{1}}', c.display_name).replaceAll('{{2}}', body || '') : body;
    check(content?.trim() && !content.includes('{{') && content.length <= 4096, 'Check message and variables');
    const id = hash(customer + ':' + token);
    if (s.get('messages', id))
        return s.get('messages', id);
    const recent = s.all('messages', "WHERE direction='out' AND timestamp>?", new Date(Date.now() - 7 * day).toISOString());
    check(recent.filter(m => Date.now() - Date.parse(m.timestamp) < 60000).length < 60, 'Rate limit reached');
    const mine = recent.filter(m => m.customer_id === customer);
    check(!mine.some(m => m.message_content === content && Date.now() - Date.parse(m.timestamp) < 60000), 'Duplicate message');
    if (marketing)
        check(mine.filter(m => m.marketing).length < Math.min(3, cap), 'Weekly marketing limit reached');
    // Fail closed. Only the separately gated worker can reserve for the shared gateway.
    const m = s.put('messages', { id, customer_id: customer, conversation_id: v.id, message_type: t ? 'template' : 'text', message_content: content, direction: 'out', timestamp: now(), provider_status: reserve ? 'RESERVED' : 'DRY_RUN_NOT_SENT', marketing, campaign_id: campaign || null });
    s.put('conversations', { id: v.id, message_count: v.message_count + 1 });
    s.put('analytics', { customer_id: customer, campaign_id: campaign || null, event_type: m.provider_status, timestamp: now() });
    return m;
}
export function tick(s: Store) {
    for (const f of s.all('follow_ups', "WHERE status='Scheduled' AND scheduled_at<=?", now())) {
        const attempts = f.attempts + 1;
        try {
            deliver(s, f.customer_id, f.message, f.template_name, f.is_marketing, f.id + ':' + attempts);
            s.put('follow_ups', { id: f.id, attempts, status: attempts >= f.max_attempts ? 'Completed' : 'Scheduled', scheduled_at: new Date(Date.now() + day * f.delay).toISOString() });
        }
        catch (e: any) {
            s.put('follow_ups', { id: f.id, attempts, status: 'Failed', stop_reason: e.status ? e.message : 'Processing failed' });
        }
    }
    for (const p of s.all('campaigns', "WHERE send_mode='DRY_RUN' AND status IN ('Running','Scheduled') AND approval_status='Approved' AND scheduled_at<=?", now())) {
        let pending = false, failed = 0;
        const ids = JSON.parse(p.audience);
        for (const id of ids) {
            if (s.meta('result:' + p.id + id))
                continue;
            try {
                deliver(s, id, p.message, p.template_name, true, p.id, p.id, p.max_per_customer_per_week);
                s.meta('result:' + p.id + id, 'simulated');
            }
            catch (e: any) {
                if (e.message === 'Rate limit reached') {
                    pending = true;
                    break;
                }
                failed++;
                s.meta('result:' + p.id + id, e.status ? e.message : 'Failed');
            }
        }
        s.put('campaigns', { id: p.id, status: pending ? 'Running' : 'Completed', blocked: (p.blocked || 0) + failed });
    }
}
export function seed(s: Store) {
    s.meta('demo', true);
    const ago = (days: number) => new Date(Date.now() - days * day).toISOString();
    const stampOf = (i: number) => ago(((i * 37 % 131) / 131) ** 1.5 * 53 + .02);
    const names = ['Olivia Bennett', 'Arjun Mehta', 'Sophia Chen', 'Noah Williams', 'Isabella Costa', 'Liam Patel', 'Ava Brooks', 'Ethan Reed', 'Amelia Davis', 'Lucas Silva', 'Maya Singh', 'Alex Morgan', 'Zara Ahmed', 'Theo Martin', 'Emily Park', 'Daniel Cruz'];
    const replies = ['Hey! Can I get a demo this week?', 'Could you share the pricing details?', 'Thank you for the quick response!', 'Is the annual plan still available?', 'I’d love to know more about the Pro plan.', 'Can we move the call to Friday?'];
    s.put('templates', { template_name: 'product_update', body: 'Hi {{1}}, discover our latest collection. {{2}}', category: 'Marketing', language: 'en_US', status: 'DEMO', requires_provider_approval: true });
    s.put('templates', { template_name: 'booking_notice', body: 'Hi {{1}}, your appointment details: {{2}}', category: 'Utility', language: 'en_US', status: 'DEMO', requires_provider_approval: true });
    const campaigns = ['Winter Collection', 'Welcome Series', 'Weekend Specials', 'Customer Check-in'].map((campaign_name, i) => s.put('campaigns', { campaign_name, objective: 'Product Promotion', segment: 'All', template_name: 'product_update', status: ['Running', 'Running', 'Scheduled', 'Completed'][i], approval_status: 'Demo history', scheduled_at: ago(i === 2 ? -2 : 15), created_at: ago(25), send_mode: 'DEMO', fixture: true }));
    const list = [];
    for (let i = 0; i < 248; i++) {
        const phone = '1555010' + String(i).padStart(4, '0'), name = i < 16 ? names[i] : names[i % 16].split(' ')[0] + ' ' + ['Gray', 'Scott', 'King', 'Miller', 'Young', 'Shah', 'Kelly', 'Jones', 'Roy', 'Diaz', 'Stone', 'Bell', 'Kim', 'Santos', 'Wang'][Math.floor(i / 16) - 1];
        const c = s.put('customers', { display_name: name, whatsapp_user_id: phone, phone_identifier: '+' + phone, language: 'English', customer_type: i % 3 ? 'Returning' : 'New', marketing_opt_in: false, consent_status: 'Unknown', created_at: stampOf(i) });
        if (i % 5 !== 4) {
            consent(s, c, true, 'Demo form', 'Example consent');
            c.marketing_opt_in = 1;
        }
        if (i < 96) {
            const flags = Object.fromEntries(Object.keys(M.lead_scoring.points).map((k, j) => [k, j < ([1, 2, 3, 3, 4, 5, 6, 7, 1, 2, 3, 2][i % 12])]));
            lead(s, c, { ...flags, source: 'WhatsApp', lead_status: stages[i % 7], interest: 'Pro plan', created_at: stampOf(i) });
        }
        if (i < 72) {
            const v = conversation(s, c);
            v.started_at = stampOf(i + 41);
            list.push({ c, v });
            if (i < 7)
                s.put('follow_ups', { customer_id: c.id, conversation_id: v.id, reason: 'Pricing Follow-up', message: 'Would you like a quote?', scheduled_at: ago(-i - 1), status: 'Scheduled', attempts: 0, max_attempts: 1, delay: 1, is_marketing: true, template_name: 'product_update' });
        }
    }
    for (let d = 0; d < 60; d++) {
        const count = [139, 65, 109, 74, 95, 51, 68, 42, 75, 54, 39, 45, 34, 58, 33, 32, 51, 48, 43, 38, 29, 42, 31, 29, 36, 22, 33, 25, 19, 27][d % 30] - (d >= 30 ? 9 : 0);
        for (let j = 0; j < count; j++) {
            const { c, v } = list[(d * 13 + j) % 72], out = j % 10 < 6 && !(d === 0 && j < 16), p = out && j % 3 === 0 && c.marketing_opt_in ? campaigns[j % 4] : null;
            const stamp = ago(d + (d === 0 ? j * 0.002 + .001 : j / count * .8));
            s.put('messages', { direction: out ? 'out' : 'in', message_type: 'text', customer_id: c.id, conversation_id: v.id, timestamp: stamp, message_content: out ? 'Thanks for reaching out! How can I help?' : replies[j % 6], provider_status: out ? j % 4 ? 'read' : 'delivered' : 'received', campaign_id: p && p !== campaigns[2] ? p.id : null });
            if (!out && !v.lastInbound)
                v.lastInbound = stamp;
            v.message_count++;
        }
    }
    list.forEach(({ v }, i) => s.put('conversations', { ...v, conversation_status: i < 48 ? 'Open' : 'Resolved', unread: i < 5 ? i % 3 + 1 : 0 }));
    s.put('knowledge_base', { title: 'Pro plan', content: 'The Pro plan includes unlimited team seats and priority support.', keywords: 'price,pricing,pro', verified_price: 49, currency: 'USD', status: 'Published', category: 'Product' });
    s.put('support_tickets', { customer_id: list[4].c.id, issue: 'Unable to access subscription', status: 'Open', severity: 'High', category: 'Technical Issue' });
    s.meta('demoHistory', M.workflows.built.slice(1).map((w: any, i: number) => ({ workflowId: w.id, status: 'DEMO · simulated', startedAt: ago(.01 + i) })));
}
