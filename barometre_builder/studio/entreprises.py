"""Catégorie 02 (Santé des entreprises) : procédures collectives et délais de paiement."""
from __future__ import annotations

from typing import Any

import openpyxl

from .config import NACE17_LABELS, REGION_ORDER, StudioPaths
from .utils import num, prev_year_q, reg_slug_index, slug, to_date_iso


def build_pcol_dataset(paths: StudioPaths, reg_names: dict[str, str]) -> dict[str, Any]:
    reg_idx = reg_slug_index(reg_names)
    wb = openpyxl.load_workbook(paths.pcol_xlsx, read_only=True, data_only=True)
    try:
        rows = wb.active.values
        cols = {c: i for i, c in enumerate(next(rows, ()))}
        di, ri, si = cols["Date_traitement"], cols["Grdreggeo_sirenbaro"], cols["Secteur_nace_17_baro"]
        c_nb = [cols["Nb_SJ"], cols["Nb_RJ"], cols["Nb_LJ"]]
        c_em = [cols["Emploi_menace_detruit_SJ"], cols["Emploi_menace_detruit_RJ"], cols["Emploi_menace_detruit_LJ"]]

        acc: dict[str, dict[str, dict[str, list[float]]]] = {}
        all_dates_set: set[str] = set()
        seen_secs: set[str] = set()
        for r in rows:
            if not any(r):
                continue
            d = to_date_iso(r[di])
            if d < "2014-01-01":
                continue
            all_dates_set.add(d)
            rc = reg_idx.get(slug(r[ri]))
            sec_raw = str(r[si] or "").strip()
            sec = sec_raw.split()[0] if sec_raw else "Inconnu"
            if sec == "":
                sec = "Inconnu"
            seen_secs.add(sec)
            vals = [(num(r[k]) or 0.0) for k in (*c_nb, *c_em)]
            targets = ["FR"] if rc not in REGION_ORDER else ["FR", rc]
            for g in targets:
                g_map = acc.setdefault(g, {})
                for s in ("ALL", sec):
                    cell = g_map.setdefault(s, {}).setdefault(d, [0.0] * 6)
                    for k in range(6):
                        cell[k] += vals[k]
    finally:
        wb.close()

    dates = sorted(all_dates_set)
    cur_d, q1_d, y1_d = dates[-1], dates[-2], prev_year_q(dates[-1])
    sec_order = sorted(s for s in seen_secs if s != "Inconnu") + (["Inconnu"] if "Inconnu" in seen_secs else [])
    sectors = [[sc, NACE17_LABELS.get(sc, sc)] for sc in sec_order]

    series: dict[str, dict[str, list[list[int]]]] = {}
    sec_snap: dict[str, dict[str, list[int]]] = {}
    for g in ["FR"] + REGION_ORDER:
        all_d = acc.get(g, {}).get("ALL", {})
        modes = {"all": [], "sj": [], "rj": [], "lj": []}
        for d in dates:
            c = all_d.get(d, [0.0] * 6)
            modes["all"].append([int(round(c[0] + c[1] + c[2])), int(round(c[3] + c[4] + c[5]))])
            modes["sj"].append([int(round(c[0])), int(round(c[3]))])
            modes["rj"].append([int(round(c[1])), int(round(c[4]))])
            modes["lj"].append([int(round(c[2])), int(round(c[5]))])
        series[g] = modes

        sec_snap[g] = {}
        for sc in sec_order:
            sm = acc.get(g, {}).get(sc, {})
            cc = sm.get(cur_d, [0.0] * 6)
            cq = sm.get(q1_d, [0.0] * 6)
            cy = sm.get(y1_d, [0.0] * 6)
            sec_snap[g][sc] = [
                int(round(cc[0] + cc[1] + cc[2])),
                int(round(cc[3] + cc[4] + cc[5])),
                int(round(cq[0] + cq[1] + cq[2])),
                int(round(cy[0] + cy[1] + cy[2])),
                int(round(cy[3] + cy[4] + cy[5])),
                int(round(cc[0])),
                int(round(cc[1])),
                int(round(cc[2])),
            ]
    return {"dates": dates, "sectors": sectors, "series": series, "secSnap": sec_snap}


def build_delai_dataset(paths: StudioPaths, reg_names: dict[str, str]) -> dict[str, Any]:
    reg_idx = reg_slug_index(reg_names)
    wb = openpyxl.load_workbook(paths.delai_xlsx, read_only=True, data_only=True)
    try:
        rows = wb.active.values
        cols = {c: i for i, c in enumerate(next(rows, ()))}
        gi, di = cols["Grdreggest_compte"], cols["Date_accord"]
        pi, si = cols["Delai_proactif"], cols["Secteur_nace_17_baro"]
        ni, mi, dui = cols["Nb_accord"], cols["Mt_accord"], cols["duree_mois"]

        acc: dict[str, dict[str, dict[str, dict[str, list[float]]]]] = {}
        all_dates_set: set[str] = set()
        seen_secs: dict[str, str] = {}
        for r in rows:
            if not any(r):
                continue
            d = to_date_iso(r[di])
            if d < "2014-01-01":
                continue
            all_dates_set.add(d)
            rc = reg_idx.get(slug(r[gi]))
            sec_raw = str(r[si] or "Inconnu").strip()
            sec_code = sec_raw.split()[0] if sec_raw else "Inconnu"
            seen_secs[sec_code] = NACE17_LABELS.get(sec_code, sec_raw)
            mode = "proactif" if int(num(r[pi]) or 0) == 1 else "classique"
            nb = num(r[ni]) or 0.0
            mt = num(r[mi]) or 0.0
            du = num(r[dui]) or 0.0
            targets = ["FR"] if rc not in REGION_ORDER else ["FR", rc]
            for g in targets:
                gm = acc.setdefault(g, {})
                for md in ("all", mode):
                    mm = gm.setdefault(md, {})
                    for sc in ("ALL", sec_code):
                        cell = mm.setdefault(sc, {}).setdefault(d, [0.0, 0.0, 0.0])
                        cell[0] += nb
                        cell[1] += mt
                        cell[2] += du
    finally:
        wb.close()

    dates = sorted(all_dates_set)
    cur_d, y1_d = dates[-1], prev_year_q(dates[-1])
    sec_order = sorted(s for s in seen_secs if s != "Inconnu") + (["Inconnu"] if "Inconnu" in seen_secs else [])
    sectors = [[sc, seen_secs[sc]] for sc in sec_order]

    series: dict[str, dict[str, list[list[int]]]] = {}
    sec_snap: dict[str, dict[str, list[int]]] = {}
    for g in ["FR"] + REGION_ORDER:
        series[g] = {}
        for md in ("all", "proactif", "classique"):
            md_map = acc.get(g, {}).get(md, {}).get("ALL", {})
            series[g][md] = [
                [int(round(c[0])), int(round(c[1])), int(round(c[2]))]
                if (c := md_map.get(d)) else [0, 0, 0]
                for d in dates
            ]
        sec_snap[g] = {}
        all_sec = acc.get(g, {}).get("all", {})
        pro_sec = acc.get(g, {}).get("proactif", {})
        for sc in sec_order:
            cc = all_sec.get(sc, {}).get(cur_d, [0.0, 0.0, 0.0])
            cy = all_sec.get(sc, {}).get(y1_d, [0.0, 0.0, 0.0])
            cp = pro_sec.get(sc, {}).get(cur_d, [0.0, 0.0, 0.0])
            sec_snap[g][sc] = [
                int(round(cc[0])), int(round(cc[1])), int(round(cc[2])),
                int(round(cy[0])), int(round(cy[1])),
                int(round(cp[0])), int(round(cp[1])),
            ]
    return {"dates": dates, "sectors": sectors, "series": series, "secSnap": sec_snap}
