# Read-only analysis of a lighter source model. Input: entries.json (written by build.mjs). Output: analysis.json
import json, re, collections
E = json.load(open('entries.json'))
P = {p['slug']: p for p in json.load(open('data/people.json'))['people']}
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().replace('’', '').replace("'", '')).strip('-')
VIA_NORMAL = {"Jim Nielsen's Notes": 'Jim Nielsen', 'Jim Nielsen’s Notes': 'Jim Nielsen', "Jim's Blog": 'Jim Nielsen'}
out = {}
# 1. proposed by: values (one-time migration) and how each was found
for e in E:
    e['by'] = [P[s]['name'] for s, r in e['rels'].items() if 'wrote' in r and s in P] if e['collection'] == 'links' else []
    e['bySignal'] = [('title' if n in (e['title'] or '') else 'first line' if n in e['first'] else 'domain only') for n in e['by']]
    v = e['via']['label'] if e['via'] else None
    e['viaName'] = VIA_NORMAL.get(v, v)
names = sorted({n for e in E for n in e['by']} | {e['viaName'] for e in E if e['viaName']})
out['knownNames'] = len(names)
nameSlugs = {slug(n): n for n in names}
# 2. person tags: a tag whose slug equals a known name
personTags = sorted({t for e in E for t in e['tags'] if t in nameSlugs})
out['personTags'] = personTags
# 3. lighter model per person: by + via + tag (+ prose mention of a known name, optional)
def rel(e, n):
    r = []
    if n in e['by']: r.append('by')
    if e['viaName'] == n: r.append('via')
    if slug(n) in e['tags']: r.append('tag')
    txt = (e['first'] or '')
    return r
people = {}
for n in names:
    ents = [e for e in E if rel(e, n)]
    people[n] = {'entries': len(ents), 'by': sum('by' in rel(e, n) for e in ents), 'via': sum('via' in rel(e, n) for e in ents), 'tag': sum('tag' in rel(e, n) for e in ents)}
out['peopleLight'] = dict(sorted(people.items(), key=lambda kv: -kv[1]['entries']))
out['peopleLightPages'] = sum(v['entries'] >= 2 for v in people.values())
# people the full B2 model found only by prose mention, who drop out of the light model
full = collections.Counter(); mentionOnly = collections.Counter()
for e in E:
    for s, r in e['rels'].items():
        if s in P: full[P[s]['name']] += 1
        if s in P and r == ['mentioned'] and P[s]['name'] not in names: mentionOnly[P[s]['name']] += 1
out['lostMentionOnlyPeople'] = dict(mentionOnly.most_common())
# 4. publications by domain: linked + cited (body links), excluding personal domains (all links there share one by)
dom = collections.defaultdict(lambda: {'linked': [], 'cited': []})
for e in E:
    if e['host']: dom[e['host']]['linked'].append(e)
    for h in e['bodyHosts']:
        if h != e['host'] and h not in ('arpit.blog', 'cascade.arpit.codes'): dom[h]['cited'].append(e)
pubs = {}
for h, d in dom.items():
    bys = {tuple(x['by']) for x in d['linked']}
    personal = len(d['linked']) > 0 and len(bys) == 1 and bys != {()}
    n = len({x['page'] for x in d['linked'] + d['cited']})
    pubs[h] = {'linked': len(d['linked']), 'cited': len({x['page'] for x in d['cited']}), 'entries': n, 'personal': personal}
out['domainsRecurring'] = {h: v for h, v in sorted(pubs.items(), key=lambda kv: -kv[1]['entries']) if v['entries'] >= 2}
out['bySignals'] = collections.Counter(s for e in E for s in e['bySignal'])
out['linksWithBy'] = sum(bool(e['by']) for e in E if e['collection'] == 'links')
# 5. the seven tags, entry by entry
TAGS = ['jim-nielsen', 'simon-willison', 'jeremy-keith', 'dave-rupert', 'heydon-pickering', 'nic-chan', 'piccalilli']
SLUG = {'jim-nielsen': 'jim-nielsen', 'simon-willison': 'simon-willison', 'jeremy-keith': 'jeremy-keith', 'dave-rupert': 'dave-rupert', 'heydon-pickering': 'heydon-pickering', 'nic-chan': 'nic-chan', 'piccalilli': 'piccalilli'}
tables = {}
for t in TAGS:
    rows = []
    for e in E:
        r = e['rels'].get(SLUG[t], [])
        intag = t in e['tags']
        if not (intag or r): continue
        name = P[SLUG[t]]['name'] if SLUG[t] in P else 'Piccalilli'
        rows.append({'page': e['page'], 'kind': e['collection'][:-1], 'date': e['date'][:10], 'title': e['clean'] or e['first'][:70], 'tag': intag,
                     'by': name in e['by'] or (t == 'piccalilli' and e['host'] == 'piccalil.li'), 'via': e['viaName'] == name,
                     'other': [x for x in r if x == 'mentioned'] and ('named in text' if re.search(re.escape(name.split()[0]), e['first'] + ' ' + (e['title'] or '')) or True else '') ,
                     'bodyLinks': [h for h in e['bodyHosts'] if h in (P[SLUG[t]]['domains'] if SLUG[t] in P else ['piccalil.li'])]})
    tables[t] = rows
out['tagTables'] = tables
json.dump(out, open('analysis.json', 'w'), indent=1, ensure_ascii=False, default=list)
print(json.dumps({k: out[k] for k in ['knownNames', 'personTags', 'peopleLightPages', 'lostMentionOnlyPeople', 'bySignals', 'linksWithBy']}, ensure_ascii=False, indent=1))
print(json.dumps(dict(list(out['peopleLight'].items())[:14]), ensure_ascii=False))
print(json.dumps(out['domainsRecurring'], ensure_ascii=False))
for t in TAGS: print(t, [(r['page'][:40], 'T' if r['tag'] else '-', 'B' if r['by'] else '-', 'V' if r['via'] else '-', 'M' if r['other'] else '-') for r in tables[t]])
