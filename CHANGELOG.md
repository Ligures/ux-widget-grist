# Journal des modifications — UX widget grist

<img src="aia.png" alt="AIA" width="40" align="left" /> **AIA — Assisté par l'intelligence artificielle.** Ce widget et sa documentation ont été réalisés avec l'assistance d'une IA, sous la direction et avec la validation de leur auteur. Icône : [Martine Peters](https://mpeters.uqo.ca/utilisation-transparente-de-lintelligence-artificielle/), CC BY-NC-SA 4.0.
<br clear="left" />

Toutes les évolutions notables du widget sont consignées ici, de la plus récente à la plus ancienne.
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

**Qui est concerné** : chaque version range ses changements en trois rubriques.
- **Utilisateurs** : ce que voit toute personne qui consulte les pages.
- **Administrateurs** : la configuration, les réglages et l'installation, visibles des seuls administrateurs du widget.
- **Développeurs** : ce qui ne se voit pas à l'écran (code, sécurité, documentation, performances).

Dans l'onglet *Nouveautés* de l'aide, les utilisateurs ne voient que la première rubrique ; les administrateurs voient tout.

Chaque ligne commence par la nature du changement : *Nouveau*, *Amélioré*, *Corrigé*, *Retiré* ou *Sécurité*.

**Numérotation** : le widget est en développement, donc en version 0.
- Le **dixième** (`0.X`) marque une évolution majeure.
- Le chiffre suivant (`0.X.Y`) marque une évolution secondaire ou un ensemble de corrections. Il peut dépasser 9 : 0.8.9 est suivie de 0.8.10, puis 0.8.11…
- Depuis 0.8.10, un quatrième chiffre (`0.X.Y.Z`) change à chaque livraison intermédiaire : 0.9.3.1, 0.9.3.2… jusqu'au palier suivant.
- **Regroupement** : le palier en cours garde le détail de chaque livraison. Au passage au palier suivant, ses livraisons sont regroupées en une seule entrée (par exemple 0.9.1.0 à 0.9.1.19 dans « 0.9.1 »), qui ne garde que le résultat final.
- La version 1.0 sera la première version stable.

Les versions antérieures à 0.5.0 ont été développées avant la mise en dépôt du code. Leur numérotation est reconstituée a posteriori, et leurs dates ne sont pas connues précisément (septembre – début octobre 2026).

---

## [0.9.7.9] — Zonages circonscriptions du 1er degré et départements — 2026-12-09

### Utilisateurs
- *Nouveau* — **Zonages « Circonscriptions du 1er degré » et « Départements »** sur les cartes, lus dans des fichiers préparés : plus de 18 Mo de contours de communes à charger ni de fusion à calculer, l'affichage est immédiat. Les communes partagées entre circonscriptions (Rennes, Brest, Saint-Brieuc…) sont découpées par IRIS.

### Administrateurs
- *Nouveau* — Zonages `circo` et `dep` au choix dans « Zonage » et « Second zonage », avec leurs options « Rattachement » (position des points, ou colonne : UAI de la circonscription, numéro du département) et « Fichier » (vide : `circonscriptions-1d-bretagne.geojson`, `departements-bretagne.geojson`).
- *Nouveau* — Fichier `secteurs-colleges-grisco.geojson` : secteurs de collège construits d'après les écoles publiques de GriSco et leur collège de secteur. À indiquer dans l'option « Fichier : secteurs de collège » pour le préférer à la carte scolaire nationale.
- *Nouveau* — `outils/zonages/` : script Python qui reconstruit ces trois fichiers à partir des IRIS de l'IGN et d'un export de la table des établissements (communes sans école rattachées à la zone voisine de plus longue frontière, communes partagées découpées par IRIS). Voir son README.

### Développeurs
- *Nouveau* — `FILE_ZONES.circo` et `FILE_ZONES.dep` (`circoUrl`, `circoCol`, `depUrl`, `depCol`) ; `COL_FIELDS` suit `circoCol` et `depCol`.

## [0.9.7.8] — Étiquettes des cartes préparées à l'ouverture — 2026-12-09

### Utilisateurs
- *Amélioré* — **Cartes plus rapides à afficher** quand les points ont une étiquette riche (HTML) : la fenêtre d'information ou l'infobulle d'un point n'est préparée qu'à sa première ouverture.

### Développeurs
- *Amélioré* — `renderMap` : contenu des fenêtres (`bindPopup`) et des infobulles (`bindTooltip`) fourni par une fonction, évaluée à la première ouverture puis gardée. DOMPurify ne nettoie plus le HTML de tous les points à l'affichage de la carte. Étiquettes permanentes : contenu préparé à l'affichage, comme avant. L'export de la carte évalue ces fonctions (`html()` dans `exportMap`).

## [0.9.7.7] — Cartes plus rapides — 2026-12-09

### Utilisateurs
- *Amélioré* — **Cartes plus fluides** : les points, les zonages et les QPV sont dessinés en canvas au lieu de SVG. L'ouverture, le zoom et le déplacement des cartes chargées (plusieurs milliers d'établissements, zonages détaillés) sont plus rapides.
- *Amélioré* — **Zonages par regroupement et EPCI** : les contours fusionnés sont gardés pour la session. Un clic sur un point ou un changement de sélection ne refait plus la fusion des communes.

### Développeurs
- *Amélioré* — `renderMap` : un seul renderer canvas (`map._uxRdr`) pour les points, les zones et les QPV. Un canvas par volet recouvrirait ceux du dessous et leur prendrait le survol. L'ordre des volets (zones, second zonage, QPV, points) est rétabli par `map._uxStack` à chaque calque ajouté, par `bringToBack`.
- *Amélioré* — Second zonage : en canvas, un polygone réagit au survol sur toute sa surface, même sans fond. Sans étiquette du second zonage choisie, son calque de survol est fait des seuls contours (`MultiLineString`) et ne réagit qu'au voisinage du trait, comme en SVG.
- *Amélioré* — `drawZones` : contours fusionnés mémorisés dans `GEOM_MEMO`, par liste triée des codes INSEE des communes fusionnées (EPCI et regroupements ; pas les zonages lus dans un fichier ni les IRIS).
- *Note* — Impression : le canvas est imprimé à la résolution de l'écran, un peu moins net que le SVG.

## [0.9.7.6] — Import data.gouv.fr, import de fichier CSV / XLSX — 2026-12-07 → 2026-12-08

### Administrateurs
- *Nouveau* — **Import data.gouv.fr** (`outils/import-datagouv.html`, widget personnalisé à accès complet) : importe dans une table Grist des lignes d'une ressource tabulaire de data.gouv.fr, avec filtres, choix des colonnes, résolution des colonnes de référence, mise à jour incrémentale (ajout, mise à jour, marquage obsolète) et configurations nommées enregistrées dans une table. Voir le guide administrateur.
- *Nouveau* — **Import de fichier CSV / XLSX** (`outils/import-fichier.html`, widget personnalisé à accès complet) : importe dans une table Grist un fichier CSV, XLSX, XLS ou ODS lu dans le navigateur, avec appairage des colonnes, filtres, résolution des colonnes de référence, mise à jour incrémentale et marquage obsolète limité à un périmètre (jamais de suppression). Une analyse sans écriture précède l'import ; au-delà d'un seuil de lignes à marquer obsolètes (30 % par défaut), une confirmation est exigée. Configurations nommées comme pour l'import data.gouv.fr. Voir le guide administrateur.

### Développeurs
- *Nouveau* — `outils/import-datagouv.html` : widget autonome (aucune dépendance à `ux-widget.js`, `ux-widget.css` ni `index.html`), habillage DSFR via jsDelivr, API tabulaire `tabular-api.data.gouv.fr` (pages de 200 lignes), écriture par `applyUserActions` (`BulkAddRecord`, `BulkUpdateRecord`) par lots de 500, schéma des tables lu dans `_grist_Tables` et `_grist_Tables_column`. Configuration dans les options de la vue (`grist.setOption`) et, au choix, dans une table de configurations.
- *Nouveau* — `outils/import-fichier.html` : widget autonome, même logique d'écriture que l'import data.gouv.fr. Lecture des fichiers par PapaParse 5.4.1 (CSV) et SheetJS 0.20.3 (XLSX, XLS, ODS). PapaParse vient de jsDelivr ; SheetJS est servi depuis le dépôt (`outils/lib/`), car ses versions corrigées (CVE-2023-30533, CVE-2024-22363) ne sont publiées que sur cdn.sheetjs.com.
- *Sécurité* — Outils d'import : script dans un fichier séparé (`outils/import-datagouv.js`, `outils/import-fichier.js`), politique de sécurité (CSP) sans script en ligne, connexions limitées à `tabular-api.data.gouv.fr` (import data.gouv.fr) ou au seul site du widget (import de fichier), empreintes d'intégrité (SRI) pour DSFR et PapaParse. Les configurations enregistrées portent un champ `widget` pour distinguer les deux outils dans une même table de stockage.

## [0.9.7.5] — Réglages des encadrés lisibles — 2026-11-28

### Administrateurs
- *Corrigé* — Réglages d'un bloc (0.9.7.4) : dans les encadrés étroits (zones sous les points, points…), les libellés étaient coupés en quelques lettres. Ils restent entiers ; si la place manque, la liste passe dessous, calée à droite.

### Développeurs
- *Corrigé* — `.chosen .ctrls > label`, `.chosen .mgrp > label` : `flex-wrap`, `.lt` non rétrécissable, contrôle en `margin-left: auto`.

## [0.9.7.4] — Légende des graphiques sous le graphique, configuration au glisser-déposer — 2026-11-28

### Utilisateurs
- *Amélioré* — **Légende des graphiques avancés** (hors camemberts) : affichée sous le graphique, sur une seule ligne tant qu'il y a la place ; elle ne recouvre plus les textes de l'axe horizontal. Un clic sur une série la masque ou la réaffiche.

### Administrateurs
- *Nouveau* — **Glisser-déposer** dans « 2. Vues retenues » : la poignée ⠿ d'une vue ou d'un séparateur le déplace (souris ou écran tactile) ; les flèches ↑ ↓ restent.
- *Nouveau* — **Aperçu de la disposition** : un clic sur un bloc déplie ses réglages et y fait défiler la configuration.
- *Amélioré* — En-tête des vues retenues : nom trop long coupé par « … » (en entier au survol, avec la page et la table) ; les boutons ↑ ↓ ✕ restent visibles.
- *Amélioré* — Réglages d'un bloc : libellé à gauche, liste, case ou champ calé à droite. Le sous-titre devient une case « Sous-titre : description de la vue ».
- *Amélioré* — Séparateur : nom, commentaire, largeur et colonne sur une ligne (si la largeur du panneau le permet).
- *Amélioré* — Graphiques avancés : la position et l'orientation de la légende réglées dans Grist ne sont plus reprises ; seul son affichage l'est (Style → Legend).
- *Retiré* — Case **Seulement si la page a d'autres données** : un bloc vide suit l'option générale « Masquer les blocs sans données ». Les réglages enregistrés sont ignorés.

### Développeurs
- *Nouveau* — `plotLegend(el, want, reversed)` : légende HTML (`.plegend`, `.pleg`) d'après `el._fullData` (séries éclatées par regroupement comprises, sans bascule pour celles-ci), `Plotly.restyle` de `visible` ; `layout.showlegend = false` hors camemberts.
- *Nouveau* — Configuration : `gotoBlock(id)` (`[data-goto]` dans l'aperçu, `li[data-bid]`, classe `flash`) ; glisser-déposer par événements `pointer*` sur `.dragh` (`setPointerCapture`, classes `dragging`, `drop-before`, `drop-after`, défilement de `.pbody` près des bords).
- *Retiré* — `b.needOthers`, classe `needothers`.

## [0.9.7.3] — Étiquettes des barres, en-têtes de la configuration — 2026-11-25

### Utilisateurs
- *Corrigé* — **Graphiques avancés** : une valeur affichée au-dessus de la barre la plus haute n'est plus tronquée.

### Administrateurs
- *Amélioré* — **2. Vues retenues** et **1. Vues disponibles** : le nom de la vue apparaît en premier, en bleu, après l'icône de son type ; le type suit en gris.
- *Amélioré* — Graphiques avancés : la marge réglée dans Grist (Style → Layout → Margins) est reprise.

### Développeurs
- *Corrigé* — `renderAdvChart` : `cliponaxis: false` sur les traces `bar` (sauf réglage contraire), marge haute de 24 px si des étiquettes de barres sont hors de la barre, `spec.layout.margin` prioritaire.
- *Amélioré* — `kindTitle` : `.ctitle` (bleu) puis `.ctype` (gris).

## [0.9.7.2] — Séparateurs : colonne de départ, couleur dans la configuration — 2026-11-24

### Utilisateurs
- *Amélioré* — **Séparateurs** : un séparateur peut annoncer une colonne de la page (par exemple la colonne de droite d'une page en 2/3 – 1/3) ; il n'occupe que sa propre hauteur.

### Administrateurs
- *Nouveau* — Séparateur : réglage **Colonne** (1 à 6, 1 par défaut), à côté de la largeur. Les séparateurs existants gardent la colonne 1.
- *Amélioré* — **2. Vues retenues** : les séparateurs ont un fond et un liseré orangés, distincts des vues.

### Développeurs
- *Nouveau* — `b.start` des séparateurs (`grid-column: start / span largeur`, largeur bornée à 7 − start) ; `.usep { align-self: start }` ; `.chosen li.sepitem` (clair et sombre).

## [0.9.7.1] — Séparateurs en disposition « empilée » — 2026-11-24

### Utilisateurs
- *Corrigé* — **Séparateurs** : ils n'apparaissaient pas quand la page est réglée sur « Empiler les blocs sans trous » ; ils passaient sous les blocs suivants.

### Développeurs
- *Corrigé* — `setupMasonry` réserve aussi la hauteur des `.usep`.

## [0.9.7.0] — Séparateurs, sans réglage des couleurs ni actualisation automatique — 2026-11-24

Palier 0.9.7 ; les livraisons 0.9.6.0 à 0.9.6.15 sont regroupées dans « 0.9.6 » ci-dessous.

### Utilisateurs
- *Nouveau* — **Séparateurs** : une page peut être découpée en parties, chacune annoncée par un titre, une ligne de commentaire en gris et un trait. Une partie dont aucun bloc n'est affiché (droits, blocs vides) n'apparaît pas.
- *Amélioré* — **Filtre libre** : dès que la colonne est choisie, la liste de ses valeurs s'ouvre, sans clic supplémentaire.
- *Retiré* — **Actualisation automatique** : une modification faite ailleurs (autre table, autre utilisateur) n'apparaît plus d'elle-même ; utiliser le bouton **Actualiser**. Les saisies faites dans le widget restent visibles aussitôt. Le début et la fin d'une maintenance s'appliquent à la prochaine ouverture ou au prochain clic sur Actualiser.
- *Amélioré* — **Graphiques avancés** : ils s'affichent avec les couleurs réglées dans Grist, que le widget ne modifie plus.

### Administrateurs
- *Nouveau* — ⚙ → **2. Vues retenues** : bouton **+ Ajouter un séparateur** ; nom, commentaire et largeur (1 à 6 colonnes), placé avec ↑ ↓ devant les vues qu'il annonce. Il commence toujours une nouvelle rangée. Avec « Combler automatiquement les espaces libres », une vue placée après un séparateur peut remonter dans un espace libre au-dessus de lui : décocher l'option si c'est gênant.
- *Retiré* — Encadré **Couleurs du graphique** (colonne de codes, correspondance, couleur de repli), sur les graphiques natifs comme avancés. Les graphiques natifs prennent la palette du widget ; les graphiques avancés, leurs couleurs Grist. Les réglages déjà enregistrés sont ignorés.
- *Retiré* — Réglage **Actualisation automatique** (4. Affichage).
- *Sécurité* — `index.html` : les adresses des instances Grist sont retirées de `connect-src` (elles ne servaient qu'à l'actualisation automatique).

### Développeurs
- *Nouveau* — Séparateur = élément `{ id: "sepN", sep: true, name, note, width }` de `cfg.blocks` ; ignoré par le chargement (aucune section), `insertSeparators(frag)` après le rendu (devant la première vue affichée qui le suit, `div.usep`, `h2.usep-t`, `.usep-n`) ; exclu de « Tout replier » et de l'impression d'une carte seule.
- *Nouveau* — `S.qf3Auto` : `qf3Open` sur le filtre libre du bloc après le rendu qui suit le choix de la colonne.
- *Retiré* — `hexColor`, `pieKey`, `pieColorMapOf`, `pieCustom`, `pieColors`, champs `pieColorCol`, `pieColorMap`, `pieColorDefault` (`.pcs`, `.pcsl`).
- *Retiré* — `liveStart`, `liveCheck`, `docState`, `live`, `refreshEvery`, `REFRESH_CHOICES`, `nav.refresh`, `#cRefresh` ; `docActions` garde seulement `applyUserActions` et la remise à zéro de `S.navAccess`.

## [0.9.6] — Maintenance, titres et pliage des blocs, pages en boutons, graphiques avancés — 2026-11-09 → 2026-11-15

Regroupe les livraisons 0.9.6.0 à 0.9.6.15.

### Utilisateurs
- *Nouveau* — **Écran de maintenance** (message des administrateurs, heure de retour prévue) et écran **accès non ouvert** pour une personne qui ne peut lire aucune page.
- *Nouveau* — **Pages en boutons** : certaines pages du menu apparaissent comme un bouton à icône dans la barre d'outils (dans le menu ☰ sur smartphone).
- *Nouveau* — **Filtres rapides** : un double clic (double toucher sur smartphone) sur une valeur l'applique à tous les blocs de la page filtrés sur le même champ, comme Maj+clic ou le clic du milieu.
- *Amélioré* — **En-tête des blocs** : chevron de pliage à droite, clic sur tout l'en-tête pour plier ou déplier, fond coloré seulement quand le bloc est replié ; filtres et recherche masqués sur un bloc replié.
- *Amélioré* — **Titres** : titre de la page plus grand (19 px), titre de bloc habituel ou intermédiaire (plus grand) ; description de la vue affichable en sous-titre.
- *Amélioré* — **Plein écran** proposé à tous ; bouton de changement de page plus grand sur smartphone.
- *Corrigé* — **Tableaux : style de ligne** de Grist appliqué, y compris réglé sur les données brutes et dans les colonnes dont un style de police avait été décoché.
- *Corrigé* — **Liens hypertextes** affichés comme dans Grist.
- *Corrigé* — **Graphiques avancés** : toutes les barres s'affichent sur un axe de catégories (plage d'axe recalculée) et sur un axe à deux colonnes avec agrégation ; la légende est celle réglée dans le graphique ; à l'impression, le graphique est redessiné à la largeur de son bloc.

### Administrateurs
- *Nouveau* — Table **`W_Messages`** (`Maintenance`, `Message_maintenance`, `Fin_prevue`, `Message_sans_acces`), lisible par tous ; bandeau « Maintenance active » pour les administrateurs.
- *Nouveau* — ⚙ → **Menu des pages** : case **Bouton** par lien.
- *Nouveau* — ⚙ → réglages du bloc → **Affichage** : **Titre** (H3 ou H2) et **Sous-titre** (case « afficher la description »).
- *Nouveau* — **Console du navigateur** : diagnostic du style de ligne de chaque tableau.
- *Nouveau* — **Distancier routier** : **Lignes conservées par école** (5 par défaut) et bouton **Nettoyer la table** ; une école déjà traitée est passée à la relance.
- *Sécurité* — Un utilisateur à qui les règles d'accès cachent `W_Admin` et `W_Composition` n'est plus pris pour un administrateur en cours d'installation.

### Développeurs
- *Nouveau* — `readMessages`, `noReadablePage`, `showGate` (`S.gated`), `setMaintBanner` ; `item.inBar` et `#navbtns` ; `qfLast` ; `rowRulesOf`, `diagRowRules` ; `htmlOf` (HyperLink) ; `aggMulti` ; `b.hLevel`, `b.subDesc` ; `TOG_ICON`.
- *Corrigé* — `styleSet` (seule la valeur `true` d'un style de police s'applique) ; `renderAdvChart` (axes de catégories en `autorange`) ; `checkAdmin` (tables cachées).
- *Retiré* — `legendKind`, `legendFor` (légende adaptée à la largeur, 0.9.6.1 à 0.9.6.9) ; `b.sub` (sous-titre saisi, 0.9.6.8 à 0.9.6.10).

## [0.9.5] — Code découpé, actualisation automatique, écran de chargement, avertissements comme dans Grist — 2026-11-03 → 2026-11-09

Regroupe les livraisons 0.9.5.0 à 0.9.5.11.

### Utilisateurs
- *Nouveau* — **Actualisation automatique** : une modification faite ailleurs (autre table, vue native, autre utilisateur) apparaît d'elle-même après quelques secondes ; rien ne bouge pendant une saisie.
- *Nouveau* — **Écran de chargement** à l'ouverture et quand Grist recharge le widget : image (GIF animé possible), titre, texte, étape en cours et barre de progression ; seulement si le chargement dépasse 0,4 s.
- *Nouveau* — **Booléens en interrupteur** quand la colonne est réglée ainsi dans Grist.
- *Nouveau* — **Avertissements en bas à droite**, comme dans Grist, pour une modification, un ajout ou une suppression refusés, avec le commentaire de la règle d'accès quand Grist le transmet.
- *Corrigé* — **Navigation dans le widget** : après un rechargement par Grist (modification des droits…), le widget reste sur la page où l'on était.
- *Corrigé* — **Menu** : un lien « si accès à <table> » apparaît dès la première ligne créée dans cette table, sans recharger.
- *Corrigé* — **Impression** : un tableau trop large pour la place de son bloc prend toute la largeur au lieu de déborder sur le bloc voisin.

### Administrateurs
- *Nouveau* — **Fichiers** : le script est découpé en `ux-widget.js` (cœur), `ux-carte.js` (cartes, chargé seulement sur une page qui en contient) et `ux-config.js` (configuration, chargé à l'ouverture de ⚙). Les cinq fichiers sont à déposer ensemble.
- *Nouveau* — **4. Affichage → Actualisation automatique** : 10 s à 2 min (20 s par défaut) ou désactivée. `connect-src` de `index.html` autorise `grist.numerique.gouv.fr`, `grist.toutatice.fr`, `grist.ac-rennes.fr` et `*.getgrist.com` ; une autre instance doit y être ajoutée.
- *Nouveau* — **Message d'accueil → Écran de chargement** : image (300 Ko au plus, enregistrée dans `_Navigation`), titre, texte, aperçu.
- *Nouveau* — Case **Seulement si la page a d'autres données** (encadré Affichage d'une vue) : un bloc vide n'apparaît que si un autre bloc de la page a des lignes.
- *Nouveau* — **Vues natives** : en bas de chaque page, pour les administrateurs, liens vers les pages Grist qui contiennent les vues affichées.
- *Amélioré* — **Menu des pages** : un cadre numéroté par lien (visibilité sur la ligne du libellé), tables de la liste *si accès à…* par ordre alphabétique.
- *Amélioré* — Console du navigateur : la ligne « page … calculée » liste les blocs qui ont des lignes.
- *Retiré* — Mode **Disposition** à la souris (☰ → Disposition) : la disposition se règle dans ⚙.

### Développeurs
- *Nouveau* — `loadPart("carte" | "config")` : scripts du même site, même `?v=`, espace global partagé ; `openConfig` → `openConfigPanel`.
- *Nouveau* — `liveStart` / `liveCheck` / `docState` (`GET <baseUrl>/states?auth=<jeton>`), `docActions` (modifications du widget sans second rendu), `nav.refresh`.
- *Nouveau* — `#splash` (`splashFill`, `splashStep`, `splashHide`, `splashPreview`, `nav.splash`, copie en `localStorage`), `prefetch(cfg, onStep)`.
- *Nouveau* — `toast`, `aclMemo` (`e.details.memos`), `actionFailed` ; `renderNativeLinks`, `S.docUrl` ; `pageKey` (page gardée en `sessionStorage`) ; option `needOthers` ; classe `printwide`.

## [0.9.4] — Cartes (impression, export, zonages, regroupements, IRIS), bloc-notes, filtre libre — 2026-10-29 → 2026-11-03

Regroupe les livraisons 0.9.4.0 à 0.9.4.27.

### Utilisateurs
- *Nouveau* — **Icône de la page** (celle du lien de menu) devant le titre de la page, ou devant les listes de sélection quand la page n'a pas de titre ; masquée sur smartphone, reprise à l'impression.
- *Nouveau* — **Cartes, imprimer la carte seule** (icône d'imprimante) : A4 paysage sur une page, légendes complètes, titre puis sélections, filtres, zonages et date sur une ligne. Une carte en plein écran garde son étendue, une carte plus petite son centre et son zoom ; le fond de carte s'imprime aussi sur imprimante.
- *Nouveau* — **Cartes, export interactif** : fichier HTML autonome (zoom, étiquettes, infobulles, zones, légendes), avec le Plan IGN quand la carte utilise OpenStreetMap.
- *Nouveau* — **Cartes, zonage et second zonage au choix** dans l'en-tête de la carte (aucun, communes, intercommunalités, IRIS, circonscriptions législatives, secteurs de collège, regroupements configurés) ; choix gardés jusqu'à la fermeture de l'onglet, puis retour aux zonages de la configuration. Second zonage en fins pointillés.
- *Nouveau* — **Cartes, regroupements de communes** (jusqu'à trois par carte, par exemple réseaux pédagogiques, circonscriptions IEN) : chaque zone qui contient des points est dessinée en entier, communes sans école comprises.
- *Nouveau* — **Bloc-notes** : un widget Markdown peut se modifier depuis la page (✎ ou double-clic, Ctrl+Entrée, Échap), avec ou sans aspect papier ; sur une table vide, le premier enregistrement crée la ligne.
- *Nouveau* — **Filtre libre** (« Filtrer sur… ») : une colonne au choix, puis une ou plusieurs valeurs ; avec les outils de la carte, sur une seconde ligne de l'en-tête.
- *Nouveau* — **Bloc replié** : icône du type de vue devant son titre.
- *Amélioré* — **Cartes, gestes** : la molette fait défiler la page, **Ctrl + molette** zoome ; sur écran tactile, un doigt fait défiler la page, deux doigts déplacent la carte (message discret) ; zoom par demi-niveaux.
- *Amélioré* — **Zonages plus rapides** : dessinés après la page et les points, fusion des communes environ six fois plus rapide, contours des communes gardés 30 jours dans le navigateur.
- *Amélioré* — **Zonage IRIS** : communes non découpées dessinées en entier ; possibilité de ne dessiner que les quartiers des points (trait et fond plus visibles) ; la carte s'ouvre cadrée sur tous les quartiers.
- *Amélioré* — **Message d'accueil** : vu une fois, il ne revient que si son texte change.
- *Corrigé* — **Graphiques avancés** : couleurs des barres à plusieurs séries et des séries regroupées, noms de séries, agrégations (moyenne, somme…) calculées comme dans Grist, étiquettes arrondies.
- *Corrigé* — **Regroupement lu dans une table d'établissements** : la commune prend la valeur la plus fréquente parmi ses lignes renseignées (les lignes vides n'effacent plus la commune).

### Administrateurs
- *Nouveau* — **Cartes, encadré « Zones sous les points »** :
  - **Regroupement 1 à 3** : table (une ou plusieurs lignes par commune), code INSEE (texte ou référence), colonne de regroupement, libellé ; utilisable comme zonage, second zonage, ou au choix de l'utilisateur ;
  - **Rattachement : quartiers IRIS** : tous les IRIS des communes, IRIS qui contiennent des points, ou colonne de code IRIS (commune non découpée : INSEE + `0000`).
- *Nouveau* — Encadré **Points** : **Zoom à la molette sans Ctrl** (`mapWheel`), **Export réservé aux administrateurs** (`mapExportAdmin`).
- *Nouveau* — Encadré **Filtre libre** : **Proposer un filtre libre** (`qfFree`), **Colonnes proposées** (`qfFreeCols`).
- *Nouveau* — Encadré **Texte (Markdown)** : **Modifiable depuis la page** (`mdEdit`) et **Aspect bloc-notes** (`mdNote`) ; voir le guide administrateur, « Bloc-notes ».
- *Amélioré* — Couleur des zones *selon une table Grist* : une référence est rendue par son texte ; IRIS non découpé relié par INSEE + `0000`.
- *Amélioré* — README : fond de carte des cartes exportées (Plan IGN) dans la sécurité, les services appelés et les licences.

### Développeurs
- *Nouveau* — `printMap` (carte au format 275 × 158 mm, `fitBounds` avec `zoomSnap = 0` pour une carte plus grande que la page, attente des tuiles) ; `exportMap` (calques relus avec `eachLayer`, WMTS `PLANIGNV2` à la place d'OSM, Leaflet par jsDelivr avec SRI).
- *Nouveau* — Zonages : `groupe`, `groupe2`, `groupe3` (`grp…`, `grp2…`, `grp3…`), `tableMap(…, group)` (vote majoritaire, code INSEE lu dans la ligne référencée), `dissolve` (annulation des côtés communs), `cachedJson` (Cache Storage, 30 jours), `drawZones` différé (`requestIdleCallback`, pause toutes les 30 ms) ; `irisCol` ; `userZone(id, k)` en `sessionStorage` (k = 2 : second zonage), choix retiré de la configuration ignoré.
- *Nouveau* — `mapGestures`, `MAP_ZOOM` ; filtre libre (`qfKey` `id:3`, `qfRowHtml`, ligne `.bh2`) ; `renderMarkdown` : `mdEdit` / `mdNote`, `textarea` sous `S.editing`, `UpdateRecord` ou `AddRecord` ; `.foldico` (`kindIcon`) ; `fixAggregate`, couleurs `groupby` de `renderAdvChart`.
- *Retiré* — Copie des tuiles dans un canevas et réduction CSS à l'impression (essais 0.9.4.12 à 0.9.4.14), qui privaient l'imprimante du fond de carte.

## [0.9.3] — Message d'accueil, mode sombre, icônes du menu, distancier routier — 2026-10-25 → 2026-10-27

Regroupe les livraisons 0.9.3.0 à 0.9.3.14.

### Utilisateurs
- *Nouveau* — **Message d'accueil** à l'ouverture du widget, quand l'administrateur en a rédigé un : fenêtre de 60 % de la largeur (90 % sur écran étroit), parties repliables, case **« Ne plus afficher ce message »** (le message revient si le texte change) ; **Aide → « Message d'accueil »** le réaffiche à la demande.
- *Nouveau* — **Mode sombre** : le widget suit le réglage clair ou sombre du système, y compris pendant l'utilisation ; le fond de carte reste clair, légèrement assombri ; l'impression reste claire.
- *Nouveau* — **Nombre de lignes** en bas de chaque tableau (« 12 sur 686 lignes » pendant une recherche).
- *Nouveau* — **Icônes** devant les noms des pages dans le menu.
- *Amélioré* — **Style neutre** : couleur principale rouge bordeaux, distincte du bleu de l'État.
- *Corrigé* — **Textes sur plusieurs lignes** : les sauts de ligne sont conservés dans les champs « retour à la ligne ».
- *Corrigé* — **Widgets Markdown** ajoutés depuis la galerie de Grist : affichés (ils étaient pris pour des graphiques).

### Administrateurs
- *Nouveau* — Section **Message d'accueil** : texte en Markdown commun à toutes les pages, parties repliables (`+++ Titre` … `+++`, `+++! Titre` : dépliée au départ), bouton **Aperçu**.
- *Nouveau* — **Affichage → Mode clair / sombre** : comme le système (par défaut), toujours clair ou toujours sombre.
- *Nouveau* — **Menu des pages** : champ « Icône (code SVG) » par lien, avec aperçu ; les fichiers SVG téléchargés tels quels sont acceptés (déclaration XML, styles, classes, blocs `<switch>`).
- *Nouveau* — Encadré **Tableau** : case **Nombre de lignes** (cochée par défaut).
- *Nouveau* — **Distancier routier** (`outils/distancier.html`, widget à accès complet) : distances par la route de chaque école vers ses N écoles les plus proches par la route (résultat exact) et vers son collège de secteur, ajoutées à `REF_DISTANCES`. Service Metric-OSRM de l'Insee (par défaut, sans clé, 25 destinations par appel, sans bateaux) ou IGN ; restriction aux écoles publiques ; collège en référence ou en code UAI ; bouton **Tester un appel** ; arrêt et reprise sans perte.
- *Amélioré* — **Widget personnalisé non reconnu** : le message affiche la description enregistrée par Grist.
- *Amélioré* — `index.html` contient la fenêtre du message d'accueil : à déposer avec `ux-widget.js`.

### Développeurs
- *Sécurité* — Message d'accueil mis en forme par marked puis nettoyé par DOMPurify (attribut `open` conservé) ; SVG des icônes nettoyé par `safeSvg` (formes simples, attributs de dessin, couleurs en `currentColor`).
- *Nouveau* — Thème par variables CSS redéfinies sous `prefers-color-scheme: dark` et pour `html.sombre` ; `nav.mode`, `nav.welcome`, `nav.items[].icon` ; graphiques Chart.js et Plotly aux couleurs du thème, repassés en clair à l'impression.
- *Nouveau* — Distancier : arrêt anticipé exact (distance routière ≥ distance à vol d'oiseau), réutilisation du sens inverse, service « table » d'OSRM par lots de 25 (`exclude=ferry`), débit réglable, écritures `BulkAddRecord` par lots de 25, échecs jamais enregistrés.
- *Corrigé* — `cellStyle` : `wrap` → `white-space: pre-line` ; `mdSpec` reconnaît le widget Markdown par `widgetId` ou par sa seule correspondance `Content`.

## [0.9.2] — Configuration réorganisée, journal par public, Markdown, secteurs de collège — 2026-10-22 → 2026-10-24

Regroupe les livraisons 0.9.2.0 à 0.9.2.9.

### Utilisateurs
- *Nouveau* — **Widgets Markdown** de Grist affichés dans la page (texte de la ligne sélectionnée, lecture seule).
- *Nouveau* — **Description des vues** : un ⓘ suit le titre d'un bloc dont la vue a une description dans Grist ; le texte s'affiche au survol.
- *Corrigé* — **Camemberts** : les étiquettes extérieures de plusieurs mots passent à la ligne et ne sont plus coupées ; la légende redondante n'est plus affichée.
- *Amélioré* — **Cartes à deux zonages** : le nom du second zonage s'affiche près de son trait pointillé, ou partout à l'intérieur de ses contours selon le réglage.
- *Amélioré* — Onglet *Nouveautés* : seuls les changements qui concernent les utilisateurs y figurent.

### Administrateurs
- *Amélioré* — **Configuration des vues** : réglages rangés dans des encadrés titrés, dans le même ordre pour toutes les vues (Affichage, puis Tableau, Fiches, Édition, Liste de sélection, Texte, Couleurs, Filtres, cartes), côte à côte quand la place le permet ; blocs repliés par défaut.
- *Nouveau* — **Taille du texte** des widgets Markdown (`mdSize`).
- *Nouveau* — **Secteurs de collège** : outil `outils/secteurs-colleges.html`, qui construit le fichier de zonage à partir de la carte scolaire (adresses) ; fichier `secteurs-colleges-22.geojson` des Côtes-d'Armor ; l'option « Fichier : … » accepte plusieurs fichiers séparés par des virgules.
- *Nouveau* — **« Étiquette au survol »** pour les cartes à deux zonages : zonage principal ou second zonage (`zoneHover`).
- *Amélioré* — **Journal des modifications** organisé en trois rubriques (Utilisateurs, Administrateurs, Développeurs), et regroupement des livraisons à chaque changement de palier.

### Développeurs
- *Sécurité* — Markdown des widgets nettoyé par DOMPurify, comme l'aide.
- *Amélioré* — UAI reconnu dans `identifiant_etablissement` ; plusieurs fichiers de zonage réunis, zones de même code fusionnées.
- *Amélioré* — Second zonage : trait transparent de 16 px pour le survol ; camemberts avancés : `automargin`, noms des parts via `text`.
- *Nouveau* — Description des vues lue dans `_grist_Views_section.description`.

## [0.9.1] — Couleurs des graphiques, cartes enrichies, configuration plus lisible — 2026-10-18 → 2026-10-22

Regroupe les livraisons 0.9.1.0 à 0.9.1.19.

### Utilisateurs
- *Corrigé* — **Messages de refus** (« Modification refusée par les règles d'accès »…) : ils restent visibles au moins 4 s, et s'effacent après 8 s ou d'un clic.
- *Retiré* — Bouton **Plein écran** : réservé aux administrateurs, le widget étant déjà la vue par défaut des utilisateurs.
- *Amélioré* — **En-têtes de colonnes** des tableaux plus discrets (graisse moyenne, gris foncé).
- *Corrigé* — **Listes de fiches** : les champs sont au même endroit dans toutes les fiches, chacun à la largeur de sa plus longue valeur, sans retour à la ligne inutile ; un champ vide garde sa place.
- *Nouveau* — Fiches compactes, quand l'administrateur l'a choisi : seules les valeurs sont affichées, le nom du champ apparaît au survol.
- *Corrigé* — **Couleurs des graphiques** stables d'un affichage à l'autre quand l'administrateur les a fixées.
- *Amélioré* — **Cartes** : étiquettes et fenêtres d'information à angles droits, encadrées de la couleur du point, doublée à l'intérieur de la couleur de son contour. Sur une carte liée à d'autres blocs, la fenêtre d'un point reste ouverte après le clic.

### Administrateurs
- *Nouveau* — **Couleurs du graphique** pour tous les graphiques (camemberts, histogrammes, courbes, graphiques avancés) : correspondance « catégorie = #code », colonne de codes, couleur de repli. Camembert et histogramme à une série : une couleur par catégorie ; plusieurs séries : une couleur par série.
- *Nouveau* — **Fiches : « Masquer les noms des champs »** (`hideLabels`).
- *Nouveau* — **Listes de sélection : « Ordre des groupes »** (A → Z ou Z → A, nombres et années classés par valeur).
- *Nouveau* — **Cartes, nouveaux zonages** : circonscriptions législatives et secteurs de collège, lus dans des fichiers régionaux déposés à côté du widget (`circonscriptions-bretagne.geojson`, `secteurs-colleges-bretagne.geojson`, préparation décrite dans le README).
  - **Rattachement** des points à leur zone par position ou par une colonne de code (ex. `2201`, UAI).
  - **Second zonage (contours)** : un autre découpage en pointillés par-dessus le premier, pour croiser deux fonds de carte.
  - **Couleur des zones → aucune (contours seuls)**.
- *Amélioré* — **Configuration des vues** : icône, type puis titre de chaque vue ; chaque vue retenue forme une carte distincte, repliable (▾ / ▸, **Tout replier**, **Tout déplier**).

### Développeurs
- *Nouveau* — Zonages en fichier génériques (`FILE_ZONES`, `loadZoneFile`) : code et nom de zone reconnus d'après le nom des propriétés ; fichiers lus sur le site du widget, CSP inchangée.
- *Nouveau* — Couleurs passées à Plotly (`marker.color(s)`) et à Chart.js ; graisse « Medium » de Marianne chargée depuis le paquet DSFR.

## [0.9.0] — Code séparé, sécurité stricte, ajout et suppression de lignes, impression fidèle — 2026-10-14 → 2026-10-18

Regroupe les livraisons 0.9.0 à 0.9.0.10. Évolution majeure de la structure du widget.

### Utilisateurs
- *Nouveau* — **+ Ajouter une ligne** et **− Supprimer la ligne** en bas des blocs qui le proposent. La ligne ajoutée est rattachée à l'élément sélectionné (une classe sous l'école choisie) et sa saisie s'ouvre ; la suppression demande confirmation. Les règles d'accès s'appliquent, avec un message en cas de refus.
- *Amélioré* — **Impression en A4 paysage**, avec la disposition de l'écran. Les tableaux longs se poursuivent sur les pages suivantes, en-tête répété, sans pages blanches.
- *Amélioré* — **Messages** dans une bulle discrète en haut au centre : ils ne décalent plus la page.
- *Nouveau* — Infobulles sur les liens du menu des pages, quand l'administrateur en a saisi.
- *Corrigé* — **Lenteurs** au changement de page et aux sélections pour les personnes soumises à des règles d'accès.
- *Amélioré* — Cartes : légende de la 2ᵉ colonne de couleur allégée.

### Administrateurs
- *Amélioré* — **Trois fichiers au lieu d'un**, à déposer ensemble dans le dépôt : `index.html`, `ux-widget.css`, `ux-widget.js`.
- *Nouveau* — Option de bloc **« Ajout et suppression de lignes »** (tableaux et listes de fiches, avec « Édition des champs »).
- *Nouveau* — **Navigation** : champ « Infobulle » pour chaque lien du menu.
- *Amélioré* — Chaque filtre rapide a son encadré (champ, valeur à l'ouverture, valeurs exclues) ; l'option **(SO)** du 1er filtre peut être choisie à l'ouverture ou exclue.

### Développeurs
- *Sécurité* — **Politique de sécurité du contenu (CSP)** : aucun script en ligne ; scripts limités au site du widget, à Grist et à jsDelivr ; connexions limitées au site du widget, à jsDelivr, à geo.api.gouv.fr et à data.geopf.fr ; pas d'envoi de formulaire ni d'objets intégrés. L'attribut `onerror` de l'icône AIA est remplacé par un traitement dans le script.
- *Amélioré* — Style et script chargés avec le numéro de version (`?v=…`), contre le cache des navigateurs.
- *Nouveau* — Diagnostic dans la console (F12) : lectures de tables de plus de 200 ms et récapitulatif du premier chargement.
- *Corrigé* — Une table interdite en lecture était redemandée au serveur à chaque affichage ; le refus est mémorisé jusqu'au prochain « Actualiser ».
- *Amélioré* — Impression en flux normal au lieu de la grille CSS, que les navigateurs coupent mal d'une page à l'autre.

## [0.8.11] — Cadrage des cartes, filtres rapides affinés — 2026-10-14

Regroupe les livraisons 0.8.11.0 à 0.8.11.6.

### Utilisateurs
- *Nouveau* — **Cartes cadrées sur l'ensemble des données** à l'ouverture, recadrées quand le bloc change de taille ; bouton **⤢** pour y revenir.
- *Nouveau* — Cartes : points sans valeur pour la couleur principale colorés selon une 2ᵉ colonne, avec sa légende.
- *Amélioré* — **Filtres rapides** : même présentation pour les deux filtres d'un bloc (au-delà de 4 valeurs : valeur active et liste au clic) ; option **(SO)** dans le 1er filtre pour les lignes sans valeur ; filtres affichés même quand le bloc n'a aucune donnée.

### Administrateurs
- *Nouveau* — **Valeurs exclues** pour chaque filtre rapide.
- *Nouveau* — Cartes, **« … sinon selon »** : 2ᵉ colonne de couleur des points.
- *Amélioré* — Réglages d'une carte en quatre encadrés : Points, Contour des points, Quartiers prioritaires (QPV), Zones sous les points.

## [0.8.10] — Plein écran, droit de configurer fermé par défaut, page d'accueil, second filtre — 2026-10-12 → 2026-10-14

Regroupe les livraisons 0.8.10 à 0.8.10.6.

### Utilisateurs
- *Nouveau* — **Plein écran** : la page Grist du widget dans un nouvel onglet, sans les menus de Grist.
- *Amélioré* — **Grand écran** : toutes les actions en icônes dans la barre, libellé en infobulle (menu ☰ sur écran étroit). Actualiser (⟳) et Configurer (⚙) sont des boutons directs. Version du widget en infobulle de l'aide.
- *Nouveau* — **Second filtre rapide** sur certains blocs, cumulé au premier.
- *Corrigé* — Le widget ne demande plus quelle configuration afficher : il ouvre la page d'accueil.
- *Corrigé* — **Références vers des lignes non lisibles** : le texte calculé par Grist s'affiche, comme dans les vues natives, au lieu d'un numéro.
- *Amélioré* — L'onglet « Guide » de l'aide ne traite plus que de l'utilisation.

### Administrateurs
- *Sécurité* — **Droit de configurer fermé par défaut** : seul qui lit au moins une ligne de `W_Admin` peut configurer (sauf document encore sans configuration).
- *Nouveau* — **Page d'accueil** de la navigation ; la question « quelle configuration ? » n'est plus posée qu'aux administrateurs et leur réponse devient la page d'accueil.
- *Nouveau* — Réglage du **2ᵉ filtre rapide** par bloc.
- *Nouveau* — Onglet **Administration** de l'aide (`GUIDE-ADMINISTRATEUR.md`), réservé aux administrateurs.
- *Retiré* — Fenêtre de choix de l'apparence à la première ouverture : l'apparence se règle dans la configuration (section Affichage).
- *Amélioré* — « Ouvrir les pages en mode page unique » n'est plus proposé avec « Changer de page dans le widget ».

### Développeurs
- *Sécurité* — Un éditeur pouvait configurer quand le témoin `_Securite` manquait ou lui était illisible : une table interdite était prise pour une table absente.
- *Amélioré* — README : tableau des données envoyées aux services externes par les cartes.

## [0.8.9] — Apparence au choix, menu des pages sur smartphone, licence MIT, sans export CSV — 2026-10-11

### Utilisateurs
- *Nouveau* — **Smartphone** : le menu des pages est regroupé derrière un bouton, à gauche, qui porte le nom de la page affichée ; il est distinct du menu ☰ des actions.
- *Amélioré* — **Impression** : les boutons de filtre rapide ne sont plus imprimés ; un filtre actif est rappelé en texte (« Réseau : Privé »).
- *Corrigé* — **Listes de sélection synchronisées** : un choix s'applique aussi aux pages déjà visitées ; il ne s'impose plus depuis un autre document ou une autre table ; une sélection absente de la liste est ignorée.
- *Corrigé* — **Menu des pages** : le clic du milieu et le mode page unique fonctionnent sur les liens « — ce widget — ».
- *Retiré* — **Export CSV** des blocs : l'export se fait depuis les vues natives de Grist.

### Administrateurs
- *Nouveau* — **Choix de l'apparence** : **style État (DSFR)**, réservé aux services de l'État, ou **style neutre** pour toute autre structure. Commun au document (section Affichage).
- *Nouveau* — **Licence MIT** (fichier `LICENSE`) : elle couvre le code et la documentation, mais ni la police Marianne ni l'identité visuelle de l'État, ni l'icône AIA, ni les données QPV.

### Développeurs
- *Amélioré* — Police Marianne (normale) chargée depuis le paquet `@gouvfr/dsfr` 1.14.4, en version figée.
- *Amélioré* — README : sections « Apparence et DSFR » et « Licence ».

## [0.8.8] — Nouvelles pages, liens vers des formulaires, filtres rapides synchronisés — 2026-10-11

### Utilisateurs
- *Nouveau* — **Boutons vers des formulaires Grist** dans l'en-tête, avec commentaire au survol. Le formulaire s'ouvre dans une fenêtre au-dessus de la page, qui se ferme seule après l'envoi (bouton ↗ ou Ctrl+clic : nouvel onglet).
- *Nouveau* — **Filtres rapides synchronisés** : un clic milieu (ou Maj+clic) sur une valeur l'applique à tous les blocs filtrés sur le même champ ; le rapprochement se fait aussi par le début du texte (« Privé » garde « Privé sous contrat »).
- *Amélioré* — Un filtre rapide dont le champ n'a qu'une seule valeur n'est plus affiché.
- *Amélioré* — **Références et choix multiples dans les tableaux** : les valeurs se suivent sur la même ligne tant qu'il y a la place.

### Administrateurs
- *Nouveau* — **Page réglée** (section Général) : régler n'importe quelle page enregistrée sans changer celle qui est affichée ; boutons **＋ Nouvelle page** et **Dupliquer** ; encadré qui le signale, avec les options « afficher après l'enregistrement » et « ajouter au menu ».
- *Nouveau* — **Liens vers des formulaires Grist** par page (libellé, commentaire, adresse https, case « nouvel onglet »).
- *Amélioré* — « Nom de la configuration » devient **Nom de la page** ; enregistrer sous le nom d'une autre page, ou changer de page avec des modifications en cours, demande confirmation.
- *Retiré* — Bouton « Charger » et liste « Reprendre une configuration enregistrée », remplacés par « Page réglée ».

## [0.8.7] — Blocs figés empilés — 2026-10-11

### Utilisateurs
- *Corrigé* — **Blocs figés** : ils ne se recouvrent plus dans une même colonne ; un bloc figé déplié reste figé, son contenu défilant à l'intérieur ; un bloc figé sans place pour son en-tête n'est plus figé.
- *Corrigé* — **Contenu qui défile sous les blocs figés** : il n'apparaît plus entre eux ni sous le plus court de deux blocs voisins.
- *Corrigé* — **En-têtes de colonnes toujours visibles** quand on fait défiler un tableau dans son cadre (bloc figé, sur plusieurs rangées ou en plein écran).

## [0.8.6] — Diagnostic de la configuration — 2026-10-11

### Administrateurs
- *Nouveau* — Chaque vue retenue indique sa **table** Grist ; en bas du panneau, l'heure de lecture de la structure du document et le nombre de colonnes lues.

## [0.8.5] — Colonnes renommées — 2026-10-11

### Administrateurs
- *Corrigé* — Le panneau de configuration relit la structure du document à chaque ouverture : colonnes et vues renommées apparaissent sous leur nouveau nom.
- *Corrigé* — **Les colonnes choisies dans la configuration suivent leur renommage** (étiquette, couleur et contour de carte, code INSEE, listes de sélection, colonne additionnée, table de couleur des zones, filtre rapide). Les colonnes renommées avant cette version doivent être choisies à nouveau une fois.

### Développeurs
- *Amélioré* — Le widget mémorise le numéro interne de chaque colonne choisie, qui ne change pas au renommage.

## [0.8.4] — Mention AIA dans l'aide seulement — 2026-10-11

### Utilisateurs
- *Retiré* — La mention AIA n'apparaît plus en pied de page ; elle reste dans l'aide et en tête des documents.

## [0.8.3] — Mention AIA — 2026-10-11

### Utilisateurs
- *Nouveau* — **Icône AIA** (« assisté par l'intelligence artificielle », Martine Peters, CC BY-NC-SA 4.0) en pied de page et dans l'aide.

### Administrateurs
- *Nouveau* — Fichier `aia.png` à déposer à côté du widget ; s'il manque, seule la mention texte s'affiche.

## [0.8.2] — Menu de la barre d'outils — 2026-10-11

### Utilisateurs
- *Amélioré* — **Actions regroupées dans un menu ☰**, avec icônes et libellés ; il se ferme au choix, par un clic ailleurs ou par Échap.
- *Amélioré* — L'aide s'ouvre sur le guide ; la pastille « nouvelle version » reste visible tant que les nouveautés n'ont pas été lues.

## [0.8.1] — Aide intégrée — 2026-10-11

### Utilisateurs
- *Nouveau* — **Aide intégrée** : fenêtre à onglets **Guide** et **Nouveautés**, avec liens internes. Une pastille signale une nouvelle version tant que les nouveautés n'ont pas été lues.

### Administrateurs
- *Nouveau* — Onglet **À propos** (README), réservé aux administrateurs. L'aide est lue dans les fichiers Markdown du dépôt : déposer une nouvelle version sur GitHub la met à jour.

### Développeurs
- *Sécurité* — Markdown mis en forme par marked 12.0.2 (version figée, empreinte SRI), puis nettoyé par DOMPurify.

## [0.8.0] — Nouveau nom et documentation — 2026-10-11

### Utilisateurs
- *Amélioré* — **Nouveau nom : « UX widget grist »** (anciennement « page composée »).

### Administrateurs
- *Amélioré* — Nouveau dépôt `ux-widget-grist`. **Migration** : mettre à jour l'URL du widget dans Grist (`https://<compte>.github.io/ux-widget-grist/`). Les configurations de `W_Composition` sont conservées ; les sélections synchronisées en cours repartent de zéro, une fois.
- *Nouveau* — Numéro de version en bas du panneau de configuration.
- *Nouveau* — Guide d'utilisation (`GUIDE-UTILISATEUR.md`), README mis à jour, et ce journal des modifications.

### Développeurs
- *Amélioré* — Widget servi à la racine du dépôt (`index.html`) ; préfixe de console `[UX widget]` ; clé de synchronisation `uxwg_sync_…`.

## [0.7.0] — Filtre rapide et listes adaptatives — 2026-10-10

### Utilisateurs
- *Nouveau* — **Filtre rapide par bloc** : boutons « Tous | valeur 1 | valeur 2… » dans l'en-tête, qui ignorent majuscules et accents. Selon la place : boutons, bouton unique avec liste, ou icône d'entonnoir.
- *Nouveau* — **Smartphone** : listes de sélection sur une seule ligne, libellé en infobulle.
- *Amélioré* — Une liste de sélection à une seule entrée (selon les droits) est masquée ; sa sélection s'applique et figure dans le résumé imprimé.
- *Corrigé* — Un bloc sans donnée ne reste affiché que si c'est son filtre rapide qui l'a vidé.

### Administrateurs
- *Nouveau* — Réglage du filtre rapide par bloc : champ (champs de la vue, puis autres colonnes), valeur à l'ouverture.
- *Nouveau* — **Menu de navigation** : lien « — ce widget — » pour n'afficher qu'une configuration, quand toutes sont réunies dans une seule page Grist.
- *Corrigé* — La valeur à l'ouverture du filtre n'était pas appliquée après l'enregistrement ; le menu signalait à tort « page introuvable » pour des liens qui ne servent qu'à changer de configuration.
- *Retiré* — Filtre rapide commun à toutes les pages, remplacé par le réglage par bloc.

## [0.6.2] — Code commenté et README — 2026-10-10

### Développeurs
- *Amélioré* — Code commenté (en-tête, sommaire du script, une ligne par fonction) et réindenté avec Prettier, sans changement de comportement.
- *Nouveau* — Premier `README.md`.

## [0.6.1] — IRIS et données Grist par zone — 2026-10-10

### Utilisateurs
- *Nouveau* — Page sans donnée : message « Aucune donnée, pas d'élément sélectionné » au lieu d'une page blanche.
- *Corrigé* — Bloc en plein écran réduit à sa barre de titre en mode « sans trous » ; ascenseurs au survol des graphiques avancés ; rangée des listes de sélection rétrécie sous le menu des pages.

### Administrateurs
- *Nouveau* — **Zonage IRIS** (Géoplateforme IGN).
- *Nouveau* — **Couleur des zones selon une table Grist** reliée par code (INSEE, SIREN, IRIS) : dégradé pour un nombre, une couleur par valeur pour un texte, « sans donnée » en gris.
- *Nouveau* — **Commune déduite de la position des points**, ou d'un code INSEE porté par une référence imbriquée.
- *Amélioré* — Listes de colonnes de la configuration classées par ordre alphabétique.

### Développeurs
- *Nouveau* — Détail du rendu de chaque bloc dans la console quand la page est vide.

## [0.6.0] — Zonages et quartiers prioritaires — 2026-10-09

### Utilisateurs
- *Nouveau* — Cartes : zones (communes, EPCI) sous les points, avec légende ; périmètres des quartiers prioritaires et infobulle de situation QPV des points.

### Administrateurs
- *Nouveau* — **Zonages** : communes, EPCI (communes fusionnées), coloration selon le nombre de points ou la somme d'une colonne.
- *Nouveau* — **Quartiers prioritaires (QPV 2024)** : fichier `qpv-bretagne.geojson` (22, 29, 35, 56), repérage des points dans un QPV ou à moins de X m, contour des points selon la situation QPV.

## [0.5.0] — Hébergement, sécurité et configuration repensée — 2026-10-09

### Utilisateurs
- *Nouveau* — Cartes : contour coloré des points selon une colonne.
- *Amélioré* — Menu de navigation : les pages dont l'utilisateur ne peut lire aucune table sont masquées.
- *Corrigé* — Étiquettes de carte différentes de la carte native.

### Administrateurs
- *Nouveau* — **Hébergement sur GitHub Pages** : le widget est appelé par URL dans Grist.
- *Nouveau* — **Contour des points** : jusqu'à 3 couleurs selon une colonne (`=`, `≠`, `<`, `≤`, `>`, `≥`, `contient`).
- *Amélioré* — **Panneau de configuration refondu** : moitié de l'écran, aperçu de la disposition en haut, sections encadrées, explication au survol, position de défilement conservée.
- *Nouveau* — Menu de navigation : condition « visible si accès à une table ».

### Développeurs
- *Sécurité* — HTML des étiquettes de carte nettoyé par DOMPurify ; infobulles échappées ; bibliothèques en versions figées avec empreinte SRI (jsDelivr) ; liens du menu limités à `https://` ; export CSV protégé contre les formules.
- *Corrigé* — Mapping des colonnes de la carte enregistré par numéro de colonne, non reconnu.

## [0.4.1] — Barre d'outils et smartphone

### Utilisateurs
- *Nouveau* — Barre d'outils avec icônes et libellés (libellés en infobulle sur petit écran) ; affichage adapté aux smartphones ; blocs repliés mieux signalés.
- *Amélioré* — Palette de couleurs de carte plus contrastée ; valeurs invalides en rouge, vides en gris.
- *Corrigé* — Colonne Année trop large ; graphique qui s'allongeait sans fin ; bloc replié qui disparaissait en mode empilé ; blocs qui se chevauchaient sur smartphone.

### Administrateurs
- *Nouveau* — État des blocs à l'ouverture (auto, replié, déplié).

## [0.4.0] — Mode Disposition et export

### Utilisateurs
- *Nouveau* — Impression / PDF de la page, et export CSV par bloc.
- *Nouveau* — Tri et filtre par colonne depuis les en-têtes ; recherche par bloc ; listes de fiches.
- *Corrigé* — Boutons de filtre qui élargissaient les colonnes.

### Administrateurs
- *Nouveau* — **Mode Disposition** : déplacer et redimensionner les blocs à la souris.
- *Nouveau* — Fiche en mode liste et largeur des fiches ; largeur des colonnes (ajustées, figées, de la vue Grist, automatiques) ; mode « Empiler les blocs sans trous ».
- *Corrigé* — Blocs qui se chevauchaient ou ne se déplaçaient pas en mode Disposition.
- *Retiré* — Export Excel.

## [0.3.0] — Édition selon les droits

### Utilisateurs
- *Nouveau* — **Modification des valeurs** dans les tableaux et les fiches, selon les droits Grist (texte, nombres, dates, choix, références), avec sélecteurs intégrés et conditions de liste déroulante ; lecteurs en lecture seule.
- *Amélioré* — Ligne sélectionnée soulignée, cellules modifiables teintées au survol.
- *Corrigé* — Colonnes qui bougeaient au survol ; double-clic impossible pendant le rafraîchissement.

### Administrateurs
- *Nouveau* — Option de bloc « Édition des champs ».

## [0.2.1] — Navigation et performance

### Utilisateurs
- *Nouveau* — **Menu de navigation entre pages**, changement de page instantané dans le widget, ouverture en mode page unique.
- *Corrigé* — Page bloquée par un cycle de liaisons entre vues.

### Développeurs
- *Amélioré* — Préchargement des tables en parallèle et des autres pages du menu, cache, rendu progressif des grands tableaux, tri accéléré (Intl.Collator), rendu interrompu par un rendu plus récent.

## [0.2.0] — Configuration stockée, administration et cartes

### Utilisateurs
- *Nouveau* — **Cartes** (widget carte Grist) avec couleurs selon une colonne et contours des communes ; plein écran par bloc ; en-tête collant ; tableaux sans limite de lignes.
- *Corrigé* — Carte grise au premier affichage.

### Administrateurs
- *Nouveau* — **Configuration stockée dans le document** (table `W_Composition`), qui survit aux mises à jour du code.
- *Nouveau* — **Configuration réservée aux administrateurs** : table `W_Admin` et témoin `_Securite`.
- *Corrigé* — Configuration qui revenait à la première après une mise à jour du code.

### Développeurs
- *Nouveau* — Cartes rendues avec Leaflet ; coordonnées Lambert 93 et virgules décimales acceptées.

## [0.1.2] — Listes de sélection et mise en forme Grist

### Utilisateurs
- *Nouveau* — **Listes de sélection dans l'en-tête**, qui pilotent les blocs, navigables au clavier.
- *Nouveau* — **Mise en forme reprise de Grist** : gras, couleurs, règles conditionnelles, pastilles des choix, disposition des fiches ; descriptions de colonnes en infobulle.
- *Corrigé* — Tri des listes par commune puis par école.

### Administrateurs
- *Nouveau* — Listes de sélection : regroupement, ordre, synchronisation entre pages par identifiant commun.

## [0.1.1] — Graphiques avancés et mode ultracompact

### Utilisateurs
- *Nouveau* — **Graphiques avancés** (widget Plotly de Grist).
- *Corrigé* — Pages affichées « (sans nom) » ; graphiques vides ou limités à l'axe X.

### Administrateurs
- *Nouveau* — **Mode ultracompact** ; position des blocs : colonne de départ, hauteur en rangées.

## [0.1.0] — Prototype

### Utilisateurs
- *Nouveau* — Première version : plusieurs vues natives Grist (tableaux, fiches, graphiques) réaffichées sur une seule page, avec leurs liaisons (filtre, curseur, tables de synthèse).

### Administrateurs
- *Nouveau* — Grille de 6 colonnes et panneau de configuration.

### Développeurs
- *Nouveau* — Configuration des vues lue dans les tables de métadonnées `_grist_*`.
