"""Outils géométriques sans dépendance : fusion par annulation des côtés communs, adjacence, simplification par arcs."""
from collections import defaultdict
def polys(g):
    return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"] if g["type"] == "MultiPolygon" else []
def rings_of(g):
    for pg in polys(g):
        for r in pg:
            yield r
def pk(p):
    return (round(p[0], 7), round(p[1], 7))
def edges_of(g):
    for r in rings_of(g):
        for i in range(len(r) - 1):
            a, b = pk(r[i]), pk(r[i + 1])
            if a != b:
                yield a, b
def dissolve(geoms):
    """Côtés communs annulés, côtés restants enchaînés en anneaux. Renvoie (anneaux, nb sommets non appariés)."""
    edges = {}
    for g in geoms:
        for a, b in edges_of(g):
            k = (a, b) if a < b else (b, a)
            if k in edges: del edges[k]
            else: edges[k] = (a, b)
    at = defaultdict(list)
    lst = list(edges.values())
    for i, (a, b) in enumerate(lst):
        at[a].append(i); at[b].append(i)
    used = [False] * len(lst); rings = []; open_ = 0
    for s in range(len(lst)):
        if used[s]: continue
        used[s] = True
        a, b = lst[s]; ring = [a, b]; cur = b
        while cur != a:
            n = next((i for i in at[cur] if not used[i]), None)
            if n is None: open_ += 1; break
            used[n] = True
            x, y = lst[n]; nxt = y if x == cur else x
            ring.append(nxt); cur = nxt
        if cur == a and len(ring) >= 4: rings.append(ring)
    return rings, open_
def ring_area(r):
    return sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1)) / 2
def adjacency(units):
    """units: {id: geometry} -> {id: {voisin: longueur commune (degrés approx.)}}"""
    owner = {}
    adj = defaultdict(lambda: defaultdict(float))
    for uid, g in units.items():
        for a, b in edges_of(g):
            k = (a, b) if a < b else (b, a)
            o = owner.get(k)
            if o is None: owner[k] = uid
            elif o != uid:
                L = ((a[0] - b[0]) ** 2 * 0.45 + (a[1] - b[1]) ** 2) ** 0.5  # cos(48°)² ≈ 0.45
                adj[uid][o] += L; adj[o][uid] += L
    return adj
def point_in_ring(x, y, ring):
    inside = False; j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]; xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: inside = not inside
        j = i
    return inside
def point_in_geom(g, x, y):
    return any(point_in_ring(x, y, pg[0]) and not any(point_in_ring(x, y, h) for h in pg[1:]) for pg in polys(g))
def dp(pts, tol):
    """Douglas-Peucker (degrés, longitude corrigée)."""
    if len(pts) < 3: return pts
    k = 0.67  # cos(48°)
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    st = [(0, len(pts) - 1)]
    while st:
        i, j = st.pop()
        ax, ay = pts[i][0] * k, pts[i][1]; bx, by = pts[j][0] * k, pts[j][1]
        dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy
        best, bi = -1, -1
        for m in range(i + 1, j):
            px, py = pts[m][0] * k, pts[m][1]
            if L2 == 0: d = ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
            else: d = abs(dy * px - dx * py + bx * ay - by * ax) / L2 ** 0.5
            if d > best: best, bi = d, m
        if best > tol:
            keep[bi] = True; st += [(i, bi), (bi, j)]
    return [p for p, f in zip(pts, keep) if f]
def simplify_zones(zone_rings, tol):
    """zone_rings: {zone: [anneaux]} -> mêmes anneaux simplifiés, frontières communes simplifiées à l'identique."""
    deg = defaultdict(set)
    for rings in zone_rings.values():
        for r in rings:
            for i in range(len(r) - 1):
                deg[r[i]].add(r[i + 1]); deg[r[i + 1]].add(r[i])
    junction = {p for p, n in deg.items() if len(n) != 2}
    cache = {}
    def arc(seq):
        key = tuple(seq) if seq[0] <= seq[-1] else tuple(reversed(seq))
        if key not in cache: cache[key] = dp(list(key), tol)
        s = cache[key]
        return s if tuple(seq) == key else list(reversed(s))
    out = {}
    for z, rings in zone_rings.items():
        res = []
        for r in rings:
            pts = r[:-1]
            js = [i for i, p in enumerate(pts) if p in junction]
            if not js:
                # anneau isolé : coupé en deux arcs à partir du sommet le plus petit (stable)
                i0 = min(range(len(pts)), key=lambda i: pts[i]); pts = pts[i0:] + pts[:i0]
                h = len(pts) // 2
                new = arc(pts[:h + 1])[:-1] + arc(pts[h:] + [pts[0]])[:-1]
            else:
                pts = pts[js[0]:] + pts[:js[0]]
                js = [i for i, p in enumerate(pts) if p in junction] + [len(pts)]
                pts2 = pts + [pts[0]]
                new = []
                for a, b in zip(js, js[1:]):
                    new += arc(pts2[a:b + 1])[:-1]
            if len(new) >= 3:
                new.append(new[0])
                if abs(ring_area(new)) > tol * tol * 0.5: res.append(new)
        out[z] = res
    return out
