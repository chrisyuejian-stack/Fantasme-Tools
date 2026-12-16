(() => {
  const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const money=n=>n==null?'待填':'¥'+(n/100).toLocaleString('zh-CN',{maximumFractionDigits:2});
  const cents=v=>{
    const raw=String(v??'').trim().replace(/[,，¥￥元\s]/g,'');
    return /^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):null;
  };
  const month=v=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(v||''));
  function date(v){
    if(!/^20\d{2}-\d{2}-\d{2}$/.test(v||''))return false;
    const d=new Date(v+'T00:00:00Z');
    return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===v;
  }
  const key=c=>c.name+'|'+c.minutes;
  const differs=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
  const list=x=>Array.isArray(x)?x:[];
  const clean=(s,n=120)=>typeof s==='string'?s.trim().slice(0,n):'';
  const groupName=(name,context)=>{
    const found=context.find(c=>c.cn===name||c.name===name)?.group;
    if(found&&found!=='课程安排')return found;
    if(/理论|乐理|视唱|听音|练耳|基础|英语|和声/.test(name))return '基础专业课程';
    if(/作品集|模拟|试镜|录制|面试/.test(name))return '作品集与面试';
    return /主课|专业|声乐|作曲|钢琴|音乐制作/.test(name)?'核心专业课程':'其他专业课程';
  };
  function stagesFor(before,data,bridge,templates=[]){
    const existing=before.stages.map((x,i)=>({...x,index:i,replace:false,courses:x.courses.map(c=>({...c,minimum:c.lessons,needsEnglish:false}))}));
    if(data.action==='requote')return existing;
    const used=new Set();
    const context=[...before.stages.flatMap(s=>s.courses),...templates.flatMap(t=>list(t.stages).flatMap(s=>list(s.periods).flatMap(p=>list(p.groups).flatMap(g=>list(g.courses).map(c=>({...c,group:g.name}))))))];
    const positive=(x,max=600)=>Number.isInteger(+x)&&+x>0&&+x<=max?+x:null;
    for(const raw of list(data.stages).slice(0,12)){
      if(!raw||!clean(raw.title)||!month(raw.start)||!month(raw.end)||raw.start>raw.end)continue;
      let index=/^\d+$/.test(raw.id)&&Number(raw.id)<existing.length?Number(raw.id):-1;
      if(index<0)index=existing.findIndex(x=>!x.title&&!x.courses.length&&!used.has(x.index));
      if(index<0)index=existing.length;
      if(used.has(index))continue;
      const prior=before.form?.plan?.stages?.[index];
      const floors=new Map();
      let incoming=list(raw.periods).slice(0,10);
      if(!incoming.length&&list(raw.courses).length){
        const groups=new Map();
        for(const c of raw.courses){
          const name=clean(c?.name||c?.cn,90);
          if(!name)continue;
          const g=clean(c.group)||groupName(name,context);
          if(!groups.has(g))groups.set(g,[]);
          groups.get(g).push(c);
        }
        incoming=[{title:raw.title,start:raw.start,end:raw.end,groups:[...groups].map(([name,courses])=>({name,courses}))}];
      }
      const periods=[];
      for(const p of incoming){
        const oldPeriod=prior?.periods?.find(x=>x.title===p?.title);
        const title=clean(p?.title)||raw.title,start=month(p?.start)?p.start:raw.start,end=month(p?.end)?p.end:raw.end;
        if(start>end)continue;
        const native={title,start,end,weeks:positive(p?.weeks)?String(p.weeks):oldPeriod?.weeks||'',mode:clean(p?.mode)||oldPeriod?.mode||'',note:clean(p?.note,800)||oldPeriod?.note||'',groups:[]};
        const groups=new Map();
        for(const g of list(p?.groups).slice(0,16)){
          for(const c of list(g?.courses)){
            const cn=clean(c?.cn||c?.name,90);
            if(!cn)continue;
            const source=clean(g?.name);
            const name=source&&source!=='课程安排'?source:groupName(cn,context);
            if(!groups.has(name))groups.set(name,[]);
            groups.get(name).push(c);
          }
        }
        for(const [name,groupCourses] of groups){
          const oldGroup=oldPeriod?.groups.find(x=>x.name===name), courses=[];
          for(const c of groupCourses.slice(0,32)){
            const cn=clean(c?.cn||c?.name,90);
            if(!cn)continue;
            const old=oldGroup?.courses.find(x=>x.cn===cn), explicitMode=['weekly','fixed','open'].includes(c.mode)?c.mode:null;
            const mode=explicitMode||(positive(c.fixed??c.lessons)?'fixed':old?.mode||'fixed');
            const fixed=positive(c.fixed??c.lessons)??(mode==='fixed'&&positive(old?.fixed));
            if(mode==='fixed'&&!fixed)continue;
            const course={...old,cn,en:bridge.english(cn,old?.en,clean(c.en,160)),
              mode,min:positive(c.min??c.minutes,240)||positive(old?.min,240)||45,
              every:positive(c.every,4)||old?.every||1,times:positive(c.times,50)||old?.times||1,
              per:positive(c.per,20)||old?.per||1,weeks:positive(c.weeks)?String(c.weeks):old?.weeks||'',
              fixed:fixed?String(fixed):'',text:clean(c.text,800)||old?.text||'',desc:clean(c.desc,800)||old?.desc||''};
            const path='plan.stages.'+index+'.periods.'+periods.length+'.groups.'+native.groups.length+'.courses.'+courses.length;
            floors.set(path,positive(c.minimum));
            courses.push(course);
          }
          if(courses.length)native.groups.push({name,courses});
        }
        if(native.groups.length)periods.push(native);
      }
      if(!periods.length)continue;
      const courses=bridge.courses({periods},index).map(c=>({...c,minimum:Math.min(c.lessons,floors.get(c.path)??c.lessons),needsEnglish:!c.en}));
      if(!courses.length)continue;
      used.add(index);
      existing[index]={index,replace:true,title:clean(raw.title,100),start:raw.start,end:raw.end,goal:clean(raw.goal,800),periods,courses,note:clean(raw.note,800)||prior?.note||''};
    }
    while(existing.length&&!existing.at(-1).replace&&!existing.at(-1).title&&!existing.at(-1).courses.length){
      const i=existing.length-1;
      if(before.fees.stages[i]?.amount||before.fees.pay.items.some(it=>it.parts.some(p=>p.src==='s'+i)))break;
      existing.pop();
    }
    return used.size?existing:[];
  }

  // Bounded subset sums keep the closest feasible quote without treating fractional lessons as available.
  function bestCuts(rows,rates,limits,want,near){
    const empty=rows.map(()=>0);
    if(want<=0||!limits.some(Boolean))return empty;
    const maximum=limits.reduce((sum,n,i)=>sum+n*(rates[i]||0),0);
    if(maximum<=want)return limits.slice();
    const unit=Math.max(...rates.filter((r,i)=>r>0&&limits[i]>0));
    const ceiling=want+unit-1;
    const states=new Map([[0,null]]);
    let truncated=false;
    for(let i=0;i<rows.length&&!truncated;i++){
      if(!(rates[i]>0))continue;
      for(let left=limits[i],power=1;left>0;power*=2){
        const count=Math.min(power,left);left-=count;
        for(const [value,node] of [...states]){
          const next=value+count*rates[i];
          if(next<=ceiling&&!states.has(next))states.set(next,{i,count,node});
        }
        if(states.size>50000){truncated=true;break;}
      }
    }
    let best=null;
    for(const value of states.keys()){
      const rank=near?Math.abs(value-want):value>=want?value-want:maximum+want-value;
      const old=best===null?Infinity:near?Math.abs(best-want):best>=want?best-want:maximum+want-best;
      if(rank<old||(rank===old&&value>=want&&best<want))best=value;
    }
    if(truncated&&best<want&&!near){
      const cuts=empty.slice();let savings=0;
      rates.map((rate,i)=>({rate,i})).filter(x=>x.rate>0).sort((a,b)=>b.rate-a.rate).forEach(({rate,i})=>{
        if(savings>=want)return;
        cuts[i]=Math.min(limits[i],Math.ceil((want-savings)/rate));
        savings+=cuts[i]*rate;
      });
      return cuts;
    }
    for(let node=states.get(best);node;node=node.node)empty[node.i]+=node.count;
    return empty;
  }
  function categoryCuts(rows,rates,choices,want,near){
    if(want<=0||!choices.length)return {cuts:rows.map(()=>0),approximate:false};
    const unit=Math.max(0,...choices.flatMap(x=>x.indices.map(i=>rates[i]||0)));
    const limit=want+unit-1;
    let combined=new Map([[0,null]]), work=0;
    const cap=120000;
    function estimate(){
      const limits=rows.map(()=>0);
      for(const {indices,max} of choices){
        let left=max;
        indices.slice().sort((a,b)=>(rates[b]||0)-(rates[a]||0)).forEach(i=>{
          if(!rates[i])return;
          limits[i]=Math.min(left,Math.max(0,Math.floor(rows[i].lessons-1)));left-=limits[i];
        });
      }
      return {cuts:bestCuts(rows,rates,limits,want,near),approximate:true};
    }
    for(const {indices,max} of choices){
      const states=new Map([[0,{used:0,node:null}]]);
      for(const i of indices){
        if(!(rates[i]>0))continue;
        for(let left=Math.min(max,Math.max(0,Math.floor(rows[i].lessons-1))),power=1;left>0;power*=2){
          const count=Math.min(power,left);left-=count;
          for(const [amount,old] of [...states]){
            if(++work>cap)return estimate();
            const cost=amount+count*rates[i],used=old.used+count;
            if(cost<=limit&&used<=max&&(!states.has(cost)||states.get(cost).used>used)){
              states.set(cost,{used,node:{i,count,next:old.node}});
            }
          }
        }
      }
      const next=new Map();
      for(const [prev,node] of combined)for(const [amount,choice] of states){
        if(++work>cap)return estimate();
        const total=prev+amount;
        if(total<=limit&&!next.has(total))next.set(total,{choice:choice.node,node});
      }
      combined=next;
    }
    let best=0;
    const score=x=>near?Math.abs(x-want):x>=want?x-want:limit+want-x;
    for(const n of combined.keys())if(score(n)<score(best)||score(n)===score(best)&&n>=want&&best<want)best=n;
    const cuts=rows.map(()=>0);
    for(let node=combined.get(best);node;node=node.node){
      for(let entry=node.choice;entry;entry=entry.next)cuts[entry.i]+=entry.count;
    }
    return {cuts,approximate:false};
  }
  function allocate(discount,totals){
    const sum=totals.reduce((a,b)=>a+b,0);
    if(!sum)return totals.map(()=>0);
    let acc=0,last=0;
    return totals.map(t=>{acc+=t;const target=Math.round(discount*acc/sum),out=target-last;last=target;return out;});
  }
  function applyPayment(snapshot,stageTotals,app,early,deadline,install,payDates,explicit){
    const before=snapshot.fees.pay;
    if(!explicit && before.on){
      const next=structuredClone(before),oldApp=snapshot.fees.app.reduce((a,b)=>a+(cents(b.amount)||0),0);
      next.items.forEach((item,i)=>{
        const oldPrice=cents(item.early),oldStandard=Math.round(snapshot.fees.standard[i]*100);
        if(!next.early||oldPrice===null||oldPrice>=oldStandard)return;
        const newStandard=item.parts.reduce((sum,p)=>{
          if(p.split==='custom')return sum+(cents(p.amount)||0);
          const val=p.src==='app'?app:stageTotals[Number(String(p.src).slice(1))]||0;
          const [n,of]=String(p.split||'1/1').split('/').map(Number);
          return sum+(of>0&&n>0?Math.round(val*n/of)-Math.round(val*(n-1)/of):val);
        },0);
        if(app!==oldApp&&item.parts.some(p=>p.src==='app'&&p.split==='custom'))throw Error('申请费包含自定义分期，请先在编辑器调整缴费安排');
        if(oldStandard-oldPrice>newStandard)throw Error('原早鸟减免超过重算后的该期金额，请重新设定早鸟优惠');
        item.early=((newStandard-(oldStandard-oldPrice))/100).toFixed(2);
      });
      return next;
    }
    if(!explicit)return null;
    if(install==='none')return {on:false,early:false,earlyUntil:'',items:[]};
    if(payDates.some((d,i)=>!date(d)||(i&&d<payDates[i-1])))throw Error('请补齐按顺序排列的缴费日期');
    const earlySplit=install==='once'?[early]:allocate(early,stageTotals);
    const moneyString=n=>(n/100).toFixed(2),part=i=>({src:'s'+i,split:'1/1'}),ap=app?[{src:'app',split:'1/1'}]:[];
    const items=install==='once'?[{deadline:payDates[0],parts:[...stageTotals.map((_,i)=>part(i)),...ap],
      early:early?moneyString(stageTotals.reduce((a,b)=>a+b,app)-early):''}]:
      stageTotals.map((total,i)=>({deadline:payDates[i],parts:[part(i),...(i===0?ap:[])],early:earlySplit[i]?moneyString(total+(i===0?app:0)-earlySplit[i]):''}));
    return {on:true,early:early>0,earlyUntil:early?deadline:'',items};
  }
  function editValue(value){
    if(value===undefined||value==='')return '未填写';
    if(typeof value==='boolean')return value?'开启':'关闭';
    if(typeof value==='object')return Object.entries(value).flatMap(([k,v])=>typeof v==='string'&&v?[v]:[]).join(' · ')||'新增项目';
    return String(value);
  }
  function editLines(edits,selectable=false){
    return edits.map((e,i)=>`<div class="studio-field-row"><label>${selectable?`<input type="checkbox" data-field-edit="${i}" checked>`:''}<b>${esc(e.label)}</b></label><small>${esc(e.path)}</small><div>${e.op==='append'?'新增':esc(editValue(e.before))+' →'} <strong>${esc(editValue(e.value))}</strong></div></div>`).join('');
  }
  function createEdits(host,bridge,snapshot,data,controls){
    if(!list(data.edits).length)return false;
    const preview=bridge.prepareEdits(snapshot.form,data.edits);
    if(!preview.edits.length){controls.notify(preview.errors[0]||'当前表单已是建议值');return true;}
    const card=document.createElement('div');card.className='mock-card studio-fill';
    card.innerHTML=`<div class="studio-card-title"><b>填表建议 · ${preview.edits.length} 项</b><span class="mock-badge">待采纳</span></div>
      <div class="studio-card-body">${editLines(preview.edits,true)}
      ${preview.errors.length?`<p class="studio-warn">${esc(preview.errors.join('；'))}</p>`:''}</div>
      <div class="mock-card-foot"><small>只更新勾选的字段</small><button type="button" class="mock-primary" data-fields-apply>采纳所选字段</button></div>`;
    host.append(card);
    const btn=card.querySelector('[data-fields-apply]');
    btn.onclick=()=>{
      try{
        const selected=[...card.querySelectorAll('[data-field-edit]:checked')].map(e=>preview.edits[+e.dataset.fieldEdit]);
        if(!selected.length){controls.notify('请先勾选要采纳的字段');return;}
        const included=new Set(selected.map(e=>e.path));
        if(preview.edits.some(e=>e.requires&&included.has(e.path)!==included.has(e.requires))){
          controls.notify('请一起勾选同一门课程的中英文改名建议');return;
        }
        const current=bridge.read();
        if(current.id!==snapshot.id){controls.notify('已切换方案，请重新发起任务');return;}
        if(bridge.editsChanged(snapshot.form,current.form,selected)){btn.disabled=true;controls.refresh();return;}
        bridge.applyPlan(null,null,null,selected);
        btn.disabled=true;card.querySelectorAll('input').forEach(x=>x.disabled=true);
        controls.notify('已采纳所选字段');
      }catch(error){controls.notify(error.message);}
    };
    return true;
  }
  function create(host,bridge,snapshot,data,controls){
    const prepared=bridge.prepareEdits(snapshot.form,data.edits);
    const editedSummary=prepared.edits.length?bridge.summary(prepared.form):snapshot;
    const context={...snapshot,stages:editedSummary.stages,form:prepared.form};
    const stages=stagesFor(context,data,bridge,controls.templates);
    if(!stages.length||!stages.some(s=>s.courses.length))return false;
    const rows=stages.flatMap(s=>s.courses.map(c=>({...c,index:s.index})));
    const book={...controls.teamRates,...bridge.rates()},preferences={...controls.quotePreferences,...data.quote};
    const groups=[...new Set(rows.map(r=>r.group||'未分类'))];
    const existingApp=snapshot.fees.app.reduce((a,x)=>a+(cents(x.amount)||0),0);
    const auto=document.createElement('div');auto.className='mock-card studio-quote';
    auto.innerHTML=`<div class="studio-card-title"><b>${data.action==='requote'?'按当前课量重算':'学习阶段与课程报价'}</b><span class="mock-badge">待采纳</span></div>
      <div class="studio-card-body">${stages.map(s=>`<div class="studio-mini"><b>${esc(s.title||'第 '+(s.index+1)+' 阶段')}</b><span data-stage-total="${s.index}"></span></div>`).join('')}
      <div class="studio-overflow"><table class="mock-rows"><thead><tr><th>课程</th><th>课量</th><th>单价 / 节</th><th>小计</th></tr></thead><tbody>
      ${rows.map((r,i)=>`<tr><td>${esc(r.name)}<small> 第 ${r.index+1} 阶段 · ${esc(r.period||'周期')} · ${esc(r.group||'未分类')}</small>${stages[r.index]?.replace?`<input data-en="${i}" class="studio-en" aria-label="英文课程名" placeholder="填写英文课程名" value="${esc(r.en||'')}">`:`<small>${esc(r.en||'')}</small>`}</td><td data-hours="${i}"></td><td><input class="studio-rate" data-rate="${i}" inputmode="decimal" aria-label="${esc(r.name)}单价" value="${esc(book[key(r)]??'')}"></td><td data-line="${i}"></td></tr>`).join('')}</tbody></table></div>
      ${prepared.edits.length?`<details open class="studio-quote-options"><summary>联动填表建议 · ${prepared.edits.length} 项</summary>${editLines(prepared.edits)}</details>`:''}
      <button class="studio-link" data-save-rates type="button">保存单价到本机价目表</button>
      <details class="studio-quote-options"><summary>预算、早鸟与分期</summary>
      <div class="studio-grid"><label>课程目标（不含申请）<input data-budget value="${esc(cents(preferences.target)!==null?preferences.target:'')}"></label>
      <label>预算口径<select data-budget-mode><option value="ceiling">以目标为上限</option><option value="near">尽量贴近目标</option></select></label>
      <label>申请费（元）<input data-app value="${esc(cents(preferences.app)!==null?preferences.app:snapshot.fees.app.length?existingApp/100:'')}"></label>
      <label>早鸟减免（课程，元）<input data-early value="${esc(cents(preferences.early)!==null?preferences.early:'0')}"></label>
      <label>全案早鸟截止<input type="date" data-cutoff value="${date(preferences.earlyDate)?preferences.earlyDate:''}"></label>
      <label>缴费方式<select data-install><option value="keep">沿用当前缴费</option><option value="none">不列分期</option><option value="once">一次缴清</option><option value="stages">按阶段付款</option></select></label>
      </div><div data-paydates class="studio-grid"></div></details>
      <div data-suggest class="studio-advice"></div>
      <section data-category-card class="studio-category" hidden><b>选择可调整的课程类别</b><p data-category-gap></p>
      ${groups.map((g,i)=>`<div class="studio-category-row"><div><b>${esc(g)}</b><small data-group-summary="${i}"></small></div><label><span class="studio-sr">调整方式</span><select data-group="${i}"><option value="auto">沿用建议</option><option value="keep">保留原课量</option><option value="cut">减课</option><option value="remove">移出本期</option></select></label><label data-limit-row="${i}" hidden>最多减 <input type="number" min="1" data-limit="${i}" value="1"> 节</label></div>`).join('')}
      </section>
      <div data-total class="mock-total"></div><label data-over-note class="studio-over-note" hidden><input type="checkbox" data-allow-over> 已核对差额，采纳超出目标的报价</label><div data-warn class="studio-warn" role="status"></div></div>
      <div class="mock-card-foot"><small>${data.action==='requote'?'采纳后仅更新费用与缴费':'采纳后更新所列阶段、课程和费用'}</small><button class="mock-primary" data-plan-apply>${data.action==='requote'?'采纳重算':'采纳整组'}</button></div>`;
    host.append(auto);
    const q=x=>auto.querySelector(x), all=x=>[...auto.querySelectorAll(x)];
    if(['once','none','stages'].includes(preferences.install))q('[data-install]').value=preferences.install;
    if((cents(preferences.early)||0)>0&&q('[data-install]').value==='keep')q('[data-install]').value=snapshot.fees.pay.items.length===1?'once':'stages';
    q('.studio-quote-options:has([data-budget])').open=!snapshot.fees.app.length||cents(preferences.target)!==null;
    if(preferences.targetMode==='near')q('[data-budget-mode]').value='near';
    groups.forEach((g,i)=>{
      const size=rows.filter(r=>(r.group||'未分类')===g).reduce((n,r)=>n+r.lessons,0);
      const max=q('[data-limit="'+i+'"]');max.max=String(Math.max(1,size-1));max.value=String(Math.max(1,Math.floor(size/4)));
    });
    let choice='retain';
    function dates(){
      const v=q('[data-install]').value, count=v==='once'?1:v==='stages'?stages.length:0;
      const old=all('[data-paydate]').map(e=>e.value);
      q('[data-paydates]').innerHTML=Array.from({length:count},(_,i)=>{
        const given=old[i]||list(preferences.payDates)[i]||snapshot.fees.pay.items[i]?.deadline||'';
        return `<label>第 ${i+1} 期缴费日<input type="date" data-paydate value="${date(given)?given:''}"></label>`;
      }).join('');
    }
    function calculate(){
      const input=all('[data-rate]'),rates=rows.map((_,i)=>cents(input[i].value));
      const budget=cents(q('[data-budget]').value),app=cents(q('[data-app]').value);
      const early=cents(q('[data-early]').value),cutoff=q('[data-cutoff]').value,install=q('[data-install]').value;
      const supplied=rows.every((r,i)=>!r.lessons||rates[i]!==null);
      const standard=rows.reduce((a,r,i)=>a+r.lessons*(rates[i]||0),0);
      const gap=budget===null?0:Math.max(0,standard-budget);
      const near=q('[data-budget-mode]').value==='near';
      const suggested=gap&&supplied?bestCuts(rows,rates,rows.map(r=>Math.max(0,Math.floor(r.lessons-r.minimum))),gap,near):rows.map(()=>0);
      const suggestedSavings=suggested.reduce((n,c,i)=>n+c*(rates[i]||0),0);
      const cuts=rows.map(()=>0), removals=new Set();
      let approximate=false;
      const showCategories=supplied&&gap>0&&suggestedSavings<gap;
      q('[data-category-card]').hidden=!showCategories;
      if(showCategories){
        const approved=[];
        groups.forEach((g,gi)=>{
          const matching=rows.flatMap((r,i)=>(r.group||'未分类')===g?[i]:[]);
          const action=q('[data-group="'+gi+'"]').value;
          const limit=q('[data-limit="'+gi+'"]');
          const total=matching.reduce((n,i)=>n+rows[i].lessons,0);
          q('[data-limit-row="'+gi+'"]').hidden=action!=='cut';
          if(action==='remove')matching.forEach(i=>{cuts[i]=rows[i].lessons;removals.add(i);});
          if(action==='cut'){
            const max=Math.min(Math.max(0,total-1),Math.max(0,Math.floor(+limit.value||0)));
            if(max)approved.push({indices:matching,max});
          }
        });
        const baseline=choice==='reduce'?suggested.map((n,i)=>q('[data-group="'+groups.indexOf(rows[i].group||'未分类')+'"]').value==='auto'?n:0):rows.map(()=>0);
        const fixedSavings=rows.reduce((sum,_,i)=>sum+(cuts[i]+baseline[i])*(rates[i]||0),0);
        const result=categoryCuts(rows,rates,approved,gap-fixedSavings,near);
        approximate=result.approximate;
        const budgetCuts=result.cuts;
        rows.forEach((r,i)=>{if(!removals.has(i))cuts[i]=baseline[i]+budgetCuts[i];});
        groups.forEach((g,gi)=>{
          const matching=rows.flatMap((r,i)=>(r.group||'未分类')===g?[i]:[]);
          const total=matching.reduce((n,i)=>n+rows[i].lessons,0);
          const saved=matching.reduce((sum,i)=>sum+cuts[i]*(rates[i]||0),0);
          const count=matching.reduce((sum,i)=>sum+cuts[i],0);
          q('[data-group-summary="'+gi+'"]').textContent=total+' 节 · '+(count?'减 '+count+' 节，省 '+money(saved)+(count===total?'，该类已计价课程不再安排':'，该类训练量减少'):'可保留或指定减量上限');
        });
      }
      const adjustments=showCategories?cuts:choice==='reduce'?suggested:rows.map(()=>0);
      const count=rows.map((r,i)=>r.lessons-adjustments[i]),stageTotals=stages.map(()=>0);
      rows.forEach((r,i)=>{
        const amount=rates[i]===null?null:count[i]*rates[i];
        stageTotals[r.index]+=amount||0;
        q('[data-hours="'+i+'"]').textContent=count[i]+' 节';
        q('[data-line="'+i+'"]').textContent=money(amount);
      });
      stages.forEach(s=>{
        const el=q('[data-stage-total="'+s.index+'"]');
        if(el)el.textContent=[s.start,s.end].filter(Boolean).join('–')+' · '+rows.reduce((sum,r,i)=>sum+(r.index===s.index?count[i]:0),0)+' 节 · '+(supplied?money(stageTotals[s.index]):'待核算');
      });
      const course=stageTotals.reduce((a,b)=>a+b,0);
      if(showCategories)q('[data-category-gap]').textContent='按建议最低课量仍超预算 '+money(gap-suggestedSavings)+'。选择可调整类别后实时重算。'+(approximate?'组合较多，当前显示可行估算。':'');
      q('[data-suggest]').innerHTML=supplied&&gap?
        (suggestedSavings?`先建议减量 · ${rows.flatMap((r,i)=>suggested[i]?[esc(r.name)+' −'+suggested[i]+' 节']:[]).join('、')}，可省 ${money(suggestedSavings)}。<div class="studio-toggle"><button data-choice="reduce" aria-pressed="${choice==='reduce'}">预览减量</button><button data-choice="retain" aria-pressed="${choice==='retain'}">保留课量</button></div>`:
          '现有最低课量范围内无法减量。可选择课程类别，或保留课量并确认差额。'):'';
      if(adjustments.some((n,i)=>n&&rows[i].mode==='weekly'&&!removals.has(i)))q('[data-suggest]').insertAdjacentHTML('beforeend','<p>选中的按周课程减量后会改为固定节数，其他课程的排课规则保持原样。</p>');
      const delta=budget===null?'':` · ${course>budget?'超出':course<budget?'低于':'符合'}目标${course===budget?'':' '+money(Math.abs(course-budget))}`;
      let error='',pay;
      const explicit=install!=='keep';
      if(!supplied)error='请补齐各类课程单价，金额由编辑器核算。';
      else if(prepared.errors.length)error='部分联动建议未通过表单校验：'+prepared.errors[0];
      else if(all('[data-en]').some(el=>!el.value.trim()&&count[+el.dataset.en]>0))error='请核对并补齐新课程英文名。';
      else if(app===null)error='请确认申请费，无申请费请填 0。';
      else if(early===null||early>course)error='早鸟减免须在 0 元和课程费之间。';
      else if(early&&(!date(cutoff)||+cutoff.replaceAll('-','')<snapshot.fees.today||!['once','stages'].includes(install)))error='请填写有效的早鸟截止日并确认缴费方式。';
      else if(snapshot.fees.app.length>1&&app!==existingApp)error='现有多项申请费，请在编辑器逐项修改。';
      else if(snapshot.fees.stages.some((x,i)=>x.amount&&stageTotals[i]===0&&!stages[i]?.replace&&!rows.some((r,j)=>r.index===i&&adjustments[j])))error='有阶段未填写课量但已有费用，请先在编辑器核对。';
      else {
        try{pay=applyPayment(snapshot,stageTotals,app,early,cutoff,install,all('[data-paydate]').map(e=>e.value),explicit);}
        catch(e){error=e.message;}
      }
      const savingsNow=pay?.on&&pay.early?pay.items.reduce((n,it)=>{
        const due=bridge.deadline(it.deadline,true);
        const limit=bridge.deadline(pay.earlyUntil);
        if(String(pay.earlyUntil||'').trim()&&!limit)return n;
        const deadline=due&&limit?Math.min(due,limit):due||limit;
        if(!deadline||deadline<snapshot.fees.today||cents(it.early)===null)return n;
        const amount=it.parts.reduce((s,p)=>{
          if(p.split==='custom')return s+(cents(p.amount)||0);
          const base=p.src==='app'?app:stageTotals[Number(p.src.slice(1))]||0;
          const [k,of]=String(p.split||'1/1').split('/').map(Number);
          return s+(of>0&&k>0?Math.round(base*k/of)-Math.round(base*(k-1)/of):base);
        },0);
        return n+Math.max(0,amount-cents(it.early));
      },0):0;
      q('[data-total]').innerHTML=`<small>课程 ${supplied?money(course):'待核算'}${supplied?delta:''}<br>含申请标准价 ${supplied&&app!==null?money(course+app):'待核算'}${savingsNow?' · 早鸟减 '+money(savingsNow):''}</small><strong>${supplied&&app!==null?money(course+app-savingsNow):'待核算'}</strong>`;
      q('[data-warn]').textContent=error||(!pay?.early?'当前按标准价估算':'早鸟价仅在有效期内计入');
      const over=supplied&&budget!==null&&course>budget;
      q('[data-over-note]').hidden=!over;
      if(!over)q('[data-allow-over]').checked=false;
      q('[data-plan-apply]').disabled=!!error||over&&!q('[data-allow-over]').checked;
      const quantities=rows.flatMap((r,i)=>{
        const en=q('[data-en="'+i+'"]')?.value.trim().slice(0,160);
        return adjustments[i]||en&&en!==r.en?[{path:r.path,en,cut:adjustments[i]>0,remove:removals.has(i),lessons:count[i]}]:[];
      });
      return {error,quantities,quote:{stageTotals,appOverride:app===existingApp?null:app,pay}};
    }
    dates();calculate();
    auto.addEventListener('input',e=>{
      if(e.target.matches('[data-install]'))dates();
      if(!e.target.matches('[data-allow-over]'))q('[data-allow-over]').checked=false;
      if(e.target.matches('[data-budget],[data-budget-mode]')){
        const target=cents(q('[data-budget]').value);
        controls.rememberQuote({target:target===null?'':target/100,targetMode:q('[data-budget-mode]').value});
      }
      calculate();
    });
    auto.addEventListener('click',e=>{
      const btn=e.target.closest('button');if(!btn)return;
      if(btn.dataset.choice){
        choice=btn.dataset.choice;q('[data-allow-over]').checked=false;
        if(choice==='retain')all('[data-group]').forEach(el=>{el.value='keep';});
        calculate();
      }
      if(btn.hasAttribute('data-save-rates')){
        const next={...bridge.rates()};
        all('[data-rate]').forEach((el,i)=>{const n=cents(el.value);if(n!==null)next[key(rows[i])]=n/100;});
        try{bridge.saveRates(next);controls.notify('单价已保存到本机');}catch(_){controls.notify('价目表未能保存');}
      }
      if(btn.hasAttribute('data-plan-apply')){
        try{
          const current=bridge.read();
          if(current.id!==snapshot.id){controls.notify('已切换方案，请在当前方案重新发起任务');return;}
          const currentRaw=bridge.rawStages();
          const changedStages=data.action==='plan'&&stages.some(s=>s.replace&&differs(currentRaw[s.index],controls.rawStages[s.index]));
          if(changedStages||bridge.editsChanged(snapshot.form,current.form,prepared.edits)||differs([current.stages,current.fees],[snapshot.stages,snapshot.fees])){btn.disabled=true;controls.refresh();return;}
          const out=calculate();if(out.error||btn.disabled)return;
          bridge.applyPlan(data.action==='requote'?null:stages,out.quote,data.profile,prepared.edits,out.quantities);
          auto.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);
          controls.notify('已采纳并更新方案');
        }catch(e){controls.notify(e.message);}
      }
    });
    return true;
  }
  window.FQStudioPlan={create,createEdits};
})();
