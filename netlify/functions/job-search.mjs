import {markets,joobleHosts,providers,region,response,coords} from './job-context.mjs';
const clean=(v,max=180)=>String(v||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const positive=v=>Number.isFinite(Number(v))&&Number(v)>=0?Math.floor(Number(v)):0;
const maxPage=50,pageSize=20;
const links={US:'https://www.adzuna.com/',GB:'https://www.adzuna.co.uk/',CA:'https://www.adzuna.ca/',AU:'https://www.adzuna.com.au/',DE:'https://www.adzuna.de/',FR:'https://www.adzuna.fr/',IN:'https://www.adzuna.in/',NL:'https://www.adzuna.nl/',NZ:'https://www.adzuna.co.nz/',PL:'https://www.adzuna.pl/',SG:'https://www.adzuna.sg/',ZA:'https://www.adzuna.co.za/',BR:'https://www.adzuna.com.br/',AT:'https://www.adzuna.at/',BE:'https://www.adzuna.be/',CH:'https://www.adzuna.ch/',ES:'https://www.adzuna.es/',IT:'https://www.adzuna.it/',MX:'https://www.adzuna.com.mx/'};
function safeUrl(value){try{const u=new URL(value);if(u.protocol!=='https:'&&u.protocol!=='http:')return '';if(u.username||u.password)return '';return u.href}catch(e){return ''}}
function haversine(a,b){if(!a||!b)return null;const r=Math.PI/180,dlat=(b[0]-a[0])*r,dlon=(b[1]-a[1])*r,x=Math.sin(dlat/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dlon/2)**2;return Math.round(6371*2*Math.asin(Math.sqrt(Math.min(1,x))))}
function row(d){const url=safeUrl(d.url),title=clean(d.title);if(!url||!title)return null;return {...d,id:clean(d.source+'-'+d.id,150),title,company:clean(d.company,120)||'Employer not specified',location:clean(d.location)||'Location not specified',url,sourceUrl:safeUrl(d.sourceUrl),posted:clean(d.posted,40),type:clean(d.type,80),category:clean(d.category,80),coordinates:d.coordinates||null}}
function adzunaRows(data,country){if(!Array.isArray(data.results))throw Error('Invalid response');return {total:positive(data.count),jobs:data.results.map(j=>row({source:'Adzuna',sourceUrl:links[country],id:j.id,title:j.title,company:j.company?.display_name,location:j.location?.display_name,url:j.redirect_url,posted:j.created,type:[j.contract_time,j.contract_type].filter(Boolean).join(' · '),category:j.category?.label,coordinates:coords(j.latitude,j.longitude)})).filter(Boolean)}}
function joobleRows(data,country){if(!Array.isArray(data.jobs))throw Error('Invalid response');return {total:positive(data.totalCount),jobs:data.jobs.map(j=>row({source:'Jooble',sourceUrl:'https://'+joobleHosts[country]+'/',id:j.id,title:j.title,company:j.company,location:j.location,url:j.link,posted:j.updated,type:j.type,coordinates:null})).filter(Boolean)}}
function usaRows(data){const result=data.SearchResult;if(!Array.isArray(result?.SearchResultItems))throw Error('Invalid response');return {total:positive(result.SearchResultCountAll),jobs:result.SearchResultItems.map(j=>{const d=j.MatchedObjectDescriptor||{},locations=Array.isArray(d.PositionLocation)?d.PositionLocation:[];return row({source:'USAJOBS',sourceUrl:'https://www.usajobs.gov/',id:j.MatchedObjectId,title:d.PositionTitle,company:d.OrganizationName,location:d.PositionLocationDisplay,url:d.PositionURI,posted:d.PublicationStartDate,type:d.PositionSchedule?.[0]?.Name,category:d.JobCategory?.[0]?.Name,coordinates:locations.length===1?coords(locations[0].Latitude,locations[0].Longitude):null})}).filter(Boolean)}}
async function fetchJson(url,options={},fetcher=fetch){const res=await fetcher(url,{...options,signal:AbortSignal.timeout(10000),redirect:'error'});if(!res.ok){const e=Error('Provider unavailable');e.status=res.status;throw e}return res.json()}
async function search(env,provider,country,q,where,page,origin,fetcher=fetch){
 let result;if(provider==='adzuna'){
  const u=new URL('https://api.adzuna.com/v1/api/jobs/'+country.toLowerCase()+'/search/'+page);u.search=new URLSearchParams({app_id:env.ADZUNA_APP_ID,app_key:env.ADZUNA_APP_KEY,results_per_page:String(pageSize),'content-type':'application/json',...(q?{what:q}:{}),...(where?{where:where}:{})}).toString();
  result=adzunaRows(await fetchJson(u,{headers:{Accept:'application/json'}},fetcher),country);
 }else if(provider==='jooble'){
  if(!q)return {jobs:[],total:null,provider,notice:'Jooble requires a job title or keyword. Enter one to search.'};
  result=joobleRows(await fetchJson('https://'+joobleHosts[country]+'/api/'+encodeURIComponent(env['JOOBLE_KEY_'+country]),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({keywords:q,location:where||markets[country],page,ResultOnPage:pageSize})},fetcher),country);
 }else if(provider==='usajobs'){
  const u=new URL('https://data.usajobs.gov/api/Search');u.search=new URLSearchParams({Page:String(page),ResultsPerPage:String(pageSize),WhoMayApply:'public',...(q?{Keyword:q}:{}),...(where?{LocationName:where,Radius:'50'}:{})}).toString();
  result=usaRows(await fetchJson(u,{headers:{'User-Agent':env.USAJOBS_EMAIL,'Authorization-Key':env.USAJOBS_API_KEY,Accept:'application/json'}},fetcher));
 }else return {jobs:[],total:null,provider:'',notice:'No authorized partner source is connected for this market.'};
 if(origin){result.jobs=result.jobs.map(j=>({...j,distanceKm:haversine(origin,j.coordinates)}));result.jobs.sort((a,b)=>(a.distanceKm??Infinity)-(b.distanceKm??Infinity))}
 return {...result,provider,country,page,hasMore:page<maxPage&&page*pageSize<result.total,notice:origin?'Approximate distance sorts the returned page only.':'Results supplied by the selected provider.'}
}
export {haversine,adzunaRows,joobleRows,usaRows,search};
export default async function handler(request,context){
 if(request.method!=='GET')return response({error:'Method not allowed'},405);
 const query=new URL(request.url).searchParams,geo=region(context.geo),country=clean(query.get('country'),2).toUpperCase(),provider=clean(query.get('provider'),20),q=clean(query.get('q'),120),where=clean(query.get('where'),120),page=Number(query.get('page')||1);
 if(!Object.hasOwn(markets,country)||!Number.isInteger(page)||page<1||page>maxPage)return response({error:'Invalid market or page'},400);
 if(!providers(process.env,country).includes(provider))return response({jobs:[],total:null,notice:'No authorized connection for this provider and market.'});
 const origin=query.get('near')==='1'&&country===geo.country?geo.coordinates:null;
 try{return response(await search(process.env,provider,country,q,where,page,origin))}catch(e){return response({error:e.status===429?'Provider daily allowance reached. Try again later.':'Provider temporarily unavailable. Try the public catalog.'},e.status===429?429:502)}
}
export const config={path:'/api/job-search',rateLimit:{windowLimit:10,windowSize:60,aggregateBy:['ip','domain']}};
