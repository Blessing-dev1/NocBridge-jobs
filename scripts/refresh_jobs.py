"""Build a public listing index from approved feeds. No private user data or keys.

Public aggregators: Remotive and Remote OK are attributed and linked on-page.
Employer ATS feeds are disabled for public redistribution by default; enable only
after the operator confirms permission for the particular employer/source.
"""
from __future__ import annotations
from urllib.request import Request, urlopen
from urllib.parse import urlparse, quote
from html.parser import HTMLParser
from datetime import datetime, timezone, timedelta
from pathlib import Path
import hashlib, json, re, logging
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'public/jobs.json'
CONFIG=ROOT/'scripts/employers.json'
LOG=logging.getLogger('catalog')
UTC=timezone.utc
SKILLS=['Python','JavaScript','TypeScript','React','Node.js','SQL','Java','C++','C#','Go','Rust','Kubernetes','Docker','AWS','Azure','GCP','Excel','Tableau','Power BI','HTML','CSS','Git','Figma','Salesforce','HubSpot','QuickBooks','Accounting','Bookkeeping','Customer service','Customer success','Technical support','Project management','Product management','Data analysis','Data science','Machine learning','Marketing','SEO','Copywriting','Graphic design','UX design','Content writing','Sales','Recruiting','Human resources','Healthcare','Nursing','Teaching','Education','Finance','Operations','Logistics','Supply chain','Business development','Communication','Leadership','Spanish','French','German','English','Research','Cybersecurity','Security','Linux','DevOps','Testing','Quality assurance','Project coordination','Administration','Writing','Social media','Video editing','Editing','Design']
CATEGORIES={
 'Technology':('software','developer','engineer','programmer','devops','data analyst','data scientist','cybersecurity','technical architect','machine learning',' IT ','cloud','qa '),
 'Sales & Marketing':('sale','marketing','account executive','business development','seo','growth','advertis'),
 'Customer Support':('support','customer success','customer service','help desk','client success','customer care'),
 'Finance & Accounting':('accountant','accounting','finance','financial','bookkeeper','auditor','tax ','payroll'),
 'Design & Creative':('designer','design','creative','copywriter','writer','editor','content','illustrat'),
 'Healthcare':('nurse','medical','healthcare','clinical','health ','therapist','physician'),
 'Education':('teacher','teaching','education','instructor','tutor','curriculum'),
 'Operations & Admin':('operations','admin','logistics','supply chain','procurement','human resources','recruit','scheduler','coordinator','project manager'),
}
class TextExtractor(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.parts=[];self.hidden=0
 def handle_starttag(self,tag,attrs):
  if tag in ('script','style'):self.hidden+=1
 def handle_endtag(self,tag):
  if tag in ('script','style') and self.hidden:self.hidden-=1
 def handle_data(self,data):
  if not self.hidden:self.parts.append(data)
def plain(value,limit=200000):
 if not isinstance(value,str):return ''
 p=TextExtractor()
 try:p.feed(value[:limit])
 except Exception:return ''
 return re.sub(r'\s+',' ',' '.join(p.parts)).strip()
def clean(value,limit=200):return plain(value,limit*8)[:limit]
def valid_url(value,host=None):
 if not isinstance(value,str) or len(value)>2048:return ''
 try:
  p=urlparse(value)
  if p.scheme!='https' or not p.hostname or p.username or p.password or p.port not in (None,443):return ''
  if host and p.hostname.lower() not in host:return ''
  return value
 except ValueError:return ''
def date_string(value):
 if isinstance(value,(int,float)):
  try:return datetime.fromtimestamp(value/1000 if value>1e12 else value,UTC).isoformat()
  except (ValueError,OverflowError,OSError):return ''
 if isinstance(value,str):
  try:return datetime.fromisoformat(value.replace('Z','+00:00')).isoformat()
  except ValueError:return ''
 return ''
def skills_for(text):
 return [s for s in SKILLS if re.search(r'(?<![a-zA-Z0-9])'+re.escape(s)+r'(?![a-zA-Z0-9])',text,re.I)][:18]
def category_for(title,description='',hint=''):
 t=f' {title} {hint} '.lower()
 for name,keys in CATEGORIES.items():
  if any(k.lower() in t for k in keys):return name
 return 'Other'
def normalize(source,jobid,title,company,location,url,description='',remote=False,posted='',kind='',category='',tags=()):
 title=clean(title,180);company=clean(company,120);location=clean(location,180) or 'Location not specified'
 if not title or not company or not jobid or not valid_url(url):return None
 tags=' '.join(clean(t,80) for t in tags if isinstance(t,str)) if isinstance(tags,list) else ''
 text=title+' '+tags+' '+plain(description)
 identifier=hashlib.sha256((source+'\0'+str(jobid)).encode()).hexdigest()[:24]
 return {'id':identifier,'title':title,'company':company,'location':location,'url':url,'source':source,'remote':bool(remote),'posted':date_string(posted),'type':clean(kind,60),'category':category_for(title,text,clean(category,80)),'skills':skills_for(text)}
def get_json(url):
 request=Request(url,headers={'User-Agent':'NocBridge Career job catalog/1.0 (daily public-feed refresh)','Accept':'application/json'})
 with urlopen(request,timeout=30) as r:
  data=r.read(18*1024*1024+1)
  if len(data)>18*1024*1024:raise ValueError('feed exceeded size limit')
  return json.loads(data.decode('utf-8'))
def normalize_remotive(data):
 if not isinstance(data,dict) or not isinstance(data.get('jobs'),list):raise ValueError('Unexpected Remotive response')
 result=[]
 for j in data['jobs']:
  if not isinstance(j,dict):continue
  url=valid_url(j.get('url'),{'remotive.com','www.remotive.com'})
  if not url:continue
  row=normalize('Remotive',j.get('id'),j.get('title'),j.get('company_name'),j.get('candidate_required_location') or 'Remote — verify region',url,j.get('description'),True,j.get('publication_date'),j.get('job_type'),j.get('category'),j.get('tags',[]))
  if row:result.append(row)
 return result
def normalize_remoteok(data):
 if not isinstance(data,list):raise ValueError('Unexpected Remote OK response')
 result=[]
 for j in data:
  if not isinstance(j,dict) or not j.get('id') or not j.get('position'):continue
  url=valid_url(j.get('url'),{'remoteok.com','www.remoteok.com','remoteok.io','www.remoteok.io'})
  if not url:continue
  row=normalize('Remote OK',j.get('id'),j.get('position'),j.get('company'),j.get('location') or 'Remote — verify region',url,j.get('description'),True,j.get('date') or j.get('epoch'),'', '',j.get('tags',[]))
  if row:result.append(row)
 return result
def employer_feed(c):
 # Preserves the original Greenhouse/Lever/Ashby integrations, but never
 # publishes an employer's board unless explicitly enabled in employers.json.
 token=quote(c['token'],safe='');kind=c['ats'];name=c['name'];source=name+' careers'
 if kind=='greenhouse':
  payload=get_json(f'https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true')
  if not isinstance(payload,dict) or not isinstance(payload.get('jobs'),list):raise ValueError('Invalid Greenhouse response')
  return [row for j in payload['jobs'] if isinstance(j,dict) and (row:=normalize(source,j.get('id'),j.get('title'),name,(j.get('location') or {}).get('name',''),valid_url(j.get('absolute_url')),j.get('content'),'remote' in str(j.get('location','')).lower(),j.get('first_published') or j.get('updated_at')))]
 if kind=='lever':
  payload=get_json(f'https://api.lever.co/v0/postings/{token}?mode=json')
  if not isinstance(payload,list):raise ValueError('Invalid Lever response')
  return [row for j in payload if isinstance(j,dict) and (row:=normalize(source,j.get('id'),j.get('text'),name,(j.get('categories') or {}).get('location',''),valid_url(j.get('hostedUrl')),j.get('descriptionPlain'),str(j.get('workplaceType')).lower()=='remote' or 'remote' in str(j.get('categories','')).lower(),j.get('createdAt'),(j.get('categories') or {}).get('commitment','')))]
 if kind=='ashby':
  payload=get_json(f'https://api.ashbyhq.com/posting-api/job-board/{token}')
  if not isinstance(payload,dict) or not isinstance(payload.get('jobs'),list):raise ValueError('Invalid Ashby response')
  return [row for j in payload['jobs'] if isinstance(j,dict) and j.get('isListed',True) and (row:=normalize(source,j.get('id') or j.get('jobUrl'),j.get('title'),name,j.get('location'),valid_url(j.get('jobUrl')),j.get('descriptionHtml'),bool(j.get('isRemote')) or 'remote' in str(j.get('location','')).lower(),j.get('publishedAt'), j.get('employmentType','')))]
 raise ValueError('Unknown ATS')
def sources():
 items=[('Remotive','https://remotive.com/remote-jobs',lambda:normalize_remotive(get_json('https://remotive.com/api/remote-jobs'))),('Remote OK','https://remoteok.com/',lambda:normalize_remoteok(get_json('https://remoteok.com/api')))]
 for c in json.loads(CONFIG.read_text())['employers']:
  if c.get('publish') is True:items.append((c['name']+' careers',c['career_url'],lambda c=c:employer_feed(c)))
 return items
def refresh():
 prev=json.loads(OUTPUT.read_text()) if OUTPUT.exists() else {'jobs':[],'sources':[]}
 now=datetime.now(UTC);alljobs=[];meta=[]
 entries=sources()
 def run(entry):
  name,url,fetch=entry
  try:return name,url,fetch(),None
  except Exception as e:LOG.warning('%s failed: %s',name,type(e).__name__);return name,url,None,type(e).__name__
 with ThreadPoolExecutor(max_workers=4) as pool:
  for name,url,rows,error in pool.map(run,entries):
   if rows is not None:
    meta.append({'name':name,'url':url,'state':'fresh','lastSuccess':now.isoformat(),'count':len(rows)});alljobs.extend(rows)
   else:
    old=next((s for s in prev.get('sources',[]) if s.get('name')==name),{});last=old.get('lastSuccess')
    try:valid=bool(last and datetime.fromisoformat(last)>=now-timedelta(hours=48))
    except (TypeError,ValueError):valid=False
    prior=[j for j in prev.get('jobs',[]) if j.get('source')==name] if valid else []
    alljobs.extend(prior);meta.append({'name':name,'url':url,'state':'stale' if prior else 'unavailable','lastSuccess':last,'count':len(prior)})
 # Stable unique identifiers per provider; do not combine different companies
 # solely because they share a title.
 jobs=list({j['id']:j for j in alljobs if j}.values())
 jobs.sort(key=lambda j:(j.get('posted') or '',j['id']),reverse=True)
 payload={'version':1,'generatedAt':now.isoformat(),'sources':meta,'jobs':jobs[:6000]}
 tmp=OUTPUT.with_suffix('.tmp');tmp.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':'))+'\n');tmp.replace(OUTPUT)
 LOG.info('Published %d listing summaries from %d sources.',len(payload['jobs']),len(meta))
if __name__=='__main__':
 logging.basicConfig(level=logging.INFO)
 refresh()
