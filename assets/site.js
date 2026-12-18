(function(){
  const input=document.getElementById('entry-search');
  const entries=Array.from(document.querySelectorAll('[data-entry]'));
  if(!entries.length) return;
  const topicButtons=Array.from(document.querySelectorAll('[data-topic-filter]'));
  const counts={strong:document.getElementById('shown-strong'),watch:document.getElementById('shown-watch')};
  const totals={strong:document.querySelectorAll('[data-entry][data-label="strong"]').length,watch:document.querySelectorAll('[data-entry][data-label="watch"]').length};
  const status=document.getElementById('filter-status');
  const clear=document.getElementById('filter-clear');
  const empty=document.getElementById('no-results');
  const strongSection=document.querySelector('[data-section="strong"]');
  const watchSection=document.querySelector('[data-section="watch"]');
  let activeTopic='';
  function apply(){
    const q=(input&&input.value||'').trim().toLowerCase();
    const seen={strong:0,watch:0};
    entries.forEach(el=>{
      const topics=(el.dataset.topics||'').split('|');
      const okTopic=!activeTopic||topics.includes(activeTopic);
      const okText=!q||(el.dataset.search||'').toLowerCase().includes(q);
      const show=okTopic&&okText;
      el.hidden=!show;
      if(show) seen[el.dataset.label]++;
    });
    Object.keys(totals).forEach(k=>{if(counts[k]) counts[k].textContent=String(seen[k]);});
    if(strongSection) strongSection.hidden=seen.strong===0;
    if(watchSection) watchSection.hidden=seen.watch===0;
    const active=Boolean(activeTopic||q);
    if(empty) empty.hidden=seen.strong+seen.watch>0;
    if(status) status.innerHTML=active?('当前显示 <b>'+(seen.strong+seen.watch)+'</b> 项'):('共 <b>'+(totals.strong+totals.watch)+'</b> 项可筛选');
    if(clear) clear.hidden=!active;
    topicButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.topicFilter===activeTopic)));
  }
  if(input) input.addEventListener('input',apply);
  if(clear) clear.addEventListener('click',()=>{activeTopic='';if(input) input.value='';apply();if(input) input.focus();});
  topicButtons.forEach(btn=>btn.addEventListener('click',()=>{
    const topic=btn.dataset.topicFilter||'';
    activeTopic=activeTopic===topic?'':topic;
    apply();
    const anchor=document.getElementById('reading-list');
    if(activeTopic&&anchor) anchor.scrollIntoView({behavior:'smooth',block:'start'});
  }));
  apply();
})();
