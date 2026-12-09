# Zonages construits à partir des IRIS et des écoles

`zonages.py` fabrique trois fichiers de zonage pour la carte du widget :

| Fichier | Zonage | Code des zones |
|---|---|---|
| `circonscriptions-1d-bretagne.geojson` | Circonscriptions du 1er degré | `code` : UAI de la circonscription ; `nom`, `dep` |
| `secteurs-colleges-grisco.geojson` | Secteurs de collège (écoles publiques) | `uai` : UAI du collège ; `nom` |
| `departements-bretagne.geojson` | Départements | `code` : numéro ; `nom` |

## Règles

1. Unité de base : l'IRIS (IGN, IRIS-GE). Une commune non découpée en IRIS est un IRIS unique (code INSEE + `0000`).
2. Chaque école vote pour sa zone dans son IRIS (`CODE_IRIS`, sinon sa position). Circonscriptions : toutes les écoles ; secteurs de collège : les écoles publiques, une école rattachée à plusieurs collèges partageant son vote entre eux.
3. Commune dont toutes les écoles votent pour la même zone : la commune entière.
4. Commune partagée : chaque IRIS va à la zone majoritaire de ses écoles ; un IRIS sans école rejoint d'abord un IRIS voisin de la même commune (plus longue frontière commune), puis tout voisin. Commune partagée non découpée en IRIS : zone majoritaire.
5. Commune ou IRIS sans école (enclaves comprises) : zone voisine avec laquelle la frontière commune est la plus longue, de proche en proche ; île sans voisin : zone de l'IRIS le plus proche.
6. Fusion des IRIS par zone (côtés communs annulés), puis simplification par arcs (Douglas-Peucker, 0,0005° ≈ 50 m) : les frontières communes à deux zones sont simplifiées à l'identique, sans trou ni chevauchement. Îlots de moins de 0,7 ha retirés.

## Mise à jour (à chaque changement de la carte des circonscriptions ou des secteurs)

Python 3, sans paquet supplémentaire.

1. Exporter REF_ETAB de GriSco en CSV (séparateur `;`, Windows-1252), avec au moins : `UAI`, `Nom`, `Réseau`, `Type_etablissement`, `CODE_COM` (code INSEE), `CODE_CIRCO` (UAI), `CODE_COLLEGE` (UAI, séparés par des virgules), `CODE_IRIS`, `position` (« lat, lon »), `Etiquette UAI` (nom des circonscriptions).
2. Télécharger les IRIS de chaque département dans un dossier `geo` (fichiers `iris22.json`, `iris29.json`…) :
   `https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=STATISTICALUNITS.IRISGE:iris_ge&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&COUNT=5000&CQL_FILTER=code_insee%20LIKE%20%2729%25%27`
3. `python zonages.py export.csv geo sortie` (environ 2 minutes). `sortie/rapport.json` liste les communes partagées et les cas particuliers.
4. Déposer les trois fichiers à côté de `index.html`.
