'use strict';
(function(){
 const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
 const fallback=[['US','United States'],['GB','United Kingdom'],['CA','Canada'],['AU','Australia'],['DE','Germany'],['FR','France'],['IN','India'],['NL','Netherlands'],['NZ','New Zealand'],['PL','Poland'],['SG','Singapore'],['ZA','South Africa'],['BR','Brazil'],['AT','Austria'],['BE','Belgium'],['CH','Switzerland'],['ES','Spain'],['IT','Italy'],['MX','Mexico'],['KE','Kenya'],['NG','Nigeria'],['ZW','Zimbabwe'],['AE','United Arab Emirates'],['JP','Japan'],['PH','Philippines'],['IE','Ireland']].map(([code,name])=>({code,name,providers:[]}));
 const names={adzuna:'Adzuna',jooble:'Jooble',usajobs:'USAJOBS'};
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
 const link=(label,url,cls)=>{const a=el('a',cls,label);const safe=Career.safeUrl(url);a.href=safe||'/employers/';a.target='_blank';a.rel='noopener noreferrer';return a};
 const get=async(path,signal)=>{const r=await fetch(path,{signal,cache:'no-store'});let data;try{data=await r.json()}catch(e){throw Error('Job service is not available yet.')}if(!r.ok)throw Error(data.error||'Job service unavailable');return data};
 let geo={},markets=fallback,controller=null,sequence=0,page=1,last=null;
 function market(){const code=$('market').value;return code==='auto'?geo.country||'':code==='worldwide'?'':code}
 function providerOptions(){const selected=$('live-provider').value,available=markets.find(m=>m.code===market())?.providers||[];const list=$('live-provider');list.replaceChildren();for(const [value,label] of [['auto','Recommended'],['catalog','Public catalog'],...available.map(c=>[c,names[c]||c])]){const o=el('option','',label);o.value=value;list.append(o)}if([...list.options].some(o=>o.value===selected))list.value=selected;else list.value='auto'}
 function chooseProvider(){const providers=markets.find(m=>m.code===market())?.providers||[],p=$('live-provider').value;if(p==='catalog')return '';if(p!=='auto')return providers.includes(p)?p:'';return providers.find(x=>x!=='jooble')||providers[0]||''}
 function locationText(){const loc=[geo.city,geo.subdivision,geo.countryName].filter(Boolean).join(', ');$('discovery-location').textContent=loc?'Approximate region: '+loc+' · change market anytime':'Approximate location unavailable. Choose a country or worldwide feeds.'}
 function currentQuery(){const country=market(),provider=chooseProvider(),scope=$('scope').value,q=$('q').value.trim(),specified=$('location').value.trim(),category=$('category').value,mode=$('mode').value;let where=specified;if(!where&&scope==='nearby'&&country===geo.country&&$('market').value==='auto')where=[geo.city,geo.subdivision].filter(Boolean).join(', ');const keywords=[q,category&&!q?category:'',mode==='remote'&&!/\bremote\b/i.test(q)?'remote':''].filter(Boolean).join(' ').slice(0,120);return {country,provider,q:keywords,where,near:!specified&&scope==='nearby'&&country===geo.country&&$('market').value==='auto'}}
 function notice(title,body){const n=el('div','notice live-notice');n.append(el('strong','',title),el('p','small',body));return n}
 function updateURL(){const p=new URLSearchParams(location.search);for(const [key,id,def] of [['market','market','auto'],['scope','scope','nearby'],['provider','live-provider','auto']]){const v=$(id).value;if(v&&v!==def)p.set(key,v);else p.delete(key)}history.replaceState(null,'',location.pathname+(p.size?'?'+p.toString():''))}
 function render(data,query){
  const root=$('live-results');root.replaceChildren();
  if(data.total===null||data.total===undefined){root.append(notice('Live partner search',data.notice||'No live provider connected.'));return}
  const name=names[data.provider]||'Partner',marketName=markets.find(m=>m.code===query.country)?.name||query.country,head=el('div','results-head live-heading');
  const text=el('div');text.append(el('h2','',name+' results in '+marketName),el('p','small muted',Number(data.total).toLocaleString()+' provider-reported matches · '+data.jobs.length+' listings returned on page '+page));head.append(text);root.append(head);
  root.append(notice('Live search coverage',data.notice+' Counts are reported by this provider, not a worldwide total. Category and work filters are keyword hints for partner search; verify details on the posting.'));
  if(!data.jobs.length){root.append(notice('No live results on this page','Try a broader keyword, select the entire country, or choose another connected market.'));return}
  const list=el('div','job-list live-list');let visible=[...data.jobs],sort=$('sort').value;
  if(sort==='recent')visible.sort((a,b)=>String(b.posted).localeCompare(String(a.posted)));
  if(sort==='title')visible.sort((a,b)=>a.title.localeCompare(b.title));
  for(const j of visible){if(!Career.safeUrl(j.url))continue;const card=el('article','job-card'),top=el('div','job-top'),main=el('div');main.append(el('h3','',j.title),el('p','company',j.company+' · '+j.location));top.append(main);card.append(top);
   const tags=el('div','tags');for(const tag of [j.type,j.category,Number.isFinite(j.distanceKm)?'~'+j.distanceKm.toLocaleString()+' km away':''].filter(Boolean))tags.append(el('span','tag',tag));if(tags.childElementCount)card.append(tags);
   const bottom=el('div','job-bottom'),attribution=el('div','provider-attribution');attribution.append(el('span','small muted','Listing from'),link(j.source,j.sourceUrl,j.source==='Adzuna'?'adzuna-credit':'text-link'));const actions=el('div','actions'),saved=Career.state.applications.some(x=>x.id===j.id||x.url===j.url),save=button(saved?'Saved ✓':'Save','secondary compact',()=>{const r=Career.addItem(j);save.textContent=r.saved?'Saved ✓':'Saved for this session';save.disabled=true});save.disabled=saved;actions.append(save,link('View listing ↗',j.url,'button compact'));bottom.append(attribution,actions);card.append(bottom);list.append(card)
  }
  root.append(list);const nav=el('div','pagination');const prev=button('Previous','secondary',()=>{page--;run(false)}),next=button('Next','secondary',()=>{page++;run(false)});prev.disabled=page<=1;next.disabled=!data.hasMore;nav.append(prev,el('span','small','Page '+page),next);root.append(nav);
 }
 async function run(reset=true){if(reset)page=1;const query=currentQuery(),root=$('live-results'),id=++sequence;controller?.abort();controller=new AbortController();updateURL();last=null;
  if(!query.country||!query.provider){const chosen=$('live-provider').value==='catalog'||$('market').value==='worldwide';root.replaceChildren(notice(chosen?'Worldwide public catalog':'More local sources coming soon',chosen?'Browse the public feed below. Select a connected country for live job searches.':'No authorized local job-search provider is connected for this market. The public remote catalog below is still available, as are direct employer career sites.'));return}
  root.replaceChildren(notice('Searching '+names[query.provider]+'…','Looking for live opportunities in the selected market.'));
  const p=new URLSearchParams({country:query.country,provider:query.provider,q:query.q,where:query.where,page:String(page),near:query.near?'1':'0'});
  try{const data=await get('/api/job-search?'+p,controller.signal);if(id!==sequence)return;last={data,query};render(data,query)}catch(e){if(id!==sequence||e.name==='AbortError')return;root.replaceChildren(notice('Live source unavailable',e.message))}
 }
 async function init(){if(!$('live-results'))return;let data;try{data=await get('/api/job-context');if(Array.isArray(data.markets))markets=data.markets;geo=data.region||{}}catch(e){geo={}}
  locationText();for(const m of markets){const o=el('option','',m.name+(m.providers.length?' · live search':''));o.value=m.code;$('market').append(o)}
  if(params.has('market')&&[...$('market').options].some(o=>o.value===params.get('market')))$('market').value=params.get('market');
  if(params.get('scope')==='country')$('scope').value='country';
  providerOptions();if([...$('live-provider').options].some(o=>o.value===params.get('provider')))$('live-provider').value=params.get('provider');
  $('market').addEventListener('change',()=>{providerOptions();if($('market').value!=='auto'&&$('market').value!=='worldwide')$('scope').value='country';run()});
  $('scope').addEventListener('change',()=>run());$('live-provider').addEventListener('change',()=>run());$('market-search').addEventListener('click',()=>run());$('search').addEventListener('click',()=>run());
  for(const id of ['q','location'])$(id).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();run()}});
  for(const id of ['category','mode'])$(id).addEventListener('change',()=>run());
  $('sort').addEventListener('change',()=>{if(last)render(last.data,last.query)});
  $('clear-filters').addEventListener('click',()=>{$('market').value='auto';$('scope').value='nearby';providerOptions();$('live-provider').value='auto';run()});
  $('profile-search').addEventListener('click',()=>{const p=Career.state.profile;if(p.target||p.skills||p.location){$('q').value=p.target||String(p.skills||'').split(/[,;\n]/)[0].trim();$('location').value=p.location||'';$('q').dispatchEvent(new Event('input'));$('location').dispatchEvent(new Event('input'));run()}else{location.href='/profile/'}});
  run();
 }
 document.addEventListener('DOMContentLoaded',init);
})();
