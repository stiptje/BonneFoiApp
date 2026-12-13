// Vérification rapide : node test.js
const assert = require('assert');
const fs = require('fs');
const { THEMES, rankPoems, pickPoem } = require('./match.js');
const poems = JSON.parse(fs.readFileSync(__dirname + '/poems.json'));

assert(poems.length > 40);
assert.strictEqual(new Set(poems.map((p) => p.id)).size, poems.length);
for (const p of poems) {
  assert(p.title && p.author && p.text.length > 200 && p.url.startsWith('https://fr.wikisource.org/'), p.title);
  assert(!/mw-parser|↑|<\w/.test(p.text), 'texte mal nettoyé : ' + p.title);
  for (const t of p.themes) assert(THEMES[t], 'thème inconnu : ' + t);
}

const first = (reading, day = 0) => pickPoem(rankPoems(poems, reading), day, 0);
for (let d = 0; d < 4; d++) {
  assert(first({ season: 'noel', dayName: 'Nativité du Seigneur' }, d).poem.themes.includes('noel'));
  assert(first({ season: 'pascal', dayName: 'Dimanche de la Pentecôte' }, d).poem.title === 'Veni, Sancte');
}
// noms réels renvoyés par l'AELF
const FEASTS = {
  "1er Dimanche de l'Avent (semaine I du Psautier)": 'Avent',
  'Immaculée Conception de la Bienheureuse Vierge Marie': 'Immaculée Conception',
  'Mercredi des Cendres': 'Kyrie eleison',
  'Ascension du Seigneur (année B)': 'Ascension',
  'La Croix Glorieuse': 'Le Crucifix',
  "L'Épiphanie du Seigneur": 'Rois',
};
for (const [dayName, title] of Object.entries(FEASTS)) assert.strictEqual(first({ dayName }).poem.title, title, dayName);
// un jour ordinaire d'un temps liturgique ne doit pas répéter le même poème
for (const [season, dayName] of [['avent', 'de la férie S. Jean de la Croix'], ['pascal', 'de la férie de Pâques'], ['noel', "Lundi après l'Epiphanie"], ['careme', 'Jeudi après les cendres']]) {
  assert(new Set([0, 1, 2, 3].map((d) => first({ season, dayName }, d).poem.id)).size > 1, season);
}

const gaudete = first({ season: 'avent', dayName: '3ème Dimanche de l’Avent', gospel: 'rendre témoignage à la Lumière', text: 'soyez toujours dans la joie' });
assert(gaudete.feast || gaudete.found.length, 'le poème doit être relié aux lectures');
const lent = first({ season: 'careme', dayName: '2ème semaine de Carême', gospel: 'Soyez miséricordieux, pardonnez' });
assert(!lent.poem.themes.includes('noel'));
// « un autre poème » parcourt toute la collection
const ranked = rankPoems(poems, { text: 'la paix' });
assert.strictEqual(new Set(poems.map((_, i) => pickPoem(ranked, 5, i).poem.id)).size, poems.length);

for (const f of fs.readFileSync(__dirname + '/sw.js', 'utf8').match(/SHELL = \[([^\]]+)\]/)[1].match(/'[^']+'/g)) {
  assert(fs.existsSync(__dirname + '/' + f.slice(1, -1)), 'fichier manquant : ' + f);
}
console.log('OK —', poems.length, 'poèmes');
