import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import refresh_jobs as r
class CatalogTests(unittest.TestCase):
 def test_remotive(self):
  rows=r.normalize_remotive({'jobs':[{'id':1,'title':'Data Analyst','company_name':'Test fixture only','candidate_required_location':'Worldwide','url':'https://remotive.com/remote-jobs/data/fixture','description':'<p>Python and SQL</p>','publication_date':'2025-01-01T00:00:00','job_type':'full_time'},{'id':2,'title':'Invalid','company_name':'Fixture','url':'https://malicious.example/'}]})
  self.assertEqual(len(rows),1);self.assertEqual(rows[0]['category'],'Technology');self.assertIn('Python',rows[0]['skills']);self.assertIn('SQL',rows[0]['skills']);self.assertTrue(rows[0]['remote']);self.assertNotIn('description',rows[0])
 def test_remoteok(self):
  rows=r.normalize_remoteok([{'legal':'metadata'},{'id':'1','position':'Accountant','company':'Fixture','location':'US','url':'https://remoteok.com/remote-jobs/fixture','description':'<p>Excel</p><script>Python</script>','date':'2025-01-01T00:00:00Z','tags':['finance']}])
  self.assertEqual(len(rows),1);self.assertEqual(rows[0]['source'],'Remote OK');self.assertEqual(rows[0]['category'],'Finance & Accounting');self.assertIn('Excel',rows[0]['skills']);self.assertNotIn('Python',rows[0]['skills'])
 def test_security(self):
  for url in ['javascript:alert(1)','http://remotive.com/','https://a@remotive.com/','https://remotive.com.evil.test/']:self.assertEqual(r.valid_url(url,{'remotive.com'}),'')
 def test_permissions(self):
  self.assertEqual(len(r.sources()),2)
if __name__=='__main__':unittest.main()
