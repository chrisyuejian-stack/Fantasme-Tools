(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function api(path,body){
    const res=await fetch('/api/admin/'+path,{method:body?'PUT':'GET',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-FQ-Admin':'1'},body:body?JSON.stringify(body):undefined});
    const data=await res.json();if(!res.ok)throw new Error(data.error||'请求失败');return data;
  }
  let contact=null,base=null,offset=0,initialized=false;
  const main=document.querySelector('#app main');if(!main)return;
  const section=document.createElement('section');section.className='card';section.id='selftest-contact';
  section.innerHTML=`<div><h2>自测工具 · 顾问二维码</h2><p class="sub">在线保存后，新打开的自测页面及新生成的报告会使用这份联系方式，无需重新部署。</p></div>
    <div class="row"><div><img id="fq-qr-preview" alt="顾问二维码预览" style="width:180px;height:180px;object-fit:contain;background:#f5f1f7" hidden><label class="field">上传二维码（PNG / JPEG / WebP，最大 5 MB）<input id="fq-qr-file" type="file" accept="image/png,image/jpeg,image/webp"></label><button id="fq-qr-clear" class="btn small" type="button">删除二维码</button></div>
    <div class="fields"><label class="field">顾问微信号<input id="fq-wechat" type="text" maxlength="100"></label><label class="field">联系邮箱<input id="fq-email" type="text" maxlength="200"></label><label class="field">咨询说明<textarea id="fq-contact-text" maxlength="1000" rows="3"></textarea></label></div></div>
    <div class="inline"><button id="fq-contact-save" class="btn primary" type="button">保存二维码与联系方式</button><button id="fq-contact-reload" class="btn" type="button">重新读取</button><span id="fq-contact-status" role="status"></span></div>`;
  main.appendChild(section);
  const stats=document.createElement('section');stats.className='card';stats.id='traffic';
  stats.innerHTML=`<div><h2>官网与自测访问统计</h2><p class="sub">按北京时间统计页面访问次数。停留时间为页面可见时长估算，IP 城市由网络位置推断；不统计申请、教务系统及自测答案。仅显示升级后的记录，明细保留约 90 天。</p></div>
    <div class="inline"><label>时间范围 <select id="fq-traffic-days"><option value="1">今天</option><option value="7" selected>最近 7 天</option><option value="30">最近 30 天</option></select></label><button id="fq-traffic-load" type="button" class="btn">刷新统计</button><span id="fq-traffic-status" role="status"></span></div>
    <div id="fq-traffic-summary"></div><div style="overflow:auto"><table id="fq-page-table" style="width:100%;text-align:left;white-space:nowrap"></table></div>
    <h3>访问明细</h3><div style="overflow:auto"><table id="fq-visit-table" style="width:100%;text-align:left;white-space:nowrap"></table></div>
    <div class="inline"><button class="btn small" id="fq-traffic-prev" type="button">上一页</button><button class="btn small" id="fq-traffic-next" type="button">下一页</button><span id="fq-traffic-page"></span></div>`;
  main.appendChild(stats);
  const nav=document.querySelector('#app .side nav');if(nav){nav.insertAdjacentHTML('beforeend','<a href="#selftest-contact">自测二维码</a><a href="#traffic">访问统计</a>');}
  function preview(){const img=$('fq-qr-preview');img.hidden=!contact?.qr;if(contact?.qr)img.src=contact.qr;else img.removeAttribute('src');}
  async function loadContact(){
    $('fq-contact-status').textContent='读取中…';
    try{const data=await api('selftest-contact');contact=data.contact;base=data.updatedAt;
      $('fq-wechat').value=contact.wechat||'';$('fq-email').value=contact.email||'';$('fq-contact-text').value=contact.text||'';preview();
      $('fq-contact-status').textContent=base?'已读取在线配置':'尚未保存在线配置';
    }catch(e){$('fq-contact-status').textContent=e.message;}
  }
  $('fq-qr-file').addEventListener('change',async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(!contact)throw new Error('请先成功读取配置');
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>5*1024*1024)throw new Error('请选择 5 MB 以内的 PNG、JPEG 或 WebP 图片');
      const url=URL.createObjectURL(file),im=new Image();
      try{im.src=url;await im.decode();const ratio=Math.min(1,600/Math.max(im.width,im.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(im.width*ratio));canvas.height=Math.max(1,Math.round(im.height*ratio));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/png');if(data.length>450000)throw new Error('图片过于复杂，请裁剪到二维码后再上传');contact.qr=data;preview();$('fq-contact-status').textContent='图片已预览，点击保存后生效';}finally{URL.revokeObjectURL(url);}
    }catch(err){$('fq-contact-status').textContent=err.message;}finally{e.target.value='';}
  });
  $('fq-qr-clear').onclick=()=>{if(contact){contact.qr='';preview();$('fq-contact-status').textContent='待保存：删除二维码';}};
  $('fq-contact-reload').onclick=loadContact;
  $('fq-contact-save').onclick=async()=>{
    if(!contact)return;$('fq-contact-save').disabled=true;
    try{
      const data=await api('selftest-contact',{base,contact:{qr:contact.qr||'',wechat:$('fq-wechat').value,email:$('fq-email').value,text:$('fq-contact-text').value}});
      contact=data.contact;base=data.updatedAt;preview();$('fq-contact-status').textContent='已在线保存，自测页面刷新后生效';
    }catch(e){$('fq-contact-status').textContent=e.message;}finally{$('fq-contact-save').disabled=false;}
  };
  const source=s=>s==='selftest'?'自测工具':'官网';
  function table(el,headers,rows){$(el).innerHTML='<thead><tr>'+headers.map(t=>'<th style="padding:9px;border-bottom:1px solid #ddd">'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(t=>'<td style="padding:9px;border-bottom:1px solid #eee">'+esc(t)+'</td>').join('')+'</tr>').join('')+'</tbody>';}
  async function loadStats(){
    $('fq-traffic-status').textContent='读取中…';$('fq-traffic-load').disabled=true;
    try{const data=await api('traffic?days='+$('fq-traffic-days').value+'&offset='+offset);
      $('fq-traffic-summary').textContent='页面访问 '+data.summary.views+' 次 · 平均可见停留 '+data.summary.averageSeconds+' 秒（估算）';
      table('fq-page-table',['来源','页面','访问次数','平均停留（秒）'],data.pages.map(v=>[source(v.source),v.path,v.views,v.averageSeconds]));
      table('fq-visit-table',['访问时间（北京）','来源','页面','IP','城市 / 地区','停留（秒）','设备','来源站点'],data.visits.map(v=>[new Date(v.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}),source(v.source),v.path,v.ip||'未知',[v.country,v.region,v.city].filter(Boolean).join(' / ')||'未知',v.seconds,v.device,v.referrer||'直接访问 / 未提供']));
      $('fq-traffic-page').textContent='第 '+(Math.floor(offset/100)+1)+' 页';$('fq-traffic-prev').disabled=offset===0;$('fq-traffic-next').disabled=offset+data.visits.length>=data.summary.views;
      $('fq-traffic-status').textContent=data.summary.views?'已更新':'暂无访问记录';
    }catch(e){$('fq-traffic-status').textContent=e.message;}finally{$('fq-traffic-load').disabled=false;}
  }
  $('fq-traffic-load').onclick=()=>{offset=0;loadStats();};$('fq-traffic-days').onchange=()=>{offset=0;loadStats();};
  $('fq-traffic-prev').onclick=()=>{offset=Math.max(0,offset-100);loadStats();};$('fq-traffic-next').onclick=()=>{offset+=100;loadStats();};
  function init(){if(!$('app').hidden&&!initialized){initialized=true;loadContact();loadStats();}}
  new MutationObserver(init).observe($('app'),{attributes:true,attributeFilter:['hidden']});init();
})();
