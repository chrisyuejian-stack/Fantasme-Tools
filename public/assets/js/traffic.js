/* Public page visits only. No account IDs, form values or assessment answers. */
(function(){
  'use strict';
  var visit=null, timer=null, lastScreen=null;
  function elapsed(){return visit ? Math.min(7200,Math.floor((visit.active+(visit.since===null?0:performance.now()-visit.since))/1000)) : 0;}
  function send(kind,beacon){
    if(!visit)return;
    var body=JSON.stringify({id:visit.id,kind:kind,path:visit.path,seconds:elapsed(),referrer:kind==='view'?document.referrer:''});
    if(beacon && navigator.sendBeacon && navigator.sendBeacon('/api/traffic',new Blob([body],{type:'application/json'})))return;
    fetch('/api/traffic',{method:'POST',headers:{'Content-Type':'application/json'},body:body,keepalive:true,credentials:'same-origin'}).catch(function(){});
  }
  function pause(){if(visit&&visit.since!==null){visit.active+=performance.now()-visit.since;visit.since=null;}}
  function stop(){pause();send('ping',true);clearInterval(timer);}
  function start(path){
    if(visit&&visit.path===path)return;
    stop();
    visit={id:crypto.randomUUID(),path:path,active:0,since:document.hidden?null:performance.now()};
    send('view',false);timer=setInterval(function(){if(!document.hidden)send('ping',false);},60000);
  }
  window.fqTrack=function(screen){
    if(!document.body.hasAttribute('data-selftest'))return;
    if(screen===lastScreen)return;lastScreen=screen;
    if(['home','quiz','results','timeline'].indexOf(screen)<0){stop();visit=null;return;}
    start('/#'+screen);
  };
  document.addEventListener('visibilitychange',function(){
    if(document.hidden){pause();send('ping',true);}
    else if(visit&&visit.since===null)visit.since=performance.now();
  });
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',function(e){if(e.persisted&&visit){var path=visit.path;visit=null;start(path);}});
  if(!document.body.hasAttribute('data-selftest') && !/^\/(admin|apply|edu|api|tools|plan|offer|wx|login)(\/|$)/.test(location.pathname))start(location.pathname);
})();
