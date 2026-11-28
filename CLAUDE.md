# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Ododino : carte des points d'intérêt et sentiers des Valli del Natisone (OpenStreetMap), en 5 langues
(it, sl, en, de, fr). Site 100 % statique, sans bundler ni npm : HTML/CSS/JS + Leaflet, outils en Python
stdlib. La documentation, les commits et le vocabulaire du projet sont en français ; utiliser les termes
de `GLOSSARY.md` tels quels (coquille, pack hors ligne, inventaire du site, fiche phare…). Décisions et
étapes : `PLAN.md`. Mode d'emploi détaillé : `README.md`.

## Commandes (Windows : `py`, pas `python`)

```
py tools/serve.py                     # dev, racine du dépôt → http://localhost:8765 (pas de service worker)
py tools/build.py                     # assemble _site/ ; échoue si un fichier chargé par une page est oublié
py tools/build.py --drafts            # idem avec les fiches au statut « brouillon »
py tools/serve.py 8766 _site          # site construit → http://localhost:8766 (service worker actif)
py -m unittest discover -s tests      # tests Python
node --test                           # tests JavaScript
py -m unittest tests.test_content     # un seul module Python ; node --test tests/router.test.js pour un seul fichier JS
py tools/update_data.py [--skip-osm]  # données OSM → profils/GPX → graphe du traceur (réseau : Overpass)
powershell -ExecutionPolicy Bypass -File tools/make_thumbs.ps1   # vignettes des fiches (après une photo)
```

Migration Angular en cours dans `web/` (Angular 22 + Material, pré-rendu statique, service worker d'Angular) :

```
cd web && npm start                   # dev Angular (prestart : scripts/prepare.mjs)
cd web && npm run build               # dist/ododino/browser, base « / » → servir avec la config de preview « ododino-angular » (8767)
cd web && npm run build:pages         # idem avec la base /ododino/ de GitHub Pages
cd web && npx ng test --watch=false   # tests Angular (Vitest)
```

`web/scripts/prepare.mjs` (lancé avant chaque build) génère les traductions depuis `../i18n.js` (seule source),
copie les icônes Material Symbols choisies (liste dans le script) et les dossiers `data/ fonts/ tiles/ icons/`
dans `web/.site/` (Angular refuse les fichiers hors de `web/`), puis lance `tools/export_app.py` (Python requis)
pour les fiches (`featured.json`, `cards.json`, vignettes, photos ; et une fiche par fichier JSON dans
`web/src/app/cards/generated/`, ignoré par git, chargée par `ficheResolver` et pré-rendue en 5 langues ;
`ODODINO_DRAFTS=1` ajoute les brouillons). `npx ng build` seul ne relance pas `prepare.mjs` : passer par `npm run build`.
Hors ligne (Angular) : le service worker d'Angular garde l'app ; le pack hors ligne (liste générée par `prepare.mjs`
dans `data/offline-files.json`) est téléchargé par l'onglet « Hors ligne » dans le cache `ododino-offline` et lu par
l'app elle-même (`src/app/offline/` : `packFetch`, relief, `<img odoPackImg>`, fond PMTiles lu en `FileSource`),
car le service worker d'Angular ne sert pas les lectures partielles (Range). Carte : `web/src/app/map/` (Leaflet chargé seulement
dans le navigateur, `MapStateService` = état partagé : destination, mise en page M3 compact/medium/expanded, panneau, filtres, sélection ;
navigation M3 maison dans `map/nav.ts`, rail ou barre du bas). Pas de Google Fonts ni de police d'icônes :
polices du site et SVG via `<odo-icon>`.

Le serveur de dev n'a ni `data/featured.json` ni `data/cards.json` (générés par le build) : l'onglet
« Découvrir » y reste vide. Pour tester fiches, hors ligne ou mise en cache, construire et servir `_site/`.
Après un nouveau build, le service worker du navigateur sert d'abord l'ancienne version : recharger deux
fois, ou vider les caches/désinscrire le SW dans l'onglet de test.

## Architecture

**Pages et scripts.** `index.html` charge, dans cet ordre, des scripts classiques (IIFE, pas de modules) :
`i18n.js` → `geo.js` → `app.js` → `router.js` → `route.js` → `offline.js`. Ils communiquent par l'objet
global `window.Ododino` (alias `O`) et `window.I18N`, `window.OdoGeo`. `app.js` gère carte, onglets,
listes, favoris et tiroir mobile ; `route.js` l'affichage du traceur ; `router.js` est du calcul pur (A*,
règles de sécurité SAC T3/T4) testé sans navigateur. CSP stricte en `<meta>` : aucun script inline,
styles inline seulement sur `index.html` ; toute nouvelle origine externe doit y être ajoutée.
Tout est auto-hébergé (`vendor/`, `fonts/`) : pas de CDN.

**Calculs jumeaux.** `geo.js` (navigateur) et `tools/geo.py` (scripts) doivent rester identiques
(distance, rééchantillonnage, lissage, dénivelés, temps de marche DIN 33466). `tests/geo-cases.json`
les verrouille ensemble : modifier l'un impose de modifier l'autre.

**Traductions.** Toutes les chaînes sont dans `i18n.js` (5 langues, mêmes clés), y compris les textes
de la page de confidentialité et l'adresse de contact (`CONTACT`). `tests/i18n.test.js` échoue si une
langue manque une clé ou si une clé utilisée via `t('…')` / `data-i18n` n'existe pas (les clés passées
en variable, ex. `t(on ? 'a' : 'b')`, ne sont pas détectées).

**Build et hors ligne.** `tools/build.py` est le seul endroit qui connaît les fichiers publiés : listes
`SHELL` (coquille, mise en cache à la première visite), `PACK` (pack hors ligne, téléchargé à la demande
par `offline.js`) et `PUBLISHED_ONLY`. Un nouveau fichier chargé par une page doit y figurer, sinon le
build échoue. Le build ajoute une empreinte `?v=` aux scripts/styles de toutes les pages, écrit
l'inventaire dans `sw.js` (ligne `const SITE = …;`, ne pas éditer à la main) et une balise
`ododino-build` dans `index.html` : sans elle (dev), le service worker n'est pas enregistré.

**Données.** `data/*.geojson`, `data/graph.json`, `data/profiles/`, `data/gpx/`, `tiles/` sont générés :
ne pas les modifier à la main. `tools/osm.py` refuse d'écraser un jeu qui revient à moins de 70 % de sa
taille précédente. La GitHub Action (`.github/workflows/site.yml`) rafraîchit les données chaque lundi,
lance les tests, construit et publie sur GitHub Pages à chaque push sur `main` (actions figées par SHA).

**Fiches phares.** `content/<fiche>/` : `meta.json` + `it.md`… `fr.md` (en-tête `title`, `description`,
`alt` si photo ; Markdown réduit : `##`, listes `-`, gras, italique, liens `https://` ou vers une autre
fiche `../slug/`), `photo.jpg` et `thumb.jpg` facultatifs. `tools/content.py` génère `/<langue>/<fiche>/`,
`data/featured.json` (lien « Lire la fiche » sur la carte, par identifiant OSM), `data/cards.json`
(onglet « Découvrir ») et le sitemap. `meta.osm` désigne un lieu (`data/pois.geojson`), un sentier
(`data/trails.geojson`) ou est absent (fiche d'introduction) ; `also` ajoute d'autres points de la carte.
Seules les fiches `"status": "relu"` sont publiées ; une fiche publiée ne peut renvoyer qu'à des fiches
publiées (testé). L'adresse publique (`SITE_URL`, liens canoniques, sitemap, GPX) est définie une seule
fois dans `tools/content.py`.

## Règles du projet

- **Fiches :** uniquement des faits sourcés (sources listées dans `meta.json`, écarts et choix notés dans
  `_notes`) ; rédaction en italien d'abord, puis sl/en/de/fr ; l'auteur relit la version française avant
  de passer au statut `relu`. Photos : celles de l'auteur ou Wikimedia Commons avec auteur et licence ;
  pas de photo plutôt qu'une photo floue ou avec des personnes reconnaissables. Le château d'Ahrensperg
  (propriété privée) est exclu à la demande de l'auteur.
- **Vie privée :** tout ce qui est gardé dans le navigateur (`localStorage` : langue, avertissement de
  sécurité, favoris, pack hors ligne) doit être décrit dans le texte de confidentialité des 5 langues
  (`i18n.js`). Rien n'est envoyé hors statistiques GoatCounter sans cookies. Ne jamais mettre l'e-mail
  personnel de l'auteur dans le dépôt ; les commits utilisent l'adresse noreply GitHub.
- **Commits** en français, terminés par la ligne `Co-Authored-By` habituelle.

## État en cours

Le site est publié sur https://trinkolin.github.io/ododino/ (dépôt `Trinkolin/ododino`). Le commit
« Domaine ododino.com » (SITE_URL et contact passent à ododino.com) attend sur la branche locale
`domaine-ododino-com`, sans être poussé, tant que les DNS Namecheap ne pointent pas vers GitHub Pages
(étape 4 du README) ; il suffira alors de le reprendre sur `main` (`git cherry-pick`).

Le site publié est la version **Angular** (`web/`) : la GitHub Action lance `npm run build:pages` et publie
`web/dist/ododino/browser`. Les fichiers de l'ancienne version à la racine (`index.html`, `app.js`, `sw.js`,
`tools/build.py`…) ne sont plus publiés ; `i18n.js`, `geo.js`, `router.js`, `content/`, `data/`, `tools/` restent les
sources (traductions, calculs jumeaux, fiches, données). `web/public/sw.js` retire l'ancien service worker chez
les visiteurs déjà venus. Anciennes adresses gérées : `index.html?lang=…#…`, `about.html?lang=…`.
