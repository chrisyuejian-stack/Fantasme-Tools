(async () => {
await window.FQCloud?.ready;
if(window.FQCloud)await window.FQCloud.bridgeReady();
  const bridge=window.FQStudioBridge;
  if(!bridge)return;
  const api='/api/studio-ai/';
  const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const list=x=>Array.isArray(x)?x:[];
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const compact=(s,n)=>String(s??'').trim().slice(0,n);
  const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:'';}catch(_){return '';}};
  const svg=(path,fill=false)=>`<svg viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="${fill?'none':'currentColor'}" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const spark=svg('M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9zM19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z',true);
  const close=svg('m6 6 12 12M18 6 6 18');
  const reset=svg('M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4');
  const check=svg('M5 12l4 4 10-10');
  const sendIcon=svg('m4 12 16-8-6 16-2.5-6.5z',true);
  const wx=bridge.kind==='wx';
  const blockNames={p:'段落',h:'小标题',lead:'导语',table:'表格',keys:'划重点',list:'分条列表',quote:'金句',note:'小注',img:'图片',pair:'双图',cta:'咨询卡片',div:'分隔线'};
  const tasks=wx?[
    ['topic','讨论选题','一起讨论本期公众号的选题和切入角度。'],
    ['outline','设计结构','根据当前选题和文章设计一份可采纳的结构。'],
    ['draft','生成图文','按当前选题和已经采纳的文章结构生成待审文案和表格。'],
    ['image','找配图','按当前选题找相关配图，并说明建议插入位置。'],
    ['edit','调整卡片','']
  ]:[
    ['references','找相似方案','结合当前学生和咨询内容，查找相似方案及团队模版。'],
    ['plan','规划学习阶段','根据当前学生情况、专业和申请季规划学习阶段及课程。'],
    ['quote','核算课程报价','按当前的方案和课量重新计算报价。'],
    ['verify','核对申请节点','按当前方案核对目标院校的申请节点。']
  ];
  const root=document.createElement('div');root.className='studio-root';
  root.innerHTML=`<button class="mock-fab" aria-expanded="false">${spark}AI 助手</button>
  <section class="mock-ai" hidden aria-label="${wx?'公众号':'学生方案'}助手">
   <header class="mock-head"><div class="mock-mark">${spark}</div><div class="mock-title"><h2>${wx?'公众号':'学生方案'}助手</h2><div data-sub>当前编辑器</div></div><button class="mock-icon" data-reset title="新对话" aria-label="新对话">${reset}</button><button class="mock-icon" data-close title="收起" aria-label="收起">${close}</button></header>
   <div class="studio-scope" data-scope hidden></div><div class="mock-body studio-log" aria-live="polite"></div>
   <div class="mock-tasks studio-tasks">${tasks.map(([id,label])=>`<button data-task="${id}">${label}</button>`).join('')}</div>
   <form class="mock-input"><div class="mock-options"><span>DeepSeek</span><div class="mock-model" aria-label="模型"><button type="button" data-model="flash">Flash</button><button type="button" data-model="pro">Pro</button></div><label class="mock-network"><input type="checkbox" data-online> ${wx?'联网':'联网核验'}</label></div>
   <div class="mock-message"><textarea rows="1" maxlength="3000" placeholder="${wx?'继续对话，调整文章结构、文案或配图…':'继续对话，调整课量、阶段或费用…'}"></textarea><button aria-label="发送">${sendIcon}</button></div><p>每轮自动读取当前编辑内容 · 采纳后才写入编辑器</p></form>
  </section>`;
  document.body.append(root);
  const $=s=>root.querySelector(s), log=$('.studio-log'), input=$('textarea'), panel=$('.mock-ai');
  const sharedButton=document.createElement('button');sharedButton.type='button';sharedButton.className='btn studio-library-button';sharedButton.textContent='团队资料库';
  /* Replaced by the single shared library. */
  let mode='flash',busy=false,history=[],last=null,outline=[],docId='',structure=false,epoch=0,serverStatus,quotePreferences={};
  try{mode=window.FQCloud.storage.getItem('fq-studio-model')==='pro'?'pro':'flash';}catch(_){}
  function setMode(value){
    mode=value;
    for(const b of root.querySelectorAll('[data-model]')){b.classList.toggle('on',b.dataset.model===mode);b.setAttribute('aria-pressed',String(b.dataset.model===mode));}
    try{window.FQCloud.storage.setItem('fq-studio-model',mode);}catch(_){}
  }
  setMode(mode);
  async function request(path,options={}){
    const res=await fetch(api+path,{credentials:'same-origin',...options,headers:{'x-fq':'1',...options.headers}});
    if(!res.ok){
      const error=await res.json().catch(()=>({}));
      throw Error(error.message||'请求失败（'+res.status+'）');
    }
    return res;
  }
  const post=(path,data)=>request(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const json=async(path,options)=>await(await request(path,options)).json();
  function notify(message){
    const line=document.createElement('div');line.className='studio-notice';line.textContent=message;log.append(line);log.scrollTop=log.scrollHeight;
  }
  function resetChat(){
    epoch++;history=[];last=null;outline=[];structure=false;quotePreferences={};log.replaceChildren();input.value='';
    notify(wx?'可以先聊选题，也可以选中文章卡片后直接提出调整。':'可以先告诉我学生年级、意向专业和目标入学季，或让我核算正在编辑的方案。');
    syncScope();
  }
  function syncScope(){
    if(!bridge.ready())return;
    const s=bridge.read();
    $('[data-sub]').textContent=s.title||s.major||'当前草稿';
    if(!wx)return;
    const sel=s.blocks.find(x=>x.id===s.selected), label=sel?(blockNames[sel.type]||'卡片'):'未选中卡片';
    const line=$('[data-scope]');line.hidden=false;
    line.innerHTML=`<div>${check}<b>${esc(sel?'当前选中 · '+label:label)}</b><small>${structure?'整篇结构':sel?'局部编辑':'整篇参考'}</small></div><button data-scope-toggle>${structure?'返回局部':'讨论整篇结构'}</button>`;
  }
  function toggle(open){
    panel.hidden=!open;$('.mock-fab').setAttribute('aria-expanded',String(open));
    if(open){
      if(!log.children.length)resetChat();syncScope();input.focus();
      if(!serverStatus)json('status').then(x=>{serverStatus=x;if(!x.enabled)notify('请在 Cloudflare 配置 DeepSeek 密钥。');}).catch(e=>notify(e.message));
    }
  }
  function snapshotChanges(a,b){
    if(!a||a.id!==b.id)return [];
    if(wx){
      const previous=new Map(a.blocks.map(x=>[x.id,x])), current=new Set(b.blocks.map(x=>x.id));
      return [...(a.title!==b.title?[{field:'标题',before:a.title,after:b.title}]:[]),
        ...b.blocks.filter(x=>!same(previous.get(x.id),x)).map(x=>({field:blockNames[x.type]||x.type,id:x.id,before:previous.get(x.id)||null,after:x})),
        ...a.blocks.filter(x=>!current.has(x.id)).map(x=>({field:'删除卡片',id:x.id})),
        ...(!same(a.blocks.map(x=>x.id),b.blocks.map(x=>x.id))?[{field:'卡片顺序',after:b.blocks.map(x=>x.id)}]:[])].slice(0,24);
    }
    const formChanges=Object.entries(b.form||{}).flatMap(([field,after])=>{
      if(['path','plan','fees'].includes(field)||same(a.form?.[field],after))return [];
      return [{field}];
    });
    return [...b.stages.flatMap((x,i)=>same(x,a.stages[i])?[]:[{field:x.title||'阶段 '+(i+1),before:a.stages[i]||null,after:x}]),
      ...(!same(a.fees,b.fees)?[{field:'费用与分期'}]:[]),...formChanges].slice(0,24);
  }
  function shell(title,note,badge='待采纳'){
    const card=document.createElement('div');card.className='mock-card';
    card.innerHTML=`<div class="studio-card-title"><b>${esc(title)}</b><span class="mock-badge">${esc(badge)}</span></div><div class="studio-card-body">${note?`<p class="studio-muted">${esc(note)}</p>`:''}</div>`;
    return card;
  }
  function footer(card,label,action){
    const row=document.createElement('div');row.className='mock-card-foot';
    const caption=document.createElement('small');caption.textContent=label;row.append(caption,action);card.append(row);
  }
  function button(text,action){
    const b=document.createElement('button');b.type='button';b.className='mock-primary';b.textContent=text;b.onclick=action;return b;
  }
  const isStructure=s=>/结构|顺序|重排|重新排|整篇|全篇|篇章|章节|小节|布局|提纲|大纲|更紧凑|提前|移到/.test(s);
  function addSources(turn,sources,refs){
    const filtered=list(sources).filter(s=>refs.has(String(s.ref)));
    if(!filtered.length)return;
    const details=document.createElement('details');details.className='studio-sources';
    details.innerHTML='<summary>来源与核对记录 · '+filtered.length+' 项</summary>';
    for(const s of filtered){
      const line=document.createElement('div'), url=safeUrl(s.url);
      if(url){const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=s.label;line.append(link);}
      else line.textContent=s.label;
      details.append(line);
    }
    turn.append(details);
  }
  function allowedOps(data,snapshot,intent,sources){
    const ids=snapshot.blocks.map(x=>x.id), selected=snapshot.selected, i=ids.indexOf(selected);
    const adjacent=new Set(ids.slice(Math.max(0,i-1),i+2));
    const scope=intent.task==='draft'?'draft':intent.whole?'structure':'local';
    const references=new Map(list(sources).map(x=>[String(x.ref),x]));
    const clean=[], remote=new Set();
    for(const raw of list(data.operations).slice(0,30)){
      if(!['add','update','delete','move','title'].includes(raw?.op))continue;
      const op=raw.op,id=String(raw.id||''),anchor=String(raw.anchor||''),position=['before','after','end'].includes(raw.position)?raw.position:'end';
      if(['update','delete','move'].includes(op)&&!ids.includes(id))continue;
      if(['add','move'].includes(op)&&position!=='end'&&!ids.includes(anchor))continue;
      if(op==='move'&&id===anchor)continue;
      if(op==='update'&&id!==selected){remote.add(id);continue;}
      if(scope==='local'){
        if(op==='title'||op==='move')continue;
        if(op==='delete'&&(!selected||!adjacent.has(id))){remote.add(id);continue;}
        if(op==='add'&&(position==='end'||anchor!==selected)){if(ids.includes(anchor))remote.add(anchor);continue;}
      }
      if(['add','update','title'].includes(op)&&(!raw.block||typeof raw.block!=='object'))continue;
      if(op==='title'&&!compact(raw.block.text,150))continue;
      if(op==='add'&&position==='end'&&scope==='local')continue;
      const refs=list(raw.refs).map(x=>references.get(String(x))).filter(Boolean);
      clean.push({op,id,anchor,position,block:raw.block,label:compact(raw.label,130),refs});
    }
    if(!clean.length&&ids.includes(data.target)&&data.target!==selected)remote.add(data.target);
    return {clean,remote:[...remote],scope};
  }
  function conflict(snapshot,current,ops,scope,original){
    if(snapshot.id!==current.id)return true;
    if(scope==='local'&&current.selected!==snapshot.selected)return true;
    if(ops.some(o=>o.op==='title')&&snapshot.title!==current.title)return true;
    const keys=new Set(ops.flatMap(o=>[o.id,o.anchor].filter(Boolean)));
    if(scope==='local'&&snapshot.selected){
      const i=snapshot.blocks.findIndex(x=>x.id===snapshot.selected),j=current.blocks.findIndex(x=>x.id===current.selected);
      if(!same(snapshot.blocks.slice(Math.max(0,i-1),i+2).map(x=>x.id),current.blocks.slice(Math.max(0,j-1),j+2).map(x=>x.id)))return true;
    }
    if(ops.some(o=>o.op==='move')&&!same(snapshot.blocks.map(x=>x.id),current.blocks.map(x=>x.id)))return true;
    const raw=JSON.parse(bridge.signature());
    if(ops.some(o=>o.op==='title')&&original.meta.title!==raw.meta.title)return true;
    return [...keys].some(k=>!same(original.blocks.find(x=>x.id===k),raw.blocks.find(x=>x.id===k)));
  }
  function jumpCard(turn,ids,snapshot,intent){
    for(const id of ids){
      const target=snapshot.blocks.find(x=>x.id===id);if(!target)continue;
      const card=shell('切换到要编辑的卡片','定位到 '+(blockNames[target.type]||'卡片')+' · '+compact(target.title||target.text||target.rows?.[0]?.join(' / '),55),'已定位');
      const b=button('前往并选中',()=>{
        if(bridge.read().id!==snapshot.id||!bridge.jump(id)){notify('目标卡片已变化，请按当前文章重新提问');return;}
        b.disabled=true;structure=false;syncScope();submit(intent.message,'edit',false);
      });
      footer(card,'跳转后沿用本轮请求',b);turn.append(card);
    }
  }
  const opNames={add:'新增',update:'改写',delete:'删除',move:'移动',title:'修改标题'};
  function describeBlock(b){
    if(!b)return '';
    if(b.type==='table')return list(b.rows).slice(0,10).map(r=>list(r).join(' ｜ ')).join('\n');
    return [b.title,b.text,...list(b.items).map(x=>typeof x==='string'?x:[x?.t,x?.d].filter(Boolean).join(' · '))].filter(Boolean).join('\n');
  }
  function wxResult(turn,result,snapshot,intent,refresh){
    const data=result.data;
    const topics=list(data.topics).filter(x=>x&&compact(x.title,100)).slice(0,8);
    if(topics.length){
      const card=shell('系列选题','选一项继续打磨结构','选题建议'), area=card.querySelector('.studio-card-body');
      for(const topic of topics){
        const row=document.createElement('div');row.className='studio-mini';
        const copy=document.createElement('div');
        copy.innerHTML='<b>'+esc(compact(topic.title,100))+'</b><div class="studio-muted">'+esc(compact(topic.angle,200))+'</div>';
        row.append(copy,button('讨论此选题',()=>submit('本期选题：'+compact(topic.title,100)+'。'+compact(topic.angle,200)+'。请设计文章结构。','outline',true)));
        area.append(row);
      }
      turn.append(card);
    }
    const outlines=list(data.outline).filter(x=>x&&compact(x.title,100)).slice(0,18);
    if(outlines.length){
      const card=shell('文章结构','采纳后按此结构生成待审图文');
      card.querySelector('.studio-card-body').innerHTML=outlines.map((x,i)=>`<div class="studio-mini studio-outline"><span>${String(i+1).padStart(2,'0')}</span><div><b>${esc(compact(x.title,100))}</b><small>${esc(compact(x.goal,150))}</small></div><span>${esc(compact(x.type,40))}</span></div>`).join('');
      const b=button('采纳结构并起稿',()=>{
        if(busy)return;
        if(bridge.read().id!==snapshot.id){notify('已切换文章，请在当前文章设计结构');return;}
        b.disabled=true;outline=outlines.map(x=>({title:compact(x.title,100),type:compact(x.type,40),goal:compact(x.goal,250)}));submit(tasks.find(t=>t[0]==='draft')[2],'draft',true);
      });
      footer(card,'先预览正文，采纳后才写入',b);turn.append(card);
    }
    const {clean,remote,scope}=allowedOps(data,snapshot,intent,result.sources);
    jumpCard(turn,remote,snapshot,intent);
    if(clean.length){
      const card=shell(scope==='draft'?'文字与表格':'文章调整 · '+clean.length+' 项',scope==='structure'?'整篇结构 · 可整组撤销':'可整组采纳，也可逐项勾选');
      const area=card.querySelector('.studio-card-body');
      area.innerHTML=clean.map((o,i)=>{
        const before=snapshot.blocks.find(b=>b.id===o.id);
        const name=compact(before?.title||before?.text||blockNames[o.block?.type]||blockNames[before?.type],65);
        const content=compact(describeBlock(o.block),3200);
        const tab=o.block?.type==='table'&&Array.isArray(o.block.rows)?'<div class="studio-overflow"><table class="mock-rows">'+
          o.block.rows.slice(0,12).map((r,i)=>'<tr>'+list(r).slice(0,6).map(v=>i===0?'<th>'+esc(compact(v,200))+'</th>':'<td>'+esc(compact(v,200))+'</td>').join('')+'</tr>').join('')+'</table></div>':'';
        return `<div class="studio-op"><label><input type="checkbox" data-op="${i}" checked> <span class="studio-op-name">${opNames[o.op]}</span> <b>${esc(o.label||name||opNames[o.op])}</b></label>${content?`<details><summary>查看内容</summary>${o.op==='update'&&before?`<p class="studio-muted">原文 · ${esc(compact(describeBlock(before),450))}</p>`:''}${tab||'<p class="studio-block-text">'+esc(content)+'</p>'}</details>`:''}</div>`;
      }).join('');
      const b=button(scope==='draft'?'采纳文字与表格':'采纳所选调整',()=>{
        try{
          const selected=[...area.querySelectorAll('[data-op]:checked')].map(x=>clean[+x.dataset.op]);
          if(!selected.length){notify('请勾选要采纳的项目');return;}
          if(conflict(snapshot,bridge.read(),selected,scope,intent.raw)){b.disabled=true;refresh();return;}
          bridge.apply(selected);b.disabled=true;area.querySelectorAll('input').forEach(x=>x.disabled=true);notify('已更新文章，可使用原编辑器撤销');
        }catch(e){notify(e.message);}
      });
      footer(card,'采纳后直接写入编辑器',b);turn.append(card);
    }
    const imgs=list(result.images).filter(x=>safeUrl(x.url)).slice(0,8);
    if(imgs.length){
      const card=shell('配图候选','图片单独采纳 · 保留来源和使用记录','请选择');
      const area=card.querySelector('.studio-card-body');area.classList.add('studio-photos');
      area.innerHTML=imgs.map((x,i)=>`<label class="studio-photo"><img src="${esc(safeUrl(x.url))}" loading="lazy" referrerpolicy="no-referrer" alt=""><div><input type="radio" name="studio-photo-${turn.dataset.turn}" value="${i}"><b>${esc(compact(x.title,70))}</b><small>${esc(x.license||'使用状态待核实')} ${safeUrl(x.source)?`<a href="${esc(safeUrl(x.source))}" target="_blank" rel="noopener noreferrer">来源</a>`:''}</small></div></label>`).join('');
      const rights=document.createElement('label');rights.className='studio-rights';rights.innerHTML='<input type="checkbox"> 已核对该图使用条件';
      card.append(rights);
      const b=button('插入所选图片',async()=>{
        const field=area.querySelector('input:checked');
        if(!field||!rights.querySelector('input').checked){notify('请选择图片并确认使用条件');return;}
        const im=imgs[+field.value];
        const anchor=snapshot.selected|| (snapshot.blocks.some(b=>b.id===data.anchor)?data.anchor:'');
        const op={op:'add',anchor,position:anchor?'after':'end',credit:im.credit||im.title,source:{url:im.source,license:im.license,credit:im.credit}};
        if(conflict(snapshot,bridge.read(),[op],snapshot.selected?'local':'structure',intent.raw)){b.disabled=true;refresh();return;}
        b.disabled=true;
        try{
          const res=await post('image',{url:im.url,school:im.school});
          const blob=await res.blob();const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type]||'jpg';
          op.image=await bridge.image(new File([blob],'配图.'+ext,{type:blob.type}));
          if(conflict(snapshot,bridge.read(),[op],snapshot.selected?'local':'structure',intent.raw)){refresh();return;}
          bridge.apply([op]);notify('配图已插入');
        }catch(e){b.disabled=false;notify(e.message);}
      });
      footer(card,snapshot.selected?'插入当前选中卡片之后':'插入建议位置',b);turn.append(card);
    }
    addSources(turn,result.sources,new Set([...list(data.refs),...clean.flatMap(o=>o.refs.map(x=>x.ref))].map(String)));
  }
  function refsCard(turn,result){
    const refs=[...list(result.shared),...list(result.local)];
    if(!refs.length)return;
    const details=document.createElement('details');details.className='studio-sources';
    details.innerHTML='<summary>本轮可参考的团队与本机资料</summary>'+refs.map(x=>`<div>${esc(x.title)}</div>`).join('');
    turn.append(details);
  }
  let turnNo=0;
  async function submit(message,task='',whole=structure){
    if(busy)return;
    message=compact(message,3000);if(!message)return;
    if(!bridge.ready()){notify('编辑器正在加载');return;}
    const snapshot=bridge.read();
    if(docId!==snapshot.id){if(docId)resetChat();docId=snapshot.id;}
    const changes=snapshotChanges(last,snapshot);last=snapshot;
    const turn=document.createElement('div');turn.className='studio-turn';turn.dataset.turn=String(++turnNo);
    turn.innerHTML=`<div class="mock-user">${esc(message)}</div><div class="mock-read">${check}已读取当前${wx?'文章':'方案'} · ${changes.length?'发现 '+changes.length+' 处变动':'包含未保存编辑'}</div><p class="mock-response">正在生成建议…</p>`;
    if(!wx){
      const deltas=changes.flatMap(x=>{
        if(!x.before?.courses||!x.after?.courses)return [];
        const counts=st=>st.courses.reduce((n,c)=>n+c.lessons,0);
        const old=counts(x.before),current=counts(x.after);
        return old===current?[]:[x.field+' '+old+' 节 → '+current+' 节'];
      });
      if(deltas.length){
        const line=document.createElement('div');line.className='studio-notice';line.textContent='已识别课量变化 · '+deltas.join('；');
        turn.querySelector('.mock-read').after(line);
      }
    }
    log.append(turn);log.scrollTop=log.scrollHeight;
    const intent={message,task,whole:wx&&(whole||isStructure(message)),raw:wx?JSON.parse(bridge.signature()):bridge.rawStages()};
    const turnEpoch=epoch;busy=true;input.value='';$('.mock-message button').disabled=true;
    try{
      const online=$('[data-online]').checked;
      if(task==='image'&&!online)throw Error('找网络配图需要先勾选「联网」');
      const templates=bridge.templates?.(message)||[];
      const payload={kind:bridge.kind,mode,online,task,message,editor:snapshot,history:history.slice(-10),changes,outline,templates,whole:intent.whole,...(!wx?{quotePreferences}:{})};
      const size=()=>new TextEncoder().encode(JSON.stringify(payload)).length;
      const limit=wx?245000:580000;
      while(size()>limit&&payload.templates.length)payload.templates.pop();
      while(size()>limit&&payload.history.length)payload.history.shift();
      if(size()>limit)payload.changes=[];
      if(size()>limit)throw Error('当前内容超出单轮读取上限，无法完整读取，请先拆分超长文档');
      const result=await(await post('chat',payload)).json();
      if(turnEpoch!==epoch||bridge.read().id!==snapshot.id)return;
      if(!result.data||typeof result.data!=='object')throw Error('模型未返回可读内容');
      const reply=compact(result.data.reply,3600);
      turn.querySelector('.mock-response').textContent=reply||'已根据当前内容生成建议。';
      history.push({role:'user',content:message},{role:'assistant',content:reply});
      if(history.length>24)history.splice(0,history.length-24);
      const refresh=()=>{notify('相关编辑内容有新修改，正在按最新状态刷新建议');submit(message,task,intent.whole);};
      if(wx)wxResult(turn,result,snapshot,intent,refresh);
      else {
        if(!['plan','requote'].includes(result.data.action)&&(task==='quote'||/重算|重新算|重新核算|费用一起算/.test(message)))result.data.action='requote';
        if(result.data.quote){
          for(const k of ['target','targetMode'])if(result.data.quote[k]!==undefined)quotePreferences[k]=result.data.quote[k];
        }
        const controls={refresh,notify,rawStages:intent.raw,teamRates:result.rates,templates,quotePreferences,
          rememberQuote:value=>{quotePreferences={...quotePreferences,...value};}};
        if(['plan','requote'].includes(result.data.action)){
          if(!window.FQStudioPlan.create(turn,bridge,snapshot,result.data,controls)){
            notify('当前没有可核算的课程，先补充课程或处理下方填表建议。');
            window.FQStudioPlan.createEdits(turn,bridge,snapshot,result.data,controls);
          }
        }else window.FQStudioPlan.createEdits(turn,bridge,snapshot,result.data,controls);
        addSources(turn,result.sources,new Set(list(result.sources).slice(0,12).map(x=>String(x.ref))));
      }
      refsCard(turn,{...result,local:templates});
      if(online&&!result.webCount&&!result.images?.length)notify('本轮未取得可用联网资料，已基于现有资料回答。');
    }catch(e){turn.querySelector('.mock-response').textContent=e.message;}
    finally{busy=false;$('.mock-message button').disabled=false;log.scrollTop=log.scrollHeight;syncScope();}
  }
  $('.mock-fab').onclick=()=>toggle(panel.hidden);
  $('[data-close]').onclick=()=>toggle(false);
  $('[data-reset]').onclick=resetChat;
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.model)setMode(b.dataset.model);
    if(b.hasAttribute('data-scope-toggle')){structure=!structure;syncScope();input.focus();}
    if(b.dataset.task){
      const [id,,message]=tasks.find(t=>t[0]===b.dataset.task);
      if(id==='edit'){input.focus();return;}
      submit(input.value.trim()||message,id,id==='outline'||id==='draft'||structure);
    }
  });
  $('form').onsubmit=e=>{e.preventDefault();submit(input.value);};
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit(input.value);}});
  if(wx)document.querySelector('.main')?.addEventListener('click',()=>queueMicrotask(()=>{if(!panel.hidden)syncScope();}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&root.contains(document.activeElement))toggle(false);});

  const lib=document.createElement('dialog');lib.className='studio-library';
  lib.innerHTML=`<div class="studio-lib-head"><h2>团队资料库</h2><button data-lib-close>关闭</button></div>
  <div class="studio-lib-search"><input data-search placeholder="按标题或标签搜索"><button data-lib-find>搜索</button></div>
  <div data-lib-state role="status"></div><div data-lib-items></div>
  <details><summary>上传到团队资料库</summary>
  <form data-share-form><div class="studio-grid"><label>标题<input name="title" required maxlength="120"></label><label>标签<input name="tags" maxlength="200" placeholder="${wx?'院校、栏目、年份':'专业、申请季、培训周期'}"></label>
  <label>上传可编辑原稿<input type="file" name="doc" accept=".json,application/json"></label><label>${wx?'上传公众号长图':'上传 PDF 预览'}<input type="file" name="preview" accept="${wx?'image/jpeg,image/png,image/webp':'application/pdf,image/jpeg,image/png'}"></label></div>
  <label><input type="checkbox" data-current> 使用当前编辑器原稿</label>
  <label><input type="checkbox" name="use_ai" value="1"> 允许 AI 参考下方资料</label>
  <label>参考摘要（学生案例请先脱敏）<textarea name="summary" maxlength="9000" rows="4"></textarea></label>
  <button class="mock-primary" type="submit">上传并共享</button></form></details>`;
  document.body.append(lib);
  const L=s=>lib.querySelector(s);
  const libPath=(p=new URLSearchParams())=>{p.set('kind',bridge.kind);return 'share?'+p;};
  async function browseLibrary(){
    try{
      L('[data-lib-state]').textContent='正在读取…';
      const q=L('[data-search]').value.trim();
      const {items}=await json(libPath(new URLSearchParams({q})));
      L('[data-lib-state]').textContent=items.length?'':'没有匹配资料';
      L('[data-lib-items]').replaceChildren();
      for(const x of items){
        const row=document.createElement('div');row.className='studio-lib-row';
        row.innerHTML=`<div><b>${esc(x.title)}</b><small>${esc(x.tags)}${x.use_ai?' · 可供 AI 参考':''}</small></div>`;
        if(x.preview){
          const a=document.createElement('a');a.href=api+libPath(new URLSearchParams({id:x.id,part:'preview'}));a.target='_blank';a.rel='noopener';a.textContent=wx?'查看长图':'查看预览';row.append(a);
        }
        if(x.doc)row.append(button('打开副本',async()=>{
          try{
            const res=await request(libPath(new URLSearchParams({id:x.id,part:'doc'})));
            await bridge.importDoc(new File([await res.blob()],'团队原稿.json',{type:'application/json'}));lib.close();
          }catch(e){L('[data-lib-state]').textContent=e.message;}
        }));
        L('[data-lib-items]').append(row);
      }
    }catch(e){L('[data-lib-state]').textContent=e.message;}
  }
  sharedButton.onclick=()=>FQCloud.manage();
  L('[data-lib-close]').onclick=()=>lib.close();
  L('[data-lib-find]').onclick=browseLibrary;
  L('[data-search]').addEventListener('keydown',e=>{if(e.key==='Enter')browseLibrary();});
  const shareForm=L('form');
  L('[data-current]').onchange=e=>{
    if(!e.target.checked||!bridge.ready())return;
    if(!shareForm.elements.title.value)shareForm.elements.title.value=bridge.shareTitle();
    if(!shareForm.elements.summary.value)shareForm.elements.summary.value=bridge.shareSummary();
  };
  shareForm.onsubmit=async e=>{
    e.preventDefault();
    const b=shareForm.querySelector('button[type=submit]');b.disabled=true;
    try{
      const form=new FormData(shareForm);
      if(L('[data-current]').checked)form.set('doc',await bridge.shareDoc(),'原稿.json');
      await request(libPath(),{method:'POST',body:form});
      shareForm.reset();await browseLibrary();L('[data-lib-state]').textContent='已上传到团队资料库';
    }catch(error){L('[data-lib-state]').textContent=error.message;}
    finally{b.disabled=false;}
  };
})();
