"""Simplification vectorielle Mercator et extraction du logo SVG Urssaf."""
from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

from .config import DROM_CODES, METRO_CODES


def _rdp(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    if len(pts) < 3:
        return pts
    x1, y1 = pts[0]
    x2, y2 = pts[-1]
    dx, dy = x2 - x1, y2 - y1
    denom = math.hypot(dx, dy)
    max_d = -1.0
    idx = 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / denom if denom > 1e-12 else math.hypot(px - x1, py - y1)
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps:
        left = _rdp(pts[: idx + 1], eps)
        right = _rdp(pts[idx:], eps)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def _ring_area(ring: list[list[float]]) -> float:
    s = 0.0
    for i in range(len(ring) - 1):
        s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return abs(s) / 2.0


def _compact_svg_path(
    d_str: str,
    bbox: tuple[float, float, float, float] = (-400.0, -510.0, 660.0, 455.0),
    eps: float = 1.6,
) -> str:
    """Filtre les sous-tracés hors emprise visible et simplifie par RDP en deltas relatifs."""
    bx0, by0, bx1, by1 = bbox
    tokens = re.findall(r"[MmLlZz]|-?\d+(?:\.\d+)?", d_str)
    subpaths: list[list[tuple[float, float]]] = []
    cur_pts: list[tuple[float, float]] = []
    cx = cy = sx = sy = 0.0
    cmd = ""
    i = 0
    while i < len(tokens):
        tk = tokens[i]
        if tk in ("M", "m", "L", "l", "Z", "z"):
            cmd = tk
            i += 1
            if cmd in ("Z", "z"):
                if len(cur_pts) >= 3:
                    subpaths.append(cur_pts)
                cur_pts = []
                cx, cy = sx, sy
            continue
        x = float(tk)
        y = float(tokens[i + 1])
        i += 2
        if cmd == "M":
            if len(cur_pts) >= 3:
                subpaths.append(cur_pts)
            cx, cy = x, y
            sx, sy = x, y
            cur_pts = [(cx, cy)]
            cmd = "L"
        elif cmd == "m":
            if len(cur_pts) >= 3:
                subpaths.append(cur_pts)
            cx += x
            cy += y
            sx, sy = cx, cy
            cur_pts = [(cx, cy)]
            cmd = "l"
        elif cmd == "L":
            cx, cy = x, y
            cur_pts.append((cx, cy))
        elif cmd == "l":
            cx += x
            cy += y
            cur_pts.append((cx, cy))
    if len(cur_pts) >= 3:
        subpaths.append(cur_pts)

    kept_parts: list[str] = []
    for pts in subpaths:
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        if max(xs) < bx0 or min(xs) > bx1 or max(ys) < by0 or min(ys) > by1:
            continue
        closed_pts = pts + ([pts[0]] if pts[0] != pts[-1] else [])
        simp = _rdp(closed_pts, eps)
        if len(simp) > 1 and simp[0] == simp[-1]:
            simp = simp[:-1]
        if len(simp) < 3:
            continue
        int_pts = [(int(round(px)), int(round(py))) for px, py in simp]
        dedup = [int_pts[0]]
        for px, py in int_pts[1:]:
            if (px, py) != dedup[-1]:
                dedup.append((px, py))
        if len(dedup) < 3:
            continue
        x0, y0 = dedup[0]
        deltas = []
        px_prev, py_prev = x0, y0
        for px, py in dedup[1:]:
            deltas.append(f"{px - px_prev},{py - py_prev}")
            px_prev, py_prev = px, py
        kept_parts.append(f"M{x0},{y0}l" + " ".join(deltas) + "z")
    return "".join(kept_parts)


def _fmt_coord(v: float) -> str:
    s = f"{v:.3f}".rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


def _expand_path_to_abs_mlcz(d_str: str) -> str:
    """Convertit un tracé SVG (y compris s/S/h/v/q/t relatifs) en commandes absolues M/L/C/Z."""
    tokens = re.findall(
        r"[MmLlHhVvCcSsQqTtZz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?",
        d_str,
    )
    out: list[str] = []
    i = 0
    cmd = ""
    prev_cmd = ""
    cx = cy = 0.0
    sx = sy = 0.0
    prev_cp2 = (0.0, 0.0)
    prev_qcp = (0.0, 0.0)

    def num() -> float:
        nonlocal i
        val = float(tokens[i])
        i += 1
        return val

    while i < len(tokens):
        tk = tokens[i]
        if len(tk) == 1 and tk.isalpha():
            cmd = tk
            i += 1
            if cmd in ("Z", "z"):
                out.append("Z")
                cx, cy = sx, sy
                prev_cmd = cmd
            continue

        if cmd == "M":
            x, y = num(), num()
            cx, cy = x, y
            sx, sy = x, y
            out.append(f"M{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "M"
            cmd = "L"
        elif cmd == "m":
            x, y = cx + num(), cy + num()
            cx, cy = x, y
            sx, sy = x, y
            out.append(f"M{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "m"
            cmd = "l"
        elif cmd == "L":
            cx, cy = num(), num()
            out.append(f"L{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "L"
        elif cmd == "l":
            cx += num()
            cy += num()
            out.append(f"L{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "l"
        elif cmd == "H":
            cx = num()
            out.append(f"L{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "H"
        elif cmd == "h":
            cx += num()
            out.append(f"L{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "h"
        elif cmd == "V":
            cy = num()
            out.append(f"L{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "V"
        elif cmd == "v":
            cy += num()
            out.append(f"L{_fmt_coord(cx)},{_fmt_coord(cy)}")
            prev_cmd = "v"
        elif cmd == "C":
            x1, y1, x2, y2, x, y = num(), num(), num(), num(), num(), num()
            out.append(
                f"C{_fmt_coord(x1)},{_fmt_coord(y1)},{_fmt_coord(x2)},{_fmt_coord(y2)},{_fmt_coord(x)},{_fmt_coord(y)}"
            )
            prev_cp2 = (x2, y2)
            cx, cy = x, y
            prev_cmd = "C"
        elif cmd == "c":
            x1, y1 = cx + num(), cy + num()
            x2, y2 = cx + num(), cy + num()
            x, y = cx + num(), cy + num()
            out.append(
                f"C{_fmt_coord(x1)},{_fmt_coord(y1)},{_fmt_coord(x2)},{_fmt_coord(y2)},{_fmt_coord(x)},{_fmt_coord(y)}"
            )
            prev_cp2 = (x2, y2)
            cx, cy = x, y
            prev_cmd = "c"
        elif cmd == "S":
            x1, y1 = (2 * cx - prev_cp2[0], 2 * cy - prev_cp2[1]) if prev_cmd in ("C", "c", "S", "s") else (cx, cy)
            x2, y2, x, y = num(), num(), num(), num()
            out.append(
                f"C{_fmt_coord(x1)},{_fmt_coord(y1)},{_fmt_coord(x2)},{_fmt_coord(y2)},{_fmt_coord(x)},{_fmt_coord(y)}"
            )
            prev_cp2 = (x2, y2)
            cx, cy = x, y
            prev_cmd = "S"
        elif cmd == "s":
            x1, y1 = (2 * cx - prev_cp2[0], 2 * cy - prev_cp2[1]) if prev_cmd in ("C", "c", "S", "s") else (cx, cy)
            x2, y2 = cx + num(), cy + num()
            x, y = cx + num(), cy + num()
            out.append(
                f"C{_fmt_coord(x1)},{_fmt_coord(y1)},{_fmt_coord(x2)},{_fmt_coord(y2)},{_fmt_coord(x)},{_fmt_coord(y)}"
            )
            prev_cp2 = (x2, y2)
            cx, cy = x, y
            prev_cmd = "s"
        elif cmd in ("Q", "q"):
            qx = num() if cmd == "Q" else cx + num()
            qy = num() if cmd == "Q" else cy + num()
            x = num() if cmd == "Q" else cx + num()
            y = num() if cmd == "Q" else cy + num()
            x1, y1 = cx + 2 / 3 * (qx - cx), cy + 2 / 3 * (qy - cy)
            x2, y2 = x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y)
            out.append(
                f"C{_fmt_coord(x1)},{_fmt_coord(y1)},{_fmt_coord(x2)},{_fmt_coord(y2)},{_fmt_coord(x)},{_fmt_coord(y)}"
            )
            prev_qcp = (qx, qy)
            cx, cy = x, y
            prev_cmd = cmd
        elif cmd in ("T", "t"):
            qx, qy = (2 * cx - prev_qcp[0], 2 * cy - prev_qcp[1]) if prev_cmd in ("Q", "q", "T", "t") else (cx, cy)
            x = num() if cmd == "T" else cx + num()
            y = num() if cmd == "T" else cy + num()
            x1, y1 = cx + 2 / 3 * (qx - cx), cy + 2 / 3 * (qy - cy)
            x2, y2 = x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y)
            out.append(
                f"C{_fmt_coord(x1)},{_fmt_coord(y1)},{_fmt_coord(x2)},{_fmt_coord(y2)},{_fmt_coord(x)},{_fmt_coord(y)}"
            )
            prev_qcp = (qx, qy)
            cx, cy = x, y
            prev_cmd = cmd
        else:
            raise ValueError(f"Commande SVG non gérée dans le logo : {cmd}")

    return "".join(out)


def build_logo_inner(svg_path: Path) -> str:
    """Extrait l'intérieur SVG du logo Urssaf avec attributs fill inline et tracés absolus M/L/C/Z."""
    raw = svg_path.read_text(encoding="utf-8")
    raw = re.sub(r"<\?xml[^>]*\?>", "", raw)
    raw = re.sub(r"<defs>.*?</defs>", "", raw, flags=re.S)
    m = re.search(r"<svg[^>]*>(.*)</svg>", raw, flags=re.S)
    inner = m.group(1) if m else raw
    inner = inner.replace('class="cls-1"', 'fill="#1ECAD3"')
    inner = inner.replace('class="cls-2"', 'fill="#90B3E6"')
    inner = inner.replace('class="cls-3"', 'fill="#0071CE"')
    inner = inner.replace('class="cls-4"', 'fill="#D0DDF4"')
    inner = inner.replace('class="cls-5"', 'fill="#1A428A"')
    inner = re.sub(r'\bd="([^"]+)"', lambda dm: f'd="{_expand_path_to_abs_mlcz(dm.group(1))}"', inner)
    # Adobe Acrobat rend mal les <rect>/<polygon> convertis par svg2pdf.js (glyphes « i »/« l » déformés) :
    # on les transforme en <path> absolus fermés, rendus de façon identique dans tous les lecteurs PDF.
    inner = re.sub(r"<rect\b([^>]*?)/?>", _rect_to_path, inner)
    inner = re.sub(r"<(polygon|polyline)\b([^>]*?)/?>", _poly_to_path, inner)
    # Les 4 quartiers du symbole se touchent bord à bord : à faible zoom, Acrobat laisse
    # apparaître de fins liserés blancs entre eux (anticrénelage). Un contour de la même
    # couleur que le remplissage fait chevaucher légèrement les quartiers et supprime les liserés.
    inner = re.sub(r"<path\b[^>]*>", _seal_symbol_seams, inner)
    return re.sub(r"\s+", " ", inner).strip()


def _seal_symbol_seams(m: re.Match) -> str:
    tag = m.group(0)
    fill = _attr(tag, "fill")
    d = _attr(tag, "d")
    if not fill or not d or "stroke=" in tag:
        return tag
    pts = re.findall(r"(-?\d+\.?\d*),(-?\d+\.?\d*)", d)
    if not pts or max(float(x) for x, _ in pts) > 40 or max(float(y) for _, y in pts) > 40:
        return tag
    return tag.replace("<path", f'<path stroke="{fill}" stroke-width="0.6" stroke-linejoin="round"', 1)


def _attr(attrs: str, name: str) -> str | None:
    m = re.search(rf'\b{name}="([^"]*)"', attrs)
    return m.group(1) if m else None


def _keep_attrs(attrs: str, drop: tuple[str, ...]) -> str:
    return re.sub(rf'\s*\b(?:{"|".join(drop)})="[^"]*"', "", attrs).strip()


def _rect_to_path(m: re.Match) -> str:
    attrs = m.group(1)
    x = float(_attr(attrs, "x") or 0)
    y = float(_attr(attrs, "y") or 0)
    w = float(_attr(attrs, "width") or 0)
    h = float(_attr(attrs, "height") or 0)
    rest = _keep_attrs(attrs, ("x", "y", "width", "height"))
    d = (f"M{_fmt_coord(x)},{_fmt_coord(y)}L{_fmt_coord(x + w)},{_fmt_coord(y)}"
         f"L{_fmt_coord(x + w)},{_fmt_coord(y + h)}L{_fmt_coord(x)},{_fmt_coord(y + h)}Z")
    return f'<path {rest} d="{d}"/>'


def _poly_to_path(m: re.Match) -> str:
    tag, attrs = m.group(1), m.group(2)
    nums = [float(v) for v in re.findall(r"-?\d*\.?\d+(?:e-?\d+)?", _attr(attrs, "points") or "")]
    pts = list(zip(nums[0::2], nums[1::2]))
    if not pts:
        return ""
    rest = _keep_attrs(attrs, ("points",))
    d = "M" + "L".join(f"{_fmt_coord(px)},{_fmt_coord(py)}" for px, py in pts) + ("Z" if tag == "polygon" else "")
    return f'<path {rest} d="{d}"/>'


def build_map_geometry(geo_path: Path, eu_path: Path) -> dict[str, Any]:
    """Construit les tracés SVG en coordonnées Mercator alignées sur europe_context.json."""
    geo = json.loads(geo_path.read_text(encoding="utf-8"))
    eu = json.loads(eu_path.read_text(encoding="utf-8"))

    ox, oy = eu["origin"]
    sc = float(eu["scale"])
    ox_rad = math.radians(ox)
    oy_merc = math.log(math.tan(math.pi / 4.0 + math.radians(oy) / 2.0))

    def merc(lon: float, lat: float) -> tuple[float, float]:
        x = (math.radians(lon) - ox_rad) * sc
        y = -(math.log(math.tan(math.pi / 4.0 + math.radians(lat) / 2.0)) - oy_merc) * sc
        return x, y

    features = {f["properties"]["code"]: f for f in geo["features"]}

    metro_paths: dict[str, dict[str, Any]] = {}
    label_nudges = {
        "11": (0.0, -4.0), "24": (0.0, 2.0), "27": (8.0, 6.0), "28": (-4.0, 4.0),
        "32": (4.0, -4.0), "44": (14.0, 0.0), "52": (-10.0, -2.0), "53": (-12.0, -2.0),
        "75": (-14.0, 8.0), "76": (8.0, 14.0), "84": (12.0, 2.0), "93": (14.0, 6.0), "94": (0.0, 0.0),
    }

    for code in METRO_CODES:
        feat = features[code]
        g = feat["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        scored = sorted([(_ring_area(p[0]), p[0]) for p in polys], key=lambda x: x[0], reverse=True)
        top_area = scored[0][0]
        kept = [ring for i, (area, ring) in enumerate(scored) if i == 0 or area >= top_area * 0.012]

        d_parts = []
        main_proj: list[tuple[float, float]] = []
        for idx_r, ring in enumerate(kept):
            proj = [merc(pt[0], pt[1]) for pt in ring]
            simp = _rdp(proj, 1.55)
            if len(simp) >= 3:
                if idx_r == 0:
                    main_proj = simp
                d_parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in simp) + "Z")

        xs = [p[0] for p in main_proj]
        ys = [p[1] for p in main_proj]
        dx, dy = label_nudges.get(code, (0.0, 0.0))
        metro_paths[code] = {
            "d": "".join(d_parts),
            "cx": round((min(xs) + max(xs)) / 2.0 + dx, 1),
            "cy": round((min(ys) + max(ys)) / 2.0 + dy, 1),
        }

    drom_paths: dict[str, dict[str, Any]] = {}
    for code in DROM_CODES:
        feat = features[code]
        g = feat["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        scored = sorted([(_ring_area(p[0]), p[0]) for p in polys], key=lambda x: x[0], reverse=True)
        top_area = scored[0][0]
        kept = [ring for i, (area, ring) in enumerate(scored) if i == 0 or area >= top_area * 0.015]
        all_pts = [pt for ring in kept for pt in ring]
        lat_ref = sum(p[1] for p in all_pts) / len(all_pts)
        cos_d = math.cos(math.radians(lat_ref))
        proj_rings = [[(p[0] * cos_d, p[1]) for p in _rdp([(pt[0], pt[1]) for pt in ring], 0.005)] for ring in kept]
        d_xs = [p[0] for r in proj_rings for p in r]
        d_ys = [p[1] for r in proj_rings for p in r]
        span = max(max(d_xs) - min(d_xs), max(d_ys) - min(d_ys), 1e-6)
        sc_d = 84.0 / span
        ox_d = 8.0 + (84.0 - (max(d_xs) - min(d_xs)) * sc_d) / 2.0
        oy_d = 8.0 + (84.0 - (max(d_ys) - min(d_ys)) * sc_d) / 2.0
        d_parts = []
        for ring in proj_rings:
            if len(ring) >= 3:
                pts = [(ox_d + (px - min(d_xs)) * sc_d, oy_d + (max(d_ys) - py) * sc_d) for px, py in ring]
                d_parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z")
        drom_paths[code] = {"d": "".join(d_parts)}

    eu_countries = []
    for item in eu["countries"]:
        compact_d = _compact_svg_path(item["shape"], bbox=(-400.0, -510.0, 660.0, 455.0), eps=1.6)
        if not compact_d:
            continue
        entry: dict[str, Any] = {"d": compact_d}
        if item.get("name") and item.get("anchor"):
            ax, ay = merc(float(item["anchor"][0]), float(item["anchor"][1]))
            entry["name"] = item["name"]
            entry["ax"] = round(ax, 1)
            entry["ay"] = round(ay, 1)
        eu_countries.append(entry)

    return {
        "eu": eu_countries,
        "metro": metro_paths,
        "drom": drom_paths,
        "viewBox": "-360 -470 980 885",
    }
