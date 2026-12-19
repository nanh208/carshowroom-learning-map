"""Check the actual exported offline artifact. Run after build_learning_map.py."""
import json
import re
import unittest
from pathlib import Path

BASE = Path(__file__).resolve().parent
PAGE = (BASE / 'index.html').read_text(encoding='utf-8')


def dataset(name):
    return json.loads(re.search(r'<script [^>]*id="'+name+r'"[^>]*>(.*?)</script>',PAGE,re.S)[1])


GRAPH = dataset('code-data')
ROWS = dataset('project-data')['rows']
ENDPOINTS = {r['verb']+' '+r['route']:r['key'] for r in GRAPH['endpoints']}


def walk(key):
    result = set()
    pending = [key]
    while pending:
        k = pending.pop()
        if k in result:
            continue
        result.add(k)
        pending.extend(c[0] for c in GRAPH['methods'].get(k,{}).get('calls',[]))
    return result


class IndexTests(unittest.TestCase):
    def test_inventory(self):
        self.assertEqual(len(ENDPOINTS),len(GRAPH['endpoints']))
        screens = [r for r in ROWS if 'owner' in r]
        self.assertEqual(len(screens),len(GRAPH['router']))
        self.assertEqual(len({r['file'] for r in screens}),len(screens))
        for row in screens:
            self.assertIn(row['file'],GRAPH['front'])
        self.assertEqual({r['owner'] for r in screens},{'Mạnh','Nam','Minh','Thịnh','Ngọc Anh'})

    def test_java_edges(self):
        for k,m in GRAPH['methods'].items():
            for dest,at,_,_ in m['calls']:
                self.assertTrue(dest in GRAPH['methods'] or dest.split('.')[0] in GRAPH['repos'],(k,dest))
                self.assertGreaterEqual(at,m['at'])
        for e in GRAPH['endpoints']:
            self.assertIn(e['key'],GRAPH['methods'])

    def test_front(self):
        for file,view in GRAPH['front'].items():
            for call in view['http']:
                self.assertIsNotNone(call['api'],(file,call))
                server=GRAPH['endpoints'][call['api']]
                self.assertIn(server['verb'],(call['verb'],'ANY'))
                self.assertLessEqual(call['start'],call['at'])
        checkout=GRAPH['front']['frontend/src/views/Checkout.vue']['http']
        self.assertEqual({a['path'] for a in checkout if a['func']=='submit' and a['verb']=='POST' and a['path'] in ('/orders','/public/checkout')},{'/orders','/public/checkout'})
        self.assertEqual(next(a['func'] for a in checkout if a['path']=='/account/addresses'),'onMounted')
        login=GRAPH['front']['frontend/src/views/Login.vue']['via']
        self.assertTrue(any(GRAPH['front'][file]['http'][n]['path']=='/auth/login' for file,n,_ in login))

    def test_schema(self):
        covered=set()
        for row in GRAPH['repos'].values():
            self.assertIn(row['entity'],GRAPH['entities'])
        for model,e in GRAPH['entities'].items():
            self.assertIn(e['table'],GRAPH['tables'],model)
            covered.update([e['table'],*e['extra']])
        self.assertEqual(covered,set(GRAPH['tables']))
        for t in GRAPH['tables'].values():
            for col,dest,key,_ in t['fk']:
                self.assertTrue(any(x.startswith('['+col+']') for x in t['cols']))
                self.assertTrue(any(x.startswith('['+key+']') for x in GRAPH['tables'][dest]['cols']))

    def test_guides(self):
        guides=re.findall(r"'([A-Z]+ /api[^']*)': \['([^']+)'", (BASE/'code_guides.js').read_text(encoding='utf-8'))
        self.assertGreaterEqual(len(guides),17)
        for ep,repo in guides:
            self.assertIn(repo,walk(ENDPOINTS[ep]),ep)
        for ep in GRAPH['points']:
            self.assertIn(ep,ENDPOINTS)
        self.assertIn('OrderService.place',walk(ENDPOINTS['POST /api/orders']))
        self.assertIn('OrderService.place',walk(ENDPOINTS['POST /api/public/checkout']))
        self.assertEqual(GRAPH['repos']['OrderRepo']['entity'],'CustomerOrder')
        self.assertEqual(GRAPH['entities']['CustomerOrder']['table'],'orders')
        self.assertIn('OrderItem',GRAPH['entities']['CustomerOrder']['children'])
        self.assertIn('BidRepo.save',walk(ENDPOINTS['POST /api/auctions/{id}/bids']))
        self.assertIn('JournalArticleRepo.save',[row[0] for row in GRAPH['methods']['JournalController.adminCreate']['calls']])

    def test_question_bank(self):
        teams = GRAPH['exam']
        self.assertEqual(set(teams),set(dataset('project-data')['team']))
        prompts = set()
        for name,topics in teams.items():
            self.assertEqual(len(topics),10,name)
            for topic in topics:
                rows = topic['items']
                self.assertEqual([r['kind'] for r in rows],['Java']*8+['API','SQL'])
                for r in rows:
                    self.assertTrue(r['a'].strip() and r['q'].strip() and r['refs'])
                    for file,at in r['refs']:
                        self.assertTrue(file.endswith(('.java','.sql')) and at>0)
                    self.assertNotIn(r['q'],prompts)
                    prompts.add(r['q'])
                    key=GRAPH['endpoints'][r['api']]['key']
                    self.assertIn(r['branch'],walk(key),r['q'])
                self.assertEqual(rows[-1]['refs'][-1][0],GRAPH['sql'])
        self.assertEqual(len(prompts),500)

    def test_reference_guard(self):
        from question_bank import locate, marker
        signature=marker('repo.save(item)')
        self.assertEqual(locate(['new line','repo.save(item)'],1,signature,'Example.java'),2)
        with self.assertRaises(ValueError):
            locate(['other code'],1,signature,'Example.java')

    def test_embedded(self):
        for filename in ('code_view.html','code_view.css','code_guides.js','code_view.js','quiz.js','quiz.css','quiz.html'):
            self.assertTrue((BASE/filename).read_text(encoding='utf-8') in PAGE,filename)
        self.assertNotIn('D:/backup/',PAGE)
        self.assertNotIn('__DATA__',PAGE)


if __name__ == '__main__':
    unittest.main()
