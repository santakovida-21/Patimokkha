"""Work on the app's content straight from the repo's zip packs (no full site needed).

  python3 tools/content.py unpack REPO WORK
      WORK/secs/<id>.json   one file per rule / Khandhaka / Nidāna (list of sections:
                            t = title, h = body HTML, g, pt, ph = Pāḷi view), keyed by language (si/en/zh)
      WORK/sx/<lang>.json   whole search index per language (si, en, zh, pi-si, pi-ro)
      WORK/map.json         which pack holds which ids
  python3 tools/content.py site REPO WORK OUT
      OUT/data/<cat>.js and OUT/data/sx-<lang>.js in the artifact's (unpacked) format,
      for publishing changed files to the artifact (publish_files, mode patch)
  python3 tools/content.py repack REPO WORK [--dry]
      write WORK back into REPO/packs/*.zip and regenerate js/packs.js, sw.js, offline.json
      exactly as tools/pack_site.py does. --dry must print "changed: []" on an untouched WORK.
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pack_site as P

LANGS = ['si', 'en', 'zh', 'pi-si', 'pi-ro']
nat = lambda k: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', k)]


def pack_obj(zbytes):
    s = P.zip_payload(zbytes).decode()
    assert s.startswith('PMPK.c(') and s.endswith(');\n')
    return json.loads(s[len('PMPK.c('):-3])


def packs(repo):
    d = os.path.join(repo, 'packs')
    return {fn[:-4]: open(os.path.join(d, fn), 'rb').read() for fn in sorted(os.listdir(d), key=nat) if fn.endswith('.zip')}


def sx_order(repo):
    pj = P.rd(os.path.join(repo, 'js', 'packs.js'))
    tpl = P.rd(os.path.join(HERE, 'packs.js'))
    pa, pb = tpl.split('/*MANIFEST*/{}')
    mf, e = P.DEC.raw_decode(pj, len(pa))
    return mf


def unpack(repo, work):
    os.makedirs(os.path.join(work, 'secs'), exist_ok=True)
    os.makedirs(os.path.join(work, 'sx'), exist_ok=True)
    pk = packs(repo); mf = sx_order(repo); mp = {}
    for name, z in pk.items():
        if name.startswith('sx-'):
            continue
        o = pack_obj(z)
        mp[name] = {'c': o['c'], 'ids': list(o['s'])}
        for rid, secs in o['s'].items():
            json.dump(secs, open(os.path.join(work, 'secs', rid + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    for lg in LANGS:
        names = mf['x']['sx-' + lg]
        x = P.merge_sx([pack_obj(pk[n])['x'] for n in names])
        json.dump(x, open(os.path.join(work, 'sx', lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump({'packs': mp, 'cats': mf['c'], 'sx': mf['x']}, open(os.path.join(work, 'map.json'), 'w'), ensure_ascii=False, indent=0)
    print('unpacked', sum(len(v['ids']) for v in mp.values()), 'ids')


def site(repo, work, out):
    m = json.load(open(os.path.join(work, 'map.json')))
    os.makedirs(os.path.join(out, 'data'), exist_ok=True)
    PRE = '(window.PM_Q=window.PM_Q||[]).push('
    for cat, names in m['cats'].items():
        secs = {}
        for n in names:
            for rid in m['packs'].get(n, {}).get('ids', []):
                secs[rid] = json.load(open(os.path.join(work, 'secs', rid + '.json'), encoding='utf-8'))
        if not secs:
            continue
        body = json.dumps([cat, secs], ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        open(os.path.join(out, 'data', cat + '.js'), 'w', encoding='utf-8').write(PRE + body + ');\n')
    for lg in LANGS:
        x = json.load(open(os.path.join(work, 'sx', lg + '.json'), encoding='utf-8'))
        pre = '(window.PM_SX=window.PM_SX||{})[' + json.dumps('sx-' + lg) + ']='
        b = json.dumps(x, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        open(os.path.join(out, 'data', 'sx-' + lg + '.js'), 'w', encoding='utf-8').write(pre + b + ';\n')
    print('wrote', os.path.join(out, 'data'))


def repack(repo, work, dry):
    R = lambda *p: os.path.join(repo, *p)
    rb = lambda p: open(R(p), 'rb').read()
    tpl_sw = P.rd(os.path.join(HERE, 'sw.js'))
    a, _ = tpl_sw.split('/*FILES*/{}')
    sw_old = P.rd(R('sw.js')); assert sw_old.startswith(a)
    files_old, _ = P.DEC.raw_decode(sw_old, len(a))
    out = {p: rb(p) for p in files_old}
    m = json.load(open(os.path.join(work, 'map.json')))
    for name, info in m['packs'].items():
        o = pack_obj(out[f'packs/{name}.zip'])
        for rid in info['ids']:
            o['s'][rid] = json.load(open(os.path.join(work, 'secs', rid + '.json'), encoding='utf-8'))
        payload = ('PMPK.c(' + P.dumps(o) + ');\n').encode()
        if P.zip_payload(out[f'packs/{name}.zip']) != payload:
            out[f'packs/{name}.zip'] = P.make_zip(payload)
    for lg in LANGS:
        x = json.load(open(os.path.join(work, 'sx', lg + '.json'), encoding='utf-8'))
        order, parts = P.slice_sx(x)
        if P.merge_sx([parts[g] for g in order]) != x:
            P.die('sx-' + lg + ': slices do not join back')
        if ['sx-%s-%s' % (lg, g) for g in order] != m['sx']['sx-' + lg]:
            P.die('sx-' + lg + ': section order changed')
        for g in order:
            name = 'sx-%s-%s' % (lg, g)
            payload = ('PMPK.c(' + P.dumps({'n': name, 'x': parts[g]}) + ');\n').encode()
            if P.zip_payload(out[f'packs/{name}.zip']) != payload:
                out[f'packs/{name}.zip'] = P.make_zip(payload)
    tpl = P.rd(os.path.join(HERE, 'packs.js'))
    pa, pb = tpl.split('/*MANIFEST*/{}')
    pj = out['js/packs.js'].decode(); mf, e = P.DEC.raw_decode(pj, len(pa)); assert pj[e:] == pb
    for name in mf['h']:
        mf['h'][name] = P.h16(out[f'packs/{name}.zip'])
    out['js/packs.js'] = (pa + P.dumps(mf) + pb).encode()
    files = {p: P.h16(bb) for p, bb in sorted(out.items())}
    shell = [p for p in P.SHELL if p in files]
    sw = P.patch(tpl_sw, '/*FILES*/{}', json.dumps(files, separators=(',', ':')), 'sw')
    sw = P.patch(sw, '/*SHELL*/[]', json.dumps(shell, separators=(',', ':')), 'sw')
    total = sum(len(bb) for bb in out.values())
    pk = sum(len(bb) for p, bb in out.items() if p.startswith('packs/'))
    out['offline.json'] = json.dumps({'raw': total, 'gz': total, 'zip': int(pk * 1.06 + 600000),
        'files': {p: [files[p], len(out[p])] for p in sorted(files)}}, separators=(',', ':')).encode()
    out['sw.js'] = sw.encode()
    changed = [p for p, bb in out.items() if not os.path.exists(R(p)) or rb(p) != bb]
    if not dry:
        for p in changed:
            open(R(p), 'wb').write(out[p])
    print('changed:', changed)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'unpack' and len(sys.argv) == 4:
        unpack(os.path.abspath(sys.argv[2]), os.path.abspath(sys.argv[3]))
    elif cmd == 'site' and len(sys.argv) == 5:
        site(*(os.path.abspath(a) for a in sys.argv[2:5]))
    elif cmd == 'repack' and len(sys.argv) >= 4:
        repack(os.path.abspath(sys.argv[2]), os.path.abspath(sys.argv[3]), '--dry' in sys.argv)
    else:
        sys.exit(__doc__)
