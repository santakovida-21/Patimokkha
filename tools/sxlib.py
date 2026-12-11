"""Helpers for the search index (WORK/sx/<lang>.json from tools/content.py unpack).

Index layout: x['p'] pages [page_id, title, subtitle]; x['s'] sections [page_index, k, kind, title];
x['b'] text blocks and x['bs'] the section index of each block (contiguous per section); x['l'] lists.
Page ids: 'i-nid' (Bāhira Nidāna), 'r-<rule id>' (pac1, sk75 …), 'm-mv1'…'m-mv10', 'm-cv1'…'m-cv12'.
A section's blocks are units(section html) — one block per paragraph, heading, list item, table row,
factor item or flow line (needs: pip install beautifulsoup4 --break-system-packages).

Example — after writing English into WORK/secs/mv1.json, refresh the English index for that page:
    x = json.load(open('WORK/sx/en.json')); secs = json.load(open('WORK/secs/mv1.json'))
    for k, s in enumerate(secs): set_section(x, 'm-mv1', k, s['t']['en'], s['h']['en'])
    json.dump(x, open('WORK/sx/en.json', 'w'), ensure_ascii=False)
"""
import re
from bs4 import BeautifulSoup, NavigableString


def norm(t):
    return re.sub(r'\s+', ' ', t).strip()


def units(h):
    soup = BeautifulSoup(h, 'html.parser'); out = []
    for br in soup.find_all('br'):
        br.replace_with(' ')

    def walk(el):
        for c in el.children:
            if isinstance(c, NavigableString):
                continue
            cls = set(c.get('class') or [])
            if c.name == 'tr':
                out.append(' · '.join(t for t in (td.get_text() for td in c.find_all(['td', 'th'], recursive=False)) if t.strip()))
            elif c.name == 'div' and ('sl-short' in cls or 'sltog' in cls):
                continue
            elif c.name == 'div' and 'fitem' in cls:
                out.append(''.join(ch.get_text() if not isinstance(ch, NavigableString) else str(ch)
                                   for ch in c.children if getattr(ch, 'name', None) != 'b'))
            elif c.name == 'div' and (cls & {'fl', 'place', 'pali', 'pnp', 'pnt'}):
                out.append(c.get_text())
            elif c.name == 'span' and 'lbl' in cls:
                out.append(c.get_text())
            elif c.name in ('p', 'h3', 'h4', 'li'):
                out.append(c.get_text())
            else:
                walk(c)
    walk(soup)
    return [re.sub(r' \.\.\.', '...', u) for u in out]


def page_index(x, page_id):
    return [j for j, p in enumerate(x['p']) if p[0] == page_id][0]


def section_index(x, page_id, k):
    p = page_index(x, page_id)
    return [j for j, s in enumerate(x['s']) if s[0] == p and s[1] == k][0]


def set_section(x, page_id, k, title_html, body_html):
    """Replace section k's title and text blocks (block count may change)."""
    sj = section_index(x, page_id, k)
    x['s'][sj][3] = re.sub('<[^>]+>', '', title_html)
    idx = [i for i, bs in enumerate(x['bs']) if bs == sj]
    u = units(body_html)
    if idx:
        a, b = idx[0], idx[-1] + 1
        assert idx == list(range(a, b)), 'blocks of a section must be contiguous'
    else:  # no blocks yet: insert after the previous section's blocks
        a = b = max([i + 1 for i, bs in enumerate(x['bs']) if bs < sj] or [0])
    x['b'][a:b] = u
    x['bs'][a:b] = [sj] * len(u)
