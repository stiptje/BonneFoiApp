# Bonne Foi

Application de méditation poétique chrétienne en français : les lectures de la messe du jour,
un poème qui leur fait écho, et un carnet personnel.

- Installable sur Android, iPhone, tablette et ordinateur (PWA).
- Fonctionne hors ligne après la première ouverture (les 14 jours suivants sont mis de côté).
- Les méditations restent sur l'appareil ; sauvegarde et restauration dans « Réglages ».
- Gratuit, sans compte.

## Sources
- Lectures : [AELF](https://www.aelf.org) (© AELF), chargées depuis leur service public.
- Poèmes : [Wikisource](https://fr.wikisource.org), œuvres du domaine public (transcriptions CC BY-SA).

## Polices
Literata et Cormorant Garamond (licence SIL OFL, dossier `fonts/`), intégrées pour fonctionner hors ligne.

## Pour modifier
- `python3 tools/build_poems.py` : ajouter ou retélécharger des poèmes (liste en tête du fichier).
- `python3 tools/make_icons.py` : redessiner les icônes.
- `node test.js` : vérifier que tout est en ordre.
