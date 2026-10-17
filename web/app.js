/* Yugor Desk v0.5 — all data stays inside this browser. No external requests. */
(() => {
  'use strict';
  const KEY = 'yugor-desk-data-v1';
  const DB_NAME = 'YugorDesk';
  const BUILTIN_CATEGORIES = Object.freeze({translation:'Translation',help:'Assistance',other:'Other'});
  const categoryEntries = () => [...Object.entries(BUILTIN_CATEGORIES), ...(data.categories || []).map(c => [c.id,c.name])];
  const categoryLabel = id => categoryEntries().find(([key]) => key===id)?.[1] || BUILTIN_CATEGORIES.other;
  const validCategory = id => categoryEntries().some(([key])=>key===id);
  const PAGE_NAMES = {home:'Overview',planner:'Planner',journal:'Journal',reports:'Reports',projects:'Projects','project-detail':'Project',profile:'Profile & settings'};
  const COLORS = ['mint','lavender','peach','sky'];
  const TEMPLATES = {
    free: '',
    work: '## Completed tasks\n- \n\n## Results\n\n\n## Challenges\n\n\n## Next steps\n',
    project: '## What changed\n- \n\n## Tested\n- \n\n## Known issues\n\n\n## Next steps\n',
    research: '## Topic and goal\n\n\n## Observations\n- \n\n## Sources\n- \n\n## Conclusions\n'
  };
  const md = value => window.YugorMarkdown?.render(value) || `<p>${h(value)}</p>`;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const icon = name => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const h = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const makeId = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `d-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const prettyDate = (s, opts={day:'numeric',month:'long',year:'numeric'}) => {
    if (!/^\d{4}-\d\d-\d\d$/.test(String(s))) return s || '—';
    return new Intl.DateTimeFormat('en-US',opts).format(new Date(s+'T12:00:00'));
  };
  const monthKey = s => /^\d{4}-\d\d/.test(String(s)) ? String(s).slice(0,7) : '';
  const prettyMonth = ym => ym ? new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric'}).format(new Date(`${ym}-01T12:00:00`)) : '—';
  const shiftMonthKey = (ym, offset) => monthKey(localDate(new Date(Number(ym.slice(0,4)), Number(ym.slice(5,7))-1+offset, 1, 12)));
  const daysInMonth = ym => {const [y,m]=ym.split('-').map(Number); return new Date(y,m,0).getDate();};
  const safeUrl = value => {
    try { let s = String(value||'').trim(); if(!s)return null; if(!/^[a-z][a-z\d+.-]*:/i.test(s))s='https://'+s; const u = new URL(s); return ['http:','https:'].includes(u.protocol) && u.hostname ? u.href : null; }
    catch {return null;}
  };
  const byDate = (a,b) => String(b.date||b.createdAt||'').localeCompare(String(a.date||a.createdAt||'')) || String(b.createdAt||'').localeCompare(String(a.createdAt||''));
  const defaults = () => ({version:3,categories:[],profile:{name:'Yugor / Erik',role:'Russian volunteer, translator'},projects:[
    {id:'kyodo',name:'Kyodo · RU',color:'mint'},
    {id:'dottore',name:'Dottore Archive',color:'lavender'},
    {id:'personal',name:'Personal',color:'peach'}
  ],entries:[],reports:[],plans:[],settings:{notificationsEnabled:false}});

  let data=defaults(), db=null, storage='indexeddb', writeQueue=Promise.resolve(), toastTimeout=null;
  let journalType='task', currentPage='home', generatedMarkdown='', efficiencyPeriod='week';
  let selectedDay=localDate(), shownMonth=localDate().slice(0,7);
  let selectedProjectId='', projectTab='all';
  let lastBackAttempt=0;
  const dbOpen = () => new Promise((resolve,reject) => {
    if (!('indexedDB' in window)) {reject(new Error('IndexedDB is unavailable'));return;}
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=() => {if(!request.result.objectStoreNames.contains('kv'))request.result.createObjectStore('kv');};
    request.onsuccess=() => resolve(request.result);
    request.onerror=() => reject(request.error||new Error('IndexedDB error'));
    request.onblocked=() => reject(new Error('IndexedDB is blocked'));
  });
  const dbGet = () => new Promise((resolve,reject) => {const tx=db.transaction('kv','readonly'),r=tx.objectStore('kv').get(KEY);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const dbSet = value => new Promise((resolve,reject) => {const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(value,KEY);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
  const validShape = value => value && typeof value==='object' && !Array.isArray(value) && Array.isArray(value.entries) && Array.isArray(value.projects) && Array.isArray(value.reports) && value.profile && typeof value.profile==='object';
  const translateLegacyDefaults = value => {
    if (value.profile?.name === 'Югор / Эрик') value.profile.name = 'Yugor / Erik';
    if (value.profile?.role === 'Русский волонтёр, переводчик') value.profile.role = 'Russian volunteer, translator';
    for (const project of value.projects || []) {
      if (project.id === 'personal' && project.name === 'Личное') project.name = 'Personal';
    }
    return value;
  };
  const normalise = value => {
    if(!validShape(value)) throw new Error('Invalid backup format');
    const str = (x,max=20000) => String(x??'').slice(0,max);
    value=translateLegacyDefaults(JSON.parse(JSON.stringify(value)));
    const customCategories=[];
    for (const c of (Array.isArray(value.categories)?value.categories:[]).slice(0,100)) {
      if(!c || typeof c!=='object') continue;
      const id=str(c.id,120),name=str(c.name,60).trim();
      if(!/^cat-[a-zA-Z0-9-]{5,120}$/.test(id) || !name || customCategories.some(x=>x.id===id) || Object.values(BUILTIN_CATEGORIES).some(n=>n.toLowerCase()===name.toLowerCase()) || customCategories.some(x=>x.name.toLowerCase()===name.toLowerCase()))continue;
      customCategories.push({id,name});
    }
    const allowed = new Set([...Object.keys(BUILTIN_CATEGORIES), ...customCategories.map(c=>c.id)]);
    return {version:3,categories:customCategories,settings:{notificationsEnabled:!!value.settings?.notificationsEnabled},
      profile:{name:str(value.profile.name,120),role:str(value.profile.role,220)},
      projects:value.projects.slice(0,500).map(p=>({id:str(p.id,120)||makeId(),name:str(p.name,100)||'Untitled',color:COLORS.includes(p.color)?p.color:'mint'})),
      entries:value.entries.slice(0,25000).filter(e=>e&&['task','note'].includes(e.kind)).map(e=>({id:str(e.id,120)||makeId(),kind:e.kind,title:str(e.title,240),description:str(e.description,40000),body:str(e.body,100000),date:/^\d{4}-\d\d-\d\d$/.test(str(e.date))?str(e.date):localDate(),category:allowed.has(e.category)?e.category:'other',projectId:str(e.projectId,120),template:str(e.template,40),sourcePlanId:str(e.sourcePlanId,120),links:Array.isArray(e.links)?e.links.slice(0,80).map(l=>({label:str(l.label,300),url:str(l.url,2000)})):[],createdAt:str(e.createdAt,100),updatedAt:str(e.updatedAt,100)})),
      reports:value.reports.slice(0,10000).map(r=>({id:str(r.id,120)||makeId(),title:str(r.title,240),body:str(r.body,500000),date:str(r.date,100),createdAt:str(r.createdAt,100)})),
      plans:(Array.isArray(value.plans)?value.plans:[]).slice(0,20000).filter(x=>x&&typeof x==='object').map(t=>({
        id:str(t.id,120)||makeId(),title:str(t.title,240),due:/^\d{4}-\d\d-\d\d$/.test(str(t.due))?str(t.due):localDate(),dueTime:/^([01]\d|2[0-3]):[0-5]\d$/.test(str(t.dueTime))?str(t.dueTime):'09:00',reminder:['none','0','10','30','60','1440'].includes(str(t.reminder))?str(t.reminder):'none',
        description:str(t.description,40000),projectId:str(t.projectId,120),priority:['low','normal','high'].includes(t.priority)?t.priority:'normal',
        done:!!t.done,completedAt:str(t.completedAt,100),logOnComplete:!!t.logOnComplete,
        category:allowed.has(t.category)?t.category:'other',linkUrl:str(t.linkUrl,2000),linkLabel:str(t.linkLabel,300),
        linkedEntryId:str(t.linkedEntryId,120),createdAt:str(t.createdAt,100),updatedAt:str(t.updatedAt,100)}))};
  };
  async function load() {
    try { db=await dbOpen(); const loaded=await dbGet(); if(loaded)data=normalise(loaded); }
    catch(e) {
      storage='localstorage';
      try {const stored=localStorage.getItem(KEY);if(stored)data=normalise(JSON.parse(stored));}
      catch(err){console.warn('Yugor Desk: storage unavailable',err);storage='memory';}
      if(storage==='memory')setTimeout(()=>toast('Your data may not persist in this mode. Download a backup.'),800);
    }
  }
  function save() {
    const snapshot=JSON.stringify(data);
    writeQueue=writeQueue.catch(()=>{}).then(async()=>{
      try { if(storage==='indexeddb')await dbSet(JSON.parse(snapshot)); else if(storage==='localstorage')localStorage.setItem(KEY,snapshot); }
      catch(err) {console.error(err);toast('Could not save your data. Please create a backup!');}
    });
    return writeQueue;
  }
  function reminderPayload() {
    return data.plans.filter(p=>!p.done && p.reminder && p.reminder!=='none').map(p=>({
      id:p.id,title:p.title,due:p.due,dueTime:p.dueTime||'09:00',minutesBefore:Number(p.reminder)
    }));
  }
  async function syncReminders() {
    const bridge=window.YugorNativeReminders;
    if(!bridge?.isAvailable || !data.settings?.notificationsEnabled) return;
    try {await bridge.sync(reminderPayload());updateReminderStatus();}
    catch(e){console.warn('Yugor Desk: reminder scheduling failed',e);const el=$('#notification-message');if(el)el.textContent='Could not schedule reminders: '+e.message;}
  }
  function updateReminderStatus(){
    const bridge=window.YugorNativeReminders, mobile=!!bridge?.isAvailable, active=!!data.settings?.notificationsEnabled;
    const badge=$('#notification-badge'),btn=$('#btn-enable-reminders'),test=$('#btn-test-reminder'),message=$('#notification-message');
    if(!badge)return;
    badge.textContent=!mobile?'Android app required':active?'Enabled':'Disabled';
    btn.disabled=!mobile;btn.textContent=active?'Disable reminders':'Enable reminders';test.disabled=!mobile||!active;
    message.textContent=!mobile?'The web version cannot issue reminders when closed. Install the Android build for offline system notifications.':active?'Reminders are scheduled on this device. Android notification and alarm permissions affect delivery.':'Enable system notifications to receive reminders while the app is closed.';
  }
  async function toggleReminders(){
    const bridge=window.YugorNativeReminders;if(!bridge?.isAvailable)return;
    if(data.settings.notificationsEnabled){data.settings.notificationsEnabled=false;try{await bridge.clear();}catch(e){console.warn(e);}persist('Reminders disabled');return;}
    try {const ok=await bridge.enable();if(!ok){toast('Notifications were not permitted');updateReminderStatus();return;}
      data.settings.notificationsEnabled=true;persist('Reminders enabled');
    }catch(e){toast('Could not enable reminders: '+e.message);}
  }
  function persist(message='Saved') {save();renderAll();updateReminderStatus();syncReminders();toast(message);}
  function toast(message) {const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove('show'),2800);}
  function projectName(id) {return data.projects.find(p=>p.id===id)?.name || 'No project';}
  function projectColor(id) {return data.projects.find(p=>p.id===id)?.color || 'mint';}
  function fillProjectSelect(selector,all=false) {
    const select=$(selector);const current=select.value;
    select.innerHTML=(all?'<option value="all">All projects</option>':'<option value="">No project</option>') + data.projects.map(p=>`<option value="${h(p.id)}">${h(p.name)}</option>`).join('');
    if([...select.options].some(o=>o.value===current))select.value=current;
  }
  function fillCategorySelect(selector,all=false) {
    const el=$(selector), chosen=el.value;
    el.innerHTML=(all?'<option value="all">All categories</option>':'') + categoryEntries().map(([id,name])=>`<option value="${h(id)}">${h(name)}</option>`).join('');
    if([...el.options].some(o=>o.value===chosen))el.value=chosen;
  }
  function renderCategories() {
    const list=$('#category-settings-list');if(!list)return;
    list.innerHTML=categoryEntries().map(([id,name])=>{
      const used=data.entries.filter(e=>e.kind==='task'&&e.category===id).length + data.plans.filter(p=>p.logOnComplete&&p.category===id).length;
      const builtIn=Object.hasOwn(BUILTIN_CATEGORIES,id);
      return `<div class="category-row"><div class="category-row-text"><span class="category-name">${h(name)}</span><span class="muted small">${builtIn?'Default category':'Custom category'} · ${used} ${used===1?'linked item':'linked items'}</span></div>${builtIn?'<span class="category-fixed">Default</span>':`<button type="button" class="quiet-link" data-edit-category="${h(id)}" aria-label="Rename ${h(name)}">${icon('pen')} Edit</button><button type="button" class="icon-button category-delete" data-delete-category="${h(id)}" aria-label="Delete ${h(name)}">${icon('trash')}</button>`}</div>`;
    }).join('');
    $('#category-count').textContent=String(categoryEntries().length);
  }
  function openCategory(id='') {
    const c=(data.categories||[]).find(x=>x.id===id);
    $('#category-id').value=c?.id||'';
    $('#category-name').value=c?.name||'';
    $('#category-dialog-heading').textContent=c?'Rename category':'New category';
    showDialog('#category-dialog');
    $('#category-name').focus();
  }
  function saveCategory(event) {
    event.preventDefault();
    const id=$('#category-id').value,name=$('#category-name').value.trim();
    if(!name)return;
    if(categoryEntries().some(([key,label])=>key!==id&&label.toLowerCase()===name.toLowerCase())){toast('A category with this name already exists');return;}
    const existing=data.categories.find(c=>c.id===id);
    if(existing)existing.name=name;
    else {
      if(data.categories.length>=100){toast('Maximum of 100 custom categories');return;}
      data.categories.push({id:`cat-${makeId().replace(/[^a-zA-Z0-9-]/g,'').slice(0,90)}`,name});
    }
    $('#category-dialog').close();persist(existing?'Category renamed':'Category added');
  }
  function deleteCategory(id) {
    const cat=data.categories.find(c=>c.id===id);if(!cat)return;
    if(!confirm(`Delete category “${cat.name}”? Any linked journal and planned work will move to Other. Existing saved report snapshots will not change.`))return;
    data.entries.forEach(e=>{if(e.category===id)e.category='other';});
    data.plans.forEach(p=>{if(p.category===id)p.category='other';});
    data.categories=data.categories.filter(c=>c.id!==id);
    persist('Category removed; related work moved to Other');
  }
  function renderProfile() {
    const name=String(data.profile.name || 'Your profile').trim();
    const role=String(data.profile.role || 'Personal workspace').trim();
    const initial=Array.from(name)[0]?.toLocaleUpperCase() || 'Y';
    $('#avatar-initial').textContent=initial;
    $('#profile-initial').textContent=initial;
    $('#profile-display-name').textContent=name;
    $('#profile-display-role').textContent=role;
  }
  function renderAll() {
    renderProfile();renderCategories();
    fillCategorySelect('#journal-category',true);fillCategorySelect('#task-category');fillCategorySelect('#plan-category');
    fillProjectSelect('#journal-project',true);fillProjectSelect('#report-project',true);fillProjectSelect('#task-project');fillProjectSelect('#note-project');fillProjectSelect('#plan-project');fillProjectSelect('#plan-project-filter',true);
    renderHome();renderJournal();renderReport();renderSaved();renderProjects();renderPlanner();renderProjectDetail();
  }
  function navigate(page, {fromHistory=false, replace=false}={}) {
    if(page==='settings')page='profile';
    if(page.startsWith('project/')) {
      try {selectedProjectId=decodeURIComponent(page.slice('project/'.length));}catch {selectedProjectId='';}
      page='project-detail';
    }
    if(page==='project-detail' && !data.projects.some(p=>p.id===selectedProjectId))page='projects';
    if(!PAGE_NAMES[page])page='home';
    const before=currentPage;
    currentPage=page;
    $$('.page').forEach(el=>el.classList.toggle('active',el.id===`page-${page}`));
    $$('[data-page]').forEach(el=>{const active=el.dataset.page===(page==='project-detail'?'projects':page);el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
    const project=data.projects.find(p=>p.id===selectedProjectId);
    $('#topbar-page').textContent=page==='project-detail'?(project?.name||'Project'):PAGE_NAMES[page];
    window.scrollTo(0,0);
    const targetHash=page==='project-detail'?`#project/${encodeURIComponent(selectedProjectId)}`:`#${page}`;
    if(location.hash!==targetHash){
      if(fromHistory||replace)history.replaceState({yugor:true},'',targetHash);
      else history.pushState({yugor:true},'',targetHash);
    }
    if(page==='reports')renderReport();
    if(page==='project-detail')renderProjectDetail();
    if(before!==page)lastBackAttempt=0;
  }
  function handleBackNavigation() {
    const dialogs=$$('dialog[open]');
    if(dialogs.length){dialogs[dialogs.length-1].close();return false;}
    if(currentPage==='project-detail'){navigate('projects');return false;}
    if(currentPage!=='home'){navigate('home');return false;}
    const now=Date.now();
    if(now-lastBackAttempt<2300)return true;
    lastBackAttempt=now;toast('Press Back again to exit Yugor Desk');return false;
  }
  // Called by the Android @capacitor/app backButton listener. Returns true only
  // on a second Back press from Overview; native code then exits explicitly.
  window.YugorHandleBack=handleBackNavigation;
  function renderHome() {
    const month=localDate().slice(0,7);
    $('#home-month').textContent=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'}).format(new Date(month+'-01T12:00:00'));
    $('#stat-tasks').textContent=data.entries.filter(e=>e.kind==='task'&&e.date.startsWith(month)).length;
    $('#stat-notes').textContent=data.entries.filter(e=>e.kind==='note'&&e.date.startsWith(month)).length;
    $('#stat-reports').textContent=data.reports.length;
    $('#stat-projects').textContent=data.projects.length;
    renderHomePlans();
    renderEfficiency();
    const recent=[...data.entries].sort(byDate).slice(0,5);
    $('#recent-entries').innerHTML=recent.length?recent.map(e=>`<button class="activity-item" data-edit-${e.kind}="${h(e.id)}"><span class="activity-dot">${icon(e.kind==='task'?'check':'pen')}</span><span class="activity-main"><span class="activity-title" style="display:block">${h(e.title)}</span><span class="activity-meta">${h(projectName(e.projectId))} · ${h(prettyDate(e.date))}</span></span>${icon('arrow')}</button>`).join(''):emptyHtml('No entries yet','Log your first completed task to see it here and include it in a future report.','new-task');
  }
  function getEfficiencyBuckets() {
    // The percentage describes the share of planner tasks due in the period
    // that are currently marked completed. Work-log volume is shown separately.
    // Future-due tasks are excluded until their deadline arrives.
    const today=localDate();
    const currentMonth=today.slice(0,7);
    const taskEntries=data.entries.filter(e=>e.kind==='task' && e.date<=today);
    const duePlans=data.plans.filter(t=>t.due<=today);
    let descriptor='';
    let seeds=[];
    const addDate=(date,label,sub='')=>seeds.push({key:date,label,sub,type:'date',tip:prettyDate(date)});
    const addMonth=ym=>seeds.push({key:ym,label:new Intl.DateTimeFormat('en-US',{month:'short'}).format(new Date(ym+'-01T12:00:00')),sub:ym.slice(0,4),type:'month',tip:prettyMonth(ym)});
    if(efficiencyPeriod==='day') {
      descriptor=`Today · ${prettyDate(today)}`;
      addDate(today,'Today',prettyDate(today,{day:'numeric',month:'short'}));
    } else if (efficiencyPeriod==='week') {
      const from=dateShift(today,-6);
      descriptor=`Last 7 days · ${prettyDate(from,{day:'numeric',month:'short'})} – ${prettyDate(today,{day:'numeric',month:'short',year:'numeric'})}`;
      for(let i=0;i<7;i++) {
        const iso=dateShift(from,i);
        addDate(iso,new Intl.DateTimeFormat('en-US',{weekday:'short'}).format(new Date(iso+'T12:00:00')),String(Number(iso.slice(8,10))));
      }
    } else if (efficiencyPeriod==='month') {
      const totalDays=daysInMonth(currentMonth);
      descriptor=`${prettyMonth(currentMonth)} · grouped by week`;
      // Five compact weekly columns instead of 28–31 cramped daily bars.
      for(let start=1;start<=totalDays;start+=7) {
        const end=Math.min(start+6,totalDays);
        const from=`${currentMonth}-${String(start).padStart(2,'0')}`;
        const to=`${currentMonth}-${String(end).padStart(2,'0')}`;
        seeds.push({key:from,label:`${start}–${end}`,sub:'',type:'range',from,to,tip:`${prettyDate(from)} – ${prettyDate(to)}`});
      }
    } else if (efficiencyPeriod==='year') {
      const year=today.slice(0,4);
      descriptor=`${year} · grouped by month`;
      for(let m=1;m<=12;m++)addMonth(`${year}-${String(m).padStart(2,'0')}`);
    } else {
      const allDates=[...duePlans.map(t=>t.due),...taskEntries.map(e=>e.date)].filter(v=>/^\d{4}-\d\d-\d\d$/.test(String(v)));
      const earliest=allDates.length?allDates.sort()[0]:today;
      let from=monthKey(earliest)||currentMonth;
      let count=0, scan=from;
      while(scan<=currentMonth && count<=480){count++;scan=shiftMonthKey(scan,1);}
      if(count>36){
        descriptor=`All time · grouped by year · ${from.slice(0,4)}–${today.slice(0,4)}`;
        for(let year=Number(from.slice(0,4));year<=Number(today.slice(0,4));year++){
          seeds.push({key:String(year),label:String(year),sub:'',type:'year',tip:String(year)});
        }
      } else {
        descriptor=`All time · ${prettyMonth(from)} – ${prettyMonth(currentMonth)}`;
        while(from<=currentMonth){addMonth(from);from=shiftMonthKey(from,1);}
      }
    }
    const matches=(date,bucket)=>{
      if(bucket.type==='date')return date===bucket.key;
      if(bucket.type==='month')return monthKey(date)===bucket.key;
      if(bucket.type==='year')return String(date).slice(0,4)===bucket.key;
      return date>=bucket.from && date<=bucket.to;
    };
    const buckets=seeds.map(bucket=>{
      const plannedItems=duePlans.filter(t=>matches(t.due,bucket));
      const planned=plannedItems.length;
      const completed=plannedItems.filter(t=>t.done).length;
      const logged=taskEntries.filter(e=>matches(e.date,bucket)).length;
      return {...bucket,planned,completed,logged,rate:planned?Math.round(completed/planned*100):null};
    });
    const totals=buckets.reduce((acc,b)=>({planned:acc.planned+b.planned,completed:acc.completed+b.completed,logged:acc.logged+b.logged}),{planned:0,completed:0,logged:0});
    totals.rate=totals.planned?Math.round(totals.completed/totals.planned*100):null;
    return {buckets,totals,descriptor};
  }
  function renderEfficiency() {
    const {buckets,totals,descriptor}=getEfficiencyBuckets();
    $$('[data-eff-period]').forEach(btn=>{
      const active=btn.dataset.effPeriod===efficiencyPeriod;
      btn.classList.toggle('active',active);
      btn.setAttribute('aria-pressed',String(active));
    });
    $('#eff-rate').textContent=totals.rate===null?'—':`${totals.rate}%`;
    $('#eff-completed').textContent=totals.completed;
    $('#eff-planned').textContent=totals.planned;
    $('#eff-logged').textContent=totals.logged;
    $('#efficiency-caption').textContent=descriptor;
    $('#efficiency-detail').textContent=totals.planned ? `${totals.completed} of ${totals.planned} tasks due in this period are completed` : (totals.logged ? `${totals.logged} completed-work journal ${totals.logged===1?'entry':'entries'} · no planned tasks due` : 'No planned tasks due in this period');
    const chart=$('#efficiency-chart');
    const hasData=buckets.some(b=>b.planned||b.logged);
    if(!hasData){
      chart.innerHTML='<div class="chart-empty">No planned tasks due or work logged for this period.<br>Log a completed task or add a plan to see your activity.</div>';
      return;
    }
    chart.innerHTML=buckets.map(b=>{
      const displayRate=b.rate===null?'—':`${b.rate}%`;
      const hasValue=b.planned>0||b.logged>0;
      const height=b.planned?Math.max(b.rate,4):(b.logged?8:0);
      const details=`${b.tip}: ${b.completed} of ${b.planned} tasks due here marked completed; ${b.logged} journal work entries`;
      return `<article class="eff-bar${hasValue?'':' eff-bar-idle'}" title="${h(details)}" aria-label="${h(details)}"><div class="eff-bar-top">${b.logged?`${b.logged} logged`:' '}</div><div class="eff-bar-plot"><div class="eff-bar-track"><div class="eff-bar-fill${b.planned?'':' eff-bar-no-plans'}" style="height:${height}%">${b.rate!==null && b.rate>=20?`<span>${h(displayRate)}</span>`:''}</div></div></div><div class="eff-bar-label">${h(b.label)}</div><div class="eff-bar-sub">${h(b.planned?`${b.completed}/${b.planned}`:(b.logged?'Work log':'—'))}</div></article>`;
    }).join('');
  }
  function emptyHtml(title,desc,action=null){return `<div class="empty"><div class="empty-icon">${icon('spark')}</div><strong>${h(title)}</strong><p>${h(desc)}</p>${action?`<button class="btn secondary" data-action="${action}">${icon('plus')}Add entry</button>`:''}</div>`;}
  function renderJournal() {
    $$('#page-journal [data-tab]').forEach(t=>{const active=t.dataset.tab===journalType;t.classList.toggle('active',active);t.setAttribute('aria-selected',String(active));});
    const tasks=data.entries.filter(e=>e.kind==='task');const notes=data.entries.filter(e=>e.kind==='note');
    $('#count-tasks').textContent=tasks.length;$('#count-notes').textContent=notes.length;
    $('#journal-category').style.display=journalType==='task'?'':'none';
    const search=$('#journal-search').value.trim().toLocaleLowerCase('en-US');const project=$('#journal-project').value;const cat=$('#journal-category').value;
    const list=data.entries.filter(e=>e.kind===journalType && (project==='all'||e.projectId===project) && (journalType==='note'||cat==='all'||e.category===cat) && (!search||[e.title,e.description,e.body,projectName(e.projectId),...(e.links||[]).flatMap(l=>[l.label,l.url])].join(' ').toLocaleLowerCase('en-US').includes(search))).sort(byDate);
    $('#journal-entries').innerHTML=list.length?list.map(e=>{
      const links=e.kind==='task'?(e.links||[]).map(l=>{const url=safeUrl(l.url);return url?`<a class="entry-link" href="${h(url)}" target="_blank" rel="noopener noreferrer" title="${h(url)}">${icon('link')}${h(l.label||new URL(url).hostname)}</a>`:'';}).join(''):'';
      return `<article class="entry-card"><span class="entry-symbol ${e.kind==='note'?'note':''}">${icon(e.kind==='task'?'check':'pen')}</span><div class="entry-body"><h3 class="entry-title">${h(e.title)}</h3><div class="entry-meta"><span>${h(prettyDate(e.date))}</span><span class="meta-pill">${h(projectName(e.projectId))}</span>${e.kind==='task'?`<span class="meta-pill">${h(categoryLabel(e.category))}</span>`:''}</div>${e.kind==='note'?(e.body?`<div class="entry-desc md-content">${md(e.body)}</div>`:''):(e.description?`<div class="entry-desc md-content">${md(e.description)}</div>`:'')}${links?`<div class="entry-links">${links}</div>`:''}</div><button class="entry-edit" data-edit-${e.kind}="${h(e.id)}" aria-label="Edit entry ${h(e.title)}">${icon('pen')}</button></article>`;
    }).join(''):emptyHtml('No entries found',search||project!=='all'||cat!=='all'?'Try changing the filters or search terms.':(journalType==='task'?'Log a completed task, with its date, project, and links.':'Start a blank note or choose a template.'),search?null:journalType==='task'?'new-task':'new-note');
  }
  function renderProjects() {
    $('#projects-grid').innerHTML=data.projects.length?data.projects.map(p=>{
      const count=data.entries.filter(e=>e.projectId===p.id).length;const planned=data.plans.filter(t=>t.projectId===p.id&&!t.done).length;
      return `<article class="project-card"><button type="button" class="project-open" data-open-project="${h(p.id)}" aria-label="Open ${h(p.name)} project"><div class="project-icon stat-icon ${h(p.color)}">${icon('folder')}</div><div class="project-name">${h(p.name)}</div><div class="project-details">${count} ${plural(count,'entry','entries','entries')} · ${planned} open planned</div><span class="project-open-hint">Open project ${icon('arrow')}</span></button><div class="project-footer"><span class="muted small">Local project</span><button type="button" class="quiet-link" data-edit-project="${h(p.id)}">Edit ${icon('pen')}</button></div></article>`;
    }).join(''):emptyHtml('No projects yet','Create a project to organize your tasks and notes.');
  }
  function openProjectDetail(id) {
    if(!data.projects.some(p=>p.id===id))return;
    selectedProjectId=id;projectTab='all';navigate('project-detail');
  }
  function renderProjectDetail() {
    const p=data.projects.find(p=>p.id===selectedProjectId);
    if(!p)return;
    const plans=data.plans.filter(t=>t.projectId===p.id);
    const work=data.entries.filter(e=>e.projectId===p.id&&e.kind==='task');
    const notes=data.entries.filter(e=>e.projectId===p.id&&e.kind==='note');
    const allCount=plans.length+work.length+notes.length;
    $('#project-detail-heading').textContent=p.name;
    $('#project-detail-icon').className=`project-icon stat-icon ${p.color}`;
    $('#project-detail-subtitle').textContent='Your planned tasks, completed work, and notes, together.';
    $('#project-stat-open').textContent=plans.filter(t=>!t.done).length;
    $('#project-stat-done').textContent=plans.filter(t=>t.done).length;
    $('#project-stat-work').textContent=work.length;
    $('#project-stat-notes').textContent=notes.length;
    for(const [id,n] of [['all',allCount],['plans',plans.length],['work',work.length],['notes',notes.length]])$('#project-count-'+id).textContent=n;
    $$('.project-tab').forEach(b=>{const active=b.dataset.projectTab===projectTab;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    // A work-log entry linked to a planned task is also a real entry;
    // the tabs intentionally show both in their respective categories.
    const content=[];
    if(projectTab==='all'||projectTab==='plans') {
      const sorted=[...plans].sort((a,b)=>Number(a.done)-Number(b.done)||planSort(a,b));
      if(projectTab==='all')content.push(`<div class="project-group-header"><h3>Planned tasks</h3><span>${sorted.length}</span></div>`);
      if(sorted.length)content.push(`<div class="project-plan-list">${sorted.map(t=>drawPlan(t)).join('')}</div>`);
      else if(projectTab==='plans')content.push(emptyHtml('No planned tasks yet','Create a task with a deadline to see it inside this project.'));
      else content.push('<p class="project-group-empty">No planned tasks yet.</p>');
    }
    for(const kind of ['task','note']) {
      const tab=kind==='task'?'work':'notes';if(projectTab!=='all'&&projectTab!==tab)continue;
      const items=[...(kind==='task'?work:notes)].sort(byDate);
      if(projectTab==='all')content.push(`<div class="project-group-header"><h3>${kind==='task'?'Completed work':'Notes'}</h3><span>${items.length}</span></div>`);
      if(items.length)content.push(items.map(e=>{
        const links=e.kind==='task'?(e.links||[]).map(l=>safeUrl(l.url)?`<a class="entry-link" href="${h(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${icon('link')}${h(l.label||l.url)}</a>`:'').join(''):'';
        const preview=e.kind==='note'?e.body:e.description;
        return `<article class="project-entry"><div class="entry-symbol ${e.kind==='note'?'note':''}">${icon(e.kind==='task'?'check':'pen')}</div><div class="project-entry-main"><h3>${h(e.title)}</h3><div class="entry-meta"><span>${h(prettyDate(e.date))}</span>${e.kind==='task'?`<span class="meta-pill">${h(categoryLabel(e.category))}</span>`:''}</div>${preview?`<div class="project-entry-preview md-content">${md(preview)}</div>`:''}${links?`<div class="entry-links">${links}</div>`:''}</div><button type="button" class="entry-edit" data-edit-${e.kind}="${h(e.id)}" aria-label="Edit ${e.kind==='task'?'completed work':'note'}: ${h(e.title)}">${icon('pen')}</button></article>`;
      }).join(''));
      else if(projectTab===tab)content.push(emptyHtml(kind==='task'?'No completed work yet':'No notes yet',kind==='task'?'Log a finished task to keep your project history.':'Create a note or choose a template.'));
      else content.push(`<p class="project-group-empty">No ${kind==='task'?'completed work':'notes'} yet.</p>`);
    }
    $('#project-content-list').innerHTML=content.join('');
  }
  function plural(n,a,b,c){const q=Math.abs(n)%100,r=q%10;return (q>10&&q<20)?c:r===1?a:(r>=2&&r<=4)?b:c;}
  function readReportData() {
    const from=$('#report-from').value,to=$('#report-to').value,project=$('#report-project').value;
    const valid=!!from&&!!to&&from<=to;
    return {from,to,project,valid,entries:valid?data.entries.filter(e=>e.kind==='task'&&e.date>=from&&e.date<=to&&(project==='all'||e.projectId===project)).sort((a,b)=>a.date.localeCompare(b.date)):[],intro:$('#report-intro').value.trim(),outro:$('#report-outro').value.trim()};
  }
  function reportMarkdown(r) {
    if(!r.valid)return '';
    const lines=['# Activity report','',`**Name:** ${data.profile.name}`,`**Role:** ${data.profile.role}`,`**Reporting period:** ${prettyDate(r.from)} — ${prettyDate(r.to)}`];
    if(r.project!=='all')lines.push(`**Project:** ${projectName(r.project)}`);
    lines.push('');if(r.intro)lines.push(r.intro,'');lines.push('## Completed tasks','');
    for(const [key,label] of categoryEntries()){
      const entries=r.entries.filter(e=>e.category===key);
      if(!entries.length)continue;
      lines.push(`### ${label}`,'');
      for(const entry of entries) {
        lines.push(`- **${entry.title}** (${prettyDate(entry.date)})`);
        if(entry.description)lines.push(...entry.description.split('\n').map(line=>`  ${line}`));
        for(const link of entry.links||[]){const url=safeUrl(link.url);if(url)lines.push(`  - [${(link.label||url).replace(/[\[\]]/g,'')}](${url.replace(/\)/g,'%29')})`);}
      }
      lines.push('');
    }
    if(!r.entries.length)lines.push('_No completed tasks found for this period._','');
    if(r.outro)lines.push('## Summary and next steps','',r.outro,'');
    return lines.join('\n').trim()+'\n';
  }
  function reportHtml(r) {
    if(!r.valid)return '<p class="doc-empty">Choose valid dates: the start cannot be later than the end.</p>';
    let html=`<div class="doc-label">WORK REPORT</div><h3>Activity report</h3><div class="doc-meta"><div><b>Name:</b> ${h(data.profile.name)}</div><div><b>Role:</b> ${h(data.profile.role)}</div><div><b>Reporting period:</b> ${h(prettyDate(r.from))} — ${h(prettyDate(r.to))}</div>${r.project!=='all'?`<div><b>Project:</b> ${h(projectName(r.project))}</div>`:''}</div>`;
    if(r.intro)html+=`<section class="doc-section"><div class="md-content">${md(r.intro)}</div></section>`;
    html+='<section class="doc-section"><h4>Completed tasks</h4></section>';
    for(const [key,label] of categoryEntries()) {
      const entries=r.entries.filter(e=>e.category===key);if(!entries.length)continue;
      html+=`<section class="doc-section"><h4>${h(label)}</h4><ul>`;
      for(const entry of entries) {
        html+=`<li><b>${h(entry.title)}</b> <span style="color:#a1b8b0">(${h(prettyDate(entry.date))})</span>${entry.description?`<div class="md-content">${md(entry.description)}</div>`:''}`;
        const links=(entry.links||[]).filter(l=>safeUrl(l.url));
        if(links.length)html+=`<div>${links.map(l=>`<a href="${h(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${h(l.label||l.url)}</a>`).join(' · ')}</div>`;
        html+='</li>';
      }
      html+='</ul></section>';
    }
    if(!r.entries.length)html+='<p class="doc-empty">No completed tasks in this period. Add them to your journal and they will appear here automatically.</p>';
    if(r.outro)html+=`<section class="doc-section"><h4>Summary and next steps</h4><div class="md-content">${md(r.outro)}</div></section>`;
    return html;
  }
  function renderReport() {
    const r=readReportData();$('#report-preview').innerHTML=reportHtml(r);generatedMarkdown=reportMarkdown(r);
    ['#btn-report-save','#btn-report-copy','#btn-report-download'].forEach(s=>$(s).disabled=!r.valid);
  }
  function renderSaved() {
    const list=[...data.reports].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    $('#saved-reports').innerHTML=list.length?list.map(r=>`<article class="saved-item"><span class="saved-symbol">${icon('file')}</span><div class="saved-main"><strong>${h(r.title)}</strong><small>Saved: ${h(prettyDate(r.date?.slice(0,10)||r.createdAt?.slice(0,10)))}</small></div><button class="btn subtle" data-edit-saved="${h(r.id)}">Open</button></article>`).join(''):emptyHtml('No saved reports yet','Choose a date range, review the preview, and select “Save snapshot”.');
  }
  function addLinkRow(label='',url='') {
    const row=document.createElement('div');row.className='link-row';
    row.innerHTML=`<input class="link-label" aria-label="Link label" placeholder="Label (e.g. circle)" value="${h(label)}" maxlength="300"><input class="link-url" aria-label="Link URL" placeholder="https://..." value="${h(url)}" maxlength="2000"><button type="button" class="icon-button" data-remove-link aria-label="Remove link">${icon('close')}</button>`;
    $('#task-links').append(row);
  }
  function showDialog(id){$(id).showModal();const area=$(id)?.querySelector('textarea[data-markdown-editor]');if(area)refreshMarkdownPreview(area);}
  function openTask(id=null,projectId=null) {
    $('#task-form').reset();$('#task-links').innerHTML='';const e=data.entries.find(e=>e.id===id&&e.kind==='task');
    $('#task-modal-title').textContent=e?'Edit completed task':'New completed task';$('#task-id').value=e?.id||'';
    $('#task-title').value=e?.title||'';$('#task-date').value=e?.date||localDate();$('#task-category').value=validCategory(e?.category)?e.category:'translation';
    $('#task-project').value=e?.projectId??projectId??'kyodo';$('#task-description').value=e?.description||'';$('#delete-task').hidden=!e;
    (e?.links||[]).forEach(l=>addLinkRow(l.label,l.url));showDialog('#task-dialog');
  }
  function saveTask(event) {
    event.preventDefault();const id=$('#task-id').value,old=data.entries.find(e=>e.id===id);
    const links=[];for(const row of $$('#task-links .link-row')) {
      const label=row.querySelector('.link-label').value.trim(),raw=row.querySelector('.link-url').value.trim();
      if(!raw&&!label)continue;
      const url=safeUrl(raw);if(!url){toast('Please enter a valid http:// or https:// URL.');row.querySelector('.link-url').focus();return;}
      links.push({label,url});
    }
    const e={id:old?.id||makeId(),kind:'task',title:$('#task-title').value.trim(),description:$('#task-description').value.trim(),date:$('#task-date').value,category:validCategory($('#task-category').value)?$('#task-category').value:'other',projectId:$('#task-project').value,links,body:'',template:'',createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),sourcePlanId:old?.sourcePlanId||''};
    if(!e.title)return;if(old)Object.assign(old,e);else data.entries.push(e);
    $('#task-dialog').close();persist(old?'Task updated':'Work added to journal');
  }
  function openNote(id=null,projectId=null) {
    $('#note-form').reset();const e=data.entries.find(e=>e.id===id&&e.kind==='note');
    $('#note-modal-title').textContent=e?'Edit note':'New note';$('#note-id').value=e?.id||'';$('#note-title').value=e?.title||'';
    $('#note-date').value=e?.date||localDate();$('#note-project').value=e?.projectId||projectId||'';$('#note-template').value=e?.template||'free';
    $('#note-body').value=e?.body||'';$('#delete-note').hidden=!e;showDialog('#note-dialog');
  }
  function saveNote(event) {
    event.preventDefault();const id=$('#note-id').value,old=data.entries.find(e=>e.id===id);
    const e={id:old?.id||makeId(),kind:'note',title:$('#note-title').value.trim(),body:$('#note-body').value,description:'',date:$('#note-date').value,category:'other',projectId:$('#note-project').value,template:$('#note-template').value,links:[],createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
    if(!e.title)return;if(old)Object.assign(old,e);else data.entries.push(e);
    $('#note-dialog').close();journalType='note';persist(old?'Note updated':'Note saved');
  }
  function openProject(id=null) {
    $('#project-form').reset();const p=data.projects.find(p=>p.id===id);
    $('#project-modal-title').textContent=p?'Edit project':'New project';$('#project-id').value=p?.id||'';
    $('#project-name').value=p?.name||'';$('#project-color').value=p?.color||'mint';$('#delete-project').hidden=!p;showDialog('#project-dialog');
  }
  function saveProject(event) {
    event.preventDefault();const id=$('#project-id').value,p=data.projects.find(p=>p.id===id);
    if(p){p.name=$('#project-name').value.trim();p.color=$('#project-color').value;}
    else data.projects.push({id:makeId(),name:$('#project-name').value.trim(),color:$('#project-color').value});
    $('#project-dialog').close();persist('Project saved');if(currentPage==='project-detail')navigate('project-detail');
  }
  function openSaved(id) {
    const r=data.reports.find(r=>r.id===id);if(!r)return;
    $('#saved-id').value=r.id;$('#saved-title').value=r.title;$('#saved-body').value=r.body;showDialog('#saved-dialog');
  }
  function saveSaved(e) {
    e.preventDefault();const r=data.reports.find(r=>r.id===$('#saved-id').value);if(!r)return;
    r.title=$('#saved-title').value.trim();r.body=$('#saved-body').value;$('#saved-dialog').close();persist('Report updated');
  }
  function download(content,filename,type='text/plain;charset=utf-8') {
    const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function fileSlug(s) {return String(s||'report').toLowerCase().replace(/[^\p{L}\p{N}-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,75)||'report';}
  async function copyText(value){try{await navigator.clipboard.writeText(value);toast('Text copied');}catch{const area=document.createElement('textarea');area.value=value;document.body.append(area);area.select();const ok=document.execCommand('copy');area.remove();toast(ok?'Text copied':'Could not copy text. Please download the file.');}}
  // Planned tasks are separate from completed work. Only opted-in plans become journal entries.
  function dateShift(iso,days) {
    const [y,m,d]=iso.split('-').map(Number);const dt=new Date(y,m-1,d+days,12);
    return localDate(dt);
  }
  function planSort(a,b) {
    return a.due.localeCompare(b.due) || ({high:0,normal:1,low:2}[a.priority]-{high:0,normal:1,low:2}[b.priority]) || a.title.localeCompare(b.title);
  }
  function drawPlan(t,{compact=false}={}) {
    const today=localDate(),overdue=!t.done&&t.due<today;
    const state=t.done?'Done':(overdue?'Overdue':t.priority==='high'?'High priority':prettyDate(t.due,{day:'numeric',month:'short'}));
    const link=safeUrl(t.linkUrl);
    return `<article class="plan-task ${t.done?'is-done':''}">
      <button class="plan-check ${t.done?'checked':''}" data-plan-toggle="${h(t.id)}" aria-label="${t.done?'Mark as not done':'Mark as done'}: ${h(t.title)}" title="${t.done?'Mark as open':'Complete task'}">${t.done?icon('check'):''}</button>
      <div class="plan-task-main"><div class="plan-task-title">${h(t.title)}</div><div class="plan-task-meta"><span>${h(prettyDate(t.due,{day:'numeric',month:'short',year:'numeric'}))}</span><span class="mini-divider">·</span><span>${h(projectName(t.projectId))}</span><span class="task-state ${overdue?'is-overdue':t.done?'is-complete':t.priority==='high'?'is-important':''}">${h(state)}</span></div>${t.reminder!=='none'?`<span class="plan-reminder-tag">Reminder · ${h(t.dueTime||'09:00')}</span>`:''}${!compact&&t.description?`<div class="plan-description md-content">${md(t.description)}</div>`:''}${!compact&&link?`<a class="entry-link" href="${h(link)}" target="_blank" rel="noopener noreferrer">${icon('link')}${h(t.linkLabel||'Reference')}</a>`:''}${!compact&&t.linkedEntryId?`<span class="log-linked">${icon('check')} Recorded in journal</span>`:''}</div>
      <button class="entry-edit" data-edit-plan="${h(t.id)}" aria-label="Edit planned task: ${h(t.title)}">${icon('pen')}</button>
    </article>`;
  }
  function renderHomePlans() {
    const upcoming=[...data.plans].filter(t=>!t.done).sort(planSort).slice(0,4);
    $('#home-plans').innerHTML=upcoming.length?upcoming.map(t=>drawPlan(t,{compact:true})).join(''):emptyHtml('Your schedule is clear','Add a planned task to see your upcoming work here.','new-plan');
  }
  function renderPlanner() {
    const today=localDate(),nextWeek=dateShift(today,7);
    $('#plan-open-count').textContent=data.plans.filter(t=>!t.done).length;
    $('#plan-soon-count').textContent=data.plans.filter(t=>!t.done&&t.due>=today&&t.due<=nextWeek).length;
    $('#plan-done-count').textContent=data.plans.filter(t=>t.done).length;
    const [year,month]=shownMonth.split('-').map(Number),first=new Date(year,month-1,1,12);
    $('#calendar-month').textContent=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric'}).format(first);
    const cells=[],offset=(first.getDay()+6)%7;
    for(let i=0;i<offset;i++)cells.push('<div class="calendar-blank" aria-hidden="true"></div>');
    const days=new Date(year,month,0).getDate();
    const counts={};for(const task of data.plans){if(!task.due.startsWith(shownMonth))continue;
      counts[task.due]??={open:0,done:0};counts[task.due][task.done?'done':'open']++;
    }
    for(let d=1;d<=days;d++) {
      const date=`${shownMonth}-${String(d).padStart(2,'0')}`,countsForDay=counts[date]||{open:0,done:0};
      const classes=['calendar-day',date===today?'is-today':'',date===selectedDay?'selected':''].filter(Boolean).join(' ');
      cells.push(`<button class="${classes}" data-calendar-day="${date}" aria-label="${h(prettyDate(date))}, ${countsForDay.open} open and ${countsForDay.done} completed" aria-pressed="${date===selectedDay}"><span class="day-number">${d}</span><span class="day-dots">${countsForDay.open?'<i class="legend-dot mint-dot"></i>':''}${countsForDay.done?'<i class="legend-dot done-dot"></i>':''}</span></button>`);
    }
    $('#calendar-grid').innerHTML=cells.join('');
    $('#selected-day-title').textContent=prettyDate(selectedDay,{weekday:'long',day:'numeric',month:'long'});
    const selected=[...data.plans].filter(t=>t.due===selectedDay).sort((a,b)=>Number(a.done)-Number(b.done)||planSort(a,b));
    $('#selected-day-tasks').innerHTML=selected.length?selected.map(t=>drawPlan(t)).join(''):emptyHtml('Nothing scheduled','Select another day or add a task to this date.');
    const search=$('#plan-search').value.trim().toLowerCase(),status=$('#plan-status').value,project=$('#plan-project-filter').value;
    const all=[...data.plans].filter(t=>(status==='all'||status==='open'&&!t.done||status==='done'&&t.done||status==='overdue'&&!t.done&&t.due<today)&&
      (project==='all'||t.projectId===project)&&
      (!search||[t.title,t.description,projectName(t.projectId),t.linkLabel].join(' ').toLowerCase().includes(search)));
    all.sort((a,b)=>status==='all'?Number(a.done)-Number(b.done)||planSort(a,b):planSort(a,b));
    $('#all-plans').innerHTML=all.length?all.map(t=>drawPlan(t)).join(''):emptyHtml('No matching tasks',data.plans.length?'Change the filters to see more tasks.':'Create your first planned task to get started.','new-plan');
  }
  function changeMonth(offset) {
    const [year,month]=shownMonth.split('-').map(Number);
    const next=new Date(year,month-1+offset,1,12);
    shownMonth=localDate(next).slice(0,7);
    selectedDay=shownMonth+'-01';renderPlanner();
  }
  function openPlan(id=null,day=null,projectId=null) {
    $('#plan-form').reset();const t=data.plans.find(x=>x.id===id);
    $('#plan-modal-title').textContent=t?'Edit planned task':'New planned task';
    $('#plan-id').value=t?.id||'';$('#plan-title').value=t?.title||'';
    $('#plan-due').value=t?.due||day||selectedDay||localDate();$('#plan-time').value=t?.dueTime||'09:00';$('#plan-reminder').value=t?.reminder||'none';
    $('#plan-priority').value=t?.priority||'normal';$('#plan-project').value=t?.projectId||projectId||'';
    $('#plan-description').value=t?.description||'';$('#plan-link-url').value=t?.linkUrl||'';
    $('#plan-link-label').value=t?.linkLabel||'';$('#plan-log').checked=t?.logOnComplete||false;
    $('#plan-category').value=validCategory(t?.category)?t.category:'translation';$('#plan-category-field').hidden=!$('#plan-log').checked;
    $('#plan-linked-info').hidden=!t?.linkedEntryId;
    $('#delete-plan').hidden=!t;
    showDialog('#plan-dialog');
  }
  function syncWorkLog(t) {
    // Never auto-delete journal entries; snapshots and work history must be stable.
    if (!t.done||!t.logOnComplete||t.linkedEntryId) return false;
    const old=data.entries.find(e=>e.kind==='task'&&e.sourcePlanId===t.id);
    if(old){t.linkedEntryId=old.id;return false;}
    const now=new Date().toISOString(),id=makeId(),date=t.completedAt?.slice(0,10)||localDate();
    data.entries.push({id,kind:'task',title:t.title,description:t.description,date,
      category:t.category,projectId:t.projectId,links:safeUrl(t.linkUrl)?[{label:t.linkLabel||'Reference',url:safeUrl(t.linkUrl)}]:[],
      body:'',template:'',sourcePlanId:t.id,createdAt:now,updatedAt:now});
    t.linkedEntryId=id;return true;
  }
  function togglePlan(id) {
    const t=data.plans.find(x=>x.id===id);if(!t)return;
    t.done=!t.done;t.completedAt=t.done?localDate():'';t.updatedAt=new Date().toISOString();
    const logged=syncWorkLog(t);
    persist(t.done?(logged?'Completed and recorded in journal':'Task completed'):'Task reopened; journal records kept');
  }
  function savePlan(e) {
    e.preventDefault();const id=$('#plan-id').value,old=data.plans.find(x=>x.id===id),raw=$('#plan-link-url').value.trim();
    const link=raw?safeUrl(raw):null;
    if(raw&&!link){toast('Please enter a valid http:// or https:// link');$('#plan-link-url').focus();return;}
    const now=new Date().toISOString();
    const t={id:old?.id||makeId(),title:$('#plan-title').value.trim(),due:$('#plan-due').value,priority:$('#plan-priority').value,
      projectId:$('#plan-project').value,dueTime:$('#plan-time').value||'09:00',reminder:$('#plan-reminder').value,description:$('#plan-description').value.trim(),linkUrl:link||'',linkLabel:$('#plan-link-label').value.trim(),
      logOnComplete:$('#plan-log').checked,category:validCategory($('#plan-category').value)?$('#plan-category').value:'other',done:old?.done||false,
      completedAt:old?.completedAt||'',linkedEntryId:old?.linkedEntryId||'',createdAt:old?.createdAt||now,updatedAt:now};
    if(!t.title||!t.due)return;
    if(old)Object.assign(old,t);else data.plans.push(t);
    const logged=syncWorkLog(t);
    $('#plan-dialog').close();selectedDay=t.due;shownMonth=t.due.slice(0,7);
    persist(logged?'Task saved and recorded in journal':'Planned task saved');
  }

  const MD_TOOLS=[['bold','Bold','**','**'],['italic','Italic','*','*'],['heading','Heading','## ',''],['list','List','- ',''],['quote','Quote','> ',''],['code','Inline code','`','`'],['link','Link','[','](https://example.com)']];
  function refreshMarkdownPreview(area) {
    if(!area)return;
    const box=document.getElementById('md-preview-'+area.id);
    if(box && !box.hidden)box.innerHTML=md(area.value);
  }
  function setupMarkdownEditors(){
    for(const id of ['note-body','task-description','plan-description','saved-body']){
      const area=document.getElementById(id);if(!area)continue;
      area.dataset.markdownEditor='true';
      const wrapper=document.createElement('div');wrapper.className='md-editor-tools';wrapper.setAttribute('role','toolbar');wrapper.setAttribute('aria-label','Markdown formatting');
      wrapper.innerHTML=MD_TOOLS.map(([key,label])=>`<button type="button" class="md-tool" data-md-action="${key}" data-md-target="${id}" title="${label}" aria-label="${label}">${key==='bold'?'<b>B</b>':key==='italic'?'<i>I</i>':key==='heading'?'H2':key==='list'?'☷':key==='quote'?'❞':key==='code'?'&lt;/&gt;':'🔗'}</button>`).join('')+`<button type="button" class="md-toggle" data-md-preview="${id}" aria-pressed="false">Preview</button>`;
      const preview=document.createElement('div');preview.className='md-preview md-content';preview.id='md-preview-'+id;preview.hidden=true;
      const label=area.closest('label');label.insertAdjacentElement('afterend',wrapper);wrapper.insertAdjacentElement('afterend',preview);
      area.addEventListener('input',()=>refreshMarkdownPreview(area));
    }
  }
  function insertMarkdown(id,key){
    const area=document.getElementById(id);if(!area)return;
    const tool=MD_TOOLS.find(x=>x[0]===key);if(!tool)return;
    const [, ,before,after]=tool;
    const a=area.selectionStart,b=area.selectionEnd;
    const selected=area.value.slice(a,b)||({'bold':'bold text','italic':'italic text','heading':'Heading','list':'List item','quote':'Quote','code':'code','link':'link text'}[key]||'text');
    const insertion=before+selected+after;
    area.setRangeText(insertion,a,b,'select');
    area.focus();
    area.setSelectionRange(a+before.length,a+before.length+selected.length);
    area.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function toggleMarkdownPreview(id,button){
    const preview=document.getElementById('md-preview-'+id);
    const area=document.getElementById(id);
    if(!preview||!area)return;
    preview.hidden=!preview.hidden;
    button.setAttribute('aria-pressed',String(!preview.hidden));
    button.textContent=preview.hidden?'Preview':'Hide preview';
    refreshMarkdownPreview(area);
  }
  function bindEvents() {
    document.addEventListener('click',event=>{
      const btn=event.target.closest('button');if(!btn)return;
      if(btn.dataset.mdAction){insertMarkdown(btn.dataset.mdTarget,btn.dataset.mdAction);return;}
      if(btn.dataset.mdPreview){toggleMarkdownPreview(btn.dataset.mdPreview,btn);return;}
      if(btn.dataset.page)navigate(btn.dataset.page);
      if(btn.dataset.go)navigate(btn.dataset.go);
      if(btn.dataset.action==='new-task')openTask();
      if(btn.dataset.action==='new-note')openNote();
      if(btn.dataset.effPeriod){efficiencyPeriod=btn.dataset.effPeriod;renderEfficiency();}
      if(btn.dataset.action==='new-project')openProject();
      if(btn.dataset.action==='new-plan')openPlan(null,localDate());
      if(btn.dataset.action==='new-plan-on-day')openPlan(null,selectedDay);
      if(btn.dataset.editPlan)openPlan(btn.dataset.editPlan);
      if(btn.dataset.planToggle)togglePlan(btn.dataset.planToggle);
      if(btn.dataset.calendarDay){selectedDay=btn.dataset.calendarDay;renderPlanner();}
      if(btn.dataset.calendarPrev!==undefined)changeMonth(-1);
      if(btn.dataset.calendarNext!==undefined)changeMonth(1);
      if(btn.dataset.calendarToday!==undefined){selectedDay=localDate();shownMonth=selectedDay.slice(0,7);renderPlanner();}
      if(btn.dataset.tab){journalType=btn.dataset.tab;renderJournal();}
      if(btn.dataset.editTask)openTask(btn.dataset.editTask);
      if(btn.dataset.editNote)openNote(btn.dataset.editNote);
      if(btn.dataset.openProject)openProjectDetail(btn.dataset.openProject);
      if(btn.dataset.projectTab){projectTab=btn.dataset.projectTab;renderProjectDetail();}
      if(btn.dataset.projectEdit!==undefined && selectedProjectId)openProject(selectedProjectId);
      if(btn.dataset.projectReport!==undefined && selectedProjectId){navigate('reports');$('#report-project').value=selectedProjectId;renderReport();}
      if(btn.dataset.projectAdd && selectedProjectId){
        if(btn.dataset.projectAdd==='plan')openPlan(null,localDate(),selectedProjectId);
        if(btn.dataset.projectAdd==='work')openTask(null,selectedProjectId);
        if(btn.dataset.projectAdd==='note')openNote(null,selectedProjectId);
      }
      if(btn.dataset.editProject)openProject(btn.dataset.editProject);
      if(btn.dataset.action==='new-category')openCategory();
      if(btn.dataset.editCategory)openCategory(btn.dataset.editCategory);
      if(btn.dataset.deleteCategory)deleteCategory(btn.dataset.deleteCategory);
      if(btn.dataset.editSaved)openSaved(btn.dataset.editSaved);
      if(btn.dataset.close!==undefined)btn.closest('dialog')?.close();
      if(btn.dataset.removeLink!==undefined)btn.closest('.link-row')?.remove();
    });
    $$('.modal').forEach(d=>d.addEventListener('click',e=>{if(e.target===d)d.close();}));
    $('#journal-search').addEventListener('input',renderJournal);
    $('#journal-project').addEventListener('change',renderJournal);
    $('#journal-category').addEventListener('change',renderJournal);
    ['#report-from','#report-to','#report-project','#report-intro','#report-outro'].forEach(sel=>$(sel).addEventListener('input',renderReport));
    $('#add-task-link').addEventListener('click',()=>addLinkRow());
    $('#plan-form').addEventListener('submit',savePlan);
    $('#btn-enable-reminders').addEventListener('click',toggleReminders);
    $('#btn-test-reminder').addEventListener('click',async()=>{try{await window.YugorNativeReminders.test();toast('Test reminder scheduled in 10 seconds');}catch(e){toast('Could not schedule test reminder: '+e.message);}});
    $('#plan-log').addEventListener('change',()=>$('#plan-category-field').hidden=!$('#plan-log').checked);
    ['#plan-search','#plan-status','#plan-project-filter'].forEach(sel=>$(sel).addEventListener('input',renderPlanner));
    $('#delete-plan').addEventListener('click',()=>{
      const id=$('#plan-id').value;if(!confirm('Delete this planned task? Any linked journal entry will stay.'))return;
      data.plans=data.plans.filter(t=>t.id!==id);$('#plan-dialog').close();persist('Planned task deleted; journal entries kept');
    });
    $('#task-form').addEventListener('submit',saveTask);
    $('#note-form').addEventListener('submit',saveNote);
    $('#project-form').addEventListener('submit',saveProject);
    $('#category-form').addEventListener('submit',saveCategory);
    $('#saved-form').addEventListener('submit',saveSaved);
    $('#note-template').addEventListener('change',e=>{
      const next=TEMPLATES[e.target.value]||'',box=$('#note-body');
      if(box.value.trim()&&!confirm('Replace the current text with the selected template?')){e.target.value='free';return;}
      box.value=next;refreshMarkdownPreview(box);
    });
    $('#delete-task').addEventListener('click',()=>{
      const id=$('#task-id').value;if(!confirm('Delete this completed task from your journal?'))return;
      data.entries=data.entries.filter(e=>e.id!==id);data.plans.forEach(t=>{if(t.linkedEntryId===id)t.linkedEntryId='';});$('#task-dialog').close();persist('Task deleted');
    });
    $('#delete-note').addEventListener('click',()=>{
      const id=$('#note-id').value;if(!confirm('Delete this note?'))return;
      data.entries=data.entries.filter(e=>e.id!==id);$('#note-dialog').close();persist('Note deleted');
    });
    $('#delete-project').addEventListener('click',()=>{
      const id=$('#project-id').value;if(!confirm('Delete this project? Its entries will stay in the journal without a project.'))return;
      data.projects=data.projects.filter(p=>p.id!==id);data.entries.forEach(e=>{if(e.projectId===id)e.projectId='';});data.plans.forEach(t=>{if(t.projectId===id)t.projectId='';});
      $('#project-dialog').close();persist('Project deleted; entries kept');if(currentPage==='project-detail'&&selectedProjectId===id)navigate('projects');
    });
    $('#delete-saved').addEventListener('click',()=>{
      if(!confirm('Delete this saved report? Your journal entries will remain.'))return;
      data.reports=data.reports.filter(r=>r.id!==$('#saved-id').value);$('#saved-dialog').close();persist('Report deleted');
    });
    $('#btn-report-save').addEventListener('click',()=>{
      const r=readReportData();if(!r.valid)return;
      const title=`Activity report · ${prettyDate(r.from,{day:'numeric',month:'short'})} — ${prettyDate(r.to,{day:'numeric',month:'short',year:'numeric'})}`;
      data.reports.push({id:makeId(),title,body:generatedMarkdown,date:localDate(),createdAt:new Date().toISOString()});
      persist('Report snapshot saved');
    });
    $('#btn-report-copy').addEventListener('click',()=>copyText(generatedMarkdown));
    $('#btn-report-download').addEventListener('click',()=>download(generatedMarkdown,`report-${$('#report-from').value}-${$('#report-to').value}.md`,'text/markdown;charset=utf-8'));
    $('#download-saved').addEventListener('click',()=>download($('#saved-body').value,`${fileSlug($('#saved-title').value)}.md`,'text/markdown;charset=utf-8'));
    $('#profile-form').addEventListener('submit',e=>{e.preventDefault();data.profile.name=$('#profile-name').value.trim();data.profile.role=$('#profile-role').value.trim();persist('Profile saved');});
    $('#btn-export-backup').addEventListener('click',()=>{download(JSON.stringify({...data,exportedAt:new Date().toISOString()},null,2),`yugor-desk-backup-${localDate()}.json`,'application/json;charset=utf-8');toast('Backup downloaded');});
    $('#btn-import-backup').addEventListener('click',()=>$('#backup-file').click());
    $('#backup-file').addEventListener('change',async e=>{
      const file=e.target.files?.[0];if(!file)return;
      try {if(file.size>20*1024*1024)throw new Error('File is too large (maximum 20 MB)');const imported=normalise(JSON.parse(await file.text()));
        if(!confirm(`Restore data from “${file.name}”? All current entries and projects will be REPLACED by the backup.`))return;
        data=imported;await save();renderAll();updateReminderStatus();syncReminders();$('#profile-name').value=data.profile.name;$('#profile-role').value=data.profile.role;toast('Backup restored');
      }catch(err){toast('Could not import backup: '+err.message);}finally{e.target.value='';}
    });
    window.addEventListener('hashchange',()=>navigate(location.hash.slice(1),{fromHistory:true}));
    window.addEventListener('popstate',()=>navigate(location.hash.slice(1),{fromHistory:true}));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){updateReminderStatus();syncReminders();}});
  }
  async function init(){
    await load();setupMarkdownEditors();bindEvents();
    const now=new Date();$('#current-date').textContent=new Intl.DateTimeFormat('en-US',{day:'numeric',month:'long'}).format(now);
    $('#report-from').value=localDate(new Date(now.getFullYear(),now.getMonth(),1));$('#report-to').value=localDate();
    $('#profile-name').value=data.profile.name;$('#profile-role').value=data.profile.role;
    renderAll();navigate(location.hash.slice(1)||'home',{replace:true});updateReminderStatus();syncReminders();
    window.addEventListener('yugor-native-ready',()=>{updateReminderStatus();syncReminders();});
    if('serviceWorker' in navigator&&['https:','http:'].includes(location.protocol))navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }
  init().catch(err=>{console.error(err);toast('The app could not load. Please refresh this page.');});
})();
