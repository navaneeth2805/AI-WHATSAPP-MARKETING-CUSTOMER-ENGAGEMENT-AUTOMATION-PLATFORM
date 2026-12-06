import React, {useState} from 'react'
import {Check, ArrowLeft, ArrowRight, MessageCircle, UsersRound, Send, CalendarDays, CheckCheck, ShieldCheck, Target, Phone, UserRound, Clock3, CircleDot, FileText, Headphones, ArrowUpRight, Megaphone, ChevronRight, Plus, Activity} from 'lucide-react'

const localTime = (v:string) => {
    const t = new Date(v)
    return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
const stamp = (v:string) => v ? new Date(v).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}) : 'Not set'
const objectives = ['Product Promotion','Lead Generation','Customer Retention','Product Launch','Special Offers','Customer Re-engagement','Event Promotion','Feedback Collection']
const segments = ['All','High-value','New','Returning','Active','Inactive','Potential','Contacted','Qualified','Interested','Proposal','Converted','Lost']
export function CampaignStudio({d,r,save,busy,close}) {
    const [page,step] = useState(0)
    const [data,update] = useState({
        campaign_name:r.campaign_name||'',objective:r.objective||objectives[0],segment:r.segment||'All',
        template_name:r.template_name||'',message:r.message||'',max_per_customer_per_week:r.max_per_customer_per_week||1,
        scheduled_at:r.scheduled_at?localTime(r.scheduled_at):''
    })
    const bind = (key:string) => ({name:key,value:data[key],onChange:(e:any)=>update({...data,[key]:e.target.value})})
    const approved = d.templates.filter(t=>t.category==='Marketing' && t.status===(d.user.demo?'DEMO':'APPROVED'))
    const tmpl = approved.find(t=>t.id===data.template_name)
    const suppressed = new Set(d.suppression.map(x=>x.customer_id))
    const high = new Set(d.leads.filter(l=>l.lead_score>=60).map(l=>l.customer_id))
    const segment = d.customers.filter(c=>data.segment==='All'||[c.customer_type,c.lead_status].includes(data.segment)||data.segment==='High-value'&&high.has(c.id))
    const eligible = segment.filter(c=>c.marketing_opt_in && c.consent_status==='Opted in' && !suppressed.has(c.id))
    const preview = tmpl?.body.replaceAll('{{1}}',eligible[0]?.display_name||'Alex').replaceAll('{{2}}',data.message||'…')
    const stages = ['Audience','Message','Review']
    const [warning,warn] = useState('')
    function submit(e){
        e.preventDefault()
        if(!data.campaign_name.trim())return warn('Enter a campaign name.')
        if(page<2){warn('');step(page+1);return}
        save({...data,scheduled_at:data.scheduled_at?new Date(data.scheduled_at).toISOString():''})
    }
    return <form className="studio" onSubmit={submit}>
        <h2>{r.id?'Edit campaign':'New campaign'}</h2>
        <div className="steps">{stages.map((s,i)=><button type="button" key={s} disabled={i>page} onClick={()=>step(i)} className={i===page?'current':i<page?'done':''}><i>{i<page?<Check/>:i+1}</i>{s}</button>)}</div>
        <div className="studioBody"><div className="inputs" key={page}>
        {page===0&&<>
            <label>Campaign name<input {...bind('campaign_name')} autoFocus required maxLength={120} placeholder="e.g. December product launch"/></label>
            <label>Objective<select {...bind('objective')}>{objectives.map(o=><option key={o}>{o}</option>)}</select></label>
            <label>Customer segment<select {...bind('segment')}>{segments.map(o=><option value={o} key={o}>{o==='All'?'All customers':o}</option>)}</select></label>
            <label>Weekly limit per customer<select {...bind('max_per_customer_per_week')}>{[1,2,3].map(n=><option value={n} key={n}>{n} marketing message{n>1?'s':''}</option>)}</select></label>
        </>}
        {page===1&&<>
            <label>Marketing template<select {...bind('template_name')}><option value="">Choose later</option>{approved.map(t=><option key={t.id} value={t.id}>{t.id} · {t.language}</option>)}</select></label>
            {tmpl?.body.includes('{{2}}')&&<label>Personalized offer<textarea rows={4} maxLength={800} {...bind('message')} placeholder="Write your offer here…"/></label>}
            <label>Schedule in local time<input type="datetime-local" {...bind('scheduled_at')}/></label>
            <p>{data.scheduled_at?'Past dates run after launch.':'Leave blank to start after approval and launch.'}</p>
            {!tmpl&&<p>Save a draft now or select an approved marketing template before requesting approval.</p>}
        </>}
        {page===2&&<>
            <h3>{data.campaign_name}</h3>
            <dl>{[['Objective',data.objective],['Audience',data.segment+' · '+eligible.length+' eligible'],['Template',tmpl?.id||'Choose before approval'],['Start',data.scheduled_at?stamp(data.scheduled_at):'After launch'],['Limit',data.max_per_customer_per_week+' per week']].map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
            {tmpl?.body.includes('{{2}}')&&!data.message.trim()&&<p role="alert">Add an offer in the Message step before approval.</p>}
            <p className="safety"><ShieldCheck/>Saving a draft sends nothing. Audience approval and launch are separate steps.</p>
        </>}
        {warning&&<p role="alert">{warning}</p>}</div>
        {page===0?<div className="audienceBox"><div className="flex"><UsersRound/>Eligible audience</div><strong>{eligible.length.toLocaleString()}</strong>
        <div className="meter"><div style={{width:(eligible.length/Math.max(segment.length,1)*100)+'%'}}/></div>
        <p>{segment.length} in segment · {segment.length-eligible.length} excluded</p><div className="safety"><ShieldCheck/><p>Only opted-in customers outside the suppression list qualify. Frequency limits apply at delivery.</p></div></div>
        :<div className="phonePreview"><div className="flex"><MessageCircle/>{d.user.organization}</div><div className="sample">
        {tmpl?.header&&<b>{tmpl.header}</b>}{preview||'Select a template to preview your message.'}<sub>{tmpl?.footer}</sub><aside>Preview <CheckCheck size={14}/></aside></div>
        {tmpl?.cta&&<div className="cta">{tmpl.cta} <ArrowUpRight size={15}/></div>}</div>}
        </div>
        <footer><button type="button" onClick={()=>page?step(page-1):close()}>{page?<><ArrowLeft/>Back</>:'Cancel'}</button><button className="primary" disabled={busy}>{page===2?'Save draft':'Continue'}{page<2&&<ArrowRight/>}</button></footer>
    </form>
}

export function ContactProfile({d,c,actions,edit,open,Avatar,Badge}){
    const [tab,setTab] = useState('Activity')
    const relevant = k=>d[k].filter(r=>r.customer_id===c.id)
    const leads=relevant('leads'), lead=leads.sort((a,b)=>b.lead_score-a.lead_score)[0]
    const thread=relevant('conversations')[0]
    const messages=relevant('messages')
    const events=[
        ...messages.map(m=>[m.timestamp,m.direction==='in'?'Received message':m.provider_status==='DRY_RUN_NOT_SENT'?'Dry run':'Outgoing message',m.message_content,MessageCircle,'conversations',thread]),
        ...relevant('consent_log').map(r=>[r.timestamp,r.status,r.consent_source+' · '+r.purpose,ShieldCheck,'consent_log',r]),
        ...relevant('support_tickets').map(r=>[r.created_at,'Ticket · '+r.status,r.issue,Headphones,'support_tickets',r]),
        ...relevant('follow_ups').map(r=>[r.created_at,'Follow-up · '+r.status,r.reason,Clock3,'follow_ups',r]),
        ...relevant('appointments').map(r=>[r.created_at,'Appointment · '+r.status,r.appointment_type+' · '+stamp(r.start_time),CalendarDays,'appointments',r]),
        ...leads.map(r=>[r.updated_at,'Lead · '+r.lead_status,(r.interest||r.source||'Lead')+' · '+r.lead_score+'/100',Target,'leads',r])
    ].sort((a,b)=>Date.parse(b[0])-Date.parse(a[0]))
    const [limit,more]=useState(8)
    return <div className="profile">
        <div className="flex hero"><Avatar name={c.display_name}/><div><h2>{c.display_name}</h2><p>{c.phone_identifier}{c.company?' · '+c.company:''}</p></div></div>
        <div className="profileStats"><div>Messages<b>{messages.length}</b></div><div>Lead score<b>{lead?lead.lead_score+'/100':'Unscored'}</b></div><div>Marketing<Badge>{c.consent_status}</Badge></div></div>
        <div className="flex wrap profileActions">{actions.filter(x=>['Open conversation','Consent','Edit'].includes(x.key))}</div>
        <div className="tabstrip">{['Activity','Details','Consent history'].map(s=><button key={s} onClick={()=>setTab(s)} className={tab===s?'on':''}>{s}</button>)}</div>
        {tab==='Activity'&&<>
            <div className="flex wrap shortcuts">{[['leads','Lead'],['follow_ups','Follow-up'],['appointments','Appointment'],['support_tickets','Ticket']].map(([k,v])=><button key={k} onClick={()=>edit(k,{},{values:{customer_id:c.id}})}><Plus/>{v}</button>)}</div>
            {events.slice(0,limit).map(([at,title,text,Icon,k,r],i)=><button key={i} className="event" disabled={!r} onClick={()=>open(k,r)}><i className="tile"><Icon/></i><span>{title}<sub>{text}</sub></span><time>{stamp(at)}</time></button>)}
            {!events.length&&<p>No activity for this customer yet.</p>}
            {events.length>limit&&<button onClick={()=>more(limit+12)}>Show older activity</button>}
        </>}
        {tab==='Details'&&<>
            <dl>{[['Company',c.company],['Language',c.language],['Customer type',c.customer_type],['Lead stage',c.lead_status],['Agent',c.assigned_agent],['Interests',c.interests],['Notes',c.notes],['CRM ID',c.crm_id],['Added',stamp(c.created_at)]].map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v||'—'}</dd></React.Fragment>)}</dl>
            <div className="flex wrap">{actions.filter(x=>['Export data','Archive & suppress'].includes(x.key))}</div>
        </>}
        {tab==='Consent history'&&<>{relevant('consent_log').reverse().map(x=><div className="consentItem" key={x.id}><Badge>{x.status}</Badge><p>{stamp(x.timestamp)} · {x.consent_source}</p>{x.evidence}</div>)}{!relevant('consent_log').length&&<p>No consent recorded. Marketing delivery is blocked.</p>}</>}
    </div>
}

export function QuickFind({d,nav,go,open,edit,initial}){
    const [term,search]=useState(initial||''),[cursor,focus]=useState(0)
    const q=term.toLowerCase().trim()
    const links=Object.keys(nav).map(k=>[nav[k][0],'Page',nav[k][1],()=>go(k)])
    const shortcuts=[['customers','Add customer',UserRound],['campaigns','New campaign',Megaphone],['appointments','Schedule appointment',CalendarDays],['support_tickets','Open ticket',Headphones]].map(([k,n,I])=>[n,'Create',I,()=>edit(k)])
    const matches=q?['customers','campaigns','knowledge_base','support_tickets','messages'].flatMap(k=>d[k].flatMap(r=>{
        const target=k==='messages'?d.conversations.find(v=>v.id===r.conversation_id):r
        const name=r.display_name||r.campaign_name||r.message_content||r.title||r.issue||''
        const info=[r.phone_identifier,r.company,d.by[r.customer_id]?.display_name].filter(Boolean).join(' ')
        if(!target||!(name+' '+info).toLowerCase().includes(q))return []
        const dest=k==='messages'?'conversations':k
        return [[name,info||nav[dest][0],nav[dest][1],()=>open(dest,target)]]
    }).slice(0,8)):[]
    const results=[...shortcuts,...links].filter(([text])=>text.toLowerCase().includes(q)).concat(matches).slice(0,20)
    return <div className="finder"><h2>Search workspace</h2>
    <input autoFocus value={term} onChange={e=>{search(e.target.value);focus(0)}} placeholder="Find people, messages, pages or actions…" onKeyDown={e=>{
        if(e.key==='Enter'&&results[cursor]){e.preventDefault();e.stopPropagation();results[cursor][3]()}
        if(['ArrowUp','ArrowDown'].includes(e.key)&&results.length){e.preventDefault();const index=(cursor+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;focus(index);document.getElementById('hit'+index)?.scrollIntoView({block:'nearest'})}
    }}/>
    <div className="resultList">{results.map(([title,description,I,act],i)=><button className={cursor===i?'hit':''} key={i} id={'hit'+i} onClick={act} onMouseMove={()=>focus(i)}><I/><span>{title}</span><sub>{description}</sub><ChevronRight/></button>)}
    {!results.length&&<p>No matches. Try a name or phone number.</p>}</div><sub>↑ ↓ Navigate　 Enter Open　 Esc Close</sub></div>
}

