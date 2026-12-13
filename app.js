const $ = (id) => document.getElementById(id);
const KEY = 'bonnefoi';
const ZONES = [...$('zone').options].map((o) => o.value);
const COLORS = { vert: '#3f7a45', violet: '#6b3f8c', rouge: '#a8322d', rose: '#c9698a', blanc: '#c4a14a', noir: '#333' };

// ---------- données enregistrées ----------
function clean(data) {
  const d = data && typeof data === 'object' ? data : {};
  const notes = {};
  for (const [date, text] of Object.entries(d.notes || {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && typeof text === 'string') notes[date] = text;
  }
  return {
    notes,
    favorites: Array.isArray(d.favorites) ? d.favorites.filter((f) => typeof f === 'string') : [],
    size: Number.isFinite(d.size) ? Math.min(30, Math.max(16, d.size)) : 20,
    zone: ZONES.includes(d.zone) ? d.zone : 'belgique',
  };
}
function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return clean();
  try { return clean(JSON.parse(raw)); } catch {
    localStorage.setItem(KEY + '-illisible', raw); // on ne perd rien, même si le fichier est abîmé
    return clean();
  }
}
let data = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}

// ---------- état ----------
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDate = (s) => new Date(s + 'T12:00:00');
const shift = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d); };
const longDate = (s) => parseDate(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

let date = iso(new Date());
let lastToday = date;
let poems = [];
let day = null;       // réponse AELF du jour affiché
let massIndex = 0;
let offset = 0;       // « un autre poème »
let shown = null;     // poème affiché

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children.filter(Boolean));
  return node;
}

// ---------- lectures (AELF), gardées pour le hors ligne ----------
async function getDay(d, zone) {
  const url = `https://api.aelf.org/v1/messes/${d}/${zone}`;
  const cache = 'caches' in window ? await caches.open('lectures') : null;
  const hit = cache && await cache.match(url);
  if (hit) return hit.json();
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error('AELF ' + res.status);
  const json = await res.clone().json();
  if (!Array.isArray(json.messes)) throw new Error('réponse inattendue');
  if (cache) await cache.put(url, res).catch(() => {}); // mémoire pleine : on affiche quand même
  return json;
}
async function prefetch() {
  const zone = data.zone;
  for (let i = 0; i <= 14; i++) {
    try { await getDay(shift(iso(new Date()), i), zone); } catch { return; }
  }
}

// Le HTML vient d'Internet : on ne recopie que la mise en forme, jamais les attributs ni les scripts.
const TAGS = ['P', 'BR', 'STRONG', 'EM', 'B', 'I', 'SUP'];
function safe(html) {
  const out = document.createDocumentFragment();
  const copy = (from, to) => {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) to.append(n.textContent);
      else if (n.nodeType === 1 && !['SCRIPT', 'STYLE'].includes(n.tagName)) {
        const target = TAGS.includes(n.tagName) ? to.appendChild(document.createElement(n.tagName)) : to;
        copy(n, target);
      }
    }
  };
  copy(new DOMParser().parseFromString(html || '', 'text/html').body, out);
  return out;
}
const textOf = (html) => safe(html).textContent;

const NAMES = { psaume: 'Psaume', cantique: 'Cantique', evangile: 'Évangile', sequence: 'Séquence' };
function readingName(type) {
  const n = /^lecture_(\d)/.exec(type);
  if (n) return ['Première', 'Deuxième', 'Troisième', 'Quatrième', 'Cinquième', 'Sixième', 'Septième', 'Huitième', 'Neuvième'][n[1] - 1] + ' lecture';
  return NAMES[type] || type.replaceAll('_', ' ');
}

function renderReadings() {
  const box = $('readings');
  box.replaceChildren();
  const messes = day?.messes || [];
  $('mass').hidden = messes.length < 2;
  $('mass').replaceChildren(...messes.map((m, i) => el('option', { value: i, textContent: m.nom })));
  $('mass').value = massIndex;
  for (const l of messes[massIndex]?.lectures || []) {
    box.append(el('details', { open: l.type === 'evangile' },
      el('summary', {}, readingName(l.type), l.ref && el('span', { className: 'ref', textContent: ` · ${l.ref}` })),
      l.intro_lue && el('p', { textContent: l.intro_lue }),
      l.titre && el('h4', {}, safe(l.titre)),
      l.refrain_psalmique && el('div', {}, safe(l.refrain_psalmique)),
      l.verset_evangile && el('div', {}, safe(l.verset_evangile)),
      el('div', {}, safe(l.contenu))));
  }
}

// ---------- poème ----------
function poemNode(p) {
  return el('div', {},
    el('h4', { className: 'poem-title', textContent: p.title }),
    el('p', { className: 'poem-author', textContent: `${p.author} — ${p.book}` }),
    el('div', { className: 'poem-text', textContent: p.text }),
    el('p', { className: 'credit' }, el('a', { href: p.url, target: '_blank', rel: 'noopener', textContent: 'Voir la source sur Wikisource' })));
}
function renderPoem() {
  if (!poems.length) return;
  const lectures = day?.messes?.[massIndex]?.lectures || [];
  const join = (list) => list.map((l) => textOf(`${l.titre || ''} ${l.contenu || ''}`)).join(' ');
  const info = day?.informations || {};
  const ranked = rankPoems(poems, {
    text: join(lectures),
    gospel: join(lectures.filter((l) => l.type === 'evangile')),
    season: info.temps_liturgique,
    dayName: `${info.jour_liturgique_nom || ''} ${info.fete || ''} ${info.ligne1 || ''}`,
  });
  const choice = pickPoem(ranked, Math.floor(parseDate(date) / 864e5), offset);
  shown = choice.poem;
  $('why').textContent = choice.feast ? 'Choisi pour la fête ou le temps liturgique de ce jour.'
    : choice.found.length ? `En écho aux lectures : ${choice.found.join(', ')}.`
    : 'Un poème pour accompagner votre journée.';
  $('poem').replaceChildren(poemNode(shown));
  renderFav();
}
function renderFav() {
  const on = data.favorites.includes(shown?.id);
  $('fav').textContent = on ? '♥ Poème gardé' : '♡ Garder ce poème';
  $('fav').setAttribute('aria-pressed', on);
}

// ---------- affichage du jour ----------
async function showDay() {
  const wanted = date;
  const zone = data.zone;
  day = null; massIndex = 0; offset = 0;
  $('date').value = date;
  $('today').hidden = date === iso(new Date());
  $('note').value = data.notes[date] || '';
  $('saved').textContent = '';
  $('day-name').textContent = longDate(date);
  $('day-sub').textContent = '';
  $('liturgy').style.removeProperty('--liturgy');
  $('readings').replaceChildren();
  $('mass').hidden = true;
  $('poem').replaceChildren();
  $('why').textContent = '';
  $('status').textContent = 'Chargement des lectures…';
  let result = null;
  try { result = await getDay(date, zone); } catch { /* hors ligne ou service indisponible */ }
  if (wanted !== date || zone !== data.zone) return; // l'utilisateur a déjà changé de jour
  day = result;
  if (day) {
    const info = day.informations || {};
    const title = info.ligne1 || info.jour_liturgique_nom || longDate(date);
    $('day-name').textContent = title[0].toUpperCase() + title.slice(1);
    const feast = info.fete && info.fete !== 'de la férie' && !title.includes(info.fete) && info.fete;
    $('day-sub').textContent = [longDate(date), feast].filter(Boolean).join(' · ');
    if (COLORS[info.couleur]) $('liturgy').style.setProperty('--liturgy', COLORS[info.couleur]);
    $('status').textContent = '';
    renderReadings();
  } else {
    $('status').replaceChildren('Les lectures de ce jour ne sont pas disponibles. Vérifiez votre connexion. ',
      el('button', { type: 'button', textContent: 'Réessayer', onclick: showDay }));
  }
  renderPoem();
}

// ---------- carnet ----------
function renderJournal() {
  const dates = Object.keys(data.notes).sort().reverse();
  $('notes').replaceChildren(...dates.map((d) => el('div', { className: 'entry' },
    el('strong', { textContent: longDate(d) }),
    el('p', { textContent: data.notes[d] }),
    el('button', { type: 'button', textContent: 'Ouvrir ce jour', onclick: () => { date = d; showView('today'); showDay(); } }))));
  if (!dates.length) $('notes').textContent = 'Aucune méditation écrite pour le moment.';
  const favs = poems.filter((p) => data.favorites.includes(p.id));
  $('favorites').replaceChildren(...favs.map((p) => el('details', {},
    el('summary', { textContent: `${p.title} — ${p.author}` }), poemNode(p),
    el('button', { type: 'button', textContent: 'Retirer de mes poèmes', onclick: () => { toggleFav(p.id); renderJournal(); } }))));
  if (!favs.length) $('favorites').textContent = 'Touchez « ♡ Garder ce poème » pour le retrouver ici.';
}
function toggleFav(id) {
  data.favorites = data.favorites.includes(id) ? data.favorites.filter((f) => f !== id) : [...data.favorites, id];
  save();
  renderFav();
}
function showView(name) {
  for (const view of ['today', 'journal', 'settings']) $('view-' + view).hidden = view !== name;
  for (const b of document.querySelectorAll('.tabs button')) {
    if (b.dataset.view === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  if (name === 'journal') renderJournal();
  scrollTo(0, 0);
}

// ---------- sauvegarde / restauration ----------
async function exportData() {
  const name = `bonnefoi-sauvegarde-${iso(new Date())}.json`;
  const content = JSON.stringify({ app: KEY, ...data }, null, 2);
  const file = new File([content], name, { type: 'application/json' });
  // Sur iPhone installé, le partage est plus fiable que le téléchargement.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch { return; }
  } else {
    const a = el('a', { href: URL.createObjectURL(file), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('backup-status').textContent = 'Sauvegarde créée.';
}
// La restauration ajoute sans rien effacer : deux textes différents le même jour sont conservés.
function merge(current, incoming) {
  const notes = { ...current.notes };
  for (const [d, text] of Object.entries(incoming.notes)) {
    if (!notes[d] || text.includes(notes[d])) notes[d] = text;
    else if (!notes[d].includes(text)) notes[d] += '\n\n— (sauvegarde) —\n' + text;
  }
  return { ...current, notes, favorites: [...new Set([...current.favorites, ...incoming.favorites])] };
}
async function importData(file) {
  try {
    const json = JSON.parse(await file.text());
    if (json.app !== KEY) throw new Error('autre fichier');
    data = merge(data, clean(json));
    if (!save()) throw new Error('mémoire pleine');
    $('backup-status').textContent = 'Sauvegarde restaurée.';
    $('note').value = data.notes[date] || '';
    renderFav();
  } catch {
    $('backup-status').textContent = 'Impossible de lire ce fichier. Choisissez une sauvegarde Bonne Foi.';
  }
}

// ---------- boutons ----------
const go = (d) => { if (d) { date = d; showDay(); } };
$('prev').onclick = () => go(shift(date, -1));
$('next').onclick = () => go(shift(date, 1));
$('today').onclick = () => go(iso(new Date()));
$('date').onchange = (e) => go(e.target.value);
$('mass').onchange = (e) => { massIndex = Number(e.target.value); offset = 0; renderReadings(); renderPoem(); };
$('other').onclick = () => { offset++; renderPoem(); $('why').scrollIntoView({ block: 'center' }); };
$('fav').onclick = () => shown && toggleFav(shown.id);
$('note').oninput = (e) => {
  if (e.target.value.trim()) data.notes[date] = e.target.value; else delete data.notes[date];
  $('saved').textContent = save() ? 'Enregistré sur cet appareil.' : 'Attention : enregistrement impossible (mémoire pleine ou navigation privée).';
  navigator.storage?.persist?.();
};
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => showView(b.dataset.view);

const applySize = () => document.documentElement.style.setProperty('--size', data.size + 'px');
const resize = (n) => { data.size = Math.min(30, Math.max(16, data.size + n)); save(); applySize(); };
$('smaller').onclick = () => resize(-2);
$('bigger').onclick = () => resize(2);
$('zone').onchange = (e) => { data.zone = e.target.value; save(); showDay(); prefetch(); };
$('export').onclick = exportData;
$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => { if (e.target.files[0]) await importData(e.target.files[0]); e.target.value = ''; };

let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; $('install').hidden = false; });
$('install').onclick = async () => { await installPrompt?.prompt(); installPrompt = null; $('install').hidden = true; };

// Une application laissée ouverte passe au nouveau jour au réveil.
document.addEventListener('visibilitychange', () => {
  const now = iso(new Date());
  if (document.hidden || now === lastToday) return;
  const wasToday = date === lastToday;
  lastToday = now;
  if (wasToday) go(now);
  prefetch();
});
// Deux fenêtres ouvertes : ne pas écraser ce que l'autre vient d'écrire.
addEventListener('storage', (e) => { if (e.key === KEY) { data = load(); $('note').value = data.notes[date] || ''; renderFav(); } });

applySize();
$('zone').value = data.zone;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
fetch('poems.json').then((r) => r.json()).then((p) => { poems = p; })
  .catch(() => { $('why').textContent = 'Impossible de charger les poèmes. Rechargez la page avec une connexion.'; })
  .then(showDay).then(prefetch);
