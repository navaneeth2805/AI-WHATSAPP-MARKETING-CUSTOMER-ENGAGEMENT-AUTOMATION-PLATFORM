import React, { useState } from 'react';
export const stages = ['New', 'Contacted', 'Qualified', 'Interested', 'Proposal', 'Converted', 'Lost'];
export const roles = ['Organization Admin', 'Marketing Manager', 'Sales Agent', 'Customer Support Agent', 'Viewer'];
export const singular: any = { customers: 'customer', leads: 'lead', appointments: 'appointment', campaigns: 'campaign', templates: 'template', follow_ups: 'follow-up', support_tickets: 'ticket', knowledge_base: 'article', consent_log: 'consent', conversations: 'conversation' };
const human = k => k.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase()).replace('Customer Id', 'Customer').replace('Template Name', 'Template name').replace('Delay', 'Delay in days').replace('Threshold', 'Confidence threshold').replace('Limit', 'Max reply length');
const local = v => { const dt = new Date(v); return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export function Editor({ m, d, save, close, busy }) {
    const { t, r = {}, action = 'save' } = m;
    const [v, set] = useState<any>({ delay: 1, max_attempts: 1, max_per_customer_per_week: 1, currency: 'INR', language: t === 'templates' ? 'en_US' : 'English', ...r, ...m.values });
    const templates = d.templates.filter(k => ['DEMO', 'APPROVED'].includes(k.status) && (t !== 'campaigns' || k.category === 'Marketing')).map(k => k.id);
    const F: any = {
        customers: 'display_name! phone_identifier! company language customer_type interests assigned_agent crm_id notes',
        leads: 'customer_id! lead_status source interest need budget timeline assigned_agent ' + Object.keys(d.points).join(' '),
        conversations: 'assigned_agent notes',
        campaigns: 'campaign_name! objective segment template_name message scheduled_at max_per_customer_per_week',
        templates: 'template_name! category language! header body! footer cta landing_page',
        follow_ups: 'customer_id! reason is_marketing template_name message! scheduled_at! max_attempts! delay!',
        support_tickets: 'customer_id! issue! category severity status assigned_agent notes',
        appointments: 'customer_id! appointment_type! start_time! end_time! assigned_agent proposed_slots_json customer_confirmed',
        knowledge_base: 'title! category content! keywords product_id verified_price currency product_url status',
        consent_log: 'customer_id! status consent_source! evidence!',
        ai: 'enabled model tone language threshold limit escalate instructions',
        profile: 'name! org!', role: 'role', invite: 'name! email! role', configure: m.fields?.join(' '), simulate: 'message!', escalate: 'issue! assigned_agent'
    };
    const options: any = {
        customer_id: [['', 'Choose a customer'], ...d.customers.map(c => [c.id, c.display_name + ' · ' + c.phone_identifier])], lead_status: stages, customer_type: ['New', 'Returning', 'Active', 'Inactive', 'Potential'],
        segment: ['All', 'High-value', 'New', 'Returning', 'Active', 'Inactive', 'Potential', ...stages.slice(1)],
        objective: ['Product Promotion', 'Lead Generation', 'Customer Retention', 'Product Launch', 'Special Offers', 'Customer Re-engagement', 'Event Promotion', 'Feedback Collection'],
        role: roles, reason: ['New Lead Follow-up', 'Abandoned Inquiry', 'Product Interest', 'Pricing Follow-up', 'Appointment Reminder', 'Customer Retention', 'Re-engagement', 'Support Follow-up'],
        severity: ['Low', 'Medium', 'High', 'Critical'], category: t === 'templates' ? ['Marketing', 'Utility', 'Authentication'] : t === 'support_tickets' ? ['Technical Issue', 'Payment Issue', 'Product Issue', 'Order Issue', 'Refund Request', 'General Inquiry', 'Complaint'] : null,
        status: t === 'support_tickets' ? ['Open', 'In Progress', 'Waiting for Customer', 'Escalated', 'Resolved', 'Closed'] : t === 'knowledge_base' ? ['Draft', 'Published'] : ['Opted out', 'Opted in'],
        template_name: t === 'templates' ? null : [['', t === 'campaigns' ? 'Choose approved template' : 'No template'], ...templates], tone: ['Friendly', 'Professional', 'Concise'], escalate: [['', 'Standard escalation rules'], 'Product Support', 'General Support', 'Purchase Intent', 'Other']
    };
    const fields = F[t].split(' ').filter(Boolean);
    const bool = ['is_marketing', 'customer_confirmed', 'enabled', ...Object.keys(d.points)];
    const vals = { ...v };
    fields.forEach(f => { const k = f.replace('!', ''); if (vals[k] == null)
        vals[k] = bool.includes(k) ? false : options[k] ? (Array.isArray(options[k][0]) ? options[k][0][0] : options[k][0]) : ''; });
    const template = d.templates.find(k => k.id === vals.template_name);
    const count = d.customers.filter(c => c.marketing_opt_in && !d.suppression.some(r => r.customer_id === c.id) && (vals.segment === 'All' || [c.customer_type, c.lead_status].includes(vals.segment) || vals.segment === 'High-value' && d.leads.some(l => l.customer_id === c.id && l.lead_score >= 60))).length;
    return <form onSubmit={e => { e.preventDefault(); const obj = {}; for (const f of fields) {
        const k = f.replace('!', '');
        obj[k] = ['scheduled_at', 'start_time', 'end_time'].includes(k) && vals[k] ? new Date(vals[k]).toISOString() : vals[k];
    } save(obj); }}>
 <h2>{m.title || ((r.id ? 'Edit ' : 'New ') + (singular[t] || human(t)))}</h2>
 {m.note && <p>{m.note}</p>}
 <div className="fields">{fields.map(f => {
            const k = f.replace('!', ''), type = t === 'configure' ? 'password' : k === 'email' ? 'email' : ['start_time', 'end_time', 'scheduled_at'].includes(k) ? 'datetime-local' : ['max_attempts', 'verified_price', 'delay', 'max_per_customer_per_week', 'threshold', 'limit'].includes(k) ? 'number' : ['landing_page', 'product_url'].includes(k) ? 'url' : 'text';
            const big = ['notes', 'body', 'content', 'message', 'issue', 'evidence', 'instructions'].includes(k);
            const props = { name: k, required: f.endsWith('!'), value: type === 'datetime-local' && vals[k] ? local(vals[k]) : vals[k], onChange: e => set({ ...v, [k]: e.target.value }), disabled: !!r.id && ['customer_id', 'phone_identifier'].includes(k) || !!r.id && t === 'templates' && k === 'template_name' };
            if (bool.includes(k))
                return <label key={k} className="check"><input type="checkbox" checked={!!v[k]} onChange={e => set({ ...v, [k]: e.target.checked })}/>{human(k)} {d.points[k] ? '+' + d.points[k] : ''}</label>;
            return <label className={big || fields.length < 3 ? 'wide' : ''} key={k}>{human(k)}{props.required ? ' *' : ''}{options[k] ? <select {...props}>{options[k].map(o => <option key={String(o)} value={Array.isArray(o) ? o[0] : o}>{Array.isArray(o) ? o[1] : o}</option>)}</select> : big ? <textarea {...props} rows={3} placeholder={k === 'message' && template ? 'Value for {{2}}' : k === 'body' ? 'Use {{1}} for customer name' : ''}/> : <input {...props} type={type} step={type === 'number' ? 'any' : undefined} autoComplete="off" placeholder={k === 'phone_identifier' ? '+91…' : t === 'configure' ? 'Leave blank to keep existing' : ''}/>}</label>;
        })}</div>
 {t === 'campaigns' && <p>Eligible audience · {count} with consent before frequency checks. Drafts require approval and a separate launch. {d.liveReady ? 'Live sending requires separate confirmation.' : 'All deliveries are simulated.'}</p>}
 {(template && t !== 'templates' || t === 'templates') && <blockquote>{(t === 'templates' ? v.body : template.body)?.replaceAll('{{1}}', 'Alex').replaceAll('{{2}}', v.message || '')} {v.footer} {v.cta}</blockquote>}
 {t === 'leads' && <p>Lead score · {Object.keys(d.points).reduce((n, k) => n + (v[k] ? d.points[k] : 0), 0)} / 100</p>}
 <footer><button type="button" onClick={close}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : t === 'campaigns' ? 'Save draft' : t === 'simulate' ? 'Receive message' : 'Save'}</button></footer></form>;
}
export function csv(rows) {
    const keys = [...new Set(rows.flatMap(Object.keys))];
    const enc = x => { let s = String(x ?? ''); return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'; };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([[keys, ...rows.map(r => keys.map(k => r[k]))].map(a => a.map(enc).join(',')).join('\r\n')], { type: 'text/csv' }));
    link.download = 'Relay-export.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
export function parse(text) {
    const rows = [], line = [];
    let val = '', quote = false;
    for (let i = 0; i <= text.length; i++) {
        const c = text[i] ?? '\n';
        if (c === '"') {
            if (quote && text[i + 1] === '"') {
                val += '"';
                i++;
            }
            else
                quote = !quote;
        }
        else if (!quote && (c === ',' || c === '\n')) {
            line.push(val.trim());
            val = '';
            if (c === '\n') {
                if (line.some(Boolean))
                    rows.push(line.slice());
                line.length = 0;
            }
        }
        else
            val += c;
    }
    if (quote || !rows.length)
        throw Error('Malformed CSV');
    const keys = rows.shift();
    return rows.map(a => Object.fromEntries(keys.map((k, i) => [k, (a[i] || '').replace(/^'\+/, '+')])));
}
