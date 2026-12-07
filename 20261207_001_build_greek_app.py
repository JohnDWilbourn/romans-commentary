#!/usr/bin/env python3
"""Build the offline phone app data for the NT Greek Usage Guide.

Reads rom-nt-greek-guide.html and writes greek-app/data/ plus the
precache list in greek-app/sw.js. Run from the repository root:

    python3 20261207_001_build_greek_app.py

Needs: beautifulsoup4, lxml.
"""
import hashlib, json, os, re, sys, unicodedata
from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'rom-nt-greek-guide.html')
APP = os.path.join(ROOT, 'greek-app')
DATA = os.path.join(APP, 'data')

# ---------------------------------------------------------------- translit
# Same scheme as the Guide's own transliterations (iēsou christou, hagiōsunēs).
MAP = {'α':'a','β':'b','γ':'g','δ':'d','ε':'e','ζ':'z','η':'ē','θ':'th','ι':'i','κ':'k','λ':'l',
       'μ':'m','ν':'n','ξ':'x','ο':'o','π':'p','ρ':'r','σ':'s','ς':'s','τ':'t','υ':'u','φ':'ph',
       'χ':'ch','ψ':'ps','ω':'ō','ϊ':'i','ϋ':'u'}
GK = 'Ͱ-Ͽἀ-῿'
GREEK_CHAR = re.compile('[' + GK + ']')

def has_rough(w):
    return '̔' in unicodedata.normalize('NFD', w)

def tl_word(w):
    cap = w[:1].isupper()
    rough = has_rough(w)
    b = unicodedata.normalize('NFD', w.lower())
    b = ''.join(c for c in b if not unicodedata.combining(c))
    b = b.replace('’', '').replace("'", '').replace('ʼ', '')
    out = ''; i = 0
    while i < len(b):
        c = b[i]; n = b[i+1] if i+1 < len(b) else ''
        if c == 'γ' and n and n in 'γκξχ': out += 'n'; i += 1; continue
        if c in 'αεηο' and n == 'υ': out += MAP[c] + 'u'; i += 2; continue
        if c in 'αεο' and n == 'ι': out += MAP[c] + 'i'; i += 2; continue
        if c == 'υ' and n == 'ι': out += 'ui'; i += 2; continue
        if c in MAP: out += MAP[c]
        elif not GREEK_CHAR.match(c): out += c
        i += 1
    if rough:
        out = 'rh' + out[1:] if out.startswith('r') else 'h' + out
    if cap and out:
        out = out[:1].upper() + out[1:]
    return out

PUNCT = {'·': ';', ';': '?', ';': '?', ',': ',', '.': '.', '—': '—', ':': ':'}

def tl_phrase(text):
    words = []
    for tok in text.split():
        m = re.match(r'^([^' + GK + r'\w]*)(.*?)([^' + GK + r'\w’]*)$', tok)
        pre, core, post = m.groups() if m else ('', tok, '')
        if not GREEK_CHAR.search(core):
            words.append(tok); continue
        post = ''.join(PUNCT.get(c, c) for c in post)
        words.append(pre + tl_word(core) + post)
    return ' '.join(words).strip()

def fold(s):
    """Loose key used to tell whether a Latin parenthesis already transliterates."""
    s = unicodedata.normalize('NFD', s.lower())
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z]', '', s.replace('y', 'u'))

def already_translit(greek_text, following):
    t = following.lstrip()
    if not t.startswith('('):
        return False
    inner = t[1:t.find(')')] if ')' in t else t[1:]
    first_tl = fold(tl_phrase(greek_text).split(' ')[0]) if greek_text.split() else ''
    first_in = fold(inner.split(' ')[0]) if inner.split() else ''
    return bool(first_tl) and (first_in.startswith(first_tl[:4]) or first_tl.startswith(first_in[:4] or '#'))

def next_text(node):
    s = node.next_sibling
    while s is not None and isinstance(s, Tag) and s.name in ('br',) :
        s = s.next_sibling
    if isinstance(s, NavigableString):
        return str(s)
    return ''

# Places that hold manuscript sigla (Ψ, א), witness lists or unaccented witness text:
# no transliteration is added there.
SKIP_CLASSES = {'ms-wits', 'ms-full', 'ms-sigla', 'tl', 'tl-block', 'ms-unacc', 'ms-count'}

def in_skip(node):
    p = node.parent if isinstance(node, NavigableString) else node
    while p is not None and isinstance(p, Tag):
        cls = set(p.get('class') or [])
        if cls & SKIP_CLASSES:
            return True
        if p.name in ('script', 'style'):
            return True
        p = p.parent
    return False

WORD = '[' + GK + '][' + GK + '̀-ͯ’\']*'
RUN = re.compile(WORD + '(?:[  ]+' + WORD + ')*')

def add_translit(soup, frag):
    """Insert <span class="tl"> after Greek, and <p class="tl-block"> after verse text."""
    for p in frag.select('p.greek-block'):
        nxt = p.find_next_sibling()
        if nxt is not None and nxt.name == 'p' and nxt.get_text().strip().startswith('('):
            continue
        tl = soup.new_tag('p'); tl['class'] = ['tl-block']
        tl.string = tl_phrase(p.get_text(' '))
        p.insert_after(tl)
    for sp in frag.select('span.greek, span.greek-ex, td.greek-ex'):
        cls = set(sp.get('class') or [])
        if 'ms-unacc' in cls or in_skip(sp.parent):
            continue
        txt = sp.get_text(' ').strip()
        if not GREEK_CHAR.search(txt):
            continue
        if already_translit(txt, next_text(sp)):
            continue
        tl = soup.new_tag('span'); tl['class'] = ['tl']; tl.string = tl_phrase(txt)
        if sp.name == 'td':
            sp.append(tl)
        else:
            sp.insert_after(tl)
    # bare Greek in running text
    for tn in list(frag.find_all(string=True)):
        if not GREEK_CHAR.search(tn) or in_skip(tn):
            continue
        par = tn.parent
        if par is not None and set(par.get('class') or []) & {'greek', 'greek-ex', 'greek-block'}:
            continue
        if par is not None and par.find_parent(class_=['greek', 'greek-ex', 'greek-block']):
            continue
        text = str(tn); pieces = []; last = 0
        for m in RUN.finditer(text):
            run = m.group()
            if len(run) == 1 and run.isupper():      # a siglum such as Ψ
                continue
            after = text[m.end():]
            if already_translit(run, after):
                continue
            pieces.append((m.end(), tl_phrase(run)))
        if not pieces:
            continue
        new = []
        for end, tl in pieces:
            new.append(NavigableString(text[last:end]))
            s = soup.new_tag('span'); s['class'] = ['tl']; s.string = tl
            new.append(s); last = end
        new.append(NavigableString(text[last:]))
        for n in reversed(new):
            tn.insert_after(n)
        tn.extract()

# ---------------------------------------------------------------- helpers
def route_links(frag):
    for a in frag.select('a[href^="#"]'):
        if not a['href'].startswith('#/'):
            a['href'] = '#/go/' + a['href'][1:]

def inner_html(el):
    return ''.join(str(c) for c in el.contents).strip()

def plain(el):
    if getattr(el, 'select', None) and el.select('a.ev-link'):
        el = BeautifulSoup(str(el), 'lxml')
        for a in el.select('a.ev-link'):
            a.decompose()
    t = el.get_text(' ')
    return re.sub(r'\s+', ' ', t).strip()

def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)

# ---------------------------------------------------------------- build
def main():
    html = open(SRC, encoding='utf-8').read()
    soup = BeautifulSoup(html, 'lxml')

    # Guide stylesheet, reused by the app for the content itself
    write(os.path.join(APP, 'guide.css'), soup.head.style.string)

    toc_short = {a['href'][1:]: a.get_text(strip=True) for a in soup.select('#toc-list a')}
    masthead = {
        'series': plain(soup.select_one('.masthead .series-label')),
        'title': plain(soup.select_one('.masthead h1')),
        'subtitle': plain(soup.select_one('.masthead .subtitle')),
    }
    lsb = soup.select_one('p.lsb-notice')
    if lsb and lsb.has_attr('style'):
        del lsb['style']

    anchors = {}          # element id -> app route
    sections = []
    search = []           # search records
    verses_by_ch = {}

    for sec in soup.select('div.section[id]'):
        sid = sec['id']
        for d in sec.select('.doc-actions'):
            d.decompose()
        h2 = sec.select_one('h2.section-title')
        num_el = h2.select_one('.section-num')
        num = num_el.get_text(strip=True).rstrip('.') if num_el else ''
        if num_el:
            num_el.decompose()
        title = plain(h2)
        h2.decompose()
        kind = 'grammar' if num else 'front'

        if sid == 'u-manuscript-evidence':
            # intro (legend, sigla table, credit) stays a section; each verse gets its own view
            for nav in sec.select('p.ms-nav'):
                nav.decompose()
            for h in sec.select('h3.ms-chapter'):
                h.decompose()
            for v in sec.select('div.ms-verse'):
                ch, vs = v['id'].split('-')[1:3]
                is_add = v['id'].endswith('-add')
                v.extract()
                head = v.select_one('h3.subsection')
                label = plain(head) if (head and is_add) else f'Romans {ch}:{vs}'
                if head and not is_add:
                    head.decompose()
                vtext = v.select_one('p.greek-block')
                vt = plain(vtext) if vtext else ''
                add_translit(soup, v)
                route_links(v)
                for el in v.find_all(id=True):
                    anchors[el['id']] = f'v/{ch}/{vs}'
                anchors[v['id']] = f'v/{ch}/{vs}'
                verses_by_ch.setdefault(int(ch), {}).setdefault(int(vs), []).append(str(v))
                search.append({'k': 'v', 'r': f'{ch}:{vs}', 'h': label,
                               'x': vt + ' ' + tl_phrase(vt)})

        # subsection ids for contents and search
        n = 0
        for h3 in sec.select('h3.subsection'):
            n += 1
            if not h3.has_attr('id'):
                h3['id'] = f'{sid}--{n}'

        # verse-anchored entries get a link to that verse's manuscript view
        for p in sec.select('[id^="g-"]'):
            m = re.match(r'g-(\d+)-(\d+)-\d+$', p['id'])
            if m and int(m.group(1)) in verses_by_ch and int(m.group(2)) in verses_by_ch[int(m.group(1))]:
                a = soup.new_tag('a'); a['class'] = ['ev-link']
                a['href'] = f'#/v/{m.group(1)}/{m.group(2)}'
                a.string = f'Manuscripts for Romans {m.group(1)}:{m.group(2)}'
                p.append(' '); p.append(a)

        add_translit(soup, sec)
        route_links(sec)
        for el in sec.find_all(id=True):
            anchors[el['id']] = f's/{sid}'
        anchors[sid] = f's/{sid}'

        # search records: one per subsection (plus the section's opening)
        cur = {'k': 's', 'r': f'{sid}', 'h': title, 'x': []}
        recs = [cur]
        for child in sec.children:
            if not isinstance(child, Tag):
                continue
            if child.name == 'h3' and 'subsection' in (child.get('class') or []):
                cur = {'k': 's', 'r': f'{sid}/{child["id"]}',
                       'h': f'{num + ". " if num else ""}{title} · {plain(child)}', 'x': []}
                recs.append(cur)
            cur['x'].append(plain(child))
        for r in recs:
            r['x'] = ' '.join(r['x']).strip()
            if r['x']:
                search.append(r)

        subs = [{'t': plain(h3), 'a': h3['id']} for h3 in sec.select('h3.subsection')]
        sections.append({'id': sid, 'num': num, 'title': title,
                         'short': toc_short.get(sid, title), 'kind': kind,
                         'subs': subs if kind == 'grammar' else []})
        write(os.path.join(DATA, 's', sid + '.html'), inner_html(sec))

    for ch, vs in verses_by_ch.items():
        write(os.path.join(DATA, 'v', f'{ch}.json'),
              json.dumps({str(k): ''.join(vs[k]) for k in sorted(vs)}, ensure_ascii=False, separators=(',', ':')))

    meta = {'masthead': masthead, 'sections': sections,
            'verses': {str(c): sorted(v) for c, v in sorted(verses_by_ch.items())},
            'lsb': inner_html(lsb) if lsb else ''}
    write(os.path.join(DATA, 'meta.json'), json.dumps(meta, ensure_ascii=False, separators=(',', ':')))
    write(os.path.join(DATA, 'anchors.json'), json.dumps(anchors, ensure_ascii=False, separators=(',', ':')))
    write(os.path.join(DATA, 'search.json'), json.dumps(search, ensure_ascii=False, separators=(',', ':')))

    # precache list for the service worker, with a version taken from the file contents
    files = []
    for base, _, names in os.walk(APP):
        for nme in names:
            rel = os.path.relpath(os.path.join(base, nme), APP).replace(os.sep, '/')
            if rel in ('sw.js',) or rel.startswith('build/') or nme.startswith('.'):
                continue
            files.append(rel)
    files.sort()
    h = hashlib.sha256()
    for rel in files:
        h.update(rel.encode()); h.update(open(os.path.join(APP, rel), 'rb').read())
    version = h.hexdigest()[:12]
    sw_tpl = open(os.path.join(APP, 'sw.template.js'), encoding='utf-8').read()
    precache = ['./'] + [f for f in files if f not in ('sw.template.js',)]
    sw = sw_tpl.replace('__VERSION__', version).replace('__FILES__', json.dumps(precache, indent=1))
    write(os.path.join(APP, 'sw.js'), sw)
    print(f'sections {len(sections)}, verses {sum(len(v) for v in verses_by_ch.values())}, '
          f'search records {len(search)}, anchors {len(anchors)}, files {len(precache)}, version {version}')

if __name__ == '__main__':
    main()
