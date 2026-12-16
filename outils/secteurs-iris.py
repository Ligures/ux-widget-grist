#!/usr/bin/env python3
"""secteurs-iris.py — Découpe par IRIS les communes « partagées » du fichier des secteurs de collège.

Usage :
  python3 secteurs-iris.py secteurs-colleges-bretagne.geojson iris.geojson REF_ETAB.xlsx sortie.geojson

Entrées
  - secteurs : fichier produit par outils/secteurs-colleges.html (propriétés uai, nom, communes, partage) ;
  - iris : contours IRIS GE des communes partagées, en GeoJSON WGS84 (champs code_insee, code_iris, nom_iris) ;
  - REF_ETAB : export de GriSco (xlsx ou csv) avec UAI, Type_etablissement, Réseau, Ouvert/fermé, CODE_IRIS, CODE_COLLEGE.

Méthode
  1. Chaque IRIS d'une commune partagée reçoit le collège le plus fréquent parmi ses écoles publiques ouvertes
     (écoles qui n'ont qu'un seul collège de secteur, pris parmi les collèges de la commune). Une école rattachée à
     plusieurs collèges place son IRIS dans le secteur de chacun : ces secteurs se chevauchent sur ce quartier.
  2. Un IRIS sans école reçoit le collège de l'IRIS voisin, dans la même commune, qui partage avec lui la plus longue limite.
  3. Les IRIS sont découpés dans le contour de la commune du fichier d'origine (les limites extérieures ne bougent pas) ;
     les petits interstices entre IRIS et commune vont au morceau voisin.
  4. Chaque IRIS rejoint le secteur de son ou ses collèges ; la zone « partagée » disparaît.
  Une commune non découpée en IRIS, ou dont aucun IRIS n'a d'école rattachée, va entière dans le secteur de chacun
  de ses collèges : ces secteurs se chevauchent sur la commune. Le fichier ne contient plus de zone « partagée ».
Dépendances : shapely >= 2.1, pandas, openpyxl (pour un xlsx).
"""
import json, sys, collections
import pandas as pd
import shapely
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

SIMPLIFY = 0.00008  # ~8 m : allège les limites intérieures des IRIS sans créer de trou


def clean(g):
    """Géométrie valide, coordonnées arrondies au micro-degré (~10 cm), polygones seulement."""
    g = shapely.set_precision(shapely.make_valid(g), 1e-6)
    polys = [x for x in getattr(g, "geoms", [g]) if x.geom_type in ("Polygon", "MultiPolygon")]
    return mapping(unary_union(polys))


def read_etab(path):
    df = pd.read_csv(path, dtype=str, sep=None, engine="python") if path.lower().endswith(".csv") else pd.read_excel(path, dtype=str)
    df = df.fillna("")
    ecole = df["Type_etablissement"].str.lower().str.contains("ecole|école")
    public = df["Réseau"].str.strip().eq("Public")
    ouvert = df["Ouvert/fermé"].str.strip().str.lower().isin(["false", "0", ""])
    df = df[ecole & public & ouvert]
    out = []
    for _, r in df.iterrows():
        cols = [c.strip().upper() for c in r["CODE_COLLEGE"].replace(";", ",").split(",") if c.strip()]
        out.append((r["UAI"].strip().upper(), r["CODE_IRIS"].strip(), cols))
    return out


def main(sect_path, iris_path, etab_path, out_path):
    sect = json.load(open(sect_path, encoding="utf-8"))
    iris = json.load(open(iris_path, encoding="utf-8"))
    etab = read_etab(etab_path)

    normal = {}  # uai -> feature
    shared = []
    for f in sect["features"]:
        if f["properties"].get("partage"):
            shared.append(f)
        else:
            normal[f["properties"]["uai"]] = f

    iris_by_com = collections.defaultdict(list)
    for f in iris["features"]:
        p = f["properties"]
        iris_by_com[p["code_insee"]].append((p["code_iris"], p.get("nom_iris", ""), shape(f["geometry"]).buffer(0)))

    etab_by_iris = collections.defaultdict(list)
    for uai, ci, cols in etab:
        if ci:
            etab_by_iris[ci].append((uai, cols))

    add = collections.defaultdict(list)  # uai collège -> morceaux
    add_com = collections.defaultdict(set)
    whole_com = collections.defaultdict(set)  # uai collège -> communes entières reçues d'une commune partagée
    keep_shared, report = [], []

    def whole(f, cgeom, allowed, why):
        """Commune partagée non découpable : la commune entière va dans le secteur de chacun de ses collèges."""
        com = f["properties"]["communes"]
        for u in allowed:
            add[u].append(cgeom)
            whole_com[u].add(com)
        report.append((com, f["properties"]["nom"].split(" — ")[0], why, "", "", ", ".join(allowed)))

    for f in shared:
        com = f["properties"]["communes"]
        allowed = [u.strip().upper() for u in f["properties"]["uai"].split(";")]
        cgeom = shape(f["geometry"]).buffer(0)
        irs = iris_by_com.get(com, [])
        if len(irs) <= 1:
            whole(f, cgeom, allowed, "commune entière dans chaque secteur (commune non découpée en IRIS)")
            continue
        # 1. collèges de chaque IRIS : le collège majoritaire des écoles à collège unique, plus tous les collèges
        #    des écoles rattachées à plusieurs collèges (le quartier figure alors dans le secteur de chacun)
        assign, how, main = {}, {}, {}
        for code, nom, g in irs:
            ets = etab_by_iris.get(code, [])
            votes = collections.Counter(cols[0] for _, cols in ets if len(cols) == 1 and cols[0] in allowed)
            multi = sorted({c for _, cols in ets if len(cols) > 1 for c in cols if c in allowed})
            cs, txt = [], []
            if votes:
                best = votes.most_common()
                cs.append(best[0][0])
                main[code] = [best[0][0]]
                txt.append("écoles (" + ", ".join(f"{u} : {n}" for u, n in best) + ")")
            if multi:
                cs += [c for c in multi if c not in cs]
                main.setdefault(code, multi)
                txt.append("école(s) à plusieurs collèges (" + ", ".join(multi) + ")")
            if cs:
                assign[code], how[code] = cs, " + ".join(txt)
        if not assign:
            whole(f, cgeom, allowed, "commune entière dans chaque secteur (aucune école rattachée)")
            continue
        # 2. voisinage (limite commune la plus longue), répété jusqu'à stabilité : l'IRIS sans école reçoit
        #    un seul collège : celui du voisin à collège unique qui a la plus longue limite commune
        geoms = {code: g for code, _, g in irs}
        changed = True
        while changed:
            changed = False
            for code, nom, g in irs:
                if code in assign:
                    continue
                # voisins à collège unique d'abord : un quartier sans école n'hérite jamais de plusieurs collèges
                best, blen = None, (0, 0)
                for o in assign:
                    l = (len(main[o]) == 1, g.boundary.intersection(geoms[o].boundary).length)
                    if l[1] > 0 and l > blen:
                        best, blen = o, l
                if best:
                    one = [main[best][0]] if len(main[best]) == 1 else [collections.Counter(c for cs in main.values() if len(cs) == 1 for c in cs).most_common(1)[0][0] if any(len(cs) == 1 for cs in main.values()) else main[best][0]]
                    assign[code], main[code], how[code], changed = one, one, "voisinage", True
        # IRIS restés isolés (îlot sans voisin attribué) : collège le plus représenté de la commune
        top = collections.Counter(c for cs in main.values() for c in cs).most_common(1)[0][0]
        for code, nom, g in irs:
            if code not in assign:
                assign[code], main[code], how[code] = [top], [top], "par défaut (isolé)"
        # 3. IRIS découpés dans le contour de la commune ; les interstices vont à l'IRIS voisin
        parts = {code: g.intersection(cgeom) for code, _, g in irs}
        rest = cgeom.difference(unary_union(list(parts.values())))
        for bit in getattr(rest, "geoms", [rest]):
            if bit.is_empty or bit.geom_type not in ("Polygon", "MultiPolygon"):
                continue
            k = max(parts, key=lambda c: parts[c].boundary.intersection(bit.boundary).length or -parts[c].distance(bit))
            parts[k] = parts[k].union(bit)
        # allègement des limites intérieures, sans toucher au contour de la commune
        codes = list(parts)
        simp = dict(zip(codes, shapely.coverage_simplify([parts[c] for c in codes], SIMPLIFY, simplify_boundary=False)))
        for code in codes:
            for u in assign[code]:
                add[u].append(simp[code])
                add_com[u].add(com)
        for code, nom, g in irs:
            report.append((com, f["properties"]["nom"].split(" — ")[0], "découpée", code, nom, f"{', '.join(assign[code])} — {how[code]}"))

    # 4. réunion avec les secteurs existants
    feats = []
    for uai, f in normal.items():
        if uai in add:
            g = unary_union([shape(f["geometry"]).buffer(0)] + add[uai])
            p = dict(f["properties"])
            p["communes"] = ";".join(sorted(set(filter(None, p["communes"].split(";"))) | whole_com[uai]))
            if add_com[uai]:
                p["communes_partielles"] = ";".join(sorted(add_com[uai]))
            feats.append({"type": "Feature", "properties": p, "geometry": clean(g)})
        else:
            feats.append(f)
    for uai in add:
        if uai not in normal:  # collège qui n'avait que des parts de communes partagées
            g = unary_union(add[uai])
            p = {"uai": uai, "nom": uai, "communes": ";".join(sorted(whole_com[uai])), "partage": False}
            if add_com[uai]:
                p["communes_partielles"] = ";".join(sorted(add_com[uai]))
            feats.append({"type": "Feature", "properties": p, "geometry": clean(g)})
    feats += keep_shared

    out = {"type": "FeatureCollection", "features": feats}
    json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

    pd.DataFrame(report, columns=["code_commune", "commune", "résultat", "code_iris", "nom_iris", "collège — méthode"]).to_csv(
        out_path.rsplit(".", 1)[0] + "-rapport.csv", index=False, sep=";", encoding="utf-8-sig")
    n_whole = len({c for cs in whole_com.values() for c in cs})
    print(f"{len(feats)} zones écrites, {len(shared) - n_whole} communes découpées par IRIS, {n_whole} communes entières dans plusieurs secteurs")


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(*sys.argv[1:])
