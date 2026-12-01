"""Catégorie 03 (Conjoncture de l'emploi) : salariés CVS/brut et auto-entrepreneurs."""
from __future__ import annotations

from typing import Any

import pandas as pd

from .config import DROM_CODES, GS_SHORT, NA28_CLEAN, REGION_ORDER, REGION_SIGLES, StudioPaths
from .utils import auto_gs_group, norm_geo_code, prev_year_q, slug


def build_salaried_datasets(paths: StudioPaths) -> dict[str, Any]:
    df = pd.read_csv(paths.salaried_csv, sep=";", encoding="utf-8-sig")
    df.columns = [c.replace("\ufeff", "").strip() for c in df.columns]

    val_cols = [
        "Effectifs salariés (CVS)",
        "Masse salariale (CVS)",
        "Effectifs salariés (brut)",
        "Masse salariale (brut)",
    ]
    for col in val_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df["Année"] = df["Année"].astype(int)
    df["Trimestre"] = df["Trimestre"].astype(int)
    df["Code région"] = df["Code région"].astype(int).astype(str).str.zfill(2)
    df["Code ancienne région"] = df["Code ancienne région"].astype(int).astype(str).str.zfill(2)
    df["GS_code"] = df["Grand secteur d'activité"].str.partition(" ")[0]
    df["NA_code"] = df["Secteur NA28i"].str.partition(" ")[0]
    df["NA_raw"] = df["Secteur NA28i"].str.partition(" ")[2]

    dup_count = int(df.duplicated(subset=["Code région", "Code ancienne région", "NA_code", "Année", "Trimestre"]).sum())
    null_ms = df[df["Masse salariale (CVS)"].isna()]
    audit = {
        "row_count": int(len(df)),
        "dup_count": dup_count,
        "null_eff_count": int(df["Effectifs salariés (CVS)"].isna().sum()),
        "null_ms_count": int(len(null_ms)),
        "null_ms_detail": (
            f"{len(null_ms)} valeurs nulles historiques en masse salariale "
            f"({null_ms['Région'].iloc[0]}, {null_ms['NA_code'].iloc[0]}, "
            f"{int(null_ms['Année'].min())}–{int(null_ms['Année'].max())}, aucune depuis {int(null_ms['Année'].max()) + 1})"
            if len(null_ms) > 0
            else "Aucune valeur manquante"
        ),
    }

    q_table = (
        df[["Année", "Trimestre", "Dernier jour du trimestre"]]
        .drop_duplicates()
        .sort_values(["Année", "Trimestre"])
        .reset_index(drop=True)
    )
    dates = q_table["Dernier jour du trimestre"].tolist()
    date_to_idx = {d: i for i, d in enumerate(dates)}
    n_q = len(dates)

    latest_y = int(q_table["Année"].iloc[-1])
    prev_y = latest_y - 1
    idx_19 = date_to_idx["2019-12-31"]
    idx_98 = 0
    idx_cur_year = [i for i, d in enumerate(dates) if d.startswith(f"{latest_y}-")]
    idx_prev_year = [i for i, d in enumerate(dates) if d.startswith(f"{prev_y}-")]

    reg_names = df[["Code région", "Région"]].drop_duplicates().set_index("Code région")["Région"].to_dict()
    regions_meta = [["FR", "France hors Mayotte", "FR", False]]
    for code in REGION_ORDER:
        regions_meta.append([code, reg_names[code], REGION_SIGLES[code], code in DROM_CODES])

    old_pairs = (
        df[["Code région", "Code ancienne région", "Ancienne région"]]
        .drop_duplicates()
        .sort_values(["Code région", "Code ancienne région"])
    )
    old_by_reg: dict[str, list[list[str]]] = {}
    for _, row in old_pairs.iterrows():
        old_by_reg.setdefault(row["Code région"], []).append([row["Code ancienne région"], row["Ancienne région"]])
    merged_regions = {k: v for k, v in old_by_reg.items() if len(v) > 1}

    gs_rows = df[["GS_code", "Grand secteur d'activité"]].drop_duplicates().sort_values("GS_code")
    na_rows = df[["NA_code", "NA_raw", "GS_code"]].drop_duplicates().sort_values(["GS_code", "NA_code"])
    sectors_meta = [["ALL", "Tous secteurs", "Tous secteurs", None]]
    for _, r in gs_rows.iterrows():
        c = r["GS_code"]
        sectors_meta.append([c, r["Grand secteur d'activité"], GS_SHORT[c], None])
    for _, r in na_rows.iterrows():
        c = r["NA_code"]
        sectors_meta.append([c, r["NA_raw"], NA28_CLEAN.get(c, r["NA_raw"]), r["GS_code"]])

    all_sector_codes = [s[0] for s in sectors_meta]
    all_region_codes = ["FR"] + REGION_ORDER

    base_grp = (
        df.groupby(["Dernier jour du trimestre", "Code région", "GS_code", "NA_code"], as_index=False)[val_cols]
        .sum(min_count=1)
    )

    def _agg_series(filtered: pd.DataFrame) -> list[list[int | None]]:
        g = filtered.groupby("Dernier jour du trimestre")[val_cols].sum(min_count=1).reindex(dates)
        arr = []
        for idx_row in range(n_q):
            vals = g.iloc[idx_row]
            arr.append([None if pd.isna(vals[c]) else int(round(float(vals[c]))) for c in val_cols])
        return arr

    def _sum_optional(series: list[list[int | None]], indices: list[int], metric_idx: int) -> int | None:
        vals = [series[i][metric_idx] for i in indices]
        return None if any(v is None for v in vals) else int(sum(vals))

    snapshot: dict[str, dict[str, Any]] = {rc: {} for rc in all_region_codes}
    history_by_reg: dict[str, dict[str, list[list[int | None]]]] = {}

    for rc in all_region_codes:
        sub_r = base_grp if rc == "FR" else base_grp[base_grp["Code région"] == rc]
        hist_r: dict[str, list[list[int | None]]] = {}
        for sc in all_sector_codes:
            if sc == "ALL":
                sub_s = sub_r
            elif sc.startswith("GS"):
                sub_s = sub_r[sub_r["GS_code"] == sc]
            else:
                sub_s = sub_r[sub_r["NA_code"] == sc]
            series = _agg_series(sub_s)
            hist_r[sc] = series
            snapshot[rc][sc] = [
                [series[-1][0], series[-1][1]],
                [series[-2][0], series[-2][1]],
                [series[-5][0], series[-5][1]],
                [series[idx_19][0], series[idx_19][1]],
                [series[idx_98][0], series[idx_98][1]],
                [_sum_optional(series, idx_cur_year, 0), _sum_optional(series, idx_cur_year, 1)],
                [_sum_optional(series, idx_prev_year, 0), _sum_optional(series, idx_prev_year, 1)],
                [series[-3][0], series[-3][2]],
            ]
        history_by_reg[rc] = hist_r

    cur_date = dates[-1]
    y1_date = dates[-5]
    old_merged_codes = {oc for olist in merged_regions.values() for oc, _ in olist}
    sub_old = df[(df["Code ancienne région"].isin(old_merged_codes)) & (df["Dernier jour du trimestre"].isin([cur_date, y1_date]))]
    old_snap: dict[str, dict[str, list[Any]]] = {}
    for oc in sorted(old_merged_codes):
        so = sub_old[sub_old["Code ancienne région"] == oc]
        old_snap[oc] = {}
        for sc in all_sector_codes:
            if sc == "ALL":
                sos = so
            elif sc.startswith("GS"):
                sos = so[so["GS_code"] == sc]
            else:
                sos = so[so["NA_code"] == sc]
            g = sos.groupby("Dernier jour du trimestre")[["Effectifs salariés (CVS)", "Masse salariale (CVS)"]].sum(min_count=1)
            c_row = g.loc[cur_date] if cur_date in g.index else None
            y_row = g.loc[y1_date] if y1_date in g.index else None
            old_snap[oc][sc] = [
                None if (c_row is None or pd.isna(c_row["Effectifs salariés (CVS)"])) else int(round(float(c_row["Effectifs salariés (CVS)"]))),
                None if (c_row is None or pd.isna(c_row["Masse salariale (CVS)"])) else int(round(float(c_row["Masse salariale (CVS)"]))),
                None if (y_row is None or pd.isna(y_row["Effectifs salariés (CVS)"])) else int(round(float(y_row["Effectifs salariés (CVS)"]))),
                None if (y_row is None or pd.isna(y_row["Masse salariale (CVS)"])) else int(round(float(y_row["Masse salariale (CVS)"]))),
            ]

    na28_slug_to_code = {slug(r["NA_raw"]): r["NA_code"] for _, r in na_rows.iterrows()}
    na28_slug_to_code.update({
        slug("Action sociale et hébergement médico"): "QB",
        slug("autres activités de services*"): "SZ",
        slug("Cokéfaction, raffinage, industrie chimique et pharmaceutique"): "CD-CE-CF",
        slug("Industries agro"): "CA",
    })

    return {
        "dates": dates,
        "cur_date": cur_date,
        "latest_year": latest_y,
        "prev_year": prev_y,
        "regions_meta": regions_meta,
        "merged_regions": merged_regions,
        "sectors_meta": sectors_meta,
        "reg_names": reg_names,
        "na28_slug_to_code": na28_slug_to_code,
        "audit": audit,
        "snapshot": snapshot,
        "old_snap": old_snap,
        "history_by_reg": history_by_reg,
    }


def build_emploi_ext_datasets(paths: StudioPaths) -> tuple[list[list[str]], dict[str, str], dict[str, Any], dict[str, Any]]:
    df_dep = pd.read_csv(paths.dep_salaried_csv, sep=";", encoding="utf-8-sig")
    df_dep.columns = [c.replace("\ufeff", "").strip() for c in df_dep.columns]
    df_dep["Code région"] = df_dep["Code région"].map(lambda v: norm_geo_code(v).zfill(2))
    df_dep = df_dep[df_dep["Code région"].isin(REGION_ORDER)].copy()
    df_dep["depCode"] = df_dep["Code département"].map(norm_geo_code)
    df_dep["GS_code"] = df_dep["Grand secteur d'activité"].str.partition(" ")[0]
    for col in ("Effectifs salariés (CVS)", "Masse salariale (CVS)"):
        df_dep[col] = pd.to_numeric(df_dep[col], errors="coerce")

    dep_pairs = df_dep[["depCode", "Département", "Code région"]].drop_duplicates().sort_values(["Code région", "depCode"])
    departments_meta = [[r["depCode"], r["Département"], r["Code région"]] for _, r in dep_pairs.iterrows()]
    dep_names = {r["depCode"]: r["Département"] for _, r in dep_pairs.iterrows()}

    dep_latest = str(df_dep["Dernier jour du Trimestre"].max())
    dep_y1 = prev_year_q(dep_latest)
    sub_d = df_dep[df_dep["Dernier jour du Trimestre"].isin([dep_latest, dep_y1])]
    cols_dep = ["ALL", "GS1", "GS2", "GS3", "GS4", "GS5", "GS6", "GS7"]
    by_dep_eff: dict[str, list[list[int | None]]] = {}
    for dc in sorted(dep_names.keys()):
        sd = sub_d[sub_d["depCode"] == dc]
        arr = []
        for col in cols_dep:
            sdc = sd if col == "ALL" else sd[sd["GS_code"] == col]
            g = sdc.groupby("Dernier jour du Trimestre")[["Effectifs salariés (CVS)", "Masse salariale (CVS)"]].sum(min_count=1)
            rc_row = g.loc[dep_latest] if dep_latest in g.index else None
            ry_row = g.loc[dep_y1] if dep_y1 in g.index else None
            arr.append([
                None if (rc_row is None or pd.isna(rc_row["Effectifs salariés (CVS)"])) else int(round(float(rc_row["Effectifs salariés (CVS)"]))),
                None if (rc_row is None or pd.isna(rc_row["Masse salariale (CVS)"])) else int(round(float(rc_row["Masse salariale (CVS)"]))),
                None if (ry_row is None or pd.isna(ry_row["Effectifs salariés (CVS)"])) else int(round(float(ry_row["Effectifs salariés (CVS)"]))),
                None if (ry_row is None or pd.isna(ry_row["Masse salariale (CVS)"])) else int(round(float(ry_row["Masse salariale (CVS)"]))),
            ])
        by_dep_eff[dc] = arr
    dep_eff_ms = {"latestDate": dep_latest, "cols": cols_dep, "byDep": by_dep_eff}

    df_auto = pd.read_csv(paths.auto_csv, sep=";", encoding="utf-8-sig")
    df_auto.columns = [c.replace("\ufeff", "").strip() for c in df_auto.columns]
    df_auto = df_auto[df_auto["Région"] != "_non classé ailleurs_"].copy()
    df_auto["regCode"] = df_auto["Code région"].map(lambda v: norm_geo_code(v).zfill(2))
    df_auto = df_auto[df_auto["regCode"].isin(REGION_ORDER)].copy()
    df_auto["depCode"] = df_auto["Code Département"].map(norm_geo_code)
    for col in ("Economiquement actifs", "Administrativement actifs", "Chiffres d'affaires"):
        df_auto[col] = pd.to_numeric(df_auto[col], errors="coerce").fillna(0.0)

    auto_dates = sorted(df_auto["Dernier jour du trimestre"].unique().tolist())
    auto_latest = auto_dates[-1]
    auto_y1 = prev_year_q(auto_latest)
    a_cols = ["Economiquement actifs", "Administrativement actifs", "Chiffres d'affaires"]

    grp_auto_reg = df_auto.groupby(["regCode", "Dernier jour du trimestre"])[a_cols].sum()
    grp_auto_fr = df_auto.groupby("Dernier jour du trimestre")[a_cols].sum()
    auto_series: dict[str, list[list[int]]] = {"FR": [], **{rc: [] for rc in REGION_ORDER}}
    for d in auto_dates:
        if d in grp_auto_fr.index:
            fr_r = grp_auto_fr.loc[d]
            auto_series["FR"].append([int(round(fr_r[c])) for c in a_cols])
        else:
            auto_series["FR"].append([0, 0, 0])
        for rc in REGION_ORDER:
            if (rc, d) in grp_auto_reg.index:
                rr = grp_auto_reg.loc[(rc, d)]
                auto_series[rc].append([int(round(rr[c])) for c in a_cols])
            else:
                auto_series[rc].append([0, 0, 0])

    sub_auto = df_auto[df_auto["Dernier jour du trimestre"].isin([auto_latest, auto_y1])]
    grp_dep_cur = sub_auto[sub_auto["Dernier jour du trimestre"] == auto_latest].groupby("depCode")[a_cols].sum()
    grp_dep_y1 = sub_auto[sub_auto["Dernier jour du trimestre"] == auto_y1].groupby("depCode")[a_cols].sum()
    auto_by_dep: dict[str, list[int]] = {}
    for dc in sorted(dep_names.keys()):
        cc = grp_dep_cur.loc[dc] if dc in grp_dep_cur.index else None
        cy = grp_dep_y1.loc[dc] if dc in grp_dep_y1.index else None
        auto_by_dep[dc] = (
            [int(round(cc[c])) if cc is not None else 0 for c in a_cols]
            + [int(round(cy[c])) if cy is not None else 0 for c in a_cols]
        )

    sub_sec = sub_auto[sub_auto["Secteur d'activité"] != "_calage_"].copy()
    sub_sec["secCode"] = sub_sec["Secteur d'activité"].str.partition(" - ")[0].str.strip()
    sub_sec["secLabel"] = sub_sec["Secteur d'activité"].str.partition(" - ")[2].str.strip()
    sec_pairs = sub_sec[["secCode", "secLabel"]].drop_duplicates().sort_values("secCode")
    grp_sc_fr_cur = sub_sec[sub_sec["Dernier jour du trimestre"] == auto_latest].groupby("secCode")[a_cols].sum()
    grp_sc_fr_y1 = sub_sec[sub_sec["Dernier jour du trimestre"] == auto_y1].groupby("secCode")[a_cols].sum()
    grp_sc_reg_cur = sub_sec[sub_sec["Dernier jour du trimestre"] == auto_latest].groupby(["regCode", "secCode"])[a_cols].sum()
    grp_sc_reg_y1 = sub_sec[sub_sec["Dernier jour du trimestre"] == auto_y1].groupby(["regCode", "secCode"])[a_cols].sum()

    sec_order = sorted(sec_pairs["secCode"].tolist(), key=lambda c: -(grp_sc_fr_cur.loc[c, a_cols[0]] if c in grp_sc_fr_cur.index else 0.0))
    sec_lbl_map = dict(zip(sec_pairs["secCode"], sec_pairs["secLabel"]))
    auto_sectors = [[c, sec_lbl_map[c], auto_gs_group(c)] for c in sec_order]

    auto_by_reg_sec: dict[str, dict[str, list[int]]] = {"FR": {}, **{rc: {} for rc in REGION_ORDER}}
    for sc in sec_order:
        cc = grp_sc_fr_cur.loc[sc] if sc in grp_sc_fr_cur.index else None
        cy = grp_sc_fr_y1.loc[sc] if sc in grp_sc_fr_y1.index else None
        auto_by_reg_sec["FR"][sc] = ([int(round(cc[c])) for c in a_cols] if cc is not None else [0, 0, 0]) + ([int(round(cy[c])) for c in a_cols] if cy is not None else [0, 0, 0])
        for rc in REGION_ORDER:
            rc_c = grp_sc_reg_cur.loc[(rc, sc)] if (rc, sc) in grp_sc_reg_cur.index else None
            rc_y = grp_sc_reg_y1.loc[(rc, sc)] if (rc, sc) in grp_sc_reg_y1.index else None
            auto_by_reg_sec[rc][sc] = ([int(round(rc_c[c])) for c in a_cols] if rc_c is not None else [0, 0, 0]) + ([int(round(rc_y[c])) for c in a_cols] if rc_y is not None else [0, 0, 0])

    auto_obj = {
        "dates": auto_dates,
        "latestDate": auto_latest,
        "sectors": auto_sectors,
        "series": auto_series,
        "byDep": auto_by_dep,
        "byRegSec": auto_by_reg_sec,
    }
    return departments_meta, dep_names, dep_eff_ms, auto_obj
