#!/usr/bin/env python3
"""Pack the built site for GitHub Pages: page data → small zip packs, unzipped in the browser.

    python3 tools/pack_site.py SITE_DIR REPO_DIR

SITE_DIR  the unpacked build (what assemble.py writes to site/: index.html, css/, js/, data/*.js,
          icons/, manifest.webmanifest — the same files the claude.ai artifact uses).
REPO_DIR  the GitHub Pages checkout (repo root). Its site files are rewritten; .git, tools/ and
          anything not made by the build are left alone.

What it does
  data/<cat>.js      → packs/<name>.zip  one per section; pāc/nis/sekh by vagga, pār/saṅgh by rule,
                                         one per khandhaka (each zip holds d.js: PMPK.c({...}))
  data/sx-*.js       → packs/sx-<lang>-<section>.zip  (search index cut into the same sections;
                                         js/packs.js joins them back — checked here to be identical)
  data/index.js      → the 17-aspect Pāḷi tables (pi17, ≈3 MB) move into the packs, so the page
                       opens with ≈0.9 MB instead of ≈4 MB
  js/packs.js        loader + manifest (pack hashes);  js/fflate.min.js  unzip library
  sw.js, offline.json  file → hash lists;  404.html  old offline-zip link → in-page download
  js/app.js, js/search.js, js/pwa.js, index.html  small exact patches (the tool stops if a patch
                       no longer matches, so a changed source is never patched wrongly)
A pack whose content did not change keeps its old zip bytes, so its hash stays the same and
nobody downloads it again.
"""
import hashlib, io, json, os, re, shutil, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
DEC = json.JSONDecoder()
SPLIT = {'np': 'vg', 'pac': 'vg', 'sk': 'vg', 'par': 'rule', 'sd': 'rule'}
SHELL = ['index.html', 'css/app.css', 'data/index.js', 'js/app.js', 'js/search.js', 'js/edit.js',
         'js/pwa.js', 'js/packs.js', 'js/fflate.min.js', 'manifest.webmanifest',
         'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/icon-192.png',
         'icons/icon-512.png', 'icons/maskable-512.png']
COPY = ['index.html', 'css/app.css', 'js/app.js', 'js/search.js', 'js/edit.js', 'js/pwa.js',
        'js/diagrams.js', 'js/three.min.js', 'manifest.webmanifest']
LANGS = ['si', 'en', 'zh', 'pi-si', 'pi-ro']


def die(msg):
    sys.exit('pack_site: ' + msg)


def rd(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def h16(b):
    return hashlib.sha256(b).hexdigest()[:16]


def dumps(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'))


def patch(text, old, new, name):
    n = text.count(old)
    if n != 1:
        die(f'{name}: expected the text to patch exactly once, found {n}:\n  {old[:120]!r}')
    return text.replace(old, new)


def load_cat(path):
    s = rd(path)
    pre = '(window.PM_Q=window.PM_Q||[]).push('
    if not s.startswith(pre):
        die(path + ': unexpected start')
    (cat, secs), end = DEC.raw_decode(s, len(pre))
    if s[end:].strip() != ');':
        die(path + ': unexpected end')
    return cat, secs


def load_sx(path, name):
    s = rd(path)
    pre = '(window.PM_SX=window.PM_SX||{})[' + json.dumps(name) + ']='
    if not s.startswith(pre):
        die(path + ': unexpected start')
    x, end = DEC.raw_decode(s, len(pre))
    if s[end:].strip() != ';':
        die(path + ': unexpected end')
    return x


def sx_group(page_id):
    if page_id.startswith('i-'):
        return 'nid'
    m = re.match(r'[rm]-([a-z]+)', page_id)
    if not m:
        die('search index: unknown page ' + page_id)
    return m.group(1)


def slice_sx(x):
    """Cut one search index into contiguous per-section slices with local indices."""
    groups, order = {}, []
    for i, p in enumerate(x['p']):
        g = sx_group(p[0])
        if g not in groups:
            if order and g in order:
                die('search index: section %s is not contiguous' % g)
            groups[g] = [i, i]
            order.append(g)
        groups[g][1] = i + 1
    out = {}
    s_idx = list(range(len(x['s'])))
    for g in order:
        p0, p1 = groups[g]
        ss = [k for k in s_idx if p0 <= x['s'][k][0] < p1]
        s0, s1 = (ss[0], ss[-1] + 1) if ss else (0, 0)
        if ss != list(range(s0, s1)):
            die('search index: sections of %s not contiguous' % g)
        bb = [k for k, v in enumerate(x['bs']) if s0 <= v < s1]
        b0, b1 = (bb[0], bb[-1] + 1) if bb else (0, 0)
        if bb != list(range(b0, b1)):
            die('search index: blocks of %s not contiguous' % g)
        ll = [l for l in x['l'] if s0 <= l[0] < s1]
        out[g] = {
            'p': x['p'][p0:p1],
            's': [[s[0] - p0] + s[1:] for s in x['s'][s0:s1]],
            'b': x['b'][b0:b1],
            'bs': [v - s0 for v in x['bs'][b0:b1]],
            'l': [[l[0] - s0] + l[1:] for l in ll],
        }
    return order, out


def merge_sx(parts):
    """Python twin of loadSx() in js/packs.js — used to prove the slices join back exactly."""
    o = {'p': [], 's': [], 'b': [], 'bs': [], 'l': []}
    for x in parts:
        po, so = len(o['p']), len(o['s'])
        o['p'] += x['p']
        o['s'] += [[s[0] + po] + s[1:] for s in x['s']]
        o['b'] += x['b']
        o['bs'] += [v + so for v in x['bs']]
        o['l'] += [[l[0] + so] + l[1:] for l in x['l']]
    return o


def zip_payload(zbytes):
    with zipfile.ZipFile(io.BytesIO(zbytes)) as z:
        return z.read('d.js')


def make_zip(payload):
    zi = zipfile.ZipInfo('d.js', date_time=(1980, 1, 1, 0, 0, 0))
    zi.compress_type = zipfile.ZIP_DEFLATED
    zi.external_attr = 0o644 << 16
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        z.writestr(zi, payload, compresslevel=9)
    return buf.getvalue()


def main():
    if len(sys.argv) != 3:
        die('usage: pack_site.py SITE_DIR REPO_DIR')
    site, repo = (os.path.abspath(a) for a in sys.argv[1:])
    if site == repo:
        die('SITE_DIR and REPO_DIR must differ (SITE_DIR stays the unpacked build)')
    if not os.path.exists(os.path.join(site, 'data', 'pac.js')):
        die(site + ' is not an unpacked build (data/pac.js missing)')
    S = lambda *p: os.path.join(site, *p)
    out = {}  # path in repo -> bytes

    # ---------- index: move pi17 into the packs ----------
    s = rd(S('data', 'index.js'))
    if not s.startswith('window.PM_INDEX='):
        die('data/index.js: unexpected start')
    index, end = DEC.raw_decode(s, len('window.PM_INDEX='))
    rules = {r['id']: r for r in index['rules']}
    pi17 = {r['id']: r.pop('pi17') for r in index['rules'] if 'pi17' in r}
    out['data/index.js'] = ('window.PM_INDEX=' + dumps(index) + ';\n').encode()

    # ---------- content packs ----------
    packs, cats = {}, {}
    for fn in sorted(os.listdir(S('data'))):
        if not fn.endswith('.js') or fn == 'index.js' or fn.startswith('sx-'):
            continue
        cat, secs = load_cat(S('data', fn))
        if fn[:-3] != cat:
            die(f'data/{fn}: category is {cat!r}')
        mode = SPLIT.get(cat)
        chunks = {}
        for rid, val in secs.items():
            if mode:
                r = rules.get(rid) or die(f'{cat}: {rid} not in the index')
                key = f"{cat}-{r['vg'] + 1 if mode == 'vg' else r['n']}"
            else:
                key = cat
            chunks.setdefault(key, {})[rid] = val
        if mode:  # rules of this category without data still carry their pi17
            for r in index['rules']:
                if r['cat'] == cat and r['id'] in pi17:
                    chunks.setdefault(f"{cat}-{r['vg'] + 1 if mode == 'vg' else r['n']}", {})
        names = sorted(chunks, key=lambda k: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', k)])
        cats[cat] = names
        for name in names:
            ids = set(chunks[name])
            if mode:
                ids |= {r['id'] for r in index['rules'] if r['cat'] == cat and
                        f"{cat}-{r['vg'] + 1 if mode == 'vg' else r['n']}" == name}
            else:
                ids |= {r['id'] for r in index['rules'] if r['cat'] == cat}
            p = {k: pi17[k] for k in [r['id'] for r in index['rules']] if k in ids and k in pi17}
            packs[name] = {'n': name, 'c': cat, 's': chunks[name], 'p': p}
    lost = set(pi17) - {k for v in packs.values() for k in v['p']}
    if lost:
        die('pi17 with no pack: ' + ', '.join(sorted(lost)))

    # ---------- search packs ----------
    sxmap = {}
    for lg in LANGS:
        name = 'sx-' + lg
        x = load_sx(S('data', name + '.js'), name)
        order, parts = slice_sx(x)
        if merge_sx([parts[g] for g in order]) != x:
            die(name + ': slices do not join back to the original')
        sxmap[name] = []
        for g in order:
            packs[f'{name}-{g}'] = {'n': f'{name}-{g}', 'x': parts[g]}
            sxmap[name].append(f'{name}-{g}')

    # ---------- write packs (reuse old zip bytes when the content is unchanged) ----------
    hashes = {}
    for name, obj in packs.items():
        payload = ('PMPK.c(' + dumps(obj) + ');\n').encode()
        dest = os.path.join(repo, 'packs', name + '.zip')
        z = None
        if os.path.exists(dest):
            old = open(dest, 'rb').read()
            try:
                if zip_payload(old) == payload:
                    z = old
            except Exception:
                pass
        if z is None:
            z = make_zip(payload)
            if zip_payload(z) != payload:
                die(name + ': zip check failed')
        out['packs/' + name + '.zip'] = z
        hashes[name] = h16(z)

    # ---------- code (copied, a few exact patches) ----------
    for p in COPY:
        out[p] = open(S(p), 'rb').read()
    for p in os.listdir(S('icons')):
        out['icons/' + p] = open(S('icons', p), 'rb').read()
    out['js/fflate.min.js'] = open(os.path.join(HERE, 'fflate.min.js'), 'rb').read()

    app = out['js/app.js'].decode()
    app = patch(app, " if(REQ[cat])return;REQ[cat]=1;\n",
                " if(REQ[cat])return;REQ[cat]=1;\n"
                " if(window.PMPK&&PMPK.has(cat)){PMPK.load(cat).catch(()=>{REQ[cat]=0;(WAIT[cat]||[]).forEach(f=>f(false));delete WAIT[cat]});return}\n",
                'js/app.js')
    out['js/app.js'] = app.encode()

    se = out['js/search.js'].decode()
    se = patch(se, "    if(window.PM_SX&&window.PM_SX[name])return done();\n",
               "    if(window.PM_SX&&window.PM_SX[name])return done();\n"
               "    if(window.PMPK&&PMPK.hasSx(name))return PMPK.loadSx(name).then(done,()=>{delete LOADING[name];rej()});\n",
               'js/search.js')
    out['js/search.js'] = se.encode()

    pw = out['js/pwa.js'].decode()
    pw = patch(pw, "const old=await c.match(base+p);if(old&&old.headers.get('x-pm-hash')!==h)await c.delete(base+p);\n        ",
               "", 'js/pwa.js')
    pw = patch(pw, "const hd=new Headers(r.headers);hd.set('x-pm-hash',h);",
               "const xh=r.headers.get('x-pm-hash');if(xh&&xh!==h)throw new Error(p);const hd=new Headers(r.headers);hd.set('x-pm-hash',h);",
               'js/pwa.js')
    pw = patch(pw, """href="${isArtifact?SITE+ZIP:ZIP}" download ${isArtifact?'target="_blank" rel="noopener"':''}>""",
               """href="${isArtifact?SITE+ZIP:'#'}" ${isArtifact?'download target="_blank" rel="noopener"':'data-pwa="zip"'}>""",
               'js/pwa.js')
    pw = patch(pw, "    else guide(k)},true);",
               "    else if(k==='zip'){e.preventDefault();if(window.PMPK)PMPK.offlineDl()}\n    else guide(k)},true);",
               'js/pwa.js')
    # the "correction mode works without internet…" tip under the App card is not wanted (user, 2026-12-04)
    tip = re.search(r"\n  parts\.push\(`<div class=\"pwa-tip\">.*?</div>`\);", pw)
    if tip:
        pw = pw[:tip.start()] + pw[tip.end():]
    if 'pwa-tip' in pw:
        die('js/pwa.js: the correction-mode tip is still there')
    out['js/pwa.js'] = pw.encode()

    ix = out['index.html'].decode()
    ix = patch(ix, '<script src="js/app.js"></script>',
               '<script src="js/packs.js"></script>\n<script src="js/app.js"></script>', 'index.html')
    out['index.html'] = ix.encode()

    # ---------- manifest for the loader ----------
    fh = {p: h16(out[p]) for p in ['index.html', 'css/app.css', 'data/index.js', 'js/fflate.min.js',
                                    'js/app.js', 'js/search.js', 'js/edit.js', 'js/pwa.js',
                                    'js/diagrams.js', 'js/three.min.js']}
    mf = {'h': hashes, 'c': cats, 'x': sxmap, 'f': fh}
    tpl = rd(os.path.join(HERE, 'packs.js'))
    out['js/packs.js'] = patch(tpl, '/*MANIFEST*/{}', dumps(mf), 'tools/packs.js').encode()
    fh['js/packs.js'] = h16(out['js/packs.js'])

    # ---------- service worker + offline list + 404 ----------
    files = {p: h16(b) for p, b in sorted(out.items())}
    shell = [p for p in SHELL if p in files]
    sw = rd(os.path.join(HERE, 'sw.js'))
    sw = patch(sw, '/*FILES*/{}', json.dumps(files, separators=(',', ':')), 'tools/sw.js')
    sw = patch(sw, '/*SHELL*/[]', json.dumps(shell, separators=(',', ':')), 'tools/sw.js')
    total = sum(len(b) for b in out.values())
    pk = sum(len(b) for p, b in out.items() if p.startswith('packs/'))
    out['offline.json'] = json.dumps({
        'raw': total, 'gz': total,
        'zip': int(pk * 1.06 + 600000),   # offline HTML zip (packs as base64 inside) — estimate
        'files': {p: [files[p], len(out[p])] for p in sorted(files)}}, separators=(',', ':')).encode()
    out['sw.js'] = sw.encode()
    out['404.html'] = ("""<!DOCTYPE html><html lang="si"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>ප්‍රාතිමෝක්ෂ අධ්‍යයනය</title><script>
(function(){var p=location.pathname,m=p.match(/^(.*\\/)download\\/pratimoksha-offline\\.zip$/);
var b=m?m[1]:(p.match(/^\\/[^\\/]+\\//)||['/'])[0];location.replace(b+(m?'#dl-offline':''));})();
</script></head><body><p style="font:1.1rem sans-serif;padding:2rem"><a href="./">ප්‍රාතිමෝක්ෂ අධ්‍යයනය</a></p></body></html>
""").encode()
    out['.nojekyll'] = b''

    # ---------- write; remove what the old layout left behind ----------
    managed_dirs = ['data', 'packs', 'download', 'js', 'css', 'icons']
    for d in managed_dirs:
        dd = os.path.join(repo, d)
        if not os.path.isdir(dd):
            continue
        for fn in os.listdir(dd):
            rp = d + '/' + fn
            if rp not in out:
                fp = os.path.join(dd, fn)
                shutil.rmtree(fp) if os.path.isdir(fp) else os.remove(fp)
        if not os.listdir(dd):
            os.rmdir(dd)
    changed = 0
    for p, b in out.items():
        fp = os.path.join(repo, p)
        os.makedirs(os.path.dirname(fp), exist_ok=True)
        if os.path.exists(fp) and open(fp, 'rb').read() == b:
            continue
        with open(fp, 'wb') as f:
            f.write(b)
        changed += 1
    mb = lambda n: '%.1f MB' % (n / 1048576)
    print(f'packs: {sum(1 for p in out if p.startswith("packs/"))} zips, {mb(pk)};'
          f' data/index.js {mb(len(out["data/index.js"]))}; site total {mb(total)};'
          f' files written {changed}')


if __name__ == '__main__':
    main()
