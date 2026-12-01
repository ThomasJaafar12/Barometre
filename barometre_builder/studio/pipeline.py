"""Orchestrateur de construction du Studio PDF (fichiers statiques + shards JS)."""
from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path
from typing import Any

from .chiffres import build_chiffres_and_dpae
from .config import NACE17_TO_GS, NACE17_TO_NA28, REGION_ORDER, StudioPaths
from .emploi import build_emploi_ext_datasets, build_salaried_datasets
from .entreprises import build_delai_dataset, build_pcol_dataset
from .geometry import build_logo_inner, build_map_geometry
from .utils import pct, pt_diff


def build_baro_summary(
    ms_mens: dict[str, Any],
    dpae_mens: dict[str, Any],
    dpae_all: dict[str, Any],
    trar: dict[str, Any],
    pcol: dict[str, Any],
    delai: dict[str, Any],
    auto: dict[str, Any],
) -> dict[str, Any]:
    ms_d = ms_mens["dates"]
    ms_n = len(ms_d)
    ms_cur = ms_d[-1]

    def _ms_pair(arr):
        v, py = arr[ms_n - 1], arr[ms_n - 13]
        return [v, pct(v, py), (v - py) if (v is not None and py is not None) else None]

    i0, i30, i90 = trar["latestIdx"]
    t_dates = trar["dates"]
    d90 = t_dates[i90]

    def _trar_row(arr, h, idx):
        v = arr[idx][h]
        p1 = arr[idx - 1][h] if idx >= 1 else None
        py = arr[idx - 12][h] if idx >= 12 else None
        return [v, pt_diff(v, p1), pt_diff(v, py)]

    fd = dpae_mens["frDates"]
    fn = len(fd)
    fr_dpae_cur = dpae_mens["fr"][fn - 1]
    fr_dpae_m1 = dpae_mens["fr"][fn - 2]
    fr_dpae_y1 = dpae_mens["fr"][fn - 13]
    rd = dpae_mens["regDates"]
    rn = len(rd)

    pd_dates = pcol["dates"]
    pn = len(pd_dates)

    def _pcol_row(geo_modes):
        c, y1 = geo_modes["all"][pn - 1], geo_modes["all"][pn - 5]
        return [c[0], c[1], pct(c[0], y1[0]), pct(c[1], y1[1])]

    ad = dpae_all["dates"]
    an = len(ad)

    def _dpae_all_row(arr):
        c, y1 = arr[an - 1], arr[an - 13]
        tot_c = sum(c) if all(v is not None for v in c) else None
        tot_y = sum(y1) if all(v is not None for v in y1) else None
        return [tot_c, c[0], c[1], c[2], pct(tot_c, tot_y)]

    dl_dates = delai["dates"]
    dn = len(dl_dates)

    def _delai_row(geo_modes):
        c, y1 = geo_modes["all"][dn - 1], geo_modes["all"][dn - 5]
        dur = round(c[2] / c[0], 1) if c[0] > 0 else None
        return [c[0], c[1], dur, pct(c[0], y1[0]), pct(c[1], y1[1])]

    au_dates = auto["dates"]
    au_n = len(au_dates)

    def _auto_row(arr):
        c, y1 = arr[au_n - 1], arr[au_n - 5]
        return [c[0], c[1], c[2], pct(c[0], y1[0]), pct(c[1], y1[1]), pct(c[2], y1[2])]

    return {
        "ms_mens": {
            "date": ms_cur,
            "fr": _ms_pair(ms_mens["series"]["FR"]),
            "reg": {rc: _ms_pair(ms_mens["series"][rc]) for rc in REGION_ORDER},
        },
        "trar90": {
            "date": d90,
            "fr": _trar_row(trar["allSeries"]["FR"], 2, i90),
            "reg": {rc: _trar_row(trar["allSeries"][rc], 2, i90) for rc in REGION_ORDER},
        },
        "dpae_mens": {
            "frDate": fd[-1],
            "regDate": rd[-1],
            "fr": [fr_dpae_cur[0], fr_dpae_cur[1], fr_dpae_cur[2], pct(fr_dpae_cur[0], fr_dpae_m1[0]), pct(fr_dpae_cur[0], fr_dpae_y1[0])],
            "reg": {
                rc: [
                    dpae_mens["regions"][rc][rn - 1][0],
                    dpae_mens["regions"][rc][rn - 1][1],
                    dpae_mens["regions"][rc][rn - 1][2],
                    pct(dpae_mens["regions"][rc][rn - 1][0], dpae_mens["regions"][rc][rn - 2][0]),
                    pct(dpae_mens["regions"][rc][rn - 1][0], dpae_mens["regions"][rc][rn - 13][0]),
                ]
                for rc in REGION_ORDER
            },
        },
        "pcol": {
            "date": pd_dates[-1],
            "fr": _pcol_row(pcol["series"]["FR"]),
            "reg": {rc: _pcol_row(pcol["series"][rc]) for rc in REGION_ORDER},
        },
        "dpae_all": {
            "date": ad[-1],
            "fr": _dpae_all_row(dpae_all["series"]["FR"]),
            "reg": {rc: _dpae_all_row(dpae_all["series"][rc]) for rc in REGION_ORDER},
        },
        "delai": {
            "date": dl_dates[-1],
            "fr": _delai_row(delai["series"]["FR"]),
            "reg": {rc: _delai_row(delai["series"][rc]) for rc in REGION_ORDER},
        },
        "trar_3h": {
            "dates": [t_dates[i0], t_dates[i30], t_dates[i90]],
            "fr": [
                [_trar_row(trar["allSeries"]["FR"], 0, i0)[0], _trar_row(trar["allSeries"]["FR"], 0, i0)[2]],
                [_trar_row(trar["allSeries"]["FR"], 1, i30)[0], _trar_row(trar["allSeries"]["FR"], 1, i30)[2]],
                [_trar_row(trar["allSeries"]["FR"], 2, i90)[0], _trar_row(trar["allSeries"]["FR"], 2, i90)[2]],
            ],
        },
        "auto": {
            "date": auto["latestDate"],
            "fr": _auto_row(auto["series"]["FR"]),
            "reg": {rc: _auto_row(auto["series"][rc]) for rc in REGION_ORDER},
        },
    }


STUDIO_DATA_FILES: tuple[str, ...] = (
    "assets/data/meta_snapshot.js",
    "assets/data/cat_chiffres.js",
    "assets/data/cat_entreprises.js",
    "assets/data/cat_emploi_ext.js",
    "assets/data/history_FR.js",
    *(f"assets/data/history_{rc}.js" for rc in REGION_ORDER),
)

_STUDIO_DATA_CACHE: dict[tuple[Path, tuple[tuple[str, int, int], ...]], tuple[dict[str, Any], dict[str, bytes]]] = {}


def _source_fingerprint(cfg: StudioPaths) -> tuple[tuple[str, int, int], ...]:
    source_paths = (
        cfg.salaried_csv,
        cfg.dep_salaried_csv,
        cfg.auto_csv,
        cfg.monthly_payroll_xlsx,
        cfg.monthly_dpae_xlsx,
        cfg.dpae_reg_xlsx,
        cfg.pcol_xlsx,
        cfg.delai_xlsx,
        cfg.trar_nace88_xlsx,
        cfg.trar_reg_xlsx,
        cfg.trar_dep_xlsx,
        cfg.nace88_labels_csv,
        cfg.geo_regions_path,
        cfg.geo_europe_path,
        cfg.logo_svg_path,
    )
    rows = []
    for path in source_paths:
        st = path.stat()
        rows.append((str(path), st.st_size, st.st_mtime_ns))
    return tuple(rows)


def _compute_studio_payloads(cfg: StudioPaths) -> tuple[dict[str, Any], dict[str, bytes], dict[str, Any]]:
    """Construit en mémoire meta_snapshot et les 22 shards JS de données sans écriture disque."""
    sal = build_salaried_datasets(cfg)
    data_files: dict[str, bytes] = {}
    for rc, hist_r in sal["history_by_reg"].items():
        hist_json = json.dumps(hist_r, separators=(",", ":"), ensure_ascii=False)
        data_files[f"assets/data/history_{rc}.js"] = (
            f'(globalThis.BAROMETRE_HISTORY ||= {{}})["{rc}"] = {hist_json};\n'
        ).encode("utf-8")

    departments_meta, dep_names, dep_eff_ms, auto_obj = build_emploi_ext_datasets(cfg)
    ms_mens, dpae_mens, dpae_all, trar_obj = build_chiffres_and_dpae(
        cfg, sal["reg_names"], dep_names, sal["na28_slug_to_code"]
    )
    pcol_obj = build_pcol_dataset(cfg, sal["reg_names"])
    delai_obj = build_delai_dataset(cfg, sal["reg_names"])
    baro_summary = build_baro_summary(ms_mens, dpae_mens, dpae_all, trar_obj, pcol_obj, delai_obj, auto_obj)

    data_files["assets/data/cat_chiffres.js"] = (
        "globalThis.BAROMETRE_CAT_CHIFFRES = "
        + json.dumps({"ms_mens": ms_mens, "dpae_mens": dpae_mens, "trar": trar_obj}, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    ).encode("utf-8")
    data_files["assets/data/cat_entreprises.js"] = (
        "globalThis.BAROMETRE_CAT_ENTREPRISES = "
        + json.dumps({"pcol": pcol_obj, "dpae_all": dpae_all, "delai": delai_obj}, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    ).encode("utf-8")
    data_files["assets/data/cat_emploi_ext.js"] = (
        "globalThis.BAROMETRE_CAT_EMPLOI_EXT = "
        + json.dumps({"depEffMs": dep_eff_ms, "auto": auto_obj}, separators=(",", ":"), ensure_ascii=False)
        + ";\n"
    ).encode("utf-8")

    meta_obj = {
        "dates": sal["dates"],
        "latestYear": sal["latest_year"],
        "prevYear": sal["prev_year"],
        "regions": sal["regions_meta"],
        "mergedRegions": sal["merged_regions"],
        "departments": departments_meta,
        "sectors": sal["sectors_meta"],
        "nace17ToGs": NACE17_TO_GS,
        "nace17ToNa28": NACE17_TO_NA28,
        "baroSummary": baro_summary,
        "audit": sal["audit"],
        "logoInner": build_logo_inner(cfg.logo_svg_path),
        "map": build_map_geometry(cfg.geo_regions_path, cfg.geo_europe_path),
        "snapshot": sal["snapshot"],
        "oldSnap": sal["old_snap"],
    }
    data_files["assets/data/meta_snapshot.js"] = (
        f"globalThis.BAROMETRE_META = {json.dumps(meta_obj, separators=(',', ':'), ensure_ascii=False)};\n"
    ).encode("utf-8")

    extra = {
        "cur_date": sal["cur_date"],
        "baroSummary": baro_summary,
        "snapshot": sal["snapshot"],
    }
    return meta_obj, data_files, extra


def build_studio_data(source_root: Path) -> tuple[dict[str, Any], dict[str, bytes]]:
    """Retourne (meta_obj, data_files) pour l'assemblage du Baromètre, avec cache en mémoire."""
    resolved_root = Path(source_root).resolve()
    cfg = StudioPaths.resolve(
        repo_root=resolved_root,
        assets_dir=resolved_root / "Assets",
        web_dir=resolved_root,
        dist_dir=resolved_root / "dist",
    )
    key = (resolved_root, _source_fingerprint(cfg))
    cached = _STUDIO_DATA_CACHE.get(key)
    if cached is not None:
        meta_obj, data_files = cached
        return meta_obj, dict(data_files)
    meta_obj, data_files, _ = _compute_studio_payloads(cfg)
    _STUDIO_DATA_CACHE[key] = (meta_obj, data_files)
    return meta_obj, dict(data_files)


def sync_web_assets(web_dir: Path, dist_dir: Path) -> None:
    """Copie la façade web/ (HTML, CSS, JS, vendor) vers dist/ sans écraser dist/assets/data."""
    if not web_dir.exists():
        raise FileNotFoundError(f"Répertoire web source introuvable : {web_dir}")
    dist_dir.mkdir(parents=True, exist_ok=True)
    for src in web_dir.rglob("*"):
        if src.is_dir():
            continue
        rel = src.relative_to(web_dir)
        dst = dist_dir / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)


def build_pdf_studio(paths: StudioPaths | None = None) -> dict[str, Any]:
    """Assemble dist/ et écrit les shards JS de données du Studio PDF."""
    cfg = paths or StudioPaths.resolve()
    sync_web_assets(cfg.web_dir, cfg.dist_dir)
    cfg.data_out_dir.mkdir(parents=True, exist_ok=True)

    meta_obj, data_files, extra = _compute_studio_payloads(cfg)
    for rel_path, content in data_files.items():
        filename = Path(rel_path).name
        (cfg.data_out_dir / filename).write_bytes(content)

    baro_summary = extra["baroSummary"]
    snapshot = extra["snapshot"]
    hist_sizes = [p.stat().st_size for p in cfg.data_out_dir.glob("history_*.js")]
    fr_cur = snapshot["FR"]["ALL"][0]
    print(f"dist               : {cfg.dist_dir}")
    print(f"assets             : {cfg.assets_dir}")
    print(f"meta_snapshot.js   : {(cfg.data_out_dir / 'meta_snapshot.js').stat().st_size / 1024:.1f} Ko")
    print(f"cat_chiffres.js    : {(cfg.data_out_dir / 'cat_chiffres.js').stat().st_size / 1024:.1f} Ko")
    print(f"cat_entreprises.js : {(cfg.data_out_dir / 'cat_entreprises.js').stat().st_size / 1024:.1f} Ko")
    print(f"cat_emploi_ext.js  : {(cfg.data_out_dir / 'cat_emploi_ext.js').stat().st_size / 1024:.1f} Ko")
    print(f"history_*.js       : {len(hist_sizes)} fichiers, max={max(hist_sizes)/1024:.1f} Ko, total={sum(hist_sizes)/1024:.1f} Ko")
    print(f"Vérif Emploi FR {extra['cur_date']}: Eff={fr_cur[0]:,} | MS={fr_cur[1]/1e9:.2f} Md€")
    print(f"Vérif MS mensuelle {baro_summary['ms_mens']['date']}: {baro_summary['ms_mens']['fr'][0]/1e9:.2f} Md€ (GA {baro_summary['ms_mens']['fr'][1]:+.2f}%)")
    print(f"Vérif TRAR 3h {baro_summary['trar_3h']['dates']}: J0={baro_summary['trar_3h']['fr'][0][0]:.2f}% | J30={baro_summary['trar_3h']['fr'][1][0]:.2f}% | J90={baro_summary['trar_3h']['fr'][2][0]:.2f}%")
    print(f"Vérif DPAE longs {baro_summary['dpae_mens']['frDate']}: {baro_summary['dpae_mens']['fr'][0]:,} | DPAE tot {baro_summary['dpae_all']['date']}: {baro_summary['dpae_all']['fr'][0]:,}")
    print(f"Vérif PCOL {baro_summary['pcol']['date']}: {baro_summary['pcol']['fr'][0]:,} proc / {baro_summary['pcol']['fr'][1]:,} empl.")
    print(f"Vérif DELAI {baro_summary['delai']['date']}: {baro_summary['delai']['fr'][0]:,} acc / {baro_summary['delai']['fr'][1]/1e6:.2f} M€ / {baro_summary['delai']['fr'][2]} mois")
    print(f"Vérif AUTO {baro_summary['auto']['date']}: éco={baro_summary['auto']['fr'][0]:,} | adm={baro_summary['auto']['fr'][1]:,} | CA={baro_summary['auto']['fr'][2]/1e9:.2f} Md€")

    return {"paths": cfg, "baroSummary": baro_summary, "snapshot": snapshot, "meta": meta_obj}


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Construit le générateur PDF modulaire du Baromètre Urssaf.")
    parser.add_argument("--assets-dir", type=Path, default=None, help="Chemin vers le dossier Assets (Data_source, Geo, logo).")
    parser.add_argument("--web-dir", type=Path, default=None, help="Chemin vers les sources web/ HTML/CSS/JS.")
    parser.add_argument("--dist-dir", type=Path, default=None, help="Répertoire de sortie compilé (défaut : ./dist).")
    args = parser.parse_args(argv)
    paths = StudioPaths.resolve(assets_dir=args.assets_dir, web_dir=args.web_dir, dist_dir=args.dist_dir)
    build_pdf_studio(paths)
