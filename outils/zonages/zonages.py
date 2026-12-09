"""Construit les zonages GriSco (circonscriptions 1er degré, secteurs de collège, départements) à partir des IRIS (IGN IRIS-GE)
et de l'export REF_ETAB. Usage : python -I zonages.py <export.csv> <dossier geo> <dossier sortie>"""
import csv, io, json, re, sys, os, collections, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo_util import polys, dissolve, adjacency, point_in_geom, simplify_zones, ring_area, point_in_ring
src, geo, out = sys.argv[1:4]
TOL = float(os.environ.get("TOL", "0.0005"))
MIN_AREA = 1e-6  # anneaux extérieurs plus petits (≈ 0,7 ha) retirés : îlots
rows = list(csv.DictReader(io.StringIO(open(src, encoding="cp1252", newline="").read()), delimiter=";"))
# ---------- IRIS : unités de base ----------
units, unit_com, com_units = {}, {}, collections.defaultdict(list)
for d in ("22", "29", "35", "56"):
    for f in json.load(open(os.path.join(geo, f"iris{d}.json")))["features"]:
        p = f["properties"]; k = p["code_iris"]
        units[k] = f["geometry"]; unit_com[k] = p["code_insee"]; com_units[p["code_insee"]].append(k)
bbox = {k: (min(x for r in (pg[0] for pg in polys(g)) for x, _ in r), min(y for r in (pg[0] for pg in polys(g)) for _, y in r),
            max(x for r in (pg[0] for pg in polys(g)) for x, _ in r), max(y for r in (pg[0] for pg in polys(g)) for _, y in r)) for k, g in units.items()}
adj = adjacency(units)
log = []
def locate(e):
    if e["iris"] in units: return e["iris"]
    x, y = e["lon"], e["lat"]
    cand = com_units.get(e["com"], []) or list(units)
    for k in cand + list(units):
        b = bbox[k]
        if b[0] <= x <= b[2] and b[1] <= y <= b[3] and point_in_geom(units[k], x, y): return k
    return None
# ---------- écoles ----------
ecoles = []
for r in rows:
    if r["Type_etablissement"].strip() != "Ecole": continue
    pos = r["position"].split(",")
    e = dict(uai=r["UAI"], nom=r["Nom"], pub=r["Réseau"].strip() == "Public", com=r["CODE_COM"].strip().zfill(5),
             iris=r["CODE_IRIS"].strip(), lat=float(pos[0]), lon=float(pos[1]), circo=r["CODE_CIRCO"].strip(),
             colleges=[c.strip() for c in r["CODE_COLLEGE"].split(",") if c.strip()], etiq=r["Etiquette UAI"])
    e["unit"] = locate(e)
    if not e["unit"]: log.append(f"école hors IRIS : {e['uai']} {e['nom']}")
    ecoles.append(e)
noms_circo = collections.defaultdict(collections.Counter)
for e in ecoles:
    m = re.search(r"Circonscription</strong> : (.*?)<br", e["etiq"])
    if m and e["circo"]: noms_circo[e["circo"]][m.group(1).strip()] += 1
for k, c in noms_circo.items():
    if len(c) > 1: log.append(f"circonscription {k} : plusieurs noms {dict(c)} ; retenu {c.most_common(1)[0][0]}")
noms_circo = {k: c.most_common(1)[0][0] for k, c in noms_circo.items()}
noms_coll = {r["UAI"]: r["Nom"] for r in rows if r["Type_etablissement"].strip().lower().startswith("coll")}
# ---------- attribution ----------
cent = {k: ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) for k, b in bbox.items()}
def assign(votes_of):
    """votes_of(e) -> [(zone, poids)] ; renvoie {iris: zone} et le détail des communes partagées."""
    uv = collections.defaultdict(collections.Counter)
    for e in ecoles:
        if e["unit"]:
            for z, w in votes_of(e): uv[e["unit"]][z] += w
    res, partagees = {}, {}
    for c, us in com_units.items():
        cv = collections.Counter()
        for u in us: cv.update(uv.get(u, {}))
        if not cv: continue
        if len(cv) == 1 or len(us) == 1:
            z = cv.most_common(1)[0][0]
            for u in us: res[u] = z
            if len(cv) > 1: partagees[c] = (dict(cv), "commune non découpée en IRIS : zone majoritaire")
        else:
            for u in us:
                if uv.get(u): res[u] = uv[u].most_common(1)[0][0]
            partagees[c] = (dict(cv), "découpée par IRIS")
    def spread(restrict):
        changed = True
        while changed:
            changed = False
            for u in units:
                if u in res: continue
                sc = collections.Counter()
                for v, L in adj.get(u, {}).items():
                    if v in res and (not restrict or unit_com[v] == unit_com[u]): sc[res[v]] += L
                if sc:
                    res[u] = sc.most_common(1)[0][0]; changed = True
    spread(True); spread(False)
    for u in units:  # îles sans école ni voisin : zone de l'IRIS attribué le plus proche
        if u not in res:
            x, y = cent[u]
            v = min((v for v in res), key=lambda v: (cent[v][0] - x) ** 2 * 0.45 + (cent[v][1] - y) ** 2)
            res[u] = res[v]; log.append(f"IRIS isolé {u} ({unit_com[u]}) -> zone de l'IRIS le plus proche {v}")
    return res, partagees
# ---------- géométrie ----------
def to_multipolygon(rings):
    rings = [[(round(x, 5), round(y, 5)) for x, y in r] for r in rings]
    info = []
    for r in rings:
        xs = [p[0] for p in r]; ys = [p[1] for p in r]
        info.append((r, (min(xs), min(ys), max(xs), max(ys)), abs(ring_area(r))))
    order = sorted(range(len(info)), key=lambda i: -info[i][2])
    depth, parent = {}, {}
    for idx, i in enumerate(order):
        r, b, a = info[i]; x, y = r[0]
        par = None
        for j in reversed(order[:idx]):
            rj, bj, aj = info[j]
            if bj[0] <= x <= bj[2] and bj[1] <= y <= bj[3] and point_in_ring(x, y, rj):
                par = j; break
        parent[i] = par; depth[i] = 0 if par is None else depth[par] + 1
    polys_ = {}
    for i in order:
        if depth[i] % 2 == 0:
            if info[i][2] >= MIN_AREA: polys_[i] = [list(map(list, info[i][0]))]
        else:
            if parent[i] in polys_: polys_[parent[i]].append(list(map(list, info[i][0])))
    return {"type": "MultiPolygon", "coordinates": list(polys_.values())}
def build(res, props_of, name):
    by = collections.defaultdict(list)
    for u, z in res.items(): by[z].append(units[u])
    zr = {}
    for z, gs in by.items():
        rings, op = dissolve(gs)
        if op: log.append(f"{name} {z} : {op} contour(s) ouvert(s)")
        zr[z] = rings
    zs = simplify_zones(zr, TOL)
    feats = [{"type": "Feature", "properties": props_of(z), "geometry": to_multipolygon(zs[z])} for z in sorted(zs)]
    fc = {"type": "FeatureCollection", "features": feats}
    p = os.path.join(out, name)
    json.dump(fc, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    nv = sum(len(r) for f in feats for pg in f["geometry"]["coordinates"] for r in pg)
    print(f"{name}: {len(feats)} zones, {nv} sommets, {os.path.getsize(p) // 1024} Ko")
    return fc
os.makedirs(out, exist_ok=True)
rep = {}
res_c, part_c = assign(lambda e: [(e["circo"], 1)] if e["circo"] else [])
build(res_c, lambda z: {"code": z, "nom": noms_circo.get(z, z), "dep": z[1:3]}, "circonscriptions-1d-bretagne.geojson")
res_k, part_k = assign(lambda e: [(c, 1 / len(e["colleges"])) for c in e["colleges"]] if e["pub"] and e["colleges"] else [])
inconnus = sorted({z for z in res_k.values() if z not in noms_coll})
if inconnus: log.append(f"collèges sans ligne Collège dans l'export : {inconnus}")
build(res_k, lambda z: {"uai": z, "nom": noms_coll.get(z, z)}, "secteurs-colleges-grisco.geojson")
build({u: unit_com[u][:2] for u in units}, lambda z: {"code": z, "nom": {"22": "Côtes-d'Armor", "29": "Finistère", "35": "Ille-et-Vilaine", "56": "Morbihan"}[z]}, "departements-bretagne.geojson")
rapport = {"journal": log,
           "circonscriptions_communes_partagees": {c: v for c, v in part_c.items()},
           "colleges_communes_partagees": {c: v for c, v in part_k.items()}}
json.dump(rapport, open(os.path.join(out, "rapport.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("journal:", len(log), "lignes ; communes partagées circo", len(part_c), "collège", len(part_k))
for l in log[:30]: print(" -", l)
