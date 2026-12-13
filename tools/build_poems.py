#!/usr/bin/env python3
"""Télécharge les poèmes (domaine public) depuis Wikisource et écrit poems.json.
Usage : python3 tools/build_poems.py"""
import json, re, time, pathlib, hashlib, tempfile, urllib.parse, urllib.request
from html.parser import HTMLParser

LI = 'Liturgies intimes/'
S = 'Sagesse (1902)/'
H = 'Harmonies poétiques et religieuses/éd. 1860/'
OC = 'Œuvres complètes de Lamartine (1860)/Tome 1/'
V, L, VH = 'Paul Verlaine', 'Alphonse de Lamartine', 'Victor Hugo'

# (page, auteur, titre, recueil, thèmes, début du premier vers, début de ligne où couper, jour liturgique)
POEMS = [
 (LI+'Asperges me', V, 'Asperges me', 'Liturgies intimes', 'penitence misericorde', 'Moi qui ne suis', None, ''),
 (LI+'Avent', V, 'Avent', 'Liturgies intimes', 'attente lumiere esperance', '« Dans les Avents »', None, '1er dimanche de l.avent'),
 (LI+'Noël', V, 'Noël', 'Liturgies intimes', 'noel enfance', 'Petit Jésus qu’il', None, 'nativite du seigneur'),
 (LI+'Saints innocents', V, 'Saints Innocents', 'Liturgies intimes', 'enfance penitence', 'Cruel Hérode', None, 'innocents'),
 (LI+'Circoncision', V, 'Circoncision', 'Liturgies intimes', 'noel enfance', 'Petit Jésus qui souffrez', None, 'marie, mere de dieu'),
 (LI+'Rois', V, 'Rois', 'Liturgies intimes', 'rois lumiere', 'La myrrhe', None, 'epiphanie du seigneur'),
 (LI+'Kyrie eleïson', V, 'Kyrie eleison', 'Liturgies intimes', 'misericorde priere penitence', 'Ayez pitié', None, 'mercredi des cendres'),
 (LI+'Gloria in excelsis', V, 'Gloria in excelsis', 'Liturgies intimes', 'joie paix priere', 'Gloire à Dieu', None, ''),
 (LI+'Credo', V, 'Credo', 'Liturgies intimes', 'foi esprit', 'Je crois ce', None, 'trinite'),
 (LI+'Ascension', V, 'Ascension', 'Liturgies intimes', 'resurrection esprit', 'Jésus au ciel', None, 'ascension du seigneur'),
 (LI+'Veni, Sancte', V, 'Veni, Sancte', 'Liturgies intimes', 'esprit', '« Esprit-Saint', None, '^pentecote|dimanche de la pentecote'),
 (LI+'Juin', V, 'Juin', 'Liturgies intimes', 'eucharistie charite', 'Mois de Jésus', None, 'sacre.c|saint.sacrement'),
 (LI+'Sanctus', V, 'Sanctus', 'Liturgies intimes', 'saints eucharistie', 'Saint est l’homme', None, ''),
 (LI+'Immaculée conception', V, 'Immaculée Conception', 'Liturgies intimes', 'marie', 'Vous fûtes conçue', None, 'immaculee conception'),
 (LI+'Agnus Dei', V, 'Agnus Dei', 'Liturgies intimes', 'paix misericorde eucharistie', 'L’agneau cherche', None, ''),
 (LI+'Toussaint', V, 'Toussaint', 'Liturgies intimes', 'saints mort', 'Ces vrais vivants', None, 'tous les saints|toussaint|fideles defunts'),
 (LI+'In initio', V, 'In initio', 'Liturgies intimes', 'parole lumiere', 'Chez mes pays', None, ''),
 (LI+'Vêpres rustiques', V, 'Vêpres rustiques', 'Liturgies intimes', 'paix priere', 'Le dernier coup', None, ''),
 (LI+'Complies en ville', V, 'Complies en ville', 'Liturgies intimes', 'paix lumiere priere', 'Au sortir de Paris', None, 'presentation du seigneur'),
 (LI+'Pénitence', V, 'Pénitence', 'Liturgies intimes', 'penitence', 'La luxure', None, ''),
 (S+'« Mon Dieu m’a dit »', V, 'Mon Dieu m’a dit', 'Sagesse', 'charite croix misericorde', 'Mon Dieu m’a dit : Mon', None, ''),
 (S+'« Le ciel est, par-dessus le toit »', V, 'Le ciel est, par-dessus le toit', 'Sagesse', 'paix penitence', 'Le ciel est, par', None, ''),
 (S+'« L’espoir luit comme un brin de paille dans l’étable »', V, 'L’espoir luit comme un brin de paille', 'Sagesse', 'esperance lumiere', 'L’espoir luit', None, ''),
 (S+'« Je ne veux plus aimer que ma mère Marie »', V, 'Je ne veux plus aimer que ma mère Marie', 'Sagesse', 'marie charite', 'Je ne veux plus', None, 'assomption|visitation de la vierge'),
 (S+'« Ô mon Dieu, vous m’avez blessé d’amour »', V, 'Ô mon Dieu, vous m’avez blessé d’amour', 'Sagesse', 'charite priere croix', 'Ô mon Dieu, vous', None, ''),
 (S+'« Écoutez la chanson bien douce »', V, 'Écoutez la chanson bien douce', 'Sagesse', 'paix charite', 'Écoutez la chanson', None, ''),
 (S+'« La mer est plus belle »', V, 'La mer est plus belle', 'Sagesse', 'creation marie', 'La mer est plus', None, ''),
 ('Méditations poétiques (éd. originale 1820)/La Prière', L, 'La Prière', 'Méditations poétiques', 'priere creation', 'Le roi brillant', None, ''),
 ('Méditations poétiques (éd. originale 1820)/La Foi', L, 'La Foi', 'Méditations poétiques', 'foi mort lumiere', 'O néant', None, ''),
 (OC+'Le Crucifix', L, 'Le Crucifix', 'Nouvelles Méditations', 'croix mort esperance', 'Toi que j’ai recueilli', None, 'vendredi saint|croix glorieuse'),
 (OC+'Le Chrétien mourant', L, 'Le Chrétien mourant', 'Méditations poétiques', 'mort resurrection esperance', 'Qu’entends-je', None, ''),
 (H+'Hymne de l’enfant à son réveil', L, 'Hymne de l’enfant à son réveil', 'Harmonies poétiques', 'enfance priere creation', 'Ô Père qu’adore', None, ''),
 (H+'Hymne du Matin', L, 'Hymne du matin', 'Harmonies poétiques', 'creation lumiere joie', 'Pourquoi bondissez', 'La gloire et la vertu_', ''),
 (H+'La Lampe du temple, ou l’Âme présente à Dieu', L, 'La Lampe du temple', 'Harmonies poétiques', 'priere lumiere', 'Pâle lampe', None, ''),
 ('La Légende des siècles/Booz endormi', VH, 'Booz endormi', 'La Légende des siècles', 'attente creation', 'Booz s’était', None, ''),
 ('La Légende des siècles/La Conscience', VH, 'La Conscience', 'La Légende des siècles', 'penitence', 'Lorsque avec', None, ''),
 ('Les Contemplations/À Villequier', VH, 'À Villequier', 'Les Contemplations', 'mort foi', 'Maintenant que Paris', None, ''),
 ('Stella (Hugo)', VH, 'Stella', 'Les Châtiments', 'lumiere attente', 'Je m’étais endormi', None, ''),
 ('Émaux et Camées/Noël', 'Théophile Gautier', 'Noël', 'Émaux et Camées', 'noel enfance joie', 'Le ciel est noir', None, 'nativite du seigneur'),
 ('L’Âme des saisons/Le lundi de Pâques', 'Victor Kinon', 'Le lundi de Pâques', 'L’Âme des saisons', 'resurrection joie creation', 'Haut dans le ciel', None, 'resurrection du seigneur|octave de paques'),
 ('Quatorze prières/Prière pour aller au Paradis avec les ânes', 'Francis Jammes', 'Prière pour aller au paradis avec les ânes', 'Quatorze prières', 'mort creation charite', 'Lorsqu’il faudra', None, ''),
 ('Quatorze prières/Prière pour louer Dieu', 'Francis Jammes', 'Prière pour louer Dieu', 'Quatorze prières', 'joie priere creation', 'La torpeur', None, ''),
 ('Quatorze prières/Prière pour que le jour de ma mort soit beau et pur', 'Francis Jammes', 'Prière pour que le jour de ma mort soit beau et pur', 'Quatorze prières', 'mort paix', 'Mon Dieu, faites', None, ''),
 ('Le Porche du mystère de la deuxième vertu', 'Charles Péguy', 'La petite espérance (extrait)', 'Le Porche du mystère de la deuxième vertu', 'esperance foi charite enfance', 'La foi que j’aime', 'Car mes trois vertus', ''),
 ('Paraphrase du psaume CXLV', 'François de Malherbe', 'Paraphrase du psaume CXLV', '1616', 'foi mort', 'N’esperons plus', None, ''),
 ('Imitation de Jésus-Christ/Livre 1/Chapitre 1', 'Pierre Corneille', 'L’Imitation de Jésus-Christ (I, 1)', '1656', 'parole lumiere penitence', '« Heureux qui tient', '(*)', ''),
 ('Les Fleurs du mal (1868)/Bénédiction', 'Charles Baudelaire', 'Bénédiction', 'Les Fleurs du mal', 'croix misericorde', 'Lorsque, par un', None, ''),
 ('Poésies inédites (Marceline Desbordes-Valmore)/La Couronne effeuillée', 'Marceline Desbordes-Valmore', 'La couronne effeuillée', 'Poésies inédites', 'misericorde penitence mort', 'J’irai, j’irai', None, ''),
 ('Poésies inédites (Marceline Desbordes-Valmore)/Renoncement', 'Marceline Desbordes-Valmore', 'Renoncement', 'Poésies inédites', 'croix priere', 'Pardonnez-moi', None, ''),
]

class Text(HTMLParser):
    def __init__(self):
        super().__init__(); self.out = []; self.stack = []; self.skip = 0
    def handle_starttag(self, tag, attrs):
        if tag == 'br':
            if not self.skip: self.out.append('\x01')
            return
        if tag in ('img', 'link', 'meta', 'hr', 'input', 'wbr'): return
        a = dict(attrs); c = a.get('class') or ''
        bad = bool(tag in ('style', 'sup') or re.search(r'pagenum|ws-noexport|headertemplate|references|mw-editsection|navigation|metadata|noprint', c)
                   or a.get('id') in ('headertemplate', 'headerContainer', 'subheader', 'ws-data'))
        self.stack.append((tag, bad)); self.skip += bad
        if tag in ('p', 'div') and not self.skip: self.out.append('\n\n')
    def handle_endtag(self, tag):
        while self.stack:
            t, bad = self.stack.pop(); self.skip -= bad
            if t == tag: break
        if tag in ('p', 'div') and not self.skip: self.out.append('\n\n')
    def handle_data(self, data):
        if not self.skip: self.out.append(data.replace('\n', ' '))

CACHE = pathlib.Path(tempfile.gettempdir()) / 'bonnefoi-wikisource'

def fetch(page):
    CACHE.mkdir(exist_ok=True)
    f = CACHE / (hashlib.md5(page.encode()).hexdigest()[:12] + '.html')
    if f.exists(): return f.read_text()
    url = 'https://fr.wikisource.org/w/api.php?' + urllib.parse.urlencode(
        dict(action='parse', page=page, prop='text', redirects=1, format='json', formatversion=2))
    for attempt in range(6):
        try:
            data = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'poem-app-build/1.0'})))
            break
        except urllib.error.HTTPError:
            time.sleep(30)
    else:
        raise SystemExit('Wikisource refuse : ' + page)
    f.write_text(data['parse']['text']); time.sleep(4)
    return data['parse']['text']

def extract(html, page, start, stop):
    p = Text(); p.feed(html)
    raw = ''.join(p.out).replace('\x01', '\n')
    lines = [re.sub(r'[ \t​‌ ]+', ' ', l).strip(' ') for l in raw.split('\n')]
    plain = lambda l: l.replace(chr(0xa0), ' ').replace(chr(0x202f), ' ').lstrip(chr(0xfeff) + ' ')
    begin = next((i for i, l in enumerate(lines) if plain(l).startswith(start)), None)
    if begin is None: raise SystemExit(f'Début introuvable : {page}')
    end = next((i for i in range(begin + 1, len(lines)) if stop and plain(lines[i]).startswith(stop)), None)
    if stop and end is None: raise SystemExit(f'Fin introuvable : {page}')
    text = '\n'.join(lines[begin:end])
    if 'Imitation' in page: text = re.sub(r'(?m)^\d+', '', text)  # numéros de vers de l'édition
    if 'Porche' in page: text = re.sub(r'\s*\n﻿', ' ', text)  # vers coupés par la mise en page
    text = text.replace('﻿', ' ')
    return re.sub(r'\n{3,}', '\n\n', re.sub(r'\n[  ]+\n', '\n\n', text)).strip()

if __name__ == '__main__':
    out = []
    for page, author, title, book, themes, start, stop, day in POEMS:
        text = extract(fetch(page), page, start, stop)
        out.append(dict(id=hashlib.md5(page.encode()).hexdigest()[:8], title=title, author=author, book=book,
                        themes=themes.split(), day=day, text=text,
                        url='https://fr.wikisource.org/wiki/' + urllib.parse.quote(page.replace(' ', '_'))))
        print(f'{len(text):6d}  {author} — {title}')
    pathlib.Path(__file__).parent.parent.joinpath('poems.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(len(out), 'poèmes')
