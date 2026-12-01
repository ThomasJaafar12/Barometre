"""Génère la maquette HTML (Chrono Augmenté + pilule curseur claire + 5 variantes du panneau droit alignées Baromètre)."""
from __future__ import annotations

import base64
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from barometre_builder.config import (  # noqa: E402
    ASSETS_DIR,
    DPAE_CACHE_PATH,
    MODULE_DATA_CACHE_PATH,
    OUTPUT_DIR,
    TRAR_CACHE_PATH,
)
from barometre_builder.publication import VENDOR_DIR  # noqa: E402


def _round_change(value: float | None, previous: float | None) -> float | None:
    if value is None or previous is None or previous == 0:
        return None
    return round((value / previous - 1.0) * 1000.0) / 10.0


def _split_code_label(raw_label: str) -> tuple[str, str]:
    text = raw_label.strip()
    if " · " in text:
        code, rest = text.split(" · ", 1)
        return code.strip(), rest.strip()
    if " — " in text:
        code, rest = text.split(" — ", 1)
        return code.strip(), rest.strip()
    if " " in text:
        head, rest = text.split(" ", 1)
        if len(head) <= 10 and (head.isupper() or head.isdigit() or "-" in head or head.endswith("b")):
            return head.strip(), rest.strip()
    return "", text


def extract_pcol(modules: dict) -> dict:
    pcol = modules["pcol"]
    display_start = pcol["displayStartDate"]
    national = pcol["national"]
    top_sectors = national["topSectors"]

    keep_keys = {"population-entiere"}
    for mode_rows in top_sectors.values():
        for row in mode_rows:
            keep_keys.add(row["key"])

    sectors = []
    for sec in pcol["sectors"]:
        if sec["key"] in keep_keys:
            code, clean = _split_code_label(sec["label"])
            sectors.append({
                "key": sec["key"],
                "code": code if sec["key"] != "population-entiere" else "TOUS",
                "label": sec["label"],
                "shortLabel": clean if sec["key"] != "population-entiere" else "Ensemble des secteurs",
            })

    series_by_mode = {}
    for mode in pcol["modes"]:
        mid = mode["id"]
        mode_data = national["modes"][mid]
        series_by_mode[mid] = {}
        for skey in keep_keys:
            raw = mode_data.get(skey, [])
            history = {row[0]: row for row in raw}
            pts = []
            for date, nb, jobs in raw:
                if date < display_start:
                    continue
                year = int(date[:4])
                month = int(date[5:7])
                prev_y = history.get(f"{year - 1}{date[4:]}")
                prev_q_y = year if month > 3 else year - 1
                prev_q_m = month - 3 if month > 3 else 10
                prev_q = history.get(f"{prev_q_y}-{prev_q_m:02d}-01")
                pts.append({
                    "date": date,
                    "nb": round(nb) if nb is not None else None,
                    "jobs": round(jobs) if jobs is not None else None,
                    "nb_yoy": _round_change(nb, prev_y[1] if prev_y else None),
                    "jobs_yoy": _round_change(jobs, prev_y[2] if prev_y else None),
                    "nb_qoq": _round_change(nb, prev_q[1] if prev_q else None),
                    "jobs_qoq": _round_change(jobs, prev_q[2] if prev_q else None),
                })
            series_by_mode[mid][skey] = pts

    formatted_top = {}
    for mid, rows in top_sectors.items():
        formatted_top[mid] = []
        for row in rows:
            code, clean = _split_code_label(row["label"])
            formatted_top[mid].append({
                "key": row["key"],
                "code": code or row["key"],
                "label": clean,
                "fullLabel": row["label"],
                "value": round(row["nb"]),
                "yoy": row.get("nb_yoy"),
            })

    return {
        "modes": pcol["modes"],
        "sectors": sectors,
        "series": series_by_mode,
        "topSectors": formatted_top,
    }


def extract_dpae(dpae: dict) -> dict:
    display_start = dpae["displayStartDate"]
    raw_points = dpae["national"]["points"]
    history = {}
    for pt in raw_points:
        cdi = pt.get("cdi")
        cddlong = pt.get("cddlong")
        long_val = (cdi + cddlong) if (cdi is not None and cddlong is not None) else None
        history[pt["date"]] = {**pt, "long": long_val}

    points = []
    for date in sorted(history.keys()):
        if date < display_start:
            continue
        pt = history[date]
        year = int(date[:4])
        month = int(date[5:7])
        prev_y = history.get(f"{year - 1}{date[4:]}")
        prev_m_y = year if month > 1 else year - 1
        prev_m = month - 1 if month > 1 else 12
        prev_m_pt = history.get(f"{prev_m_y}-{prev_m:02d}-01")
        row = {"date": date}
        for key in ("value", "long", "cdi", "cddlong", "cddcourt"):
            val = pt.get(key)
            row[key] = round(val) if val is not None else None
            row[f"{key}_yoy"] = _round_change(val, prev_y.get(key) if prev_y else None)
            row[f"{key}_mom"] = _round_change(val, prev_m_pt.get(key) if prev_m_pt else None)
        points.append(row)

    return {
        "modes": dpae["modes"],
        "points": points,
    }


def extract_delai(modules: dict) -> dict:
    delai = modules["delai"]
    national = delai["national"]
    top_sectors = national["topSectors"]

    keep_keys = {"ensemble"}
    for mode_rows in top_sectors.values():
        for row in mode_rows:
            keep_keys.add(row["id"])

    sectors = []
    for sec in delai["sectors"]:
        if sec["id"] in keep_keys:
            code, clean = _split_code_label(sec["label"])
            sectors.append({
                "key": sec["id"],
                "code": code if sec["id"] != "ensemble" else "TOUS",
                "label": sec["label"],
                "shortLabel": clean if sec["id"] != "ensemble" else "Ensemble des secteurs",
            })

    series_by_mode = {}
    for mode in delai["modes"]:
        mid = mode["id"]
        mode_data = national["modes"][mid]
        series_by_mode[mid] = {}
        for skey in keep_keys:
            raw = mode_data.get(skey, [])
            pts = []
            for row in raw:
                if row[0] < "2014-01-01":
                    continue
                pts.append({
                    "date": row[0],
                    "nb": round(row[1]) if row[1] is not None else None,
                    "mt": round(row[2]) if row[2] is not None else None,
                    "duree": row[3],
                    "nb_yoy": row[4],
                    "mt_yoy": row[5],
                    "nb_qoq": row[6],
                    "mt_qoq": row[7],
                })
            series_by_mode[mid][skey] = pts

    formatted_top = {}
    for mid, rows in top_sectors.items():
        formatted_top[mid] = []
        for row in rows:
            code, clean = _split_code_label(row["label"])
            formatted_top[mid].append({
                "key": row["id"],
                "code": code or row["id"][:2].upper(),
                "label": clean,
                "fullLabel": row["label"],
                "value": round(row["mt"]),
                "subCount": round(row["nb"]),
                "yoy": row.get("mt_yoy"),
            })

    return {
        "modes": delai["modes"],
        "sectors": sectors,
        "series": series_by_mode,
        "topSectors": formatted_top,
    }


def extract_trar(trar: dict) -> dict:
    dates = trar["dates"]
    rankings_raw = trar["dashboards"]["national"]["rankings"]
    horizon_keys = ["fin", "moisSuivant", "j90"]
    keep_keys = {"tous-secteurs"}
    for rank_block in rankings_raw:
        for code, _, _ in rank_block["rows"]:
            keep_keys.add(code)

    sector_labels = {}
    sectors = []
    for sec in trar["sectors"]["national"]:
        if sec["key"] in keep_keys:
            code, clean = _split_code_label(sec["label"])
            sector_labels[sec["key"]] = clean if sec["key"] != "tous-secteurs" else "Tous secteurs"
            sectors.append({
                "key": sec["key"],
                "code": sec["key"] if sec["key"] != "tous-secteurs" else "TOUS",
                "label": sec["label"],
                "shortLabel": sector_labels[sec["key"]],
            })

    series = {}
    for skey in keep_keys:
        values = trar["national"].get(skey, [])
        date_to_idx = {d: i for i, d in enumerate(dates)}
        pts = []
        for i, date in enumerate(dates):
            triple = values[i] if i < len(values) else None
            if triple is None:
                continue
            prev_idx = date_to_idx.get(f"{int(date[:4]) - 1}{date[4:]}")
            prev_triple = values[prev_idx] if prev_idx is not None and prev_idx < len(values) else None
            pt = {"date": date}
            for h_idx, h_key in enumerate(horizon_keys):
                val = triple[h_idx] if triple and h_idx < len(triple) else None
                pt[h_key] = round(val, 3) if val is not None else None
                prev_val = prev_triple[h_idx] if prev_triple and h_idx < len(prev_triple) else None
                pt[f"{h_key}_yoy"] = round(val - prev_val, 2) if (val is not None and prev_val is not None) else None
            prev_m_idx = i - 1
            prev_m_triple = values[prev_m_idx] if prev_m_idx >= 0 and prev_m_idx < len(values) else None
            for h_idx, h_key in enumerate(horizon_keys):
                val = triple[h_idx] if triple and h_idx < len(triple) else None
                prev_m_val = prev_m_triple[h_idx] if prev_m_triple and h_idx < len(prev_m_triple) else None
                pt[f"{h_key}_mom"] = round(val - prev_m_val, 2) if (val is not None and prev_m_val is not None) else None
            pts.append(pt)
        series[skey] = pts

    rankings = {}
    for h_idx, h_key in enumerate(horizon_keys):
        block = rankings_raw[h_idx]
        rankings[h_key] = {
            "date": block["date"],
            "rows": [
                {
                    "key": code,
                    "code": code,
                    "label": sector_labels.get(code, code),
                    "value": round(val, 2),
                    "yoy": round(delta, 2) if delta is not None else None,
                }
                for code, val, delta in block["rows"]
            ],
        }

    return {
        "sectors": sectors,
        "series": series,
        "rankings": rankings,
    }


def extract_idf_sector(modules: dict) -> dict:
    s11 = modules["sector"]["regional"]["regions"]["11"]
    all_series = s11["series"]

    sector_items = []
    for key, obj in all_series.items():
        if key == "population-entiere" or not obj.get("points"):
            continue
        latest = obj["points"][-1]
        sector_items.append((key, obj["label"], latest))

    top_eff = sorted(sector_items, key=lambda x: x[2].get("effectifs_cvs") or 0, reverse=True)[:5]
    top_mass = sorted(sector_items, key=lambda x: x[2].get("masse_cvs") or 0, reverse=True)[:5]

    keep_keys = {"population-entiere"}
    for key, _, _ in top_eff + top_mass:
        keep_keys.add(key)

    sectors = []
    for opt in s11["seriesOptions"]:
        if opt["key"] in keep_keys:
            code, clean = _split_code_label(opt["label"])
            sectors.append({
                "key": opt["key"],
                "code": code if opt["key"] != "population-entiere" else "TOUS",
                "label": opt["label"],
                "shortLabel": clean if opt["key"] != "population-entiere" else "Population entière",
            })

    series = {}
    for skey in keep_keys:
        pts = []
        for p in all_series[skey]["points"]:
            pts.append({
                "date": p["date"],
                "eff": round(p["effectifs_cvs"]) if p.get("effectifs_cvs") is not None else None,
                "eff_yoy": round(p["effectifs_yoy"], 2) if p.get("effectifs_yoy") is not None else None,
                "eff_qoq": round(p["effectifs_qoq"], 2) if p.get("effectifs_qoq") is not None else None,
                "masse": round(p["masse_cvs"]) if p.get("masse_cvs") is not None else None,
                "masse_yoy": round(p["masse_yoy"], 2) if p.get("masse_yoy") is not None else None,
                "masse_qoq": round(p["masse_qoq"], 2) if p.get("masse_qoq") is not None else None,
            })
        series[skey] = pts

    def _fmt_top(items: list, val_key: str, yoy_key: str) -> list[dict]:
        rows = []
        for key, raw_label, latest in items:
            code, clean = _split_code_label(raw_label)
            rows.append({
                "key": key,
                "code": code,
                "label": clean,
                "fullLabel": raw_label,
                "value": round(latest[val_key]),
                "yoy": round(latest[yoy_key], 2) if latest.get(yoy_key) is not None else None,
            })
        return rows

    return {
        "sectors": sectors,
        "series": series,
        "topEffectifs": _fmt_top(top_eff, "effectifs_cvs", "effectifs_yoy"),
        "topMasse": _fmt_top(top_mass, "masse_cvs", "masse_yoy"),
    }


def build_payload() -> dict:
    modules = json.loads(MODULE_DATA_CACHE_PATH.read_text(encoding="utf-8"))["payload"]["bundle"]["modules"]
    dpae = json.loads(DPAE_CACHE_PATH.read_text(encoding="utf-8"))["payload"]
    trar = json.loads(TRAR_CACHE_PATH.read_text(encoding="utf-8"))["payload"]

    return {
        "pcol": extract_pcol(modules),
        "dpae": extract_dpae(dpae),
        "delai": extract_delai(modules),
        "trar": extract_trar(trar),
        "idf": extract_idf_sector(modules),
    }


def load_logo_data_uri() -> str:
    svg_bytes = (ASSETS_DIR / "logo" / "Urssaf.svg").read_bytes()
    return "data:image/svg+xml;base64," + base64.b64encode(svg_bytes).decode("ascii")


def load_d3_source() -> str:
    return (VENDOR_DIR / "d3.min.js").read_text(encoding="utf-8")


HTML_TEMPLATE = r"""<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Refonte des graphiques · Baromètre Urssaf (Chrono Augmenté · 5 variantes du panneau droit)</title>
  <link rel="icon" href="data:,">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --font-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --font-display: "Plus Jakarta Sans", "Inter", system-ui, sans-serif;
      --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;

      --ink: #0f1c35;
      --navy: #0b1d3a;
      --muted: #55647a;
      --muted-soft: #6b7b92;
      --line: #e4ebf5;
      --line-strong: #cbd5e1;
      --page-bg: #f3f6fb;
      --surface: #ffffff;
      --surface-soft: #f8fafd;
      --pill-bg: #f1f5f9;

      /* Palette unifiée Chrono Augmenté */
      --primary: #004b9b;
      --secondary: #00816d;
      --pos-bar: #00816d;
      --neg-bar: #c81e45;
      --trar-0: #004b9b;
      --trar-1: #00816d;
      --trar-2: #475569;

      --trend-good: #065f46;
      --trend-good-bg: #ecfdf5;
      --trend-good-border: #a7f3d0;
      --trend-bad: #9f1239;
      --trend-bad-bg: #fff1f2;
      --trend-bad-border: #fecdd3;
      --trend-neutral: #475569;
      --trend-neutral-bg: #f1f5f9;
      --trend-neutral-border: #e2e8f0;

      --grid-line: rgba(148, 163, 184, 0.22);
      --grid-zero: rgba(71, 85, 105, 0.42);
      --axis-text: #55647a;
      --hover-band: rgba(0, 75, 155, 0.065);
      --spring: cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* Couleurs rubriques Baromètre (landing.css & topic-header.css) */
    .chart-module[data-topic="entreprises"] {
      --topic-accent: #00816d;
      --topic-tint: #e6f5f2;
      --topic-highlight: #ccece6;
    }
    .chart-module[data-topic="emploi"] {
      --topic-accent: #c95416;
      --topic-tint: #fff0e5;
      --topic-highlight: #ffe1cc;
    }

    * { box-sizing: border-box; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
    [hidden] { display: none !important; }
    body {
      margin: 0;
      font: 400 14px/1.55 var(--font-sans);
      color: var(--ink);
      background: var(--page-bg);
    }
    button, select { font: inherit; color: inherit; }
    button { cursor: pointer; }
    :focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }

    /* =====================================================================
       WORKSPACE TOP BAR
       ===================================================================== */
    .workspace-bar {
      position: sticky;
      top: 0;
      z-index: 60;
      background: rgba(255, 255, 255, 0.95);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid #dfe6f2;
    }
    .workspace-inner {
      width: min(1440px, calc(100% - 32px));
      margin: 0 auto;
      padding: 10px 0;
      display: grid;
      gap: 9px;
    }
    .workspace-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .brand-cluster {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-cluster img {
      height: 22px;
      width: auto;
      display: block;
    }
    .brand-tag {
      padding-left: 12px;
      border-left: 1px solid #d7e0ee;
      font: 700 13px/1.2 var(--font-display);
      color: var(--navy);
      letter-spacing: -0.02em;
    }
    .brand-sub {
      font: 500 11px/1.2 var(--font-sans);
      color: var(--muted);
      margin-left: 6px;
    }
    .variant-tabs {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
    }
    .variant-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 30px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid #dce5f2;
      background: #f8fafd;
      color: #334155;
      font: 600 12px/1 var(--font-sans);
      white-space: nowrap;
      transition: all 140ms var(--spring);
    }
    .variant-pill:hover {
      border-color: #94a3b8;
      background: #ffffff;
      color: var(--ink);
    }
    .variant-pill.is-active {
      background: var(--navy);
      border-color: var(--navy);
      color: #ffffff;
    }
    .variant-pill .pill-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      flex: none;
    }
    .controls-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding-top: 8px;
      border-top: 1px solid #edf1f8;
    }
    .indicator-tabs {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
    }
    .indicator-tab {
      height: 30px;
      padding: 0 11px;
      border-radius: 7px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--muted);
      font: 600 12px/1 var(--font-sans);
      transition: all 130ms ease;
    }
    .indicator-tab:hover { background: #f1f5f9; color: var(--ink); }
    .indicator-tab.is-active { background: #e4ebf5; color: var(--navy); }
    .indicator-tab:disabled { opacity: 0.45; cursor: default; }
    .compare-toggle {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 30px;
      padding: 0 12px;
      border-radius: 7px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: var(--navy);
      font: 600 12px/1 var(--font-sans);
    }
    .compare-toggle[aria-pressed="true"] {
      background: var(--navy);
      border-color: var(--navy);
      color: #ffffff;
    }

    /* =====================================================================
       BRIEFING BANNER
       ===================================================================== */
    .stage-wrap {
      width: min(1440px, calc(100% - 32px));
      margin: 18px auto 64px;
    }
    .variant-brief {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
      padding: 13px 18px;
      border-radius: 12px;
      background: #ffffff;
      border: 1px solid var(--line);
    }
    .variant-brief-title {
      font: 700 14px/1.3 var(--font-display);
      letter-spacing: -0.02em;
      color: var(--ink);
      margin: 0 0 2px;
    }
    .variant-brief-desc {
      margin: 0;
      font-size: 12.5px;
      color: var(--muted);
    }
    .palette-swatches {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .swatch-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: 500 11px/1 var(--font-sans);
      color: var(--muted);
      padding: 5px 10px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: #f8fafd;
    }
    .swatch-dot { width: 8px; height: 8px; border-radius: 50%; }
    .modules-stack { display: grid; gap: 26px; }

    /* =====================================================================
       MODULE SHELL + VARIANT STRUCTURAL DIFFERENCES
       ===================================================================== */
    .chart-module {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 360px;
      background: #ffffff;
      border: 1px solid var(--line);
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 12px 30px rgba(20, 32, 57, 0.045);
    }

    /* V2: Cardless pure editorial */
    [data-variant="v2"] { --page-bg: #ffffff; }
    [data-variant="v2"] .variant-brief {
      border: 0;
      border-bottom: 1px solid var(--line);
      border-radius: 0;
      padding: 8px 0 12px;
    }
    [data-variant="v2"] .chart-module {
      border: 0;
      border-top: 2px solid var(--navy);
      border-bottom: 1px solid var(--line);
      border-radius: 0;
      box-shadow: none;
      background: transparent;
      grid-template-columns: minmax(0, 1fr) 348px;
    }
    [data-variant="v2"] .module-main { padding: 22px 28px 20px 0; }
    [data-variant="v2"] .module-rail {
      padding: 22px 0 20px 28px;
      background: transparent;
      border-left: 1px solid var(--line);
    }

    .module-main {
      padding: 22px 24px 18px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 13px;
    }
    .module-rail {
      padding: 22px;
      min-width: 0;
      background: var(--surface-soft);
      border-left: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      gap: 15px;
    }

    /* V3 Dock Capsule & V4 Compact & V5 Tinted Header Band */
    [data-variant="v3"] .module-rail { background: #ffffff; }
    [data-variant="v4"] .module-rail { padding: 18px 20px; gap: 12px; background: #f8fafd; }
    [data-variant="v5"] .module-rail { padding: 0; gap: 0; background: #ffffff; }

    /* =====================================================================
       LEFT COLUMN: CHRONO AUGMENTÉ CHART
       ===================================================================== */
    .module-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .module-title-group { min-width: 0; }
    .module-kicker {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font: 600 11.5px/1.2 var(--font-sans);
      color: var(--muted);
      margin-bottom: 4px;
    }
    .module-kicker-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--topic-accent);
    }
    .module-title {
      margin: 0;
      font: 800 20px/1.2 var(--font-display);
      letter-spacing: -0.03em;
      color: var(--ink);
    }
    .chrono-toolbar {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chrono-presets {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 3px;
      border-radius: 8px;
      background: #f1f5f9;
      border: 1px solid var(--line);
    }
    .chrono-btn {
      height: 24px;
      padding: 0 9px;
      border-radius: 5px;
      border: 0;
      background: transparent;
      color: var(--muted);
      font: 600 11.5px/1 var(--font-sans);
      transition: all 120ms ease;
    }
    .chrono-btn:hover { color: var(--ink); }
    .chrono-btn.is-active {
      background: var(--navy);
      color: #ffffff;
    }
    .chip-toggle {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 30px;
      padding: 0 11px;
      border-radius: 8px;
      border: 1px solid var(--line-strong);
      background: #ffffff;
      color: var(--muted);
      font: 600 11.5px/1 var(--font-sans);
    }
    .chip-toggle[aria-pressed="true"] {
      background: var(--primary);
      border-color: var(--primary);
      color: #ffffff;
    }
    .pin-reset-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 30px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid #f59e0b;
      background: #fffbeb;
      color: #92400e;
      font: 600 11.5px/1 var(--font-sans);
    }
    .pin-reset-btn:hover { background: #fef3c7; }

    .module-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .sector-select-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .sector-select-label {
      font: 600 11.5px/1 var(--font-sans);
      color: var(--muted);
      white-space: nowrap;
    }
    .sector-select {
      max-width: 310px;
      height: 33px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--line-strong);
      background: #ffffff;
      color: var(--ink);
      font: 500 12.5px/31px var(--font-sans);
      text-overflow: ellipsis;
    }
    .mode-pills {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 3px;
      padding: 3px;
      border-radius: 9px;
      background: #f1f5f9;
      border: 1px solid var(--line);
    }
    .mode-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 27px;
      padding: 0 11px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--muted);
      font: 600 12px/1 var(--font-sans);
      white-space: nowrap;
      transition: all 130ms ease;
    }
    .mode-btn:hover { color: var(--ink); }
    .mode-btn.is-active {
      background: var(--navy);
      color: #ffffff;
      box-shadow: 0 1px 3px rgba(15, 28, 53, 0.14);
    }
    .mode-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }

    /* SVG Plot */
    .plot-wrap { position: relative; width: 100%; }
    .plot-svg { display: block; width: 100%; height: auto; overflow: visible; }
    .plot-svg text { font-family: var(--font-mono); user-select: none; }

    /* NEW LIGHT CURSOR PILL (Black text, Period :, colored variation) */
    .cursor-pill {
      position: absolute;
      z-index: 15;
      pointer-events: none;
      top: 0;
      display: inline-flex;
      align-items: baseline;
      gap: 5px;
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.97);
      border: 1px solid #d5dfeb;
      box-shadow: 0 6px 18px rgba(15, 28, 53, 0.09);
      color: #0f1c35;
      font: 600 12px/1.2 var(--font-sans);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      opacity: 0;
      transition: opacity 80ms ease;
    }
    .cursor-pill.is-visible { opacity: 1; }
    .cursor-pill-period { font-weight: 700; color: #0f1c35; }
    .cursor-pill-val { font-weight: 700; color: #0f1c35; }
    .cursor-pill-delta { font-weight: 700; }
    .cursor-pill-delta[data-tone="good"] { color: #047857; }
    .cursor-pill-delta[data-tone="bad"] { color: #be123c; }
    .cursor-pill-delta[data-tone="neutral"] { color: #475569; }

    /* Legend */
    .chart-legend {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 12px;
      color: var(--muted);
    }
    .legend-items { display: flex; align-items: center; flex-wrap: wrap; gap: 14px; }
    .legend-item { display: inline-flex; align-items: center; gap: 7px; font-weight: 500; }
    .legend-line { width: 18px; height: 3px; border-radius: 2px; }
    .legend-line.is-dashed {
      background: repeating-linear-gradient(90deg, currentColor 0 5px, transparent 5px 8px);
      height: 2.5px;
    }
    .legend-square { width: 10px; height: 10px; border-radius: 2px; }
    .ghost-legend-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 9px;
      border-radius: 999px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      color: #92400e;
      font: 600 11px/1.3 var(--font-sans);
    }
    .chrono-tip { font-size: 11px; color: var(--muted-soft); }

    /* Below-graph Action Bar */
    .chart-footer-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding-top: 11px;
      border-top: 1px solid var(--line);
    }
    .chart-source-note { margin: 0; font-size: 11.5px; color: var(--muted-soft); max-width: 480px; }
    .chart-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-left: auto; }
    .chart-action-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      height: 34px;
      padding: 0 13px;
      border: 1px solid var(--line-strong);
      border-radius: 8px;
      background: #ffffff;
      color: var(--ink);
      font: 600 12px/1 var(--font-sans);
      text-decoration: none;
      transition: background-color 140ms ease, border-color 140ms ease;
    }
    .chart-action-btn:hover { background: #f8fafd; border-color: var(--primary); }
    .chart-action-btn svg {
      width: 14px; height: 14px; flex: none;
      stroke: currentColor; fill: none; stroke-width: 1.9;
      stroke-linecap: round; stroke-linejoin: round;
    }
    .chart-action-btn .chevron-icon { transition: transform 180ms ease; }
    .chart-action-btn[aria-expanded="true"] .chevron-icon { transform: rotate(180deg); }
    .chart-action-btn--opendata { color: var(--primary); border-color: rgba(0, 75, 155, 0.28); }

    /* Expandable Data Drawer */
    .values-drawer { border: 1px solid var(--line); border-radius: 8px; background: #ffffff; overflow: hidden; }
    .values-drawer-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 8px 12px; background: #f8fafd; border-bottom: 1px solid var(--line);
      font-size: 11.5px; color: var(--muted);
    }
    .csv-copy-btn {
      height: 26px; padding: 0 10px; border-radius: 6px;
      border: 1px solid var(--line-strong); background: #ffffff; color: var(--ink);
      font: 600 11px/1 var(--font-sans);
    }
    .values-scroll { max-height: 250px; overflow-y: auto; }
    .values-table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
    .values-table th, .values-table td { padding: 7px 12px; text-align: right; border-bottom: 1px solid var(--line); }
    .values-table th:first-child, .values-table td:first-child { text-align: left; color: var(--muted); font-weight: 500; }
    .values-table thead th { position: sticky; top: 0; background: #f8fafd; color: var(--muted); font: 600 11px/1.2 var(--font-sans); z-index: 1; }

    /* =====================================================================
       SHARED RIGHT PANEL PRIMITIVES (BAROMÈTRE & LANDING DESIGN LANGUAGE)
       ===================================================================== */
    .rail-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 11px;
      border-bottom: 1px solid var(--line);
    }
    .rail-topic-badge {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .rail-topic-num {
      font: 800 13px/1 var(--font-display);
      color: var(--topic-accent);
      letter-spacing: -0.04em;
      font-variant-numeric: tabular-nums;
    }
    .rail-topic-label {
      font: 700 11.5px/1.2 var(--font-display);
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rail-period-pill {
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--topic-tint);
      color: var(--topic-accent);
      font: 700 11.5px/1.1 var(--font-sans);
      font-variant-numeric: tabular-nums;
    }
    .rail-period-pill.is-scrubbing {
      background: var(--topic-accent);
      color: #ffffff;
    }

    /* V3 Capsule Dock Header */
    .rail-dock-capsule {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 5px 4px 12px;
      border-radius: 999px;
      background: #f3f6fb;
      border: 1px solid #dce5f2;
      box-shadow: inset 0 1px 2px rgba(15, 28, 53, 0.04);
    }
    .rail-dock-scope {
      font: 600 11.5px/1.2 var(--font-sans);
      color: var(--muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .rail-dock-period {
      flex: none;
      padding: 6px 12px;
      border-radius: 999px;
      background: #ffffff;
      border: 1px solid #dce5f2;
      color: var(--ink);
      font: 700 11.5px/1 var(--font-sans);
      font-variant-numeric: tabular-nums;
      box-shadow: 0 2px 6px rgba(15, 28, 53, 0.05);
    }
    .rail-dock-period.is-scrubbing {
      background: var(--topic-accent);
      border-color: var(--topic-accent);
      color: #ffffff;
    }

    /* V5 Tinted Hero Band */
    .v5-hero-band {
      padding: 20px 22px 16px;
      background: linear-gradient(135deg, var(--topic-tint) 0%, #ffffff 85%);
      border-bottom: 1px solid var(--line);
      display: grid;
      gap: 10px;
    }
    .v5-rail-body {
      padding: 16px 22px 20px;
      display: flex;
      flex-direction: column;
      gap: 15px;
    }

    /* KPI Blocks */
    .kpi-stack { display: grid; gap: 0; }
    .kpi-block {
      padding: 12px 0;
      border-bottom: 1px solid var(--line);
    }
    .kpi-block:first-child { padding-top: 0; }
    .kpi-block:last-child { padding-bottom: 12px; }

    [data-variant="v3"] .kpi-block {
      padding: 4px 0 12px 12px;
      border-bottom: 0;
      border-left: 3px solid var(--topic-accent);
      margin-bottom: 12px;
    }
    [data-variant="v3"] .kpi-block:last-child { margin-bottom: 0; padding-bottom: 4px; }

    [data-variant="v4"] .kpi-block { padding: 9px 0; }

    .kpi-label {
      display: inline-block;
      font: 600 12px/1.35 var(--font-sans);
      color: var(--muted);
      margin-bottom: 4px;
    }
    [data-variant="v1"] .kpi-block:first-child .kpi-label {
      color: var(--ink);
      font-weight: 700;
      background: linear-gradient(180deg, transparent 70%, var(--topic-highlight) 70%, var(--topic-highlight) 96%, transparent 96%);
    }
    .kpi-value {
      font: 800 31px/1.05 var(--font-display);
      letter-spacing: -0.035em;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }
    [data-variant="v2"] .kpi-value { font-size: 33px; letter-spacing: -0.04em; }
    [data-variant="v4"] .kpi-value { font-size: 26px; }
    .kpi-subnote {
      margin-top: 4px;
      font-size: 12px;
      color: var(--muted);
    }

    /* Pill Deltas matching indicator-charts.css */
    .kpi-deltas {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
      margin-top: 9px;
    }
    .kpi-inline-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .kpi-deltas--stacked {
      margin-top: 0;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
    }
    .delta-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 9px;
      border-radius: 999px;
      border: 1px solid var(--trend-neutral-border);
      background: var(--trend-neutral-bg);
      color: var(--trend-neutral);
      font: 600 11.5px/1.2 var(--font-sans);
      font-variant-numeric: tabular-nums;
    }
    .delta-pill svg {
      width: 12px;
      height: 12px;
      flex: none;
      stroke: currentColor;
      fill: none;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .delta-pill[data-tone="good"] {
      background: var(--trend-good-bg);
      color: var(--trend-good);
      border-color: var(--trend-good-border);
    }
    .delta-pill[data-tone="bad"] {
      background: var(--trend-bad-bg);
      color: var(--trend-bad);
      border-color: var(--trend-bad-border);
    }
    .delta-prefix { font-weight: 500; opacity: 0.85; }

    /* Min/Max Range Bar */
    .range-gauge { margin-top: 9px; display: grid; gap: 4px; }
    .range-track {
      position: relative;
      height: 5px;
      border-radius: 999px;
      background: #e6ecf5;
    }
    .range-fill {
      position: absolute;
      left: 0; top: 0; bottom: 0;
      border-radius: 999px;
      background: var(--topic-accent);
      transition: width 110ms ease;
    }
    .range-labels {
      display: flex;
      justify-content: space-between;
      font: 500 10.5px/1.1 var(--font-sans);
      font-variant-numeric: tabular-nums;
      color: var(--muted-soft);
    }

    /* Dynamic Synthesis Note */
    .rail-synthesis {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      padding: 10px 12px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      font-size: 12.5px;
      line-height: 1.48;
      color: var(--muted);
    }
    .rail-synthesis svg {
      width: 15px; height: 15px; flex: none; margin-top: 2px;
      color: var(--topic-accent);
      stroke: currentColor; fill: none; stroke-width: 1.9;
      stroke-linecap: round; stroke-linejoin: round;
    }

    /* Ranking Sections (5 styles) */
    .ranking-section { display: flex; flex-direction: column; gap: 9px; }
    .ranking-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .ranking-title {
      margin: 0;
      font: 700 12.5px/1.3 var(--font-display);
      letter-spacing: -0.015em;
      color: var(--ink);
    }
    .ranking-meta {
      font: 600 11px/1.2 var(--font-sans);
      color: var(--muted-soft);
      white-space: nowrap;
    }
    .ranking-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 5px;
    }

    /* Base Ranking Button */
    .ranking-row-btn {
      width: 100%;
      display: grid;
      grid-template-columns: 20px minmax(0, 1fr) auto;
      align-items: center;
      gap: 9px;
      padding: 8px 9px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      text-align: left;
      transition: background-color 150ms var(--spring), border-color 150ms var(--spring), transform 150ms var(--spring);
    }

    /* V1: Landing reading-link style */
    [data-variant="v1"] .ranking-row-btn {
      background: #ffffff;
      border-color: #dce5f3;
    }
    [data-variant="v1"] .ranking-row-btn:hover {
      border-color: var(--topic-accent);
      background: var(--topic-tint);
      transform: translateY(-1px);
    }
    [data-variant="v1"] .ranking-row-btn.is-selected {
      border-color: var(--topic-accent);
      background: var(--topic-tint);
    }

    /* V2: Cardless with oversized landing topic-index numbers */
    [data-variant="v2"] .ranking-row-btn {
      grid-template-columns: 28px minmax(0, 1fr) auto;
      padding: 8px 4px;
      border: 0;
      border-bottom: 1px solid var(--line);
      border-radius: 0;
    }
    [data-variant="v2"] .ranking-row-btn:hover { background: #f8fafd; }
    [data-variant="v2"] .ranking-row-btn.is-selected { background: var(--topic-tint); padding-inline: 6px; }
    [data-variant="v2"] .ranking-num {
      font: 800 18px/1 var(--font-display);
      letter-spacing: -0.05em;
      color: var(--topic-accent);
      opacity: 0.34;
    }
    [data-variant="v2"] .ranking-row-btn:hover .ranking-num,
    [data-variant="v2"] .ranking-row-btn.is-selected .ranking-num { opacity: 0.9; }

    /* V3: Clean bordered pill-cards like reading-link.details */
    [data-variant="v3"] .ranking-row-btn {
      background: #ffffff;
      border-color: #e4ebf5;
      border-radius: 10px;
      padding: 9px 11px;
    }
    [data-variant="v3"] .ranking-row-btn:hover,
    [data-variant="v3"] .ranking-row-btn.is-selected {
      border-color: var(--topic-accent);
      background: var(--topic-tint);
    }

    /* V4: Soft full-row background proportion fills */
    [data-variant="v4"] .ranking-list { gap: 4px; }
    [data-variant="v4"] .ranking-row-btn {
      border-color: #e8eef6;
      border-radius: 8px;
      padding: 7px 9px;
    }
    [data-variant="v4"] .ranking-row-btn:hover { border-color: var(--topic-accent); }

    /* V5: Rounded square tinted rank badges (Landing .topic-icon spirit) */
    [data-variant="v5"] .ranking-row-btn {
      grid-template-columns: 26px minmax(0, 1fr) auto;
      padding: 7px 6px;
      border-bottom: 1px solid #edf1f8;
      border-radius: 8px;
    }
    [data-variant="v5"] .ranking-row-btn:hover,
    [data-variant="v5"] .ranking-row-btn.is-selected { background: var(--topic-tint); }
    [data-variant="v5"] .ranking-num {
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: var(--topic-tint);
      color: var(--topic-accent);
      font: 800 11px/1 var(--font-display);
    }
    [data-variant="v5"] .ranking-row-btn.is-selected .ranking-num {
      background: var(--topic-accent);
      color: #ffffff;
    }

    .ranking-num {
      font: 700 11.5px/1 var(--font-sans);
      font-variant-numeric: tabular-nums;
      color: var(--muted-soft);
      text-align: center;
    }
    .ranking-main { min-width: 0; display: grid; gap: 3px; }
    .ranking-label-line { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
    .ranking-code {
      flex: none;
      padding: 2px 6px;
      border-radius: 5px;
      background: var(--topic-tint);
      color: var(--topic-accent);
      font: 700 10px/1.25 var(--font-sans);
      font-variant-numeric: tabular-nums;
    }
    .ranking-name {
      font: 600 12px/1.32 var(--font-sans);
      color: var(--ink);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .ranking-sub {
      font: 500 11px/1.2 var(--font-sans);
      color: var(--muted-soft);
      font-variant-numeric: tabular-nums;
    }
    .ranking-bar-track {
      height: 3px;
      width: 100%;
      border-radius: 999px;
      background: #e6ecf5;
      overflow: hidden;
      margin-top: 2px;
    }
    .ranking-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--topic-accent);
      opacity: 0.72;
    }
    .ranking-figures {
      text-align: right;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
      display: grid;
      gap: 2px;
    }
    .ranking-val {
      font: 700 12.5px/1.2 var(--font-display);
      color: var(--ink);
    }
    .ranking-yoy {
      font: 600 11px/1.15 var(--font-sans);
      color: var(--muted);
    }
    .ranking-yoy[data-tone="good"] { color: var(--trend-good); }
    .ranking-yoy[data-tone="bad"] { color: var(--trend-bad); }

    /* DPAE Stacked Contract Share Bar */
    .contract-share-card {
      padding: 10px 12px;
      border-radius: 10px;
      background: #ffffff;
      border: 1px solid var(--line);
      display: grid;
      gap: 8px;
    }
    .contract-share-title {
      font: 700 11px/1.2 var(--font-display);
      color: var(--muted);
    }
    .contract-share-bar {
      display: flex;
      height: 8px;
      border-radius: 999px;
      overflow: hidden;
      gap: 2px;
    }
    .contract-share-seg { height: 100%; }
    .contract-share-legend {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      font: 600 11px/1.2 var(--font-sans);
      font-variant-numeric: tabular-nums;
    }

    @media (max-width: 1080px) {
      .chart-module { grid-template-columns: 1fr !important; }
      .module-rail {
        border-left: 0 !important;
        border-top: 1px solid var(--line);
        padding: 20px 22px !important;
      }
      [data-variant="v2"] .module-main,
      [data-variant="v2"] .module-rail { padding: 20px 0 !important; }
      [data-variant="v5"] .module-rail { padding: 0 !important; }
    }
  </style>
</head>
<body data-variant="v1">
  <header class="workspace-bar">
    <div class="workspace-inner">
      <div class="workspace-row">
        <div class="brand-cluster">
          <img src="__LOGO_URI__" alt="Urssaf">
          <span class="brand-tag">Refonte des graphiques · Chrono Augmenté<span class="brand-sub">5 variantes du panneau droit alignées Panorama / Baromètre</span></span>
        </div>
        <nav class="variant-tabs" id="variantTabs" aria-label="Variantes du panneau droit"></nav>
      </div>
      <div class="controls-row">
        <div class="indicator-tabs" id="indicatorTabs" role="tablist" aria-label="Indicateurs"></div>
        <button type="button" class="compare-toggle" id="compareToggle" aria-pressed="false">
          <span>Comparer les 6 graphiques</span>
        </button>
      </div>
    </div>
  </header>

  <main class="stage-wrap">
    <section class="variant-brief" id="variantBrief" aria-live="polite"></section>
    <div class="modules-stack" id="modulesStack"></div>
  </main>

  <script>
    __D3_SOURCE__
  </script>
  <script>
    const MOCKUP_DATA = __PAYLOAD_JSON__;

    const VARIANTS = [
      {
        id: "v1",
        tab: "V1 · Panorama Rubrique",
        title: "V1 · Panorama Rubrique — ADN Page d’accueil Urssaf",
        desc: "Panneau droit fidèle aux cartes du Panorama (#f8fafd, badge rubrique 02/03, titre souligné façon marqueur, pilules d’évolution à flèches et classement cliquable façon liens d’accès).",
      },
      {
        id: "v2",
        tab: "V2 · Sans Cartes Éditorial",
        title: "V2 · En Bref Sans Cartes — Architecture pure & index éditoriaux",
        desc: "0 carte, 0 ombre, 0 fond teinté : un filet supérieur Marine, un séparateur vertical net et le classement numéroté avec les grands chiffres d’index (01–05) de la page d’accueil.",
      },
      {
        id: "v3",
        tab: "V3 · Dock Capsule & Fiches",
        title: "V3 · Dock Capsule & Fiches — Style en-tête Baromètre",
        desc: "Reprend la capsule segmentée de l’en-tête produit en haut du panneau, un filet d’accent vertical devant le chiffre clé, et des fiches blanches bordées pour chaque secteur.",
      },
      {
        id: "v4",
        tab: "V4 · Synthèse Compacte",
        title: "V4 · Synthèse Compacte — Densité En Bref & barres de fond",
        desc: "Chiffres en ligne (valeur à gauche, évolutions empilées à droite), encart d’analyse avec icône info et classement à barres proportionnelles intégrées en arrière-plan.",
      },
      {
        id: "v5",
        tab: "V5 · Bandeau Teinté",
        title: "V5 · Bandeau Teinté & Badges Rubrique — Hiérarchie renforcée",
        desc: "L’indicateur principal est mis en majesté dans un bandeau dégradé aux couleurs de la rubrique, suivi du classement à pastilles carrées arrondies.",
      },
    ];

    const INDICATORS = [
      { id: "pcol", short: "Procédures collectives" },
      { id: "dpae", short: "DPAE" },
      { id: "delai", short: "Délais de paiement" },
      { id: "trar", short: "Taux de reste à recouvrer" },
      { id: "effectifs", short: "Effectifs privés (IdF)" },
      { id: "masse", short: "Masse salariale (IdF)" },
    ];

    const OPEN_DATA_URLS = {
      pcol: "https://open.urssaf.fr/explore/?q=procedures+collectives",
      dpae: "https://open.urssaf.fr/explore/?q=DPAE+declarations+prealables+embauche",
      delai: "https://open.urssaf.fr/explore/?q=delais+de+paiement+travailleurs+independants",
      trar: "https://open.urssaf.fr/explore/?q=taux+de+reste+a+recouvrer",
      effectifs: "https://open.urssaf.fr/explore/dataset/effectifs-salaries-et-masse-salariale-du-secteur-prive-par-region-x-na38/information/",
      masse: "https://open.urssaf.fr/explore/dataset/effectifs-salaries-et-masse-salariale-du-secteur-prive-par-region-x-na38/information/",
    };

    const appState = {
      variant: "v1",
      activeIndicator: "pcol",
      compareAll: false,
      modules: {
        pcol: { mode: "all", sector: "population-entiere", pinIndex: null, preset: "all", base100: false },
        dpae: { mode: "all", sector: "all", pinIndex: null, preset: "all", base100: false },
        delai: { mode: "all", sector: "ensemble", pinIndex: null, preset: "all", base100: false },
        trar: { mode: "j90", sector: "tous-secteurs", pinIndex: null, preset: "all", base100: false },
        effectifs: { mode: "all", sector: "population-entiere", pinIndex: null, preset: "all", base100: false },
        masse: { mode: "all", sector: "population-entiere", pinIndex: null, preset: "all", base100: false },
      },
    };

    /* =====================================================================
       FORMATTING & SVG ICON HELPERS
       ===================================================================== */
    const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
    const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

    function frNum(val, decimals = 0) {
      if (val == null || !Number.isFinite(Number(val))) return "—";
      const n = Number(val);
      if (decimals === 0) return nf0.format(n);
      if (decimals === 1) return nf1.format(n);
      return nf2.format(n);
    }

    function fmtQuarter(dateStr) {
      const y = dateStr.slice(0, 4);
      const m = parseInt(dateStr.slice(5, 7), 10);
      return `T${Math.ceil(m / 3)} ${y}`;
    }

    function fmtMonth(dateStr) {
      const y = dateStr.slice(0, 4);
      const m = parseInt(dateStr.slice(5, 7), 10);
      return `${MONTHS_SHORT[m - 1]} ${y}`;
    }

    function fmtCompactCount(val) {
      if (val == null || !Number.isFinite(val)) return "—";
      if (Math.abs(val) >= 1e6) return `${frNum(val / 1e6, 2)} M`;
      if (Math.abs(val) >= 1e3) return `${frNum(val / 1e3, 1)} k`;
      return frNum(val, 0);
    }

    function fmtAxisCount(val) {
      if (Math.abs(val) >= 1e6) return `${frNum(val / 1e6, 1)} M`;
      if (Math.abs(val) >= 1e4) return `${frNum(val / 1e3, 0)} k`;
      return frNum(val, 0);
    }

    function fmtEurosCompact(val) {
      if (val == null || !Number.isFinite(val)) return "—";
      if (Math.abs(val) >= 1e9) return `${frNum(val / 1e9, 1)} Md€`;
      if (Math.abs(val) >= 1e6) return `${frNum(val / 1e6, 1)} M€`;
      if (Math.abs(val) >= 1e3) return `${frNum(val / 1e3, 0)} k€`;
      return `${frNum(val, 0)} €`;
    }

    function fmtAxisMillions(val) {
      if (val === 0) return "0 €";
      return `${frNum(val / 1e6, 0)} M€`;
    }

    function fmtSigned(val, unit = "%", decimals = 1) {
      if (val == null || !Number.isFinite(val)) return "—";
      const sign = val > 0 ? "+" : val < 0 ? "−" : "";
      return `${sign}${frNum(Math.abs(val), decimals)} ${unit}`;
    }

    function toneFromChange(val, polarity) {
      if (val == null || !Number.isFinite(val) || Math.abs(val) < 0.005 || polarity === "neutral") return "neutral";
      if (polarity === "inverse") return val > 0 ? "bad" : "good";
      return val > 0 ? "good" : "bad";
    }

    function cssVar(name) {
      return getComputedStyle(document.body).getPropertyValue(name).trim();
    }

    function el(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function arrowIcon(direction) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", direction === "up" ? "M12 19V5m-6 6 6-6 6 6" : direction === "down" ? "M12 5v14m-6-6 6 6 6-6" : "M5 12h14");
      svg.append(p);
      return svg;
    }

    function infoIcon() {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", "M12 11v5M12 8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0");
      svg.append(p);
      return svg;
    }

    function sliceByPreset(allPoints, preset, periodType) {
      if (!allPoints.length || preset === "all") return allPoints;
      if (preset === "post2021") {
        const idx = allPoints.findIndex(p => p.date >= "2021-01-01");
        return idx > 0 ? allPoints.slice(idx) : allPoints;
      }
      if (preset === "3y") {
        const count = periodType === "month" ? 36 : 12;
        return allPoints.slice(Math.max(0, allPoints.length - count));
      }
      return allPoints;
    }

    /* =====================================================================
       INDICATOR DESCRIPTOR BUILDER
       ===================================================================== */
    function buildIndicatorModel(id) {
      const st = appState.modules[id];
      const cPrimary = cssVar("--primary");
      const cSecondary = cssVar("--secondary");
      const cPos = cssVar("--pos-bar");
      const cNeg = cssVar("--neg-bar");
      const cTrar = [cssVar("--trar-0"), cssVar("--trar-1"), cssVar("--trar-2")];

      if (id === "pcol") {
        const d = MOCKUP_DATA.pcol;
        const points = d.series[st.mode]?.[st.sector] || [];
        const secObj = d.sectors.find(s => s.key === st.sector) || d.sectors[0];
        const modeObj = d.modes.find(m => m.id === st.mode) || d.modes[0];
        return {
          id,
          topic: "entreprises",
          topicNum: "02",
          topicLabel: "Santé des entreprises",
          kicker: `France entière · ${secObj.shortLabel}`,
          title: "Procédures collectives",
          chartType: "dual-line",
          polarity: "inverse",
          periodType: "quarter",
          formatPeriod: fmtQuarter,
          source: "Source : Urssaf · Entreprises employeuses, données brutes (NACE 17).",
          openDataUrl: OPEN_DATA_URLS.pcol,
          modes: d.modes.map(m => ({ id: m.id, label: m.label })),
          activeMode: st.mode,
          sectors: d.sectors,
          activeSector: st.sector,
          sectorLabel: "Secteur NACE 17",
          points,
          ghostSeriesFn: (key) => d.series[st.mode]?.[key] || null,
          ghostValueKey: "nb",
          series: [
            { key: "nb", label: "Nb de procédures", axisTitle: "Nb procédures", color: cPrimary, dashed: false, format: v => frNum(v, 0), pillFormat: v => frNum(v, 0), axisFormat: fmtAxisCount, yoyKey: "nb_yoy", qoqKey: "nb_qoq", deltaUnit: "%" },
            { key: "jobs", label: "Emplois menacés ou détruits", axisTitle: "Emplois menacés", color: cSecondary, dashed: true, format: v => frNum(v, 0), pillFormat: fmtCompactCount, axisFormat: fmtAxisCount, yoyKey: "jobs_yoy", qoqKey: "jobs_qoq", deltaUnit: "%" },
          ],
          kpis: [
            { title: "Nombre de procédures collectives", key: "nb", format: v => frNum(v, 0), yoyKey: "nb_yoy", qoqKey: "nb_qoq", qLabel: "Gliss. trim.", unit: "%", decimals: 1 },
            { title: "Emplois menacés ou détruits", key: "jobs", format: v => frNum(v, 0), yoyKey: "jobs_yoy", qoqKey: "jobs_qoq", qLabel: "Gliss. trim.", unit: "%", decimals: 1 },
          ],
          rankingTitle: `5 principaux secteurs (${modeObj.id === "all" ? "procédures" : modeObj.label.toLowerCase()})`,
          rankingRows: d.topSectors[st.mode] || [],
          rankingFormat: v => frNum(v, 0),
          rankingUnit: "%",
          rankingDecimals: 1,
        };
      }

      if (id === "dpae") {
        const d = MOCKUP_DATA.dpae;
        const modeObj = d.modes.find(m => m.id === st.mode) || d.modes[0];
        const points = d.points;
        const latest = points[points.length - 1];
        const sharePct = latest?.value ? (latest.long / latest.value) * 100 : null;
        const rows = latest
          ? d.modes.filter(m => m.id !== "all").map(m => ({
              key: m.id,
              code: m.id === "cdi" ? "CDI" : m.id === "cddlong" ? "+30J" : "−30J",
              label: m.label,
              value: latest[m.key],
              yoy: latest[`${m.key}_yoy`],
              valueKey: m.key,
            })).sort((a, b) => (b.value || 0) - (a.value || 0))
          : [];
        return {
          id,
          topic: "entreprises",
          topicNum: "02",
          topicLabel: "Santé des entreprises",
          kicker: `France entière · ${modeObj.label}`,
          title: "Déclarations préalables à l’embauche",
          chartType: "shared-line",
          polarity: "standard",
          periodType: "month",
          formatPeriod: fmtMonth,
          source: "Périmètre national : régions disponibles hors Mayotte · données CVS.",
          openDataUrl: OPEN_DATA_URLS.dpae,
          modes: d.modes.map(m => ({ id: m.id, label: m.label })),
          activeMode: st.mode,
          sectors: null,
          points,
          ghostSeriesFn: (key) => {
            const mObj = d.modes.find(m => m.id === key);
            if (!mObj) return null;
            return points.map(p => ({ date: p.date, ghostVal: p[mObj.key] }));
          },
          ghostValueKey: "ghostVal",
          series: [
            { key: modeObj.key, label: modeObj.label, axisTitle: "Nombre de DPAE", color: cPrimary, dashed: false, format: v => frNum(v, 0), pillFormat: fmtCompactCount, axisFormat: fmtAxisCount, yoyKey: `${modeObj.key}_yoy`, qoqKey: `${modeObj.key}_mom`, deltaUnit: "%" },
            { key: "long", label: "CDI et CDD +30J", axisTitle: "", color: cSecondary, dashed: true, format: v => frNum(v, 0), pillFormat: fmtCompactCount, axisFormat: fmtAxisCount, yoyKey: "long_yoy", qoqKey: "long_mom", deltaUnit: "%" },
          ],
          kpis: [
            { title: `DPAE · ${modeObj.label}`, key: modeObj.key, format: v => frNum(v, 0), yoyKey: `${modeObj.key}_yoy`, qoqKey: `${modeObj.key}_mom`, qLabel: "Gliss. mensuel", unit: "%", decimals: 1 },
            { title: "CDI et CDD +30J", key: "long", format: v => frNum(v, 0), subtextFn: pt => pt?.value ? `${frNum((pt.long / pt.value) * 100, 1)} % de l’ensemble des déclarations` : "", subtext: sharePct != null ? `${frNum(sharePct, 1)} % de l’ensemble des déclarations` : "", yoyKey: "long_yoy", qoqKey: "long_mom", qLabel: "Gliss. mensuel", unit: "%", decimals: 1 },
          ],
          rankingTitle: "Répartition par contrat",
          rankingRows: rows,
          rankingFormat: v => frNum(v, 0),
          rankingUnit: "%",
          rankingDecimals: 1,
          rankingSelectsMode: true,
          contractShares: latest ? [
            { label: "CDD −30J", value: latest.cddcourt, pct: (latest.cddcourt / latest.value) * 100, color: cPrimary },
            { label: "CDD +30J", value: latest.cddlong, pct: (latest.cddlong / latest.value) * 100, color: cSecondary },
            { label: "CDI", value: latest.cdi, pct: (latest.cdi / latest.value) * 100, color: "#64748b" },
          ] : null,
        };
      }

      if (id === "delai") {
        const d = MOCKUP_DATA.delai;
        const points = d.series[st.mode]?.[st.sector] || [];
        const secObj = d.sectors.find(s => s.key === st.sector) || d.sectors[0];
        return {
          id,
          topic: "entreprises",
          topicNum: "02",
          topicLabel: "Santé des entreprises",
          kicker: `France entière · ${secObj.shortLabel}`,
          title: "Accords de délais de paiement des indépendants",
          chartType: "dual-line",
          polarity: "neutral",
          periodType: "quarter",
          formatPeriod: fmtQuarter,
          source: "Source : Urssaf · Travailleurs indépendants, accords proactifs et sur demande.",
          openDataUrl: OPEN_DATA_URLS.delai,
          modes: d.modes.map(m => ({ id: m.id, label: m.label })),
          activeMode: st.mode,
          sectors: d.sectors,
          activeSector: st.sector,
          sectorLabel: "Secteur NACE 17",
          points,
          ghostSeriesFn: (key) => d.series[st.mode]?.[key] || null,
          ghostValueKey: "mt",
          extraColumn: { key: "duree", label: "Durée moy.", format: v => (v != null ? `${frNum(v, 1)} mois` : "—") },
          series: [
            { key: "nb", label: "Nb d’accords", axisTitle: "Nb d’accords", color: cPrimary, dashed: false, format: v => frNum(v, 0), pillFormat: fmtCompactCount, axisFormat: fmtAxisCount, yoyKey: "nb_yoy", qoqKey: "nb_qoq", deltaUnit: "%" },
            { key: "mt", label: "Montant accordé", axisTitle: "Montant accordé", color: cSecondary, dashed: true, format: fmtEurosCompact, pillFormat: fmtEurosCompact, axisFormat: fmtAxisMillions, yoyKey: "mt_yoy", qoqKey: "mt_qoq", deltaUnit: "%" },
          ],
          kpis: [
            { title: "Nombre d’accords de délais", key: "nb", format: v => frNum(v, 0), yoyKey: "nb_yoy", qoqKey: "nb_qoq", qLabel: "Gliss. trim.", unit: "%", decimals: 1 },
            { title: "Montant des délais accordés", key: "mt", format: fmtEurosCompact, yoyKey: "mt_yoy", qoqKey: "mt_qoq", qLabel: "Gliss. trim.", unit: "%", decimals: 1, subtextFn: pt => pt?.duree != null ? `Durée moyenne : ${frNum(pt.duree, 1)} mois` : "" },
          ],
          rankingTitle: "5 principaux secteurs (montants)",
          rankingRows: d.topSectors[st.mode] || [],
          rankingFormat: fmtEurosCompact,
          rankingSubFn: row => `${frNum(row.subCount, 0)} accords`,
          rankingUnit: "%",
          rankingDecimals: 1,
        };
      }

      if (id === "trar") {
        const d = MOCKUP_DATA.trar;
        const horizons = [
          { id: "j90", label: "À 90 jours", fullLabel: "90 jours après l’échéance", color: cTrar[0] },
          { id: "moisSuivant", label: "Mois suivant", fullLabel: "Fin du mois suivant", color: cTrar[1] },
          { id: "fin", label: "À l’échéance", fullLabel: "Fin du mois d’échéance", color: cTrar[2] },
        ];
        const activeH = horizons.find(h => h.id === st.mode) || horizons[0];
        const points = d.series[st.sector] || [];
        const secObj = d.sectors.find(s => s.key === st.sector) || d.sectors[0];
        const rankBlock = d.rankings[activeH.id] || { date: "", rows: [] };
        return {
          id,
          topic: "entreprises",
          topicNum: "02",
          topicLabel: "Santé des entreprises",
          kicker: `France entière · ${secObj.shortLabel}`,
          title: "Taux de reste à recouvrer",
          chartType: "single-rate",
          polarity: "inverse",
          periodType: "month",
          formatPeriod: fmtMonth,
          source: "Source : Urssaf · Taux brut en % des cotisations exigibles (NACE 88).",
          openDataUrl: OPEN_DATA_URLS.trar,
          modes: horizons.map(h => ({ id: h.id, label: h.label, dotColor: h.color })),
          activeMode: activeH.id,
          sectors: d.sectors,
          activeSector: st.sector,
          sectorLabel: "Secteur (NACE 88)",
          points: points.filter(p => p[activeH.id] != null),
          ghostSeriesFn: (key) => (d.series[key] || []).filter(p => p[activeH.id] != null),
          ghostValueKey: activeH.id,
          series: [
            { key: activeH.id, label: `${activeH.label} (${secObj.shortLabel})`, axisTitle: `${activeH.fullLabel} (%)`, color: activeH.color, dashed: false, format: v => `${frNum(v, 2)} %`, pillFormat: v => `${frNum(v, 2)} %`, axisFormat: v => `${frNum(v, 0)} %`, yoyKey: `${activeH.id}_yoy`, qoqKey: `${activeH.id}_mom`, deltaUnit: "pt", areaFill: true },
          ],
          kpis: [
            { title: activeH.fullLabel, key: activeH.id, format: v => `${frNum(v, 2)} %`, yoyKey: `${activeH.id}_yoy`, qoqKey: `${activeH.id}_mom`, qLabel: "Gliss. mensuel", unit: "pt", decimals: 2 },
          ],
          rankingTitle: "5 taux sectoriels les plus élevés",
          rankingMetaOverride: rankBlock.date ? fmtMonth(rankBlock.date) : "",
          rankingRows: rankBlock.rows,
          rankingFormat: v => `${frNum(v, 2)} %`,
          rankingUnit: "pt",
          rankingDecimals: 2,
        };
      }

      if (id === "effectifs") {
        const d = MOCKUP_DATA.idf;
        const points = d.series[st.sector] || [];
        const secObj = d.sectors.find(s => s.key === st.sector) || d.sectors[0];
        return {
          id,
          topic: "emploi",
          topicNum: "03",
          topicLabel: "Conjoncture de l’emploi",
          kicker: `Île-de-France · ${secObj.shortLabel}`,
          title: "Effectifs salariés privés hors agricole",
          chartType: "combo-bar-line",
          polarity: "standard",
          periodType: "quarter",
          formatPeriod: fmtQuarter,
          source: "Source : Urssaf · Données corrigées des variations saisonnières (CVS).",
          openDataUrl: OPEN_DATA_URLS.effectifs,
          modes: null,
          sectors: d.sectors,
          activeSector: st.sector,
          sectorLabel: "Secteur NA28i",
          points,
          ghostSeriesFn: (key) => d.series[key] || null,
          ghostValueKey: "eff",
          series: [
            { key: "eff_yoy", label: "Glissement annuel (barres)", axisTitle: "Glissement annuel (%)", color: cPos, negColor: cNeg, format: v => fmtSigned(v, "%", 1), pillFormat: v => fmtSigned(v, "%", 1), axisFormat: v => `${frNum(v, 0)} %`, isBar: true },
            { key: "eff", label: "Niveau des effectifs", axisTitle: "Effectifs (millions)", color: cPrimary, format: fmtCompactCount, pillFormat: fmtCompactCount, axisFormat: v => `${frNum(v / 1e6, 2)} M`, yoyKey: "eff_yoy", qoqKey: "eff_qoq", deltaUnit: "%" },
          ],
          kpis: [
            { title: "Niveau des effectifs privés", key: "eff", format: fmtCompactCount, yoyKey: "eff_yoy", qoqKey: "eff_qoq", qLabel: "Gliss. trim.", unit: "%", decimals: 1 },
          ],
          synthesisFn: pt => {
            if (!pt || pt.eff_yoy == null) return "";
            if (pt.eff_qoq < 0 && pt.eff_yoy < 0) return "Le repli trimestriel prolonge le recul sur un an : la tendance reste défavorable.";
            if (pt.eff_qoq > 0 && pt.eff_yoy > 0) return "La hausse trimestrielle confirme la progression sur un an : la dynamique reste favorable.";
            return "Évolution contrastée entre le rythme trimestriel et le glissement annuel.";
          },
          rankingTitle: "5 principaux secteurs (effectifs)",
          rankingRows: d.topEffectifs,
          rankingFormat: fmtCompactCount,
          rankingUnit: "%",
          rankingDecimals: 1,
        };
      }

      // masse
      const d = MOCKUP_DATA.idf;
      const points = d.series[st.sector] || [];
      const secObj = d.sectors.find(s => s.key === st.sector) || d.sectors[0];
      return {
        id: "masse",
        topic: "emploi",
        topicNum: "03",
        topicLabel: "Conjoncture de l’emploi",
        kicker: `Île-de-France · ${secObj.shortLabel}`,
        title: "Masse salariale du secteur privé hors agricole",
        chartType: "combo-bar-line",
        polarity: "standard",
        periodType: "quarter",
        formatPeriod: fmtQuarter,
        source: "Source : Urssaf · Données corrigées des variations saisonnières (CVS).",
        openDataUrl: OPEN_DATA_URLS.masse,
        modes: null,
        sectors: d.sectors,
        activeSector: st.sector,
        sectorLabel: "Secteur NA28i",
        points,
        ghostSeriesFn: (key) => d.series[key] || null,
        ghostValueKey: "masse",
        series: [
          { key: "masse_yoy", label: "Glissement annuel (barres)", axisTitle: "Glissement annuel (%)", color: cPos, negColor: cNeg, format: v => fmtSigned(v, "%", 1), pillFormat: v => fmtSigned(v, "%", 1), axisFormat: v => `${frNum(v, 0)} %`, isBar: true },
          { key: "masse", label: "Niveau de masse salariale", axisTitle: "Masse salariale (Md€)", color: cPrimary, format: fmtEurosCompact, pillFormat: fmtEurosCompact, axisFormat: v => `${frNum(v / 1e9, 1)} Md€`, yoyKey: "masse_yoy", qoqKey: "masse_qoq", deltaUnit: "%" },
        ],
        kpis: [
          { title: "Niveau de la masse salariale privée", key: "masse", format: fmtEurosCompact, yoyKey: "masse_yoy", qoqKey: "masse_qoq", qLabel: "Gliss. trim.", unit: "%", decimals: 1 },
        ],
        synthesisFn: pt => {
          if (!pt || pt.masse_yoy == null) return "";
          if (pt.masse_qoq > 0 && pt.masse_yoy > 0) return "La hausse trimestrielle confirme la progression sur un an : la dynamique reste favorable.";
          if (pt.masse_qoq < 0 && pt.masse_yoy < 0) return "Le repli trimestriel prolonge la contraction annuelle de la masse salariale.";
          return "Évolution contrastée entre le rythme trimestriel et le glissement annuel.";
        },
        rankingTitle: "5 principaux secteurs (masse salariale)",
        rankingRows: d.topMasse,
        rankingFormat: fmtEurosCompact,
        rankingUnit: "%",
        rankingDecimals: 1,
      };
    }

    /* =====================================================================
       RIGHT PANEL RENDERERS (5 BAROMÈTRE/LANDING-COHERENT VARIANTS)
       ===================================================================== */
    function makeDeltaPill(prefix, val, unit, decimals, polarity) {
      const tone = toneFromChange(val, polarity);
      const pill = el("span", "delta-pill");
      pill.dataset.tone = tone;
      const dir = val == null || Math.abs(val) < 0.005 ? "flat" : val > 0 ? "up" : "down";
      pill.append(
        arrowIcon(dir),
        el("span", "delta-prefix", prefix + " :"),
        document.createTextNode(" " + fmtSigned(val, unit, decimals))
      );
      return pill;
    }

    function makeRangeGauge(kpi, val, allPoints) {
      if (!allPoints.length || val == null) return null;
      const vals = allPoints.map(p => p[kpi.key]).filter(v => v != null && Number.isFinite(v));
      if (vals.length < 2) return null;
      const minV = Math.min(...vals);
      const maxV = Math.max(...vals);
      const pct = maxV > minV ? Math.max(0, Math.min(100, ((val - minV) / (maxV - minV)) * 100)) : 50;
      const gauge = el("div", "range-gauge");
      const track = el("div", "range-track");
      const fill = el("div", "range-fill");
      fill.style.width = `${pct.toFixed(1)}%`;
      track.append(fill);
      const labels = el("div", "range-labels");
      labels.append(el("span", "", `Min ${kpi.format(minV)}`), el("span", "", `Max ${kpi.format(maxV)}`));
      gauge.append(track, labels);
      return gauge;
    }

    function renderKpiBlock(kpi, point, model, variantId, allPoints) {
      const wrap = el("div", "kpi-block");
      wrap.append(el("div", "kpi-label", kpi.title));
      const val = point?.[kpi.key];
      const subtext = kpi.subtextFn ? kpi.subtextFn(point) : kpi.subtext;

      if (variantId === "v4") {
        const inlineRow = el("div", "kpi-inline-row");
        inlineRow.append(el("div", "kpi-value", kpi.format(val)));
        const stack = el("div", "kpi-deltas kpi-deltas--stacked");
        stack.append(
          makeDeltaPill("1 an", point?.[kpi.yoyKey], kpi.unit, kpi.decimals, model.polarity),
          makeDeltaPill(kpi.qLabel === "Gliss. trim." ? "Trim." : "Mois", point?.[kpi.qoqKey], kpi.unit, kpi.decimals, model.polarity)
        );
        inlineRow.append(stack);
        wrap.append(inlineRow);
        if (subtext) wrap.append(el("div", "kpi-subnote", subtext));
      } else {
        wrap.append(el("div", "kpi-value", kpi.format(val)));
        if (subtext) wrap.append(el("div", "kpi-subnote", subtext));
        const deltas = el("div", "kpi-deltas");
        deltas.append(
          makeDeltaPill("Gliss. annuel", point?.[kpi.yoyKey], kpi.unit, kpi.decimals, model.polarity),
          makeDeltaPill(kpi.qLabel, point?.[kpi.qoqKey], kpi.unit, kpi.decimals, model.polarity)
        );
        wrap.append(deltas);
      }

      const gauge = makeRangeGauge(kpi, val, allPoints);
      if (gauge) wrap.append(gauge);
      return wrap;
    }

    function renderRankingSection(model, variantId, onSelectRow, onHoverRow) {
      const section = el("section", "ranking-section");
      const header = el("div", "ranking-header");
      header.append(el("h3", "ranking-title", model.rankingTitle));
      const latest = model.points[model.points.length - 1];
      const metaText = model.rankingMetaOverride || (latest ? model.formatPeriod(latest.date) : "—");
      header.append(el("span", "ranking-meta", metaText));
      section.append(header);

      const list = el("ul", "ranking-list");
      const maxVal = Math.max(1, ...model.rankingRows.map(r => r.value || 0));
      model.rankingRows.forEach((row, idx) => {
        const li = el("li");
        const btn = el("button", "ranking-row-btn");
        btn.type = "button";
        const isSelected = model.rankingSelectsMode ? row.key === model.activeMode : row.key === model.activeSector;
        if (isSelected) btn.classList.add("is-selected");
        btn.title = row.fullLabel || row.label;

        const pctWidth = Math.max(6, Math.round(((row.value || 0) / maxVal) * 100));
        if (variantId === "v4") {
          const tintBg = model.topic === "emploi" ? "rgba(201,84,22,0.10)" : "rgba(0,129,109,0.10)";
          const selBg = model.topic === "emploi" ? "rgba(201,84,22,0.18)" : "rgba(0,129,109,0.18)";
          btn.style.background = `linear-gradient(90deg, ${isSelected ? selBg : tintBg} ${pctWidth}%, #ffffff ${pctWidth}%)`;
        }

        const numText = model.rankingSelectsMode
          ? (variantId === "v2" ? `0${idx + 1}` : "•")
          : (variantId === "v2" ? `0${idx + 1}` : String(idx + 1));
        const num = el("span", "ranking-num", numText);
        const main = el("div", "ranking-main");
        const labelLine = el("div", "ranking-label-line");
        if (row.code) labelLine.append(el("span", "ranking-code", row.code));
        labelLine.append(el("span", "ranking-name", row.label));
        main.append(labelLine);

        if (model.rankingSubFn) {
          main.append(el("span", "ranking-sub", model.rankingSubFn(row)));
        }

        if (variantId === "v3") {
          const track = el("div", "ranking-bar-track");
          const fill = el("div", "ranking-bar-fill");
          fill.style.width = `${pctWidth}%`;
          track.append(fill);
          main.append(track);
        }

        const figs = el("div", "ranking-figures");
        figs.append(el("span", "ranking-val", model.rankingFormat(row.value)));
        const yoySpan = el("span", "ranking-yoy", fmtSigned(row.yoy, model.rankingUnit, model.rankingDecimals));
        yoySpan.dataset.tone = toneFromChange(row.yoy, model.polarity);
        figs.append(yoySpan);

        btn.append(num, main, figs);
        btn.addEventListener("click", () => onSelectRow(row.key));
        btn.addEventListener("pointerenter", () => onHoverRow(row));
        btn.addEventListener("pointerleave", () => onHoverRow(null));
        li.append(btn);
        list.append(li);
      });
      section.append(list);

      if (model.contractShares) {
        const shareBox = el("div", "contract-share-card");
        shareBox.append(el("div", "contract-share-title", "Poids des types de contrats"));
        const bar = el("div", "contract-share-bar");
        const legend = el("div", "contract-share-legend");
        model.contractShares.forEach(seg => {
          const segEl = el("div", "contract-share-seg");
          segEl.style.width = `${seg.pct.toFixed(1)}%`;
          segEl.style.background = seg.color;
          bar.append(segEl);
          const item = el("span", "", `${seg.label} ${frNum(seg.pct, 0)} %`);
          item.style.color = seg.color;
          legend.append(item);
        });
        shareBox.append(bar, legend);
        section.append(shareBox);
      }

      return section;
    }

    function mountRightRail(rail, model, variantId, points, onSelectRow, onHoverRow) {
      const latestPoint = points[points.length - 1];
      let periodNode = null;
      let kpiStack = null;
      let v5HeroSlot = null;
      let v5ExtraSlot = null;
      let synTextNode = null;

      if (variantId === "v3") {
        const dock = el("div", "rail-dock-capsule");
        dock.append(el("span", "rail-dock-scope", `${model.topicNum} · ${model.topicLabel}`));
        periodNode = el("span", "rail-dock-period", latestPoint ? model.formatPeriod(latestPoint.date) : "—");
        dock.append(periodNode);
        rail.append(dock);

        kpiStack = el("div", "kpi-stack");
        rail.append(kpiStack);
      } else if (variantId === "v5") {
        const heroBand = el("div", "v5-hero-band");
        const topRow = el("div", "rail-header-row");
        topRow.style.borderBottom = "0";
        topRow.style.paddingBottom = "0";
        const badge = el("div", "rail-topic-badge");
        badge.append(el("span", "rail-topic-num", model.topicNum), el("span", "rail-topic-label", model.topicLabel));
        periodNode = el("span", "rail-period-pill", latestPoint ? model.formatPeriod(latestPoint.date) : "—");
        topRow.append(badge, periodNode);
        v5HeroSlot = el("div");
        heroBand.append(topRow, v5HeroSlot);
        rail.append(heroBand);

        const body = el("div", "v5-rail-body");
        v5ExtraSlot = el("div", "kpi-stack");
        body.append(v5ExtraSlot);

        if (model.synthesisFn) {
          const syn = el("div", "rail-synthesis");
          syn.append(infoIcon());
          synTextNode = el("span", "", model.synthesisFn(latestPoint));
          syn.append(synTextNode);
          body.append(syn);
        }
        body.append(renderRankingSection(model, variantId, onSelectRow, onHoverRow));
        rail.append(body);
      } else {
        // V1, V2, V4
        const topRow = el("div", "rail-header-row");
        const badge = el("div", "rail-topic-badge");
        badge.append(el("span", "rail-topic-num", model.topicNum), el("span", "rail-topic-label", model.topicLabel));
        periodNode = el("span", "rail-period-pill", latestPoint ? model.formatPeriod(latestPoint.date) : "—");
        topRow.append(badge, periodNode);
        rail.append(topRow);

        kpiStack = el("div", "kpi-stack");
        rail.append(kpiStack);
      }

      if (variantId !== "v5") {
        if (model.synthesisFn) {
          const syn = el("div", "rail-synthesis");
          syn.append(infoIcon());
          synTextNode = el("span", "", model.synthesisFn(latestPoint));
          syn.append(synTextNode);
          rail.append(syn);
        }
        rail.append(renderRankingSection(model, variantId, onSelectRow, onHoverRow));
      }

      const updateRail = (pt, isScrubbing) => {
        if (periodNode) {
          periodNode.textContent = pt ? (isScrubbing ? `Inspecté · ${model.formatPeriod(pt.date)}` : model.formatPeriod(pt.date)) : "—";
          periodNode.classList.toggle("is-scrubbing", Boolean(isScrubbing));
        }
        if (synTextNode && model.synthesisFn) {
          synTextNode.textContent = model.synthesisFn(pt);
        }
        if (variantId === "v5") {
          v5HeroSlot.replaceChildren(renderKpiBlock(model.kpis[0], pt, model, "v5", points));
          v5HeroSlot.querySelector(".kpi-block").style.borderBottom = "0";
          v5HeroSlot.querySelector(".kpi-block").style.paddingBottom = "0";
          v5ExtraSlot.replaceChildren();
          if (model.kpis.length > 1) {
            model.kpis.slice(1).forEach(k => v5ExtraSlot.append(renderKpiBlock(k, pt, model, "v5", points)));
          } else {
            v5ExtraSlot.hidden = true;
          }
        } else {
          kpiStack.replaceChildren();
          model.kpis.forEach(k => kpiStack.append(renderKpiBlock(k, pt, model, variantId, points)));
        }
      };

      updateRail(latestPoint, false);
      return updateRail;
    }

    /* =====================================================================
       MODULE SHELL + D3 CHRONO AUGMENTÉ ENGINE
       ===================================================================== */
    function renderModule(id, container) {
      const variantId = appState.variant;
      const st = appState.modules[id];
      const model = buildIndicatorModel(id);

      const article = el("article", "chart-module");
      article.dataset.indicator = id;
      article.dataset.topic = model.topic;

      const main = el("div", "module-main");
      const rail = el("aside", "module-rail");

      const fullPoints = model.points;
      const points = sliceByPreset(fullPoints, st.preset, model.periodType);

      // Header + Chrono Zoom Presets + Base 100 + Clear Anchor
      const head = el("div", "module-head");
      const titleGrp = el("div", "module-title-group");
      const kicker = el("div", "module-kicker");
      kicker.append(el("span", "module-kicker-dot"), document.createTextNode(model.kicker));
      titleGrp.append(kicker, el("h2", "module-title", model.title));
      head.append(titleGrp);

      const chronoBar = el("div", "chrono-toolbar");
      const presetBox = el("div", "chrono-presets");
      [
        { id: "all", label: "Tout" },
        { id: "post2021", label: "Post-Covid 2021+" },
        { id: "3y", label: "3 ans" },
      ].forEach(p => {
        const btn = el("button", "chrono-btn" + (st.preset === p.id ? " is-active" : ""), p.label);
        btn.type = "button";
        btn.addEventListener("click", () => {
          st.preset = p.id;
          st.pinIndex = null;
          renderWorkspace();
        });
        presetBox.append(btn);
      });
      chronoBar.append(presetBox);

      if (model.chartType === "dual-line" || model.chartType === "shared-line") {
        const b100Btn = el("button", "chip-toggle", "Base 100");
        b100Btn.type = "button";
        b100Btn.setAttribute("aria-pressed", String(st.base100));
        b100Btn.addEventListener("click", () => {
          st.base100 = !st.base100;
          st.pinIndex = null;
          renderWorkspace();
        });
        chronoBar.append(b100Btn);
      }

      const pinResetBtn = el("button", "pin-reset-btn", "× Effacer l’ancre");
      pinResetBtn.type = "button";
      pinResetBtn.hidden = st.pinIndex == null;
      pinResetBtn.addEventListener("click", () => {
        st.pinIndex = null;
        renderWorkspace();
      });
      chronoBar.append(pinResetBtn);

      head.append(chronoBar);
      main.append(head);

      // Toolbar: Sector select + Mode pills
      if (model.sectors || model.modes) {
        const toolbar = el("div", "module-toolbar");
        if (model.sectors) {
          const sWrap = el("div", "sector-select-wrap");
          const sLabel = el("label", "sector-select-label", model.sectorLabel);
          const selectId = `sel-${id}-${Math.random().toString(36).slice(2, 6)}`;
          sLabel.setAttribute("for", selectId);
          const select = el("select", "sector-select");
          select.id = selectId;
          model.sectors.forEach(sec => {
            const opt = el("option", "", sec.label);
            opt.value = sec.key;
            if (sec.key === model.activeSector) opt.selected = true;
            select.append(opt);
          });
          select.addEventListener("change", () => {
            st.sector = select.value;
            st.pinIndex = null;
            renderWorkspace();
          });
          sWrap.append(sLabel, select);
          toolbar.append(sWrap);
        }
        if (model.modes) {
          const pills = el("div", "mode-pills");
          pills.setAttribute("role", "group");
          model.modes.forEach(m => {
            const btn = el("button", "mode-btn");
            btn.type = "button";
            if (m.id === model.activeMode) btn.classList.add("is-active");
            btn.setAttribute("aria-pressed", String(m.id === model.activeMode));
            if (m.dotColor) {
              const dot = el("span", "mode-dot");
              dot.style.background = m.dotColor;
              btn.append(dot);
            }
            btn.append(document.createTextNode(m.label));
            btn.addEventListener("click", () => {
              st.mode = m.id;
              st.pinIndex = null;
              renderWorkspace();
            });
            pills.append(btn);
          });
          toolbar.append(pills);
        }
        main.append(toolbar);
      }

      // SVG Plot + Light Cursor Pill
      const plotWrap = el("div", "plot-wrap");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.classList.add("plot-svg");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", `${model.title} — ${model.kicker}`);
      plotWrap.append(svg);

      const cursorPill = el("div", "cursor-pill");
      cursorPill.setAttribute("aria-hidden", "true");
      plotWrap.append(cursorPill);
      main.append(plotWrap);

      // Legend + Ghost Chip
      const legendRow = el("div", "chart-legend");
      const legendItems = el("div", "legend-items");
      if (model.chartType === "combo-bar-line") {
        const sBar = model.series[0];
        const sLine = model.series[1];
        const posItem = el("span", "legend-item");
        const posSq = el("span", "legend-square"); posSq.style.background = sBar.color;
        posItem.append(posSq, document.createTextNode("Glissement annuel positif"));
        const negItem = el("span", "legend-item");
        const negSq = el("span", "legend-square"); negSq.style.background = sBar.negColor;
        negItem.append(negSq, document.createTextNode("Glissement annuel négatif"));
        const lineItem = el("span", "legend-item");
        const lineBar = el("span", "legend-line"); lineBar.style.background = sLine.color;
        lineItem.append(lineBar, document.createTextNode(sLine.label));
        legendItems.append(posItem, negItem, lineItem);
      } else {
        model.series.forEach(s => {
          const item = el("span", "legend-item");
          const swatch = el("span", "legend-line" + (s.dashed ? " is-dashed" : ""));
          if (s.dashed) swatch.style.color = s.color;
          else swatch.style.background = s.color;
          item.append(swatch, document.createTextNode(s.label));
          legendItems.append(item);
        });
      }
      const ghostChip = el("span", "ghost-legend-chip");
      ghostChip.hidden = true;
      legendItems.append(ghostChip);
      legendRow.append(legendItems);
      legendRow.append(el("span", "chrono-tip", "Survol classement : aperçu courbe · Clic tracé : ancre Delta"));
      main.append(legendRow);

      // Below-graph Action Bar
      const footerBar = el("div", "chart-footer-bar");
      footerBar.append(el("p", "chart-source-note", model.source));
      const actions = el("div", "chart-actions");

      const valuesBtn = el("button", "chart-action-btn");
      valuesBtn.type = "button";
      valuesBtn.setAttribute("aria-expanded", "false");
      valuesBtn.innerHTML = `<span>Consulter les valeurs du graphique</span><svg class="chevron-icon" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>`;

      const openDataLink = el("a", "chart-action-btn chart-action-btn--opendata");
      openDataLink.href = model.openDataUrl;
      openDataLink.target = "_blank";
      openDataLink.rel = "noopener noreferrer";
      openDataLink.innerHTML = `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg><span>Données Open Data</span><svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg>`;

      actions.append(valuesBtn, openDataLink);
      footerBar.append(actions);
      main.append(footerBar);

      const drawer = el("div", "values-drawer");
      drawer.hidden = true;
      let drawerBuilt = false;
      valuesBtn.addEventListener("click", () => {
        const nextOpen = drawer.hidden;
        drawer.hidden = !nextOpen;
        valuesBtn.setAttribute("aria-expanded", String(nextOpen));
        if (nextOpen && !drawerBuilt) {
          buildValuesDrawer(drawer, model, points);
          drawerBuilt = true;
        }
      });
      main.append(drawer);

      let chartHandle = null;
      const updateRail = mountRightRail(
        rail,
        model,
        variantId,
        points,
        (selectedKey) => {
          if (model.rankingSelectsMode) st.mode = selectedKey;
          else st.sector = selectedKey;
          st.pinIndex = null;
          renderWorkspace();
        },
        (hoveredRow) => {
          if (!hoveredRow) {
            ghostChip.hidden = true;
            chartHandle?.setGhost(null);
            return;
          }
          const rawGhost = model.ghostSeriesFn?.(hoveredRow.key);
          if (!rawGhost) return;
          ghostChip.textContent = `Aperçu : ${hoveredRow.code ? hoveredRow.code + " · " : ""}${hoveredRow.label}`;
          ghostChip.hidden = false;
          chartHandle?.setGhost(hoveredRow, rawGhost);
        }
      );

      article.append(main, rail);
      container.append(article);

      chartHandle = drawD3Chart({
        svg,
        plotWrap,
        cursorPill,
        pinResetBtn,
        updateRail,
        model,
        points,
        state: st,
      });
    }

    function buildValuesDrawer(drawer, model, points) {
      const head = el("div", "values-drawer-head");
      head.append(el("span", "", `${points.length} périodes affichées · ordre chronologique inversé`));
      const copyBtn = el("button", "csv-copy-btn", "Copier CSV");
      copyBtn.type = "button";
      copyBtn.addEventListener("click", () => {
        const cols = ["Période", ...model.series.map(s => s.label)];
        if (model.extraColumn) cols.push(model.extraColumn.label);
        const lines = [cols.join(";")];
        [...points].reverse().forEach(pt => {
          const vals = [model.formatPeriod(pt.date), ...model.series.map(s => pt[s.key] ?? "")];
          if (model.extraColumn) vals.push(pt[model.extraColumn.key] ?? "");
          lines.push(vals.join(";"));
        });
        navigator.clipboard?.writeText(lines.join("\n"));
        copyBtn.textContent = "Copié ✓";
        setTimeout(() => { copyBtn.textContent = "Copier CSV"; }, 1400);
      });
      head.append(copyBtn);

      const scroll = el("div", "values-scroll");
      const table = el("table", "values-table");
      const thead = el("thead");
      const hRow = el("tr");
      hRow.append(el("th", "", "Période"));
      model.series.forEach(s => hRow.append(el("th", "", s.label)));
      if (model.extraColumn) hRow.append(el("th", "", model.extraColumn.label));
      thead.append(hRow);

      const tbody = el("tbody");
      [...points].reverse().forEach(pt => {
        const tr = el("tr");
        tr.append(el("td", "", model.formatPeriod(pt.date)));
        model.series.forEach(s => tr.append(el("td", "", s.format(pt[s.key]))));
        if (model.extraColumn) tr.append(el("td", "", model.extraColumn.format(pt[model.extraColumn.key])));
        tbody.append(tr);
      });
      table.append(thead, tbody);
      scroll.append(table);
      drawer.append(head, scroll);
    }

    function drawD3Chart({ svg: svgNode, plotWrap, cursorPill, pinResetBtn, updateRail, model, points, state }) {
      const svg = d3.select(svgNode);
      svg.selectAll("*").remove();
      if (!points.length) return null;

      const isBase100 = Boolean(state.base100 && (model.chartType === "dual-line" || model.chartType === "shared-line"));
      const plotPoints = isBase100
        ? (() => {
            const bases = {};
            model.series.forEach(s => {
              const firstValid = points.find(p => p[s.key] != null && p[s.key] !== 0);
              bases[s.key] = firstValid ? firstValid[s.key] : 1;
            });
            return points.map(p => {
              const copy = { ...p };
              model.series.forEach(s => {
                copy[s.key] = p[s.key] != null ? (p[s.key] / bases[s.key]) * 100 : null;
              });
              return copy;
            });
          })()
        : points;

      const W = 820;
      const H = 376;
      const hasRightAxis = !isBase100 && (model.chartType === "dual-line" || model.chartType === "combo-bar-line");
      const margin = {
        top: 38,
        right: hasRightAxis ? 80 : 26,
        bottom: 34,
        left: 74,
      };
      const width = W - margin.left - margin.right;
      const height = H - margin.top - margin.bottom;
      svg.attr("viewBox", `0 0 ${W} ${H}`);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
      const gridColor = cssVar("--grid-line");
      const gridZero = cssVar("--grid-zero");
      const axisText = cssVar("--axis-text");

      const dates = plotPoints.map(p => p.date);
      const x = d3.scalePoint().domain(dates).range([0, width]).padding(0.22);

      // Compute Y scales cleanly
      const yScales = [];
      if (isBase100) {
        const vals = model.series.flatMap(s => plotPoints.map(p => p[s.key])).filter(v => v != null);
        const minV = d3.min(vals) ?? 80;
        const maxV = d3.max(vals) ?? 120;
        const pad = Math.max(4, (maxV - minV) * 0.12);
        const shared = d3.scaleLinear().domain([Math.max(0, minV - pad), maxV + pad]).nice().range([height, 0]);
        yScales.push(shared, shared);
      } else if (model.chartType === "dual-line") {
        model.series.forEach(s => {
          const vals = plotPoints.map(p => p[s.key]).filter(v => v != null);
          const maxV = d3.max(vals) ?? 10;
          yScales.push(d3.scaleLinear().domain([0, Math.max(1, maxV * 1.12)]).nice().range([height, 0]));
        });
      } else if (model.chartType === "shared-line") {
        const vals = model.series.flatMap(s => plotPoints.map(p => p[s.key])).filter(v => v != null);
        const maxV = d3.max(vals) ?? 10;
        const shared = d3.scaleLinear().domain([0, Math.max(1, maxV * 1.12)]).nice().range([height, 0]);
        yScales.push(shared, shared);
      } else if (model.chartType === "single-rate") {
        const vals = plotPoints.map(p => p[model.series[0].key]).filter(v => v != null);
        const maxV = d3.max(vals) ?? 5;
        yScales.push(d3.scaleLinear().domain([0, Math.max(1, maxV * 1.14)]).nice().range([height, 0]));
      } else if (model.chartType === "combo-bar-line") {
        const sBar = model.series[0];
        const sLine = model.series[1];
        const yoyVals = plotPoints.map(p => p[sBar.key]).filter(v => v != null);
        let yMin = Math.min(0, (d3.min(yoyVals) ?? -1) - 0.8);
        let yMax = Math.max(0, (d3.max(yoyVals) ?? 1) + 0.8);
        yScales.push(d3.scaleLinear().domain([yMin, yMax]).nice().range([height, 0]));
        const lvlVals = plotPoints.map(p => p[sLine.key]).filter(v => v != null);
        const lMin = d3.min(lvlVals) ?? 0;
        const lMax = d3.max(lvlVals) ?? 1;
        const pad = Math.max(lMax * 0.02, (lMax - lMin) * 0.09);
        yScales.push(d3.scaleLinear().domain([lMin - pad, lMax + pad]).nice().range([height, 0]));
      }

      // Horizontal Grid
      const gridScale = yScales[0];
      g.append("g")
        .selectAll("line")
        .data(gridScale.ticks(5))
        .join("line")
        .attr("x1", 0).attr("x2", width)
        .attr("y1", d => gridScale(d)).attr("y2", d => gridScale(d))
        .attr("stroke", d => (d === 0 && model.chartType === "combo-bar-line") ? gridZero : gridColor)
        .attr("stroke-width", d => (d === 0 && model.chartType === "combo-bar-line") ? 1.3 : 1)
        .attr("stroke-dasharray", d => (d === 0 && model.chartType === "combo-bar-line") ? null : "3 3");

      if (isBase100) {
        const y100 = yScales[0](100);
        g.append("line").attr("x1", 0).attr("x2", width).attr("y1", y100).attr("y2", y100)
          .attr("stroke", gridZero).attr("stroke-width", 1.2).attr("stroke-dasharray", "4 4");
      }

      // Left Axis
      const leftSeries = model.series[0];
      const leftAxis = g.append("g").call(
        d3.axisLeft(yScales[0]).ticks(5).tickSize(0).tickPadding(9).tickFormat(isBase100 ? v => frNum(v, 0) : leftSeries.axisFormat)
      );
      leftAxis.select(".domain").remove();
      leftAxis.selectAll("text").attr("fill", model.chartType === "combo-bar-line" ? axisText : leftSeries.color).style("font-size", "11px").style("font-weight", "500");
      g.append("text").attr("x", -4).attr("y", -12).attr("text-anchor", "start")
        .attr("fill", model.chartType === "combo-bar-line" ? axisText : leftSeries.color)
        .style("font-size", "10.5px").style("font-weight", "600")
        .text(isBase100 ? `Base 100 (${model.formatPeriod(plotPoints[0].date)})` : leftSeries.axisTitle);

      // Right Axis
      if (hasRightAxis) {
        const rightSeries = model.series[1];
        const rightAxis = g.append("g").attr("transform", `translate(${width},0)`)
          .call(d3.axisRight(yScales[1]).ticks(5).tickSize(0).tickPadding(9).tickFormat(rightSeries.axisFormat));
        rightAxis.select(".domain").remove();
        rightAxis.selectAll("text").attr("fill", rightSeries.color).style("font-size", "11px").style("font-weight", "500");
        g.append("text").attr("x", width + 4).attr("y", -12).attr("text-anchor", "end")
          .attr("fill", rightSeries.color).style("font-size", "10.5px").style("font-weight", "600").text(rightSeries.axisTitle);
      }

      // Horizontal X Axis
      const yearTicks = [];
      const seenYears = new Set();
      dates.forEach((d, idx) => {
        const yr = d.slice(0, 4);
        if (!seenYears.has(yr) && (idx === 0 || Number(yr) % 2 === 0 || idx === dates.length - 1)) {
          seenYears.add(yr);
          yearTicks.push(d);
        }
      });
      if (yearTicks.length > 1 && x(dates[dates.length - 1]) - x(yearTicks[yearTicks.length - 1]) < 68) {
        yearTicks.pop();
      }
      if (!yearTicks.includes(dates[dates.length - 1])) yearTicks.push(dates[dates.length - 1]);

      const xAxis = g.append("g").attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x).tickValues(yearTicks).tickSize(5).tickPadding(8).tickFormat(d => d === dates[dates.length - 1] ? model.formatPeriod(d) : d.slice(0, 4)));
      xAxis.select(".domain").attr("stroke", gridZero);
      xAxis.selectAll("line").attr("stroke", gridZero);
      xAxis.selectAll("text").attr("fill", axisText).style("font-size", "11px")
        .attr("text-anchor", (d, i) => i === yearTicks.length - 1 ? "end" : i === 0 ? "start" : "middle");

      // Draw Series Data
      const activeMarkers = [];
      const lineSeriesList = [];
      if (model.chartType === "combo-bar-line") {
        const sBar = model.series[0];
        const sLine = model.series[1];
        const yBar = yScales[0];
        const yLine = yScales[1];
        const zeroY = yBar(0);
        const barW = Math.max(3, Math.min(13, x.step() * 0.68));
        g.append("g").selectAll("rect")
          .data(plotPoints.filter(p => p[sBar.key] != null))
          .join("rect")
          .attr("x", p => x(p.date) - barW / 2)
          .attr("y", p => p[sBar.key] >= 0 ? yBar(p[sBar.key]) : zeroY)
          .attr("width", barW)
          .attr("height", p => Math.max(1, Math.abs(yBar(p[sBar.key]) - zeroY)))
          .attr("rx", 1.5)
          .attr("fill", p => p[sBar.key] >= 0 ? sBar.color : sBar.negColor)
          .attr("opacity", 0.85);

        const lineGen = d3.line().defined(p => p[sLine.key] != null).x(p => x(p.date)).y(p => yLine(p[sLine.key])).curve(d3.curveMonotoneX);
        g.append("path").datum(plotPoints).attr("d", lineGen).attr("fill", "none")
          .attr("stroke", sLine.color).attr("stroke-width", 2.8).attr("stroke-linecap", "round");

        const lastP = plotPoints[plotPoints.length - 1];
        if (lastP[sLine.key] != null) {
          g.append("circle").attr("cx", x(lastP.date)).attr("cy", yLine(lastP[sLine.key])).attr("r", 4.5)
            .attr("fill", "#ffffff").attr("stroke", sLine.color).attr("stroke-width", 2.5);
        }

        lineSeriesList.push({ series: sBar, yScale: yBar, isRight: false, isBar: true });
        lineSeriesList.push({ series: sLine, yScale: yLine, isRight: true, isBar: false });
        activeMarkers.push(null);
        activeMarkers.push(g.append("circle").attr("r", 5.5).attr("fill", sLine.color).attr("stroke", "#ffffff").attr("stroke-width", 2.2).style("opacity", 0).style("pointer-events", "none"));
      } else {
        const defs = svg.append("defs");
        model.series.forEach((s, idx) => {
          const yScale = yScales[idx];
          const defined = p => p[s.key] != null;
          if (!isBase100 && idx === 0 && (model.series.length === 1 || model.chartType === "shared-line")) {
            const gradId = `grad-${model.id}-${idx}`;
            const grad = defs.append("linearGradient").attr("id", gradId).attr("x1", "0%").attr("x2", "0%").attr("y1", "0%").attr("y2", "100%");
            grad.append("stop").attr("offset", "0%").attr("stop-color", s.color).attr("stop-opacity", 0.14);
            grad.append("stop").attr("offset", "100%").attr("stop-color", s.color).attr("stop-opacity", 0);
            const areaGen = d3.area().defined(defined).x(p => x(p.date)).y0(height).y1(p => yScale(p[s.key])).curve(d3.curveMonotoneX);
            g.append("path").datum(plotPoints).attr("d", areaGen).attr("fill", `url(#${gradId})`);
          }
          const lineGen = d3.line().defined(defined).x(p => x(p.date)).y(p => yScale(p[s.key])).curve(d3.curveMonotoneX);
          g.append("path").datum(plotPoints).attr("d", lineGen).attr("fill", "none")
            .attr("stroke", s.color).attr("stroke-width", idx === 0 ? 2.6 : 2.1)
            .attr("stroke-dasharray", s.dashed ? "5 4" : null).attr("stroke-linecap", "round");

          const lastValid = [...plotPoints].reverse().find(defined);
          if (lastValid) {
            g.append("circle").attr("cx", x(lastValid.date)).attr("cy", yScale(lastValid[s.key])).attr("r", 4)
              .attr("fill", "#ffffff").attr("stroke", s.color).attr("stroke-width", 2.2);
          }

          lineSeriesList.push({ series: s, yScale, isRight: !isBase100 && idx === 1 && model.chartType === "dual-line", isBar: false });
          activeMarkers.push(g.append("circle").attr("r", 5.5).attr("fill", s.color).attr("stroke", "#ffffff").attr("stroke-width", 2.2).style("opacity", 0).style("pointer-events", "none"));
        });
      }

      // Ghost Sector Overlay Layer
      const ghostLayer = g.append("g").style("pointer-events", "none");

      // Hover Overlay Layers
      const hoverBand = g.append("rect").attr("y", 0).attr("height", height).attr("width", Math.max(8, x.step()))
        .attr("fill", cssVar("--hover-band")).style("opacity", 0).style("pointer-events", "none");
      const crossV = g.append("line").attr("y1", 0).attr("y2", height).attr("stroke", axisText)
        .attr("stroke-width", 1.1).attr("stroke-dasharray", "3 3").style("opacity", 0).style("pointer-events", "none");

      // Y-Axis Level Highlight Pills (with crisp white halo)
      const axisTagGroup = g.append("g").style("pointer-events", "none").style("opacity", 0);
      const axisTags = lineSeriesList.map(ls => {
        const tag = axisTagGroup.append("g");
        const rect = tag.append("rect").attr("height", 21).attr("rx", 4).attr("fill", ls.series.color).attr("stroke", "#ffffff").attr("stroke-width", 1.5);
        const text = tag.append("text").attr("y", 14).attr("fill", "#ffffff").style("font-size", "10.5px").style("font-weight", "700");
        return { tag, rect, text, ls };
      });

      // Click-to-Pin Anchor + Shaded Delta Bridge + In-Plot Pill
      const bridgeRect = g.append("rect").attr("y", 0).attr("height", height).attr("fill", "#f59e0b").attr("fill-opacity", 0.11).style("opacity", 0).style("pointer-events", "none");
      const pinGroup = g.append("g").style("pointer-events", "none").style("opacity", 0);
      pinGroup.append("line").attr("y1", -4).attr("y2", height).attr("stroke", "#d97706").attr("stroke-width", 1.8);
      pinGroup.append("circle").attr("cy", -4).attr("r", 4.5).attr("fill", "#f59e0b").attr("stroke", "#ffffff").attr("stroke-width", 1.5);

      const bridgePill = g.append("g").style("pointer-events", "none").style("opacity", 0);
      const bridgePillRect = bridgePill.append("rect").attr("height", 23).attr("rx", 999).attr("fill", "#ffffff").attr("stroke", "#f59e0b").attr("stroke-width", 1.4);
      const bridgePillText = bridgePill.append("text").attr("y", 15).attr("fill", "#0f1c35").style("font-size", "10.5px").style("font-weight", "700");

      let activeIdx = plotPoints.length - 1;
      const showAt = (idx, isHovering) => {
        activeIdx = idx;
        const pt = plotPoints[idx];
        const rawPt = points[idx];
        const px = x(pt.date);

        crossV.attr("x1", px).attr("x2", px).style("opacity", isHovering ? 0.85 : 0);
        hoverBand.attr("x", px - Math.max(8, x.step()) / 2).style("opacity", isHovering ? 1 : 0);

        lineSeriesList.forEach((ls, i) => {
          const v = pt[ls.series.key];
          if (activeMarkers[i]) {
            if (isHovering && v != null) activeMarkers[i].attr("cx", px).attr("cy", ls.yScale(v)).style("opacity", 1);
            else activeMarkers[i].style("opacity", 0);
          }
        });

        // Y-Axis Highlight Pills
        if (isHovering) {
          axisTagGroup.style("opacity", 1);
          const leftPositions = [];
          axisTags.forEach(({ tag, rect, text, ls }) => {
            const v = pt[ls.series.key];
            if (v == null) { tag.style("opacity", 0); return; }
            tag.style("opacity", 1);
            let py = Math.max(11, Math.min(height - 11, ls.yScale(v)));
            const pillColor = ls.isBar ? (v >= 0 ? ls.series.color : ls.series.negColor) : ls.series.color;
            rect.attr("fill", pillColor);
            const labelStr = isBase100 ? frNum(v, 1) : ls.series.pillFormat(v);
            text.text(labelStr);
            const tw = Math.max(42, labelStr.length * 6.8 + 14);
            rect.attr("width", tw);

            if (ls.isRight) {
              tag.attr("transform", `translate(${width + 6},${py - 10.5})`);
              text.attr("x", 7).attr("text-anchor", "start");
            } else {
              for (const prevY of leftPositions) {
                if (Math.abs(py - prevY) < 23) {
                  py = py >= prevY ? Math.min(height - 11, prevY + 23) : Math.max(11, prevY - 23);
                }
              }
              leftPositions.push(py);
              tag.attr("transform", `translate(${-tw - 6},${py - 10.5})`);
              text.attr("x", tw - 7).attr("text-anchor", "end");
            }
          });
        } else {
          axisTagGroup.style("opacity", 0);
        }

        // Light Cursor Pill: "T1 2019 : 13 620 (+2,1 % /an)" with green/red variation
        if (!isHovering) {
          cursorPill.classList.remove("is-visible");
        } else {
          const mainS = model.chartType === "combo-bar-line" ? model.series[1] : model.series[0];
          const yoyVal = rawPt[mainS.yoyKey];
          const valPart = isBase100 ? `Ind. ${frNum(pt[mainS.key], 1)}` : mainS.format(rawPt[mainS.key]);
          cursorPill.replaceChildren(
            el("span", "cursor-pill-period", `${model.formatPeriod(rawPt.date)} :`),
            el("span", "cursor-pill-val", valPart)
          );
          if (yoyVal != null) {
            const deltaSpan = el("span", "cursor-pill-delta", `(${fmtSigned(yoyVal, mainS.deltaUnit, model.id === "trar" ? 2 : 1)} /an)`);
            deltaSpan.dataset.tone = toneFromChange(yoyVal, model.polarity);
            cursorPill.append(deltaSpan);
          }
          cursorPill.classList.add("is-visible");
          const scale = svgNode.clientWidth / W || 1;
          const screenX = (margin.left + px) * scale;
          const pillW = cursorPill.offsetWidth || 180;
          const clampedLeft = Math.max(8, Math.min(plotWrap.clientWidth - pillW - 8, screenX - pillW / 2));
          cursorPill.style.left = `${clampedLeft}px`;
        }

        updateRail(rawPt, isHovering);

        // Anchor Pin & Delta Bridge
        const pinnedIdx = state.pinIndex != null && state.pinIndex < plotPoints.length ? state.pinIndex : null;
        const pinnedPt = pinnedIdx != null ? plotPoints[pinnedIdx] : null;
        const pinnedRaw = pinnedIdx != null ? points[pinnedIdx] : null;
        if (pinnedPt) {
          const pinX = x(pinnedPt.date);
          pinGroup.attr("transform", `translate(${pinX},0)`).style("opacity", 1);
          if (isHovering && pinnedPt.date !== pt.date) {
            bridgeRect.attr("x", Math.min(pinX, px)).attr("width", Math.abs(px - pinX)).style("opacity", 1);
            const mainS = model.chartType === "combo-bar-line" ? model.series[1] : model.series[0];
            const v0 = pinnedRaw[mainS.key];
            const v1 = rawPt[mainS.key];
            if (v0 != null && v1 != null && v0 !== 0) {
              const pct = ((v1 / v0) - 1) * 100;
              const diffStr = model.id === "trar"
                ? `${fmtSigned(v1 - v0, "pt", 2)} (${fmtSigned(pct, "%", 1)})`
                : fmtSigned(pct, "%", 1);
              const label = `${model.formatPeriod(pinnedRaw.date)} → ${model.formatPeriod(rawPt.date)} · ${diffStr}`;
              bridgePillText.textContent = label;
              const pw = Math.max(130, label.length * 6.4 + 22);
              bridgePillRect.attr("width", pw);
              bridgePillText.attr("x", pw / 2).attr("text-anchor", "middle");
              const midX = (pinX + px) / 2 - pw / 2;
              const clampedX = Math.max(8, Math.min(width - pw - 8, midX));
              bridgePill.attr("transform", `translate(${clampedX}, 10)`).style("opacity", 1);
            }
          } else {
            bridgeRect.style("opacity", 0);
            bridgePill.style("opacity", 0);
          }
        } else {
          pinGroup.style("opacity", 0);
          bridgeRect.style("opacity", 0);
          bridgePill.style("opacity", 0);
        }
      };

      if (state.pinIndex != null && state.pinIndex < plotPoints.length) {
        const pinX = x(plotPoints[state.pinIndex].date);
        pinGroup.attr("transform", `translate(${pinX},0)`).style("opacity", 1);
      }

      const hitArea = g.append("rect")
        .attr("x", 0).attr("y", 0).attr("width", width).attr("height", height)
        .attr("fill", "transparent")
        .attr("tabindex", 0)
        .attr("role", "slider")
        .attr("aria-label", `Explorer les valeurs de ${model.title}`)
        .attr("aria-valuemin", 1)
        .attr("aria-valuemax", plotPoints.length)
        .style("cursor", "crosshair");

      const indexFromPointer = (event) => {
        const [mx] = d3.pointer(event, g.node());
        const step = x.step() || 1;
        return Math.max(0, Math.min(plotPoints.length - 1, Math.round((mx - x(dates[0])) / step)));
      };

      hitArea
        .on("pointermove", (event) => showAt(indexFromPointer(event), true))
        .on("pointerleave", () => showAt(plotPoints.length - 1, false))
        .on("click", (event) => {
          const idx = indexFromPointer(event);
          state.pinIndex = state.pinIndex === idx ? null : idx;
          pinResetBtn.hidden = state.pinIndex == null;
          showAt(idx, true);
        })
        .on("keydown", (event) => {
          if (event.key === "Escape") {
            if (state.pinIndex != null) {
              state.pinIndex = null;
              pinResetBtn.hidden = true;
            }
            showAt(plotPoints.length - 1, false);
            return;
          }
          const next = event.key === "ArrowLeft" ? Math.max(0, activeIdx - 1)
            : event.key === "ArrowRight" ? Math.min(plotPoints.length - 1, activeIdx + 1)
            : event.key === "Home" ? 0
            : event.key === "End" ? plotPoints.length - 1 : null;
          if (next == null) return;
          event.preventDefault();
          showAt(next, true);
        });

      return {
        setGhost(row, rawGhostSeries) {
          ghostLayer.selectAll("*").remove();
          if (!row || !rawGhostSeries) return;
          const dateMap = new Map(rawGhostSeries.map(p => [p.date, p[model.ghostValueKey]]));
          const ghostPts = plotPoints.map(p => ({ date: p.date, val: dateMap.get(p.date) ?? null }));
          const vals = ghostPts.map(p => p.val).filter(v => v != null);
          if (!vals.length) return;

          const baseIdx = model.chartType === "combo-bar-line" ? 1 : (model.id === "delai" ? 1 : 0);
          const baseScale = yScales[baseIdx];
          const baseMax = baseScale.domain()[1];
          const gMin = d3.min(vals);
          const gMax = d3.max(vals);

          let yGhost = baseScale;
          if (isBase100) {
            const firstV = ghostPts.find(p => p.val != null && p.val !== 0)?.val || 1;
            ghostPts.forEach(p => { if (p.val != null) p.val = (p.val / firstV) * 100; });
            yGhost = baseScale;
          } else if (gMax > baseMax * 1.15 || gMax < baseMax * 0.2) {
            yGhost = d3.scaleLinear().domain([Math.max(0, gMin * 0.85), gMax * 1.12]).nice().range([height, 0]);
          }

          const gLine = d3.line().defined(p => p.val != null).x(p => x(p.date)).y(p => yGhost(p.val)).curve(d3.curveMonotoneX);
          ghostLayer.append("path").datum(ghostPts).attr("d", gLine).attr("fill", "none")
            .attr("stroke", "#d97706").attr("stroke-width", 2.1).attr("stroke-dasharray", "6 4").attr("opacity", 0.9);

          const lastG = [...ghostPts].reverse().find(p => p.val != null);
          if (lastG) {
            const lx = x(lastG.date);
            const ly = Math.max(12, Math.min(height - 12, yGhost(lastG.val)));
            ghostLayer.append("circle").attr("cx", lx).attr("cy", ly).attr("r", 4).attr("fill", "#d97706").attr("stroke", "#ffffff").attr("stroke-width", 1.5);
            const fmtFn = model.series[baseIdx].pillFormat;
            const txt = `${row.code || row.label} : ${isBase100 ? frNum(lastG.val, 1) : fmtFn(lastG.val)}`;
            const tw = txt.length * 6.3 + 12;
            const bg = ghostLayer.append("g").attr("transform", `translate(${Math.max(4, lx - tw - 8)}, ${ly - 10})`);
            bg.append("rect").attr("width", tw).attr("height", 20).attr("rx", 4).attr("fill", "#d97706");
            bg.append("text").attr("x", 6).attr("y", 13.5).attr("fill", "#ffffff").style("font-size", "10px").style("font-weight", "700").text(txt);
          }
        },
      };
    }

    /* =====================================================================
       WORKSPACE RENDERING
       ===================================================================== */
    function renderTopControls() {
      const vTabs = document.getElementById("variantTabs");
      vTabs.replaceChildren();
      VARIANTS.forEach(v => {
        const btn = el("button", "variant-pill");
        btn.type = "button";
        btn.dataset.variantId = v.id;
        if (v.id === appState.variant) btn.classList.add("is-active");
        const dot = el("span", "pill-dot");
        dot.style.background = v.id === "v2" ? "#0b1d3a" : v.id === "v3" ? "#004b9b" : v.id === "v4" ? "#00816d" : v.id === "v5" ? "#c95416" : "#00816d";
        btn.append(dot, document.createTextNode(v.tab));
        btn.addEventListener("click", () => {
          appState.variant = v.id;
          document.body.dataset.variant = v.id;
          renderWorkspace();
        });
        vTabs.append(btn);
      });

      const iTabs = document.getElementById("indicatorTabs");
      iTabs.replaceChildren();
      INDICATORS.forEach(ind => {
        const btn = el("button", "indicator-tab", ind.short);
        btn.type = "button";
        btn.disabled = appState.compareAll;
        if (!appState.compareAll && ind.id === appState.activeIndicator) btn.classList.add("is-active");
        btn.addEventListener("click", () => {
          appState.activeIndicator = ind.id;
          renderWorkspace();
        });
        iTabs.append(btn);
      });

      const cmpBtn = document.getElementById("compareToggle");
      cmpBtn.setAttribute("aria-pressed", String(appState.compareAll));
    }

    function renderBriefing() {
      const v = VARIANTS.find(item => item.id === appState.variant);
      const brief = document.getElementById("variantBrief");
      brief.replaceChildren();
      const left = el("div");
      left.append(el("h1", "variant-brief-title", v.title), el("p", "variant-brief-desc", v.desc));
      const swatches = el("div", "palette-swatches");
      [
        { label: "Série principale", color: "#004b9b" },
        { label: "Série secondaire", color: "#00816d" },
        { label: "Emploi (rubrique 03)", color: "#c95416" },
        { label: "Aperçu / Ancre", color: "#d97706" },
      ].forEach(s => {
        const chip = el("span", "swatch-chip");
        const dot = el("span", "swatch-dot");
        dot.style.background = s.color;
        chip.append(dot, document.createTextNode(s.label));
        swatches.append(chip);
      });
      brief.append(left, swatches);
    }

    function renderWorkspace() {
      renderTopControls();
      renderBriefing();
      const stack = document.getElementById("modulesStack");
      stack.replaceChildren();
      const list = appState.compareAll ? INDICATORS.map(i => i.id) : [appState.activeIndicator];
      list.forEach(id => renderModule(id, stack));
    }

    document.getElementById("compareToggle").addEventListener("click", () => {
      appState.compareAll = !appState.compareAll;
      renderWorkspace();
    });

    renderWorkspace();
  </script>
</body>
</html>
"""


def main() -> None:
    payload = build_payload()
    logo_uri = load_logo_data_uri()
    d3_source = load_d3_source()

    html = (
        HTML_TEMPLATE
        .replace("__LOGO_URI__", logo_uri)
        .replace("__D3_SOURCE__", d3_source)
        .replace("__PAYLOAD_JSON__", json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    )

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUTPUT_DIR / "graph_rework_mockups.html"
    out_path.write_text(html, encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024
    print(f"Generated {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
