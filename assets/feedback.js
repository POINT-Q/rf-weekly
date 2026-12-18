(function(){
  const meta=document.querySelector('meta[name="rfw-feedback-endpoint"]');
  const api=(meta&&meta.content||'').replace(/\/+$/,'');
  const cards=Array.from(document.querySelectorAll('[data-feedback]')).map(el=>({
    el:el,
    code:el.dataset.feedbackCode||'',
    more:el.querySelector('[data-fb-action="more"]'),
    less:el.querySelector('[data-fb-action="less"]'),
    reset:el.querySelector('[data-fb-action="clear"]'),
    reasons:el.querySelector('.fb-reasons'),
    reasonButtons:Array.from(el.querySelectorAll('[data-fb-reason]')),
    msg:el.querySelector('.fb-msg'),
    ready:false,
    busy:true,
    open:false
  }));
  if(!api||!cards.length) return;

  // 匿名随机标识只存在这台浏览器的 localStorage；不读取或写入 Cookie。
  const KEY='rfw-feedback-client-v1';
  function newClient(){
    const bytes=new Uint8Array(24);
    if(window.crypto&&typeof window.crypto.getRandomValues==='function'){
      window.crypto.getRandomValues(bytes);
    }else{
      for(let i=0;i<bytes.length;i++) bytes[i]=Math.floor(Math.random()*256);
    }
    let binary='';
    bytes.forEach(b=>{binary+=String.fromCharCode(b);});
    return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  let client='';
  try{client=window.localStorage.getItem(KEY)||'';}catch(_e){}
  if(!/^[A-Za-z0-9_-]{32,64}$/.test(client)){
    client=newClient();
    try{window.localStorage.setItem(KEY,client);}catch(_e){}
  }
  let votes={};

  function message(card,text,tone){
    if(!card.msg) return;
    card.msg.textContent=text||'';
    card.msg.classList.remove('is-ok','is-error','is-pending');
    if(text&&tone) card.msg.classList.add('is-'+tone);
  }
  function errorText(error){
    if(error&&error.name==='AbortError') return '反馈服务响应超时，请稍后再试。';
    if(error&&error.status===409) return '反馈条数已达上限，请先撤销部分旧选择。';
    if(error&&error.status===403) return '当前访问地址未开通反馈服务，请从正式站点进入。';
    if(error&&error.status) return '这次选择没有保存成功，请稍后再试。';
    return '反馈服务暂时连不上，请稍后再试。';
  }
  function sync(card){
    const locked=!card.ready||card.busy;
    [card.more,card.less,card.reset].concat(card.reasonButtons).forEach(btn=>{
      if(btn) btn.disabled=locked;
    });
    card.el.setAttribute('aria-busy',String(Boolean(card.busy)));
  }
  function render(card){
    const vote=votes[card.code];
    const action=vote&&(vote.action==='more'||vote.action==='less')?vote.action:'';
    const open=Boolean(card.open);
    if(card.more) card.more.setAttribute('aria-pressed',String(action==='more'&&!open));
    if(card.less){
      card.less.setAttribute('aria-pressed',String(action==='less'));
      card.less.setAttribute('aria-expanded',String(open));
    }
    if(card.reset) card.reset.hidden=!action;
    if(card.reasons) card.reasons.hidden=!open;
    card.reasonButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(action==='less'&&vote.reason===btn.dataset.fbReason)));
    card.el.classList.toggle('has-vote',Boolean(action));
    sync(card);
  }
  function renderAll(){cards.forEach(render);}

  function request(method,path,payload){
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),12000);
    const options={method:method,credentials:'omit',cache:'no-store',mode:'cors',signal:controller.signal,headers:{'Accept':'application/json'}};
    if(payload){options.headers['Content-Type']='application/json';options.body=JSON.stringify(payload);}
    return window.fetch(api+path,options).then(async response=>{
      let data=null;
      try{data=await response.json();}catch(_e){}
      if(!response.ok||!data||data.ok!==true){
        const error=new Error('feedback_request_failed');
        error.status=response.status||0;
        error.code=data&&data.error||'';
        throw error;
      }
      return data;
    }).finally(()=>window.clearTimeout(timer));
  }
  // 逐条提交，避免同一浏览器快速点击多张卡片时旧响应覆盖新状态。
  let tail=Promise.resolve();
  function queued(task){
    const run=tail.then(task,task);
    tail=run.catch(()=>undefined);
    return run;
  }
  async function send(card,payload,successText,openOnSuccess){
    const focused=document.activeElement;
    card.busy=true;
    message(card,'保存中…','pending');
    render(card);
    try{
      const data=await queued(()=>request('POST','/api/v1/feedback',payload));
      votes=data&&data.votes&&typeof data.votes==='object'?data.votes:votes;
      const saved=votes[card.code];
      card.open=Boolean(openOnSuccess&&saved&&saved.action==='less');
      render(card);
      message(card,successText,'ok');
    }catch(error){
      // 保存失败时退回上一次服务端确认的界面，不留下貌似已生效的选中状态。
      render(card);
      message(card,errorText(error),'error');
    }finally{
      card.busy=false;
      sync(card);
      // 保存期间禁用按钮会让键盘焦点掉回页面；完成后把焦点还给原按钮（撤销后回到“推荐类似”）。
      if(focused&&card.el.contains(focused)){
        const target=!focused.disabled&&!focused.hidden?focused:card.more;
        if(target&&!target.disabled) target.focus({preventScroll:true});
      }
    }
  }
  cards.forEach(card=>{
    if(!card.code||!card.more||!card.less) return;
    card.more.addEventListener('click',()=>{
      if(!card.ready||card.busy) return;
      const current=votes[card.code];
      if(current&&current.action==='more'){
        send(card,{client:client,code:card.code,action:'clear'},'已撤销这条反馈。',false);
      }else{
        send(card,{client:client,code:card.code,action:'more'},'已记下，你的推荐会汇总影响后续排序。',false);
      }
    });
    card.less.addEventListener('click',()=>{
      if(!card.ready||card.busy) return;
      const current=votes[card.code];
      if(current&&current.action==='less'){
        card.open=!card.open;
        message(card,'','');
        render(card);
      }else{
        // 先展开原因选项；选定后才提交，避免把读者误点直接当作强负反馈。
        card.open=true;
        message(card,'','');
        render(card);
      }
    });
    card.reasonButtons.forEach(btn=>btn.addEventListener('click',()=>{
      if(!card.ready||card.busy) return;
      const current=votes[card.code];
      const reason=btn.dataset.fbReason;
      if(current&&current.action==='less'&&current.reason===reason) return;
      send(card,{client:client,code:card.code,action:'less',reason:reason},'已记下，你的选择会汇总影响后续排序。',true);
    }));
    if(card.reset) card.reset.addEventListener('click',()=>{
      if(!card.ready||card.busy||!votes[card.code]) return;
      send(card,{client:client,code:card.code,action:'clear'},'已撤销这条反馈。',false);
    });
  });

  async function load(){
    try{
      const data=await request('GET','/api/v1/feedback?client='+encodeURIComponent(client));
      votes=data&&data.votes&&typeof data.votes==='object'?data.votes:{};
      cards.forEach(card=>{card.ready=true;card.busy=false;const v=votes[card.code];card.open=Boolean(v&&v.action==='less');});
      renderAll();
    }catch(error){
      // 读取失败但保存接口可能仍可用：不锁死按钮，让读者重试时得到明确结果。
      cards.forEach(card=>{card.ready=true;card.busy=false;render(card);});
      if(error&&error.status===403) cards.forEach(card=>message(card,errorText(error),'error'));
    }
  }
  renderAll();
  load();
})();
