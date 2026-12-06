import {CampaignStudio,ContactProfile,QuickFind} from './studio'
import React, { useState as state, useEffect as effect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { LayoutDashboard, MessageCircleMore, Sparkles, Users, Kanban, Megaphone, Files, Clock3, Workflow, CalendarDays, Headphones, ChartNoAxesCombined, FileChartColumn, BookOpen, Blocks, Settings, ShieldCheck, Radio, PanelLeft, Bell, Search, Plus, ChevronDown, ArrowUpRight, ArrowDownRight, Send, UsersRound, MessagesSquare, ContactRound, Ellipsis, ArrowRight, Activity, Zap, FlaskConical, X, Menu, Download, Upload, ChevronRight, LogOut, Check, Info, Play, Filter, MonitorDot, Building2, RefreshCw, Target, ArrowLeft, MessageSquareText, Phone, UserRoundCheck, CalendarClock, ArrowUp, ArrowDown, Mail, Command, TrendingUp, ChartPie, Layers3, ChevronsUpDown, Globe, MousePointerClick, LoaderCircle } from 'lucide-react';
const nav: any = {
    overview: ['Overview', LayoutDashboard], conversations: ['WhatsApp Inbox', MessageCircleMore], ai: ['AI Assistant', Sparkles], customers: ['Customers', Users], leads: ['Leads & CRM', Kanban],
    campaigns: ['Campaigns', Megaphone], templates: ['Message Templates', Files], follow_ups: ['Follow-ups', Clock3], workflows: ['Workflows', Workflow], appointments: ['Appointments', CalendarDays], support_tickets: ['Support Tickets', Headphones],
    analytics: ['Analytics', ChartNoAxesCombined], reports: ['Reports', FileChartColumn], knowledge_base: ['Knowledge Base', BookOpen], consent_log: ['Compliance', ShieldCheck], error_log: ['Monitoring', Activity], providers: ['Integrations', Blocks], settings: ['Settings', Settings]
};
const sections = ['Workspace', 'Engagement', 'Insights & tools', 'System'], groups = [0, 5, 11, 16];
const colors = ['#9877ff', '#40d6e6', '#548eff', '#f7ae62', '#49dbad', '#ef80bd'];
const stages = ['New', 'Contacted', 'Qualified', 'Interested', 'Proposal', 'Converted', 'Lost'];
const label = (k: string) => k.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase()).replace('Customer Id', 'Customer').replace('Verified Price', 'Verified price').replace('Cta', 'CTA');
const fmt = (n: number) => n.toLocaleString('en-US'), date = (v: any) => v ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';
const ago = (v: any) => { let m = Math.floor((Date.now() - Date.parse(v)) / 60000); return m < 1 ? 'Just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : date(v); };
const initials = (s = '') => s.split(' ').slice(0, 2).map(a => a[0]).join('').toUpperCase();
function Avatar({ name }) { return <i className="avatar" style={{ '--c': colors[Array.from(name || 'a').reduce((n, c: any) => n + c.charCodeAt(0), 0) % 6] }}>{initials(name)}</i>; }
function Logo() { return <div className="logo"><svg width="34" height="34" viewBox="0 0 36 36"><defs><linearGradient id="a" x2="1" y2="1"><stop stopColor="#c8abff"/><stop offset="1" stopColor="#7545ff"/></linearGradient></defs><path fill="url(#a)" d="M3 28 14 7q2-4 6-4h10L17 27q-2 4-6 4H2z"/><path fill="#7ae8ff" d="m18 31 7-13 8 13z"/><path fill="#6143ca" d="m14 26 5-10 6 2-7 13z"/></svg>Relay</div>; }
function Badge({ children: c }) { return <small className={'pill ' + (/Running|Approved|APPROVED|Published|Opted in|Resolved|Confirmed|Connected|Open|Completed|Converted|Active$/.test(c) ? 'green' : /Failed|error|Escalated|Opted out|Critical|HOT|Cancelled/.test(c) ? 'red' : /Scheduled|Pending|HIGH|Paused|Proposed/.test(c) ? 'amber' : '')}>{c || 'Unknown'}</small>; }
async function api(path: string, data?: any) {
    const r = await fetch('/api/' + path, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {});
    const b = await r.json();
    if (!r.ok)
        throw Error(b.error);
    return b;
}
function Auth({ load }) {
    const [kind, set] = state(location.hash.includes('=') ? 'link' : 'login'), [msg, info] = state(''), [busy, wait] = state(false);
    async function submit(k, body = {}) {
        wait(true);
        info('');
        try {
            await api('auth/' + k, body);
            if (k === 'forgot' || k === 'link') {
                info(k === 'forgot' ? 'If registered, check your email.' : 'Account updated. Sign in to continue.');
                location.hash = '';
                set('login');
            }
            else {
                localStorage.setItem('relay-visited', 'yes');
                await load();
            }
        }
        catch (e) {
            info(e.message);
        }
        finally {
            wait(false);
        }
    }
    effect(() => { if (!localStorage.getItem('relay-visited') && kind === 'login')
        submit('demo'); }, []);
    const title = { login: 'Welcome back', signup: 'Create your workspace', forgot: 'Reset password', link: 'Complete verification' }[kind];
    return <div className="auth"><form className="panel" onSubmit={e => { e.preventDefault(); submit(kind, { ...Object.fromEntries(new FormData(e.currentTarget)), token: location.hash.split('=')[1] }); }}><Logo /><h1>{title}</h1>{kind === 'signup' && <><input required name="name" placeholder="Full name"/><input required name="org" placeholder="Organization"/></>}{kind !== 'link' && <input required type="email" name="email" placeholder="Email address"/>}{kind !== 'forgot' && !location.hash.startsWith('#verify=') && <input required minLength={10} name="password" type="password" placeholder="Password · 10+ characters"/>}<button className="primary" disabled={busy}>{busy ? 'Opening Relay…' : kind === 'login' ? 'Sign in' : title}</button>
 {msg && <p>{msg}</p>}<div className="row">{['login', 'signup', 'forgot'].filter(k => k !== kind).map(k => <button type="button" className="link" key={k} onClick={() => { set(k); info(''); }}>{{ login: 'Sign in', signup: 'Create account', forgot: 'Forgot password?' }[k]}</button>)}</div><button type="button" disabled={busy} onClick={() => submit('demo')}>Explore demo</button></form></div>;
}
const day = 86400000;
function series(rows, field, start, end, n) { const a = Array(n).fill(0); for (const r of rows) {
    let i = Math.floor((Date.parse(r[field]) - start) / (end - start) * n);
    if (i >= 0 && i < n)
        a[i]++;
} return a; }
function line(arr, w, h, top) {
    let pts = arr.map((v, i) => [i * w / (arr.length - 1), h - v / top * h]);
    return pts.map(([x, y], i) => { if (!i)
        return 'M0 ' + y; let [a, b] = pts[i - 1], d = (x - a) * .42; return 'C' + [a + d, b, x - d, y, x, y].join(' '); }).join(' ');
}
function Plot({ sets, labels = [], mini = false, id }) {
    const [hover, point] = state(-1), w = mini ? 100 : 620, h = mini ? 36 : 180;
    let max = Math.max(1, ...sets.flatMap(s => s.data)), unit = Math.pow(10, Math.floor(Math.log10(max / 4))), top = mini ? max : Math.max(4, Math.ceil(max / 4 / unit) * unit * 4);
    return <div className={mini ? 'mini' : 'plot'}>{!mini && <div className="axis">{[4, 3, 2, 1, 0].map(v => <span key={v}>{top * v / 4}</span>)}</div>}
 <svg viewBox={'0 0 ' + w + ' ' + h} preserveAspectRatio="none" role={mini?'presentation':'img'} aria-label={mini?undefined:'Message volume by period. Use arrow keys for values.'} tabIndex={mini?undefined:0} onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();point(Math.min(labels.length-1,Math.max(0,hover+(e.key==='ArrowRight'?1:-1))))}}} onPointerMove={e=>{if(mini)return;const b=e.currentTarget.getBoundingClientRect();point(Math.min(labels.length-1,Math.max(0,Math.round((e.clientX-b.left)/b.width*(labels.length-1)))))}} onPointerLeave={()=>point(-1)} onBlur={()=>point(-1)}>
 {!mini && [0, 1, 2, 3, 4].map(i => <path key={i} d={'M0 ' + (i * h / 4) + 'h' + w} stroke="#34374a" strokeDasharray="4 5"/>)}
 {sets.map(({ data, color }, i) => { let d = line(data, w, h, top); return <g key={i}><defs><linearGradient id={id + i} x1="0" y1="0" x2="0" y2="1"><stop stopColor={color} stopOpacity=".32"/><stop offset="1" stopColor={color} stopOpacity=".01"/></linearGradient></defs><path fill={'url(#' + id + i + ')'} d={d + 'L' + w + ' ' + h + 'H0Z'}/><path className="graphLine" pathLength="1" fill="none" stroke={color} strokeWidth={mini ? 1.8 : 2.7} vectorEffect="non-scaling-stroke" d={d}/>{!mini && hover<0 && <circle cx={w} cy={h-data.at(-1)/top*h} r="4.6" stroke="#141523" strokeWidth="2" fill={color}/>}{hover >= 0 && !mini && <circle cx={hover * w / (labels.length - 1)} cy={h - data[hover] / top * h} r="5" stroke="#131321" strokeWidth="2" fill={color}/>}</g>; })}</svg>
 {!mini && <><div className="labels">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>{hover >= 0 && <div aria-live="polite" className="tip" style={{ left: Math.min(74, hover * 100 / (labels.length - 1)) + '%' }}>{labels[hover]}{sets.map(s => <div key={s.name} style={{ color: s.color }}>{s.name} · {s.data[hover]}</div>)}</div>}</>}</div>;
}
function Home({ d, go, range, open }) {
    const [hidden,hide] = state('')
    const [slice,highlight] = state('')
    const [unreadOnly,toggleUnread] = state(false)
    const { start, end, n } = range, rows = d.messages, within = (r, f) => Date.parse(r[f]) >= start && Date.parse(r[f]) < end;
    const out = rows.filter(m => m.direction === 'out' && ['sent', 'read', 'delivered'].includes(m.provider_status)), inc = rows.filter(m => m.direction === 'in');
    const cards = [['Total customers', UsersRound, d.customers, 'created_at', 'customers'], ['Total leads', ContactRound, d.leads, 'created_at', 'leads'], ['Active conversations', MessagesSquare, d.conversations.filter(v => v.conversation_status !== 'Resolved'), 'started_at', 'conversations'], ['Messages sent', Send, out, 'timestamp', 'analytics']];
    const sets = [out, inc].map((r, i) => ({ data: series(r, 'timestamp', start, end, n), color: colors[i], name: i ? 'Received' : 'Sent' }));
    const labels = sets[0].data.map((_, i) => new Date(start + (i + .01) * (end - start) / n).toLocaleString('en-US', end - start <= day ? { hour: 'numeric' } : { month: 'short', day: 'numeric' }));
    const categories = ['HOT', 'HIGH', 'MEDIUM', 'LOW'].map((l, i) => ({ name: l[0] + l.slice(1).toLowerCase(), n: d.leads.filter(r => r.lead_category === l).length, color: colors[[0, 2, 1, 3][i]] }));
    const hoverSlice = categories.find(c=>c.name===slice)
    let offset = 0;
    return <><div className="kpis">{cards.map(([title, I, list, field, to], i) => {
            const current = list.filter(r => within(r, field)).length, previous = list.filter(r => Date.parse(r[field]) >= start - (end - start) && Date.parse(r[field]) < start).length;
            const change = previous ? Math.round((current - previous) / previous * 1000) / 10 : null;
            const spark = series(list, field, start, end, 10);
            return <button key={title} className="panel kpi" onClick={() => go(to, i===2?'Active':'')} style={{ '--c': colors[i] }} title={'Created during period: ' + current + ' · Previous period: ' + previous}><div className="flex"><i className="tile"><I size={18}/></i>{title}</div><strong>{fmt(i === 3 ? current : list.length)}</strong><div className="flex trend"><b className={change < 0 ? 'down' : ''}>{change < 0 ? <ArrowDownRight /> : <ArrowUpRight />}{change === null ? (current ? 'New' : '—') : Math.abs(change) + '%'}</b><span>{i === 3 ? 'vs prior period' : 'new vs prior period'}</span></div><Plot sets={[{ data: spark, color: colors[i] }]} mini id={'spark' + i}/></button>;
        })}</div>
 <div className="split"><section className="panel chart"><div className="row"><h2>Messaging activity</h2><div className="flex legend">{sets.map(s => <button key={s.name} aria-pressed={hidden!==s.name} onClick={()=>hide(hidden===s.name?'':s.name)}><em style={{background:s.color}}/>{s.name}<b>{fmt(s.data.reduce((a,b)=>a+b,0))}</b></button>)}</div></div>
 <Plot sets={sets.filter(s=>s.name!==hidden)} labels={labels} id="main"/>
 </section>
 <section className="panel donut"><div className="row"><h2>Lead distribution</h2><button className="icon" aria-label="Open lead pipeline" onClick={() => go('leads')}><ArrowUpRight /></button></div><div className="ringbody"><div className="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#28283a" strokeWidth="13"/>{categories.map(c => { const v = c.n / Math.max(1, d.leads.length) * 100, a = offset; offset += v; return <circle key={c.name} opacity={!slice||slice===c.name?1:.3} onMouseEnter={()=>highlight(c.name)} onMouseLeave={()=>highlight('')} onClick={()=>go('leads',c.name.toUpperCase())} cx="60" cy="60" r="50" fill="none" stroke={c.color} strokeWidth="13" pathLength="100" strokeDasharray={Math.max(0, v - 1.25) + ' 100'} strokeDashoffset={-a} transform="rotate(-90 60 60)"/>; })}</svg><div><strong>{hoverSlice?percent(hoverSlice.n,d.leads.length):d.leads.length}</strong><sub>{hoverSlice?hoverSlice.name+' leads':'Total leads'}</sub></div></div>
 <div className="key">{categories.map(c => <button key={c.name} onMouseEnter={()=>highlight(c.name)} onMouseLeave={()=>highlight('')} onFocus={()=>highlight(c.name)} onBlur={()=>highlight('')} onClick={() => go('leads', c.name.toUpperCase())}><em style={{ background: c.color }}/>{c.name}<b>{c.n}</b></button>)}</div></div></section></div>
 <div className="split lower">{['conversations', 'campaigns'].map((t, i) => <section className="panel" key={t}><div className="row"><h2>{i ? 'Campaigns' : 'Recent conversations'}</h2><div className="flex">{!i&&<button className="unreadButton" aria-pressed={unreadOnly} onClick={()=>toggleUnread(!unreadOnly)}>Unread</button>}<button className="link" onClick={() => go(t, !i&&unreadOnly?'Unread':'')}>View all <ArrowRight /></button></div></div>{!d[t].length && <p>No {t} yet.</p>}{!i&&unreadOnly&&d[t].length>0&&!d[t].some(x=>x.unread)&&<p>All conversations have been read.</p>}
 {d[t].filter(r=>i||!unreadOnly||r.unread).slice(0, 4).map((r, j) => i ? <button className="list" key={r.id} onClick={() => open(t, r)}><i className="tile" style={{ '--c': colors[j] }}><Megaphone /></i><span>{r.campaign_name}<sub>{d.messages.filter(m => m.campaign_id === r.id).length} messages</sub></span><Badge>{r.status}</Badge></button> : <ChatRow key={r.id} d={d} v={r} click={() => open(t, r)}/>)}</section>)}</div>
 <div className="stats">{[['Received', inc.filter(r => within(r, 'timestamp')).length], ['Running campaigns', d.campaigns.filter(c => c.status === 'Running').length], ['Lead conversion', percent(d.leads.filter(l => l.lead_status === 'Converted').length, d.leads.length)], ['Pending follow-ups', d.follow_ups.filter(f => f.status === 'Scheduled').length], ['Dry runs', rows.filter(r => r.provider_status === 'DRY_RUN_NOT_SENT').length]].map(([k, v]) => <div className="panel" key={k}>{k}<h2>{v}</h2></div>)}</div>
 <div className="row panel"><span>System health</span>{d.providers.slice(0, 3).map(p => <button key={p.name} onClick={() => go('providers')}>{p.name} · {p.checked ? 'Verified' : 'Unverified'}</button>)}</div></>;
}
function ChatRow({ v, d, click }) { const name = d.by[v.customer_id]?.display_name || 'Archived', m = v.last; return <button className="list" onClick={click}><Avatar name={name}/><span>{name}<sub>{m?.message_content || 'No messages yet'}</sub></span><aside>{m && ago(m.timestamp)}{!!v.unread && <b>{v.unread}</b>}</aside></button>; }
function percent(a, b) { return b ? Math.round(a / b * 1000) / 10 + '%' : '—'; }
import { Editor, singular, parse, csv } from './forms';
const columns: any = { customers: ['display_name', 'phone_identifier', 'company', 'lead_status', 'consent_status', 'assigned_agent'], campaigns: ['campaign_name', 'segment', 'scheduled_at', 'status', 'approval_status'], templates: ['template_name', 'category', 'language', 'status'], follow_ups: ['customer', 'reason', 'scheduled_at', 'attempts', 'status'], appointments: ['customer', 'appointment_type', 'start_time', 'assigned_agent', 'status'], support_tickets: ['customer', 'issue', 'severity', 'assigned_agent', 'status'], knowledge_base: ['title', 'category', 'verified_price', 'currency', 'status'], consent_log: ['customer', 'consent_source', 'purpose', 'timestamp', 'status'], error_log: ['workflow_name', 'error_message', 'timestamp', 'retry_status'], leads: ['customer', 'lead_status', 'lead_score', 'lead_category', 'source'] };
function show(k, v, d) {
    if (k === 'customer')
        return d.by[v.customer_id]?.display_name || 'Archived';
    if (k.endsWith('_at') || k === 'timestamp' || k.endsWith('_time'))
        return date(v[k]);
    if (['marketing_opt_in', 'customer_confirmed', 'is_marketing', 'human_active', 'notified', 'sales_notified'].includes(k))
        return v[k] ? 'Yes' : 'No';
    return String(v[k] ?? '—');
}
function Table({ rows, t, d, open, cols = columns[t], limit = 25 }) {
    const [max, more] = state(limit)
    const [sort, order] = state({field:'',direction:1})
    const val=(r,k)=> k==='customer'?show(k,r,d):r[k]??''
    const sorted=sort.field ? [...rows].sort((a,b)=>sort.direction*String(val(a,sort.field)).localeCompare(String(val(b,sort.field)),undefined,{numeric:true,sensitivity:'base'})) : rows
    return <section className="panel table"><table><thead><tr>{cols.map(k => <th key={k} aria-sort={sort.field!==k?'none':sort.direction===1?'ascending':'descending'}><button className="sort" onClick={()=>order({field:k,direction:sort.field===k?-sort.direction:1})}>{label(k)}{sort.field===k?(sort.direction===1?<ArrowUp/>:<ArrowDown/>):<ChevronsUpDown/>}</button></th>)}<th /></tr></thead><tbody>
 {sorted.slice(0, max).map((r, i) => <tr tabIndex={0} onKeyDown={e=>{if(e.key==='Enter')open(t,r)}} key={r.id || i} onClick={() => open(t, r)}>{cols.map((k, j) => <td key={k}>{k.includes('status') || k === 'severity' ? <Badge>{r[k]}</Badge> : <span className="flex">{j === 0 && ['customer', 'display_name'].includes(k) && <Avatar name={show(k, r, d)}/>}{show(k, r, d)}</span>}</td>)}<td><ChevronRight size={15}/></td></tr>)}</tbody></table>{!rows.length && <p className="empty">No matching records.</p>}{max < rows.length && <button onClick={() => more(max + 50)}>Show more</button>}</section>;
}
function Inbox({ d, id, choose, run, edit, open, rows }) {
    const v = rows.find(v => v.id === id) || rows[0], c = d.by[v?.customer_id], [body, type] = state(''), [temp, pick] = state(''), ref = useRef(null);
    effect(() => { if (ref.current)
        ref.current.scrollTop = ref.current.scrollHeight; }, [v?.id, v?.message_count]);
    effect(() => { type(''); pick(''); }, [v?.id]);
    if (!v)
        return <section className="panel empty">No conversations. Open a customer record to start a conversation.</section>;
    return <div className={'inbox panel ' + (id ? 'chosen' : '')}><div className="threads">{rows.map(r => <div key={r.id} className={r.id === v.id ? 'selected' : ''}><ChatRow v={r} d={d} click={() => choose(r)}/></div>)}</div>
 <section><div className="row chathead"><button className="icon back" onClick={() => choose(null)}><ArrowLeft /></button><Avatar name={c.display_name}/><span className="grow">{c.display_name}<sub>{c.phone_identifier}</sub></span><button onClick={() => run('conversations', v.human_active ? 'resume' : 'pause', v)}><Sparkles />{v.human_active ? 'Resume' : 'Pause'} AI</button><button className="icon" onClick={() => open('customers', c)}><Info /></button></div>
 <div className="bubbles" ref={ref}>{d.messages.filter(m => m.conversation_id === v.id).reverse().map(m => <div key={m.id} className={m.direction}>{m.message_content}<sub>{date(m.timestamp)} · {m.provider_status}</sub></div>)}</div>
 {v.suggestion && <button className="suggestion" onClick={() => type(v.suggestion)}><Sparkles />{v.suggestion}</button>}
 <div className="compose"><div className="flex wrap"><select value={temp} onChange={e => pick(e.target.value)}><option value="">Text reply</option>{d.templates.filter(t => ['DEMO', 'APPROVED'].includes(t.status)).map(t => <option key={t.id}>{t.id}</option>)}</select>
 <button onClick={() => run('conversations', 'analyze', v)} disabled={!!v.human_active}><Sparkles />Suggest</button>
 {!!d.user.demo && <button onClick={() => edit('simulate', {}, { values: { customer_id: c.id }, title: 'Simulate inbound message' })}>Simulate reply</button>}</div>
 <form className="flex" onSubmit={async (e) => { e.preventDefault(); if (await run('messages', 'send', null, { message: body, customer_id: c.id, template_name: temp }))
        type(''); }}><input placeholder={temp ? 'Template variable {{2}}' : 'Write a dry-run message…'} required={!temp} value={body} onChange={e => type(e.target.value)}/><button className="primary"><Send />Dry run</button></form></div></section>
 <div className="sideinfo"><h3>Customer details</h3>{['language', 'lead_status', 'interests', 'consent_status', 'assigned_agent'].map(k => <p key={k}>{label(k)}<sub>{c[k] || '—'}</sub></p>)}<p>Score · {d.leads.find(l => l.customer_id === c.id)?.lead_score ?? '—'}</p><p>{v.summary} {v.intent}</p><p>{v.notes}</p><button onClick={() => edit('conversations', v)}>Assign & notes</button><button onClick={() => edit('escalate', {}, { target: v, title: 'Escalate to support' })}>Escalate</button><button onClick={() => run('conversations', 'resolve', v)}>Resolve</button></div></div>;
}
function Reports({ d, range, t, go }) {
    const [kind, pick] = state('WhatsApp'), { start, end } = range, period = (a, k) => a.filter(r => Date.parse(r[k]) >= start && Date.parse(r[k]) < end);
    const messages = period(d.messages, 'timestamp'), sent = messages.filter(r => ['read', 'sent', 'delivered'].includes(r.provider_status)), received = messages.filter(r => r.direction === 'in'), leads = period(d.leads, 'created_at'), tickets = period(d.support_tickets, 'created_at'), resolved = tickets.filter(t => t.resolved_at), ai = period(d.analytics, 'timestamp').filter(a => a.intent);
    const replies = received.map(m => sent.filter(r => r.conversation_id === m.conversation_id && r.timestamp > m.timestamp).at(-1)).map((r, i) => r ? (Date.parse(r.timestamp) - Date.parse(received[i].timestamp)) / 60000 : null).filter(n => n !== null);
    const distribution = (a, k) => Object.fromEntries([...new Set(a.map(r => r[k]))].filter(Boolean).map(v => [v, a.filter(r => r[k] === v).length]));
    const sets: any = { WhatsApp: { Messages: messages.length, Sent: sent.length, Received: received.length, Delivered: sent.filter(r => r.provider_status !== 'sent').length, Read: sent.filter(r => r.provider_status === 'read').length, Failed: messages.filter(r => r.provider_status === 'failed').length, 'Dry runs': messages.filter(r => r.provider_status === 'DRY_RUN_NOT_SENT').length, 'Response rate': percent(replies.length, received.length), 'Avg reply (min)': replies.length ? Math.round(replies.reduce((a, b) => a + b, 0) / replies.length) : '—' },
        'Customer engagement': { 'New customers': period(d.customers, 'created_at').length, 'Contacts messaging': new Set(received.map(m => m.customer_id)).size, 'Active threads': new Set(messages.map(m => m.conversation_id)).size, 'Engagement rate': percent(new Set(received.map(m => m.customer_id)).size, d.customers.length) },
        Campaigns: { Created: period(d.campaigns, 'created_at').length, 'Campaign sends': sent.filter(m => m.campaign_id).length, 'Attributable clicks': 'Untracked', 'Attributed conversions': 'Untracked' },
        Leads: { Leads: leads.length, Hot: leads.filter(l => l.lead_category === 'HOT').length, Conversion: percent(leads.filter(l => l.lead_status === 'Converted').length, leads.length), ...distribution(leads, 'lead_status') },
        AI: { Conversations: new Set(ai.map(r => r.conversation_id)).size, 'Human escalations': ai.filter(r => r.event_type === 'Human review').length, 'AI resolutions': ai.filter(r => r.resolved_by === 'AI').length, ...distribution(ai, 'intent'), ...distribution(ai, 'sentiment') },
        Support: { Tickets: tickets.length, Resolved: resolved.length, 'Avg resolution (min)': resolved.length ? Math.round(resolved.reduce((n, r) => n + Date.parse(r.resolved_at) - Date.parse(r.created_at), 0) / resolved.length) : '—', ...distribution(tickets, 'status') } };
    const use = t === 'reports' ? [kind] : Object.keys(sets);
    return <><div className="row tools">{t === 'reports' ? <select value={kind} onChange={e => pick(e.target.value)}>{Object.keys(sets).map(k => <option key={k}>{k}</option>)}</select> : <h2>Performance summary</h2>}<div className="flex"><button onClick={() => csv(use.flatMap(k => Object.entries(sets[k]).map(([metric, value]) => ({ report: k, metric, value, from: new Date(start).toISOString(), until: new Date(end).toISOString() }))))}><Download />CSV</button><button onClick={() => window.print()}>Print / PDF</button></div></div>
 <p>{d.user.demo ? 'DEMO · ' : ''}{date(start)} – {date(end - 1)}</p>
 {use.map(k => <section className="panel report" key={k}><h2>{k}</h2><div className="stats">{Object.entries(sets[k]).map(([l, v]) => <div key={l}>{l}<h2>{v}</h2></div>)}</div>{k === 'Campaigns' && d.campaigns.map(p => <p key={p.id}>{p.campaign_name} · {messages.filter(m => m.campaign_id === p.id).length} records · {sent.filter(m => m.campaign_id === p.id && m.provider_status === 'read').length} read</p>)}</section>)}</>;
}
function App() {
    const initialPage = () => Object.hasOwn(nav,location.hash.slice(1))?location.hash.slice(1):'overview'
    const [d, set] = state<any>(), [t, page] = state(initialPage), [m, modal] = state<any>(), [q, search] = state(''), [filter, select] = state(''), [collapsed, collapse] = state(()=>localStorage.getItem('relay-compact')==='yes'), [mobile, toggle] = state(false), [id, chat] = state(''), [days, period] = state('7'), [custom, dates] = state([]), [toast, tell] = state(''), [busy, wait] = state(false), [query, find] = state(''), [calendar, cal] = state(''), [err, error] = state('');
    const timer = useRef(), file = useRef(null);
    function note(msg) { tell(msg); clearTimeout(timer.current); timer.current = setTimeout(() => tell(''), 3800); }
    async function load() {
        try {
            let b = await api('dashboard');
            b.by = Object.fromEntries(b.customers.map(c => [c.id, c]));
            b.customers = b.customers.filter(c => !c.archived);
            const last = new Map();
            for (const r of b.messages)
                if (!last.has(r.conversation_id))
                    last.set(r.conversation_id, r);
            b.conversations = b.conversations.filter(v => !b.by[v.customer_id]?.archived).map(v => ({ ...v, last: last.get(v.id) })).sort((a, b) => (b.last?.timestamp || b.started_at).localeCompare(a.last?.timestamp || a.started_at));
            set(b);
        }
        catch (e) {
            if (e.message === 'Sign in required')
                set(null);
            else
                error(e.message);
        }
    }
    effect(() => {
        if (location.hash.includes('='))
            set(null);
        else
            load();
        const key = e => { if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
            e.preventDefault();
            find('');
            modal({ search: true });
        } if (e.key === 'Escape') {
            modal(null);
            toggle(false);
        } };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, []);
    effect(() => { if (!d)
        return; const es = new EventSource('/api/events'); es.onmessage = load; return () => es.close(); }, [d?.user.id]);
    effect(()=>{document.title=nav[t][0]+' · Relay';localStorage.setItem('relay-compact',collapsed?'yes':'no')},[t,collapsed])
    effect(()=>{const restore=()=>go(initialPage());window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore)},[])
    effect(()=>{if(!m)return
        const panel=document.querySelector('.modal') as HTMLDivElement
        if(!panel)return
        const previous=document.activeElement as HTMLElement
        const old=document.body.style.overflow
        document.body.style.overflow='hidden'
        if(!panel.contains(previous))panel.querySelector<HTMLElement>('input:not(:disabled),select:not(:disabled),button:not(.x)')?.focus({preventScroll:true})
        const trap=(e:KeyboardEvent)=>{if(e.key!=='Tab')return
            const els=Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)'))
            if(e.shiftKey&&document.activeElement===els[0]){e.preventDefault();els.at(-1)?.focus()}
            else if(!e.shiftKey&&document.activeElement===els.at(-1)){e.preventDefault();els[0]?.focus()}
        }
        panel.addEventListener('keydown',trap)
        return()=>{document.body.style.overflow=old;panel.removeEventListener('keydown',trap);previous?.focus({preventScroll:true})}
    },[m])
    if (!d)
        return d === null ? <Auth load={load}/> : <div className="loading">{err || 'Opening Relay…'}</div>;
    const admin = ['Super Admin', 'Organization Admin'].includes(d.user.role);
    function go(k, f = '') { if (initialPage()!==k) history.pushState(null,'','#'+k);page(k); search(''); select(f); modal(null); toggle(false); chat(''); cal(''); window.scrollTo(0, 0); }
    function choose(v) { chat(v?.id || ''); if (v?.unread && ['Super Admin', 'Organization Admin', 'Sales Agent', 'Customer Support Agent'].includes(d.user.role))
        run('conversations', 'read', v); }
    function open(k, r) { if (k === 'conversations') {
        go(k);
        choose(r);
    }
    else
        modal({ detail: true, t: k, r }); }
    function edit(k, r = {}, options = {}) { modal({ editor: true, t: k, r, ...options }); }
    async function run(table, action, r = null, data = {}, auth = '') {
        if (busy)
            return false;
        wait(true);
        try {
            let response = await api(auth ? 'auth/' + auth : 'actions', auth ? data : { table, action, id: r?.id, data, token: crypto.randomUUID() });
            modal(null);
            await load();
            if(table==='campaigns'&&action==='save'){go('campaigns');search(response.result.campaign_name)}
            if (action === 'chat') {
                go('conversations');
                chat(response.result.id);
            }
            if (action !== 'read')
                note(auth === 'verify' ? 'Check your email' : action === 'send' ? 'DRY_RUN_NOT_SENT · Saved locally' : action === 'analyze' ? 'Conversation reviewed' : action === 'connect' ? 'Connection checked' : 'Changes saved');
            return true;
        }
        catch (e) {
            note(e.message);
            return false;
        }
        finally {
            wait(false);
        }
    }
    const editSave = x => m.t === 'simulate' ? run('messages', 'simulate', null, { ...x, ...m.values }) : m.t === 'escalate' ? run('conversations', 'escalate', m.target, x) : run(m.t, m.action || (['ai', 'profile', 'configure', 'invite', 'role'].includes(m.t) ? m.t : 'save'), m.r, { ...x, ...m.extra }, m.t === 'invite' ? 'invite' : '');
    const now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const end = days === 'custom' ? custom[1] : days === 'y' ? midnight : midnight + day, start = days === 'custom' ? custom[0] : end - (days === 'y' ? 1 : +days) * day;
    const range = { start, end, n: end - start <= day ? 8 : 7 };
    const unread = d.conversations.filter(v => v.unread).length;
    const rows = (d[t] || []), field = ({ customers: 'consent_status', leads: 'lead_category', conversations: 'conversation_status', consent_log: 'status' })[t] || 'status';
    const matches = r => t==='conversations'&&filter==='Unread'?!!r.unread||r.id===id:t==='conversations'&&filter==='Active'?r.conversation_status!=='Resolved':!filter||r[field]===filter
    const filtered = Array.isArray(rows) ? rows.filter(r => matches(r) && (!calendar || localDay(r.start_time) === calendar) && (!q || [...Object.values(r), d.by[r.customer_id]?.display_name, r.last?.message_content].join(' ').toLowerCase().includes(q.toLowerCase()))) : [];
    const navkeys = Object.keys(nav);
    const actions = (k, r) => {
        const list = [];
        const btn = (title, fn) => list.push(<button key={title} onClick={fn}>{title}</button>);
        const action = (a, title = label(a)) => btn(title, () => { if (!['archive', 'delete', 'cancel', 'launch', 'approve', 'submit'].includes(a) || confirm(title + '? ' + (a === 'launch' ? 'This will simulate delivery only.' : '')))
            run(k, a, r, a === 'submit' ? { name: 'WhatsApp Cloud API' } : {}); });
        if (k === 'customers') {
            action('chat', 'Open conversation');
            btn('Consent', () => edit('consent_log', {}, { values: { customer_id: r.id } }));
            btn('Export data', () => csv(['customers', 'messages', 'leads', 'consent_log', 'appointments', 'support_tickets', 'follow_ups', 'conversations'].flatMap(t => d[t].filter(x => x.customer_id === r.id).map(x => ({ table: t, ...x })))));
            action('archive', 'Archive & suppress');
        }
        if (k === 'campaigns') {
            action('duplicate');
            if (r.status === 'Draft')
                action('approve', 'Approve audience');
            if (r.status === 'Approved') {
                action('launch', 'Launch dry run');
                if (d.liveReady)
                    btn('Launch live', () => { const confirmation = prompt('Send real WhatsApp messages to ' + JSON.parse(r.audience).length + ' recipients? Type SEND ' + r.campaign_name + ' to confirm.'); if (confirmation)
                        run(k, 'live', r, { confirmation }); });
            }
        }
        if (k === 'templates' && r.status === 'Draft' && !d.user.demo)
            action('submit', 'Submit to Meta');
        if (['campaigns', 'follow_ups'].includes(k)) {
            if (['Running', 'Scheduled'].includes(r.status))
                action('pause');
            if (r.status === 'Paused')
                action('resume');
            if (!['Completed', 'Cancelled', 'Failed'].includes(r.status))
                action('cancel');
        }
        if (k === 'appointments' && r.status !== 'Cancelled') {
            if (r.customer_confirmed && r.status !== 'Confirmed')
                action('calendar', 'Check calendar & confirm');
            action('cancel');
            btn('Reminder', () => edit('follow_ups', {}, { values: { customer_id: r.customer_id, reason: 'Appointment Reminder' } }));
        }
        if (k === 'support_tickets')
            btn('Open thread', () => run('customers', 'chat', d.by[r.customer_id]));
        if (k === 'error_log' && r.retry_status === 'Review')
            btn('Retry inbound event', () => run(k, 'retry', { id: r.execution_id }));
        if (singular[k] && k !== 'consent_log' && (!['campaigns', 'templates'].includes(k) || r.status === 'Draft'))
            btn('Edit', () => edit(k, r));
        if (r.status === 'Draft' && ['templates', 'campaigns'].includes(k) || k === 'knowledge_base')
            action('delete');
        return list;
    };
    function localDay(v) { const a = new Date(v); return new Date(+a - a.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
    const rangeControl = <div className="date"><CalendarDays /><select aria-label="Date range" value={days} onChange={e => { if (e.target.value === 'custom') {
        modal({ period: true });
        return;
    } period(e.target.value); }}><option value="1">Today</option><option value="y">Yesterday</option>{[7, 30, 90].map(n => <option key={n} value={n}>Last {n} days</option>)}<option value="custom">Custom range</option></select><ChevronDown /></div>;
    const drawer = <><Logo /><div className="links">{navkeys.map((k, i) => { let [title, I] = nav[k]; return <React.Fragment key={k}>{groups.includes(i) && <h4>{sections[groups.indexOf(i)]}</h4>}<button className={k === t ? 'active' : ''} onClick={() => go(k)} title={title}><I /><span>{title}</span>{k === 'conversations' && unread > 0 && <b>{unread}</b>}</button></React.Fragment>; })}</div>
 <button className="account" aria-label="Account settings" onClick={() => go('settings')}><Avatar name={d.user.name}/><span>{d.user.name}<sub>{d.user.role}</sub></span><ChevronsUpDown /></button></>;
    return <div className={'app ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile' : '')}>
 {mobile && <div className="shade" onClick={() => toggle(false)}/>}<nav>{drawer}</nav>
 <main><header><button className="icon" aria-label="Toggle navigation" onClick={() => innerWidth < 900 ? toggle(!mobile) : collapse(!collapsed)}><PanelLeft /></button><i className="divider"/><button className="org" onClick={() => go('settings')}><Building2 />{d.user.organization}<ChevronDown /></button>
 {!!d.user.demo && <button className="demo" onClick={() => go('settings')} title="Switch workspace or create an account">DEMO</button>}<span className="grow"/>
 <button className="search" onClick={() => { find(''); modal({ search: true }); }}><Search /><span>Search workspace</span><kbd>Ctrl K</kbd></button><button className="dry" onClick={() => go('providers')}><FlaskConical />{d.campaigns.some(p => p.send_mode === 'LIVE' && ['Running', 'Scheduled'].includes(p.status)) ? 'Live campaign' : d.liveReady ? 'Live available' : 'Dry run'}</button><button className="icon bell" aria-label="Notifications" onClick={() => modal({ alerts: true })}><Bell />{!!(unread + d.error_log.length) && <em />}</button>
 <button className="icon" aria-label="Account settings" onClick={() => go('settings')}><Avatar name={d.user.name}/></button></header>
 <article><div className="heading row"><div><h1>{nav[t][0]}</h1>{t === 'overview' && <p>Welcome back, {d.user.name.split(' ')[0]}. {unread?<>You have <button className="inlineAction" onClick={()=>go('conversations','Unread')}>{unread} unread {unread===1?'conversation':'conversations'}</button>.</>:'Your inbox is up to date.'}</p>}</div>
 <div className="flex">{['overview', 'analytics', 'reports'].includes(t) && rangeControl}
 {t === 'overview' ? <button className="primary" onClick={() => edit('campaigns')}><Plus />New campaign</button> : singular[t] && <button className="primary" onClick={() => t === 'conversations' ? go('customers') : edit(t)}><Plus />{t === 'conversations' ? 'Choose customer' : t === 'consent_log' ? 'Record consent' : 'New ' + singular[t]}</button>}</div></div>
 {t === 'overview' && <Home {...{ d, go, range, open }}/>}
 {(columns[t] || t === 'conversations') && <div className="tools flex wrap"><input placeholder={'Search ' + nav[t][0].toLowerCase()} value={q} onChange={e => search(e.target.value)}/><select value={filter} onChange={e => {select(e.target.value);chat('')}}><option value="">All {label(field)}</option>{t==='conversations'&&<><option>Unread</option><option>Active</option></>}{[...new Set(rows.map(r => r[field]).filter(Boolean))].map(f => <option key={f}>{f}</option>)}</select><span className="grow">{filtered.length} records</span>
 {t === 'customers' && <><input hidden type="file" ref={file} accept=".csv" onChange={async (e) => { try {
            const text = await e.target.files[0].text();
            await run(t, 'import', null, { rows: parse(text) });
        }
        catch (e) {
            note(e.message);
        } file.current.value = ''; }}/><button onClick={() => file.current.click()} title="CSV headers: display_name, phone_identifier, company, language"><Upload />Import CSV</button></>}
 <button onClick={() => csv(filtered)} disabled={!filtered.length}><Download />Export CSV</button></div>}
 {t === 'conversations' && <Inbox {...{ d, id, choose, run, edit, open, rows: filtered }}/>}
 {t === 'leads' && <div className="pipeline">{stages.map(stage => <section key={stage} onDragOver={e => e.preventDefault()} onDrop={e => { const l = d.leads.find(l => l.id === e.dataTransfer.getData('text/plain')); if (l)
        run(t, 'save', l, { ...l, lead_status: stage }); }}><h3>{stage} · {filtered.filter(r => r.lead_status === stage).length}</h3>{filtered.filter(r => r.lead_status === stage).map(l => <div key={l.id} draggable onDragStart={e => e.dataTransfer.setData('text/plain', l.id)} className="panel"><button onClick={() => open(t, l)}>{show('customer', l, d)}</button><p><Badge>{l.lead_category}</Badge> {l.lead_score}/100</p><sub>{l.interest} · {l.source}</sub><select aria-label="Lead stage" value={stage} onChange={e => run(t, 'save', l, { ...l, lead_status: e.target.value })}>{stages.map(k => <option key={k}>{k}</option>)}</select></div>)}</section>)}</div>}
 {t === 'appointments' && <Calendar {...{ d, cal, calendar, edit }}/>}
 {columns[t] && t !== 'leads' && <Table key={t} {...{ t, d, open, rows: filtered }}/>}
 {t === 'consent_log' && <><h2>Suppression list</h2><Table {...{ d, open, t: 'suppression', rows: d.suppression, cols: ['customer', 'source', 'reason', 'created_at'] }}/><h2>Audit log</h2><Table {...{ d, open, t: 'audit', rows: d.audit, cols: ['at', 'actor', 'action', 'target'] }}/></>}
 {['analytics', 'reports'].includes(t) && <Reports {...{ t, d, go, range }}/>}
 {t === 'ai' && <section className="panel"><Editor key={JSON.stringify(d.ai)} m={{ t: 'ai', r: d.ai, title: 'Claude · Conversation assistant', note: 'Suggestions require agent review. Low confidence or sensitive requests go to support. Demo uses local rules.' }} d={d} busy={busy} close={() => go('overview')} save={x => run(t, 'ai', null, x)}/></section>}
 {t === 'workflows' && <><div className="row tools"><p>{d.instance} · 4 manifest IDs · 5 unfinished</p><button onClick={() => run(t, 'connect', null, { name: 'n8n Cloud' })}><RefreshCw />Refresh n8n</button></div><div className="grid">{[...d.workflows.built, ...d.workflows.not_built_yet.map(name => ({ name }))].map(w => { const logs = d.executions.filter(e => e.workflowId === w.id); return <section className="panel" key={w.name}><Badge>{!w.id ? 'Not built' : d.states[w.id] === undefined ? 'Unverified' : d.states[w.id] ? 'Active' : 'Inactive'}</Badge><h3>{w.name}</h3><p>{w.purpose}</p><code>{w.id}</code>{w.id && <><p>{logs.length} executions · {logs.filter(e => e.status === 'error').length} errors</p><button onClick={() => modal({ logs, w })}>Execution history</button>{admin && d.states[w.id] !== undefined && <button onClick={() => confirm('Change this remote workflow?') && run(t, d.states[w.id] ? 'deactivate' : 'activate', w, { name: 'n8n Cloud' })}>{d.states[w.id] ? 'Deactivate' : 'Activate'}</button>}</>}</section>; })}</div></>}
 {t === 'providers' && <><section className="panel"><h2>{d.liveReady ? 'Live campaigns available · Confirmation required' : 'Dry run · Live delivery locked'}</h2><p>SQLite is active locally. Configure server credentials in a verified workspace. Use the signed callback URLs below.</p>{d.callbacks.map(u => <p key={u}><code>{u}</code></p>)}</section><div className="grid">{d.providers.map(p => <section key={p.name} className="panel"><Badge>{p.checked ? 'Connected' : p.configured.length ? 'Unverified' : 'Not connected'}</Badge><h3>{p.name}</h3><p>{p.fields.length ? p.configured.length + ' of ' + p.fields.length + ' fields configured' : 'Adapter not installed'}</p>{p.checked && <p>Last verified {date(p.checked)}</p>}{!!p.fields.length && <div className="flex"><button onClick={() => edit('configure', {}, { fields: p.fields, title: p.name, extra: { name: p.name }, note: 'Encrypted on the server. Leave existing values blank to preserve them.' })}>Configure</button>{['WhatsApp Cloud API', 'Claude API', 'n8n Cloud', 'Google Calendar'].includes(p.name) && <button onClick={() => run(t, 'connect', null, { name: p.name })}>Test connection</button>}</div>}</section>)}</div></>}
 {t === 'settings' && <><div className="panel"><div className="row"><h2>{d.user.organization}</h2><button onClick={async () => { await api('auth/logout', {});history.replaceState(null,'',location.pathname); localStorage.setItem('relay-visited', 'yes'); location.reload(); }}><LogOut />Sign out</button></div><p>{d.user.name} · {d.user.demo ? 'Demo workspace' : d.user.email} · {d.user.role}</p><div className="flex wrap"><button onClick={() => edit('profile', {}, { values: { name: d.user.name, org: d.user.organization } })}>Edit profile</button>{!!d.user.demo ? <button className="primary" onClick={async () => { await api('auth/logout', {});history.replaceState(null,'',location.pathname); location.reload(); }}>Sign in or create account</button> : !d.user.verified && <button onClick={() => run(t, 'verify', null, {}, 'verify')}>Send verification email</button>}<button onClick={() => go('providers')}>API & integrations</button><button onClick={() => go('ai')}>AI settings</button></div></div>
 <section className="panel"><div className="row"><h2>Team members</h2><button onClick={() => edit('invite')}>Invite member</button></div>{d.team.map(r => <div key={r.id} className="list"><Avatar name={r.name}/><span>{r.name}</span>{r.id === d.user.id ? r.role : <button onClick={() => edit('role', r)}>{r.role}</button>}</div>)}<p>{!d.mail && 'Email delivery is not configured. '}Billing is disabled for local workspaces.</p></section></>}
 </article></main>
 {m && <div className="shade" onMouseDown={e => e.target === e.currentTarget && modal(null)}><div role="dialog" aria-modal="true" className={'modal panel '+(m.editor&&m.t==='campaigns'?'large':m.detail&&m.t==='customers'?'contactDialog':'')}><button aria-label="Close" className="icon x" onClick={() => modal(null)}><X /></button>
 {m.editor&&m.t==='campaigns'&&<CampaignStudio d={d} r={m.r} busy={busy} close={()=>modal(null)} save={editSave}/>}
 {m.editor && m.t!=='campaigns' && <Editor {...{ m, d, busy, save: editSave, close: () => modal(null) }}/>}
 {m.detail&&m.t==='customers'&&<ContactProfile {...{d,c:d.by[m.r.id]||m.r,actions:actions(m.t,m.r),edit,open,Avatar,Badge}}/>}
 {m.detail && m.t!=='customers' && <><h2>{singular[m.t] ? label(singular[m.t]) : 'Details'}</h2><div className="flex wrap">{actions(m.t, m.r)}</div>
 {m.t === 'campaigns' && <p>Audience · {m.r.audience ? JSON.parse(m.r.audience).length : 'Not locked'} · Blocked {m.r.blocked || 0} · {d.messages.filter(x => x.campaign_id === m.r.id).length} message records</p>}
 {Object.entries(m.r).filter(([k, v]) => v != null && v !== '' && !['id', 'audience', 'last', 'fixture'].includes(k)).map(([k, v]) => <div className="kv" key={k}><span>{label(k)}</span>{show(k, m.r, d)}</div>)}
 {m.t === 'customers' && <><h3>Consent history</h3>{d.consent_log.filter(x => x.customer_id === m.r.id).map(x => <p key={x.id}>{date(x.timestamp)} · {x.status} · {x.consent_source}</p>)}</>}
 {m.t === 'leads' && d.audit.filter(x => x.target === m.r.id).map(x => <p key={x.id}>{date(x.at)} · {x.action}</p>)}</>}
 {m.search&&<QuickFind {...{d,nav,go,open,edit,initial:query}}/>}
  {m.alerts && <><h2>Notifications</h2>{[['conversations', unread + ' unread conversations'], ['support_tickets', d.support_tickets.filter(r => !r.resolved_at).length + ' pending support tickets'], ['leads', d.leads.filter(l => l.lead_category === 'HOT').length + ' hot leads'], ['error_log', d.error_log.length + ' recent errors']].map(([k, l]) => <button key={k} className="list" onClick={() => go(k)}>{l}<ChevronRight /></button>)}</>}
 {m.logs && <><h2>{m.w.name}</h2>{m.logs.length ? m.logs.map((r, i) => <p key={i}>{date(r.startedAt)} · {r.status} · {r.id}</p>) : <p>No executions recorded.</p>}</>}
 {m.period && <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.target), a = +new Date(f.get('a') + 'T00:00'), b = +new Date(f.get('b') + 'T00:00') + day; if (b <= a)
            return note('Choose a valid range'); dates([a, b]); period('custom'); modal(null); }}><h2>Custom range</h2>From<input type="date" required name="a"/>Through<input required type="date" name="b"/><button className="primary">Apply</button></form>}</div></div>}
 {toast && <div role="status" className="toast">{toast}</div>}{busy && <div className="progress"/>}</div>;
}
function Calendar({ d, calendar, cal, edit }) {
    const [month, move] = state(new Date()), first = new Date(month.getFullYear(), month.getMonth(), 1), num = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return <section className="panel"><div className="row"><button onClick={() => move(new Date(+first - day))}><ArrowLeft /></button><h2>{first.toLocaleString('en', { month: 'long', year: 'numeric' })}</h2><button onClick={() => move(new Date(+first + 32 * day))}><ArrowRight /></button></div><div className="calendar">{'SMTWTFS'.split('').map((x, i) => <span key={i}>{x}</span>)}{Array(first.getDay()).fill(0).map((_, i) => <i key={i}/>)}{Array.from({ length: num }, (_, i) => { const dt = new Date(+first + i * day), k = new Date(+dt - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 10); return <button key={k} className={calendar === k ? 'primary' : ''} onClick={() => cal(calendar === k ? '' : k)}>{i + 1}{d.appointments.some(r => new Date(r.start_time).toDateString() === dt.toDateString()) && <em />}</button>; })}</div>{calendar && <div className="flex wrap">Available starts {['09', '11', '14', '16'].filter(h => !d.appointments.some(r => r.status !== 'Cancelled' && new Date(r.start_time) < new Date(calendar + 'T' + h + ':30') && new Date(r.end_time) > new Date(calendar + 'T' + h + ':00'))).map(h => <button key={h} onClick={() => edit('appointments', {}, { values: { start_time: calendar + 'T' + h + ':00', end_time: calendar + 'T' + h + ':30' } })}>{h}:00</button>)}</div>}</section>;
}
createRoot(document.getElementById('root')).render(<App />);

