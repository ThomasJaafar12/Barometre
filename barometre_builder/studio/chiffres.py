"""Catégorie 01 (Les chiffres du mois) et séries DPAE/TRAR mensuelles."""
from __future__ import annotations

from pathlib import Path
from typing import Any

import openpyxl

from .config import PAYROLL_OLD_BY_REG, REGION_ORDER, StudioPaths
from .utils import norm_geo_code, num, prev_month, pt_diff, reg_slug_index, slug, to_month_iso


def build_chiffres_and_dpae(
    paths: StudioPaths,
    reg_names: dict[str, str],
    dep_names: dict[str, str],
    na28_slug_to_code: dict[str, str],
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any], dict[str, Any]]:
    reg_idx = reg_slug_index(reg_names)
    dep_idx = reg_slug_index(dep_names)

    # 1) Masse salariale mensuelle brute
    wb = openpyxl.load_workbook(paths.monthly_payroll_xlsx, read_only=True, data_only=True)
    try:
        rows = wb.active.values
        cols = {c: i for i, c in enumerate(next(rows, ()))}
        mi, ci, vi = cols["Dernier jour du mois"], cols["Code ancienne region"], cols["Masse salariale (brute)"]
        ms_raw: dict[str, dict[str, float]] = {}
        for r in rows:
            if not any(r):
                continue
            v = num(r[vi])
            if v is None:
                continue
            m = to_month_iso(r[mi])
            oc = norm_geo_code(r[ci]).zfill(2)
            ms_raw.setdefault(m, {})[oc] = v
    finally:
        wb.close()

    ms_dates = sorted(ms_raw.keys())
    all_old_ms = tuple(c for codes in PAYROLL_OLD_BY_REG.values() for c in codes)
    ms_series: dict[str, list[int | None]] = {"FR": [], **{rc: [] for rc in REGION_ORDER}}
    for m in ms_dates:
        mv = ms_raw[m]
        fr_vals = [mv.get(c) for c in all_old_ms]
        ms_series["FR"].append(int(round(sum(fr_vals))) if all(v is not None for v in fr_vals) else None)
        for rc in REGION_ORDER:
            rv = [mv.get(c) for c in PAYROLL_OLD_BY_REG[rc]]
            ms_series[rc].append(int(round(sum(rv))) if all(v is not None for v in rv) else None)
    ms_mens = {"dates": ms_dates, "series": ms_series}

    # 2) DPAE France CVS > 1 mois
    wb = openpyxl.load_workbook(paths.monthly_dpae_xlsx, read_only=True, data_only=True)
    try:
        rows = wb.active.values
        cols = {c: i for i, c in enumerate(next(rows, ()))}
        mi, ci, vi = cols["Dernier jour du mois"], cols["Nature de contrat"], cols["DPAE (cvs)"]
        dpae_fr_raw: dict[str, dict[str, float]] = {}
        for r in rows:
            if not any(r):
                continue
            m = to_month_iso(r[mi])
            if m < "2014-01-01":
                continue
            nat = str(r[ci] or "").strip().replace("'", "’")
            v = num(r[vi])
            if v is not None:
                dpae_fr_raw.setdefault(m, {})[nat] = v
    finally:
        wb.close()

    fr_dates_dpae = sorted(dpae_fr_raw.keys())
    fr_pts_dpae = []
    for m in fr_dates_dpae:
        cdi = dpae_fr_raw[m].get("CDI")
        cdd = dpae_fr_raw[m].get("CDD de plus d’un mois")
        if cdi is not None and cdd is not None:
            fr_pts_dpae.append([int(round(cdi + cdd)), int(round(cdi)), int(round(cdd))])
        else:
            fr_pts_dpae.append([None, None, None])

    # 3) DPAE Régions tous contrats
    wb = openpyxl.load_workbook(paths.dpae_reg_xlsx, read_only=True, data_only=True)
    try:
        ws = wb["REGION"]
        rows = ws.values
        cols = {c: i for i, c in enumerate(next(rows, ()))}
        di, ri = cols["date_embauche"], cols["nouvelle_region"]
        c_cdi, c_long, c_court = cols["due_cdi"], cols["due_cddlong"], cols["due_cddcourt"]
        dpae_reg_acc: dict[str, dict[str, list[float]]] = {rc: {} for rc in ["FR"] + REGION_ORDER}
        for r in rows:
            if not any(r):
                continue
            m = to_month_iso(r[di])
            if m < "2014-01-01":
                continue
            rc = reg_idx.get(slug(r[ri]))
            if rc not in dpae_reg_acc:
                continue
            v1, v2, v3 = num(r[c_cdi]), num(r[c_long]), num(r[c_court])
            if v1 is None or v2 is None or v3 is None:
                continue
            for tgt in (rc, "FR"):
                cell = dpae_reg_acc[tgt].setdefault(m, [0.0, 0.0, 0.0])
                cell[0] += v1
                cell[1] += v2
                cell[2] += v3
    finally:
        wb.close()

    reg_dates_dpae = sorted(dpae_reg_acc["FR"].keys())
    dpae_mens_regs = {}
    dpae_all_series = {}
    for tgt in ["FR"] + REGION_ORDER:
        all_pts = []
        long_pts = []
        for m in reg_dates_dpae:
            tup = dpae_reg_acc[tgt].get(m)
            if tup is None:
                all_pts.append([None, None, None])
                long_pts.append([None, None, None])
            else:
                cdi_i, cdd_l, cdd_c = int(round(tup[0])), int(round(tup[1])), int(round(tup[2]))
                all_pts.append([cdi_i, cdd_l, cdd_c])
                long_pts.append([cdi_i + cdd_l, cdi_i, cdd_l])
        dpae_all_series[tgt] = all_pts
        if tgt != "FR":
            dpae_mens_regs[tgt] = long_pts

    dpae_mens = {
        "frDates": fr_dates_dpae,
        "fr": fr_pts_dpae,
        "regDates": reg_dates_dpae,
        "regions": dpae_mens_regs,
    }
    dpae_all = {
        "dates": reg_dates_dpae,
        "series": dpae_all_series,
    }

    # 4) TRAR 3 horizons (NACE88 France, Régions × NACE28, Départements × NACE5)
    nace88_labels: dict[str, str] = {}
    for line in paths.nace88_labels_csv.read_text(encoding="utf-8-sig").splitlines()[1:]:
        if ";" in line:
            code, lbl = line.split(";", 1)
            nace88_labels[norm_geo_code(code).zfill(2)] = lbl.strip()

    def _read_trar_wb(path: Path, sec_col: str, geo_col: str | None, geo_idx: dict[str, str]):
        wb_t = openpyxl.load_workbook(path, read_only=True, data_only=True)
        try:
            ws = wb_t[path.stem] if path.stem in wb_t.sheetnames else wb_t.active
            rows_t = ws.values
            cols_t = {c: i for i, c in enumerate(next(rows_t, ()))}
            di_t, si_t = cols_t["DATE"], cols_t[sec_col]
            gi_t = cols_t[geo_col] if geo_col else None
            r_idxs = [cols_t["TRAR_CVS"], cols_t["TRAR30J_CVS"], cols_t["TRAR90J_CVS"]]
            out: dict[str, dict[str, dict[str, list[float | None]]]] = {}
            seen_dates: set[str] = set()
            for r in rows_t:
                if not any(r):
                    continue
                geo = "FR"
                if gi_t is not None:
                    gs = slug(r[gi_t])
                    if gs in ("france-entiere", "metropole", "mayotte"):
                        continue
                    geo = geo_idx.get(gs, "")
                    if not geo:
                        continue
                m = to_month_iso(r[di_t])
                seen_dates.add(m)
                sec_raw = str(r[si_t] or "").strip()
                if not sec_raw:
                    continue
                rates = [round(v * 100.0, 3) if (v := num(r[k])) is not None else None for k in r_idxs]
                out.setdefault(geo, {}).setdefault(sec_raw, {})[m] = rates
            return out, seen_dates
        finally:
            wb_t.close()

    nat_trar, d1 = _read_trar_wb(paths.trar_nace88_xlsx, "nace88", None, {})
    reg_trar, d2 = _read_trar_wb(paths.trar_reg_xlsx, "nace28", "nv_region", reg_idx)
    dep_trar, d3 = _read_trar_wb(paths.trar_dep_xlsx, "nace5", "dept", dep_idx)
    trar_dates = sorted(d1 | d2 | d3)

    def _find_all_key(sec_dict: dict[str, Any]) -> str | None:
        for k in sec_dict:
            if slug(k) == "tous-secteurs":
                return k
        return None

    all_fr_key = _find_all_key(nat_trar["FR"])
    trar_all_series: dict[str, list[list[float | None]]] = {}
    fr_all_map = nat_trar["FR"][all_fr_key] if all_fr_key else {}
    trar_all_series["FR"] = [fr_all_map.get(m, [None, None, None]) for m in trar_dates]
    for rc in REGION_ORDER:
        ak = _find_all_key(reg_trar.get(rc, {}))
        rm = reg_trar[rc][ak] if ak else {}
        trar_all_series[rc] = [rm.get(m, [None, None, None]) for m in trar_dates]

    latest_idx = [
        max((i for i, row in enumerate(trar_all_series["FR"]) if row[h] is not None), default=len(trar_dates) - 1)
        for h in range(3)
    ]

    def _trar_tuple(obs_by_m: dict[str, list[float | None]]) -> list[float | None]:
        vals = []
        yoy = []
        for h, li in enumerate(latest_idx):
            d_cur = trar_dates[li]
            v = (obs_by_m.get(d_cur) or [None, None, None])[h]
            if v is None:
                for dm in reversed(trar_dates[: li + 1]):
                    cand = (obs_by_m.get(dm) or [None, None, None])[h]
                    if cand is not None:
                        v = cand
                        d_cur = dm
                        break
            pv = (obs_by_m.get(prev_month(d_cur, 12)) or [None, None, None])[h] if v is not None else None
            vals.append(v)
            yoy.append(pt_diff(v, pv))
        return vals + yoy

    trar_nace88 = []
    for sec_raw, obs in sorted(nat_trar["FR"].items()):
        if slug(sec_raw) == "tous-secteurs":
            continue
        code = norm_geo_code(sec_raw).zfill(2)
        lbl = nace88_labels.get(code, sec_raw)
        trar_nace88.append([code, lbl, *_trar_tuple(obs)])

    trar_reg_nace28: dict[str, dict[str, list[float | None]]] = {}
    for rc in REGION_ORDER:
        trar_reg_nace28[rc] = {}
        for sec_raw, obs in reg_trar.get(rc, {}).items():
            if slug(sec_raw) == "tous-secteurs":
                continue
            na_code = na28_slug_to_code.get(slug(sec_raw))
            if na_code:
                trar_reg_nace28[rc][na_code] = _trar_tuple(obs)

    dep_nace5_cols = ["ALL", "autres-services", "btp", "commerce", "hcr", "industrie-agriculture"]
    trar_dep_nace5: dict[str, list[list[float | None]]] = {}
    for dep_code, sec_dict in dep_trar.items():
        slug_obs = {("ALL" if slug(k) == "tous-secteurs" else slug(k)): v for k, v in sec_dict.items()}
        trar_dep_nace5[dep_code] = [_trar_tuple(slug_obs.get(col, {})) for col in dep_nace5_cols]

    trar = {
        "dates": trar_dates,
        "latestIdx": latest_idx,
        "allSeries": trar_all_series,
        "nace88": trar_nace88,
        "regNace28": trar_reg_nace28,
        "depNace5Cols": dep_nace5_cols,
        "depNace5": trar_dep_nace5,
    }
    return ms_mens, dpae_mens, dpae_all, trar
