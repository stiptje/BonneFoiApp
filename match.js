// Relie les lectures du jour à un poème. Utilisé par l'application et par test.js.
const THEMES = {
  attente: ['attente', /veill|attend|avent|preparez|viendra|venue du seigneur/g],
  lumiere: ['la lumière', /lumiere|tenebres|etoile|aurore|illumin|eclair/g],
  joie: ['la joie', /joie|joyeu|exult|allegresse|tressaill|rejouis/g],
  noel: ['la Nativité', /nouveau-ne|enfanter|bethleem|mangeoire/g],
  enfance: ['l’enfance', /\benfants?\b|tout-petits|nourrisson/g],
  marie: ['Marie', /\bmarie\b|vierge/g],
  penitence: ['la conversion', /peche|convert|conversion|repent|jeune[rz]?\b|cendre/g],
  misericorde: ['la miséricorde', /misericord|pardon|compassion|pitie|brebis/g],
  croix: ['la Croix', /croix|crucifi|souffr|passion|calvaire/g],
  resurrection: ['la Résurrection', /ressusc|resurrection|releve d’entre|tombeau/g],
  esprit: ['l’Esprit Saint', /esprit saint|esprit-saint|l’esprit|souffle|langues de feu/g],
  esperance: ['l’espérance', /esperance|esperer|espoir|promesse/g],
  charite: ['l’amour', /amour|aime[rz]?\b|charite/g],
  foi: ['la foi', /\bfoi\b|croire|croyez|croyants?\b|confiance/g],
  priere: ['la prière', /\bpri(er|ez|ere|eres)\b|louez|louange|benissez|rendez grace/g],
  paix: ['la paix', /\bpaix\b|repos|apais/g],
  creation: ['la création', /creation|createur|\bcreas?\b|la terre|les cieux|la mer\b|moisson|semeur/g],
  mort: ['la mort et la vie', /\bmort|mourir|vie eternelle|defunt/g],
  saints: ['les saints', /\bsaints\b|heureux les|beatitude/g],
  rois: ['les Mages', /\bmages\b|myrrhe/g],
  eucharistie: ['l’Eucharistie', /pain de vie|corps et le sang|ma chair|coupe|cene\b/g],
  parole: ['la Parole', /parole|\bverbe\b|evangile|commandement/g],
};
const SEASONS = {
  avent: ['attente', 'lumiere', 'esperance'],
  noel: ['noel', 'joie', 'lumiere'],
  careme: ['penitence', 'misericorde', 'croix'],
  triduum: ['croix', 'charite'],
  pascal: ['resurrection', 'joie', 'esprit'],
};
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/'/g, '’');

// reading = { text, gospel, season, dayName } ; les motifs « day » des poèmes visent dayName
function rankPoems(poems, reading) {
  const all = plain(reading.text || '');
  const gospel = plain(reading.gospel || '');
  const dayName = plain(reading.dayName || '');
  const season = SEASONS[plain(reading.season || '')] || [];
  return poems.map((poem, i) => {
    const found = [];
    let score = 0;
    for (const theme of poem.themes) {
      const [label, re] = THEMES[theme];
      const hits = (all.match(re) || []).length + 2 * (gospel.match(re) || []).length;
      if (hits) { found.push(label); score += Math.min(hits, 6); }
      if (season.includes(theme)) score += 2;
    }
    score /= Math.sqrt(poem.themes.length); // évite que les poèmes à nombreux thèmes gagnent toujours
    const feast = Boolean(poem.day && dayName && new RegExp(poem.day).test(dayName));
    // un poème écrit pour une fête ou un temps précis ne sort pas en tête en dehors
    if (feast) score += 20; else if (poem.day) score -= 2;
    return { poem, score, found, feast, i };
  }).sort((a, b) => b.score - a.score || a.i - b.i);
}

// Les jours ordinaires, on tourne parmi les meilleurs pour ne pas revoir toujours le même.
function pickPoem(ranked, dayNumber, offset) {
  const feasts = ranked.filter((r) => r.feast).length;
  const pool = feasts || Math.min(6, ranked.length);
  const start = ((dayNumber % pool) + pool) % pool;
  const order = [...ranked.slice(0, pool).slice(start), ...ranked.slice(0, pool).slice(0, start), ...ranked.slice(pool)];
  return order[offset % order.length];
}

if (typeof module !== 'undefined') module.exports = { THEMES, rankPoems, pickPoem, plain };
