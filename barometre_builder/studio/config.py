"""Configuration, résolution des chemins et nomenclatures du générateur PDF Baromètre."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REGION_ORDER = [
    "11", "24", "27", "28", "32", "44", "52", "53",
    "75", "76", "84", "93", "94", "01", "02", "03", "04",
]
METRO_CODES = {"11", "24", "27", "28", "32", "44", "52", "53", "75", "76", "84", "93", "94"}
DROM_CODES = ["01", "02", "03", "04"]

REGION_SIGLES = {
    "11": "IDF", "24": "CVL", "27": "BFC", "28": "NOR", "32": "HDF",
    "44": "GES", "52": "PDL", "53": "BRE", "75": "NAQ", "76": "OCC",
    "84": "AURA", "93": "PACA", "94": "COR", "01": "GUA", "02": "MAR",
    "03": "GUY", "04": "REU", "FR": "FR",
}

GS_SHORT = {
    "GS1": "Industrie",
    "GS2": "Construction",
    "GS3": "Commerce",
    "GS4": "Hôtellerie-restauration",
    "GS5": "Autres services marchands",
    "GS6": "Intérim",
    "GS7": "Services non marchands",
}

NA28_CLEAN = {
    "BZ": "Industries extractives",
    "CA": "Industries agro-alimentaires",
    "CB": "Habillement, textile et cuir",
    "CC": "Bois et papier",
    "CD-CE-CF": "Chimie, pharmacie & raffinage",
    "CG": "Plasturgie & minéraux non métal.",
    "CH": "Métallurgie & produits métalliques",
    "CI-CJ": "Électronique, info. & équip. élect.",
    "CK-CL": "Machines & matériel de transport",
    "CM": "Meubles, ind. div. & rép. machines",
    "DZ-EZ": "Énergie, eau & déchets",
    "FZ": "Construction",
    "GZ": "Commerce & réparation auto",
    "HZ": "Transports et entreposage",
    "IZ": "Hébergement et restauration",
    "JA-JB-JC": "Édition, télécoms & informatique",
    "KZ": "Activités financières & assurance",
    "LZ": "Activités immobilières",
    "MA": "Conseil, juridique & ingénierie",
    "MB-MC": "R&D & autres activités scientif.",
    "NZa": "Intérimaires",
    "NZb": "Services admin. & soutien (hors int.)",
    "OZ": "Administration publique (privé/ass.)",
    "PZ": "Enseignement",
    "QA": "Santé humaine",
    "QB": "Action sociale & médico-social",
    "RZ": "Arts, spectacles & loisirs",
    "SZ": "Autres activités de services",
}

PAYROLL_OLD_BY_REG = {
    "01": ("01",), "02": ("02",), "03": ("03",), "04": ("04",),
    "11": ("11",), "24": ("24",), "27": ("26", "43"), "28": ("23", "25"),
    "32": ("22", "31"), "44": ("21", "41", "42"), "52": ("52",), "53": ("53",),
    "75": ("54", "72", "74"), "76": ("73", "91"), "84": ("82", "83"),
    "93": ("93",), "94": ("94",),
}

NACE17_LABELS = {
    "AZ": "Agriculture, sylviculture et pêche",
    "C1": "Industries agro-alimentaires",
    "C2": "Cokéfaction et raffinage",
    "C3": "Équipements électriques & informatiques",
    "C4": "Matériels de transport",
    "C5": "Autres produits industriels",
    "DE": "Industries extractives, énergie & eau",
    "FZ": "Construction",
    "GZ": "Commerce & réparation auto",
    "HZ": "Transports et entreposage",
    "IZ": "Hébergement et restauration",
    "JZ": "Information et communication",
    "KZ": "Activités financières & assurance",
    "LZ": "Activités immobilières",
    "MN": "Activités scientif., tech. & soutien",
    "OQ": "Admin., enseignement, santé & social",
    "RU": "Autres activités de services",
    "Inconnu": "Secteur non renseigné",
}

NACE17_TO_GS = {
    "AZ": [], "C1": ["GS1"], "C2": ["GS1"], "C3": ["GS1"], "C4": ["GS1"], "C5": ["GS1"], "DE": ["GS1"],
    "FZ": ["GS2"], "GZ": ["GS3"], "IZ": ["GS4"],
    "HZ": ["GS5"], "JZ": ["GS5"], "KZ": ["GS5"], "LZ": ["GS5"], "MN": ["GS5", "GS6"],
    "OQ": ["GS7"], "RU": ["GS5"], "Inconnu": [],
}

NACE17_TO_NA28 = {
    "AZ": [], "C1": ["CA"], "C2": ["CD-CE-CF"], "C3": ["CI-CJ"], "C4": ["CK-CL"],
    "C5": ["CB", "CC", "CG", "CH", "CM"], "DE": ["BZ", "DZ-EZ"], "FZ": ["FZ"],
    "GZ": ["GZ"], "HZ": ["HZ"], "IZ": ["IZ"], "JZ": ["JA-JB-JC"], "KZ": ["KZ"],
    "LZ": ["LZ"], "MN": ["MA", "MB-MC", "NZa", "NZb"], "OQ": ["OZ", "PZ", "QA", "QB"],
    "RU": ["RZ", "SZ"], "Inconnu": [],
}


@dataclass(frozen=True)
class StudioPaths:
    """Chemins d'entrée et de sortie résolus pour un build autonome ou intégré."""

    repo_root: Path
    assets_dir: Path
    web_dir: Path
    dist_dir: Path
    data_out_dir: Path

    @classmethod
    def resolve(
        cls,
        repo_root: Path | None = None,
        assets_dir: Path | str | None = None,
        web_dir: Path | str | None = None,
        dist_dir: Path | str | None = None,
    ) -> StudioPaths:
        root = Path(repo_root).resolve() if repo_root else Path(__file__).resolve().parent.parent

        if assets_dir:
            resolved_assets = Path(assets_dir).resolve()
        elif os.environ.get("BAROMETRE_ASSETS_DIR"):
            resolved_assets = Path(os.environ["BAROMETRE_ASSETS_DIR"]).resolve()
        elif (root / "Assets").exists():
            resolved_assets = (root / "Assets").resolve()
        elif (root.parent / "Barometre" / "Assets").exists():
            resolved_assets = (root.parent / "Barometre" / "Assets").resolve()
        else:
            raise FileNotFoundError(
                "Répertoire Assets introuvable. Passez --assets-dir ou définissez BAROMETRE_ASSETS_DIR."
            )

        resolved_web = Path(web_dir).resolve() if web_dir else (root / "web").resolve()
        resolved_dist = Path(dist_dir).resolve() if dist_dir else (root / "dist").resolve()
        return cls(
            repo_root=root,
            assets_dir=resolved_assets,
            web_dir=resolved_web,
            dist_dir=resolved_dist,
            data_out_dir=resolved_dist / "assets" / "data",
        )

    @property
    def data_source_dir(self) -> Path:
        return self.assets_dir / "Data_source"

    @property
    def salaried_csv(self) -> Path:
        return self.data_source_dir / "effectifs-salaries-et-masse-salariale-du-secteur-prive-par-region-x-na38.csv"

    @property
    def dep_salaried_csv(self) -> Path:
        return self.data_source_dir / "effectifs-salaries-et-masse-salariale-du-secteur-prive-par-departement-x-grand-sec.csv"

    @property
    def auto_csv(self) -> Path:
        return self.data_source_dir / "auto-entrepreneurs-par-departement-secteur.csv"

    @property
    def monthly_payroll_xlsx(self) -> Path:
        return self.data_source_dir / "chiffre du mois" / "OPEND_BARO_REG_MS_MENS_06_2026reg60j.xlsx"

    @property
    def monthly_dpae_xlsx(self) -> Path:
        return self.data_source_dir / "chiffre du mois" / "OPEND_BARO_DPAE_09_2026fr30j.xlsx"

    @property
    def dpae_reg_xlsx(self) -> Path:
        return self.data_source_dir / "donnees_dpae_regions.xlsx"

    @property
    def pcol_xlsx(self) -> Path:
        return self.data_source_dir / "NB_PCOLL_1_TOT20764806547000.xlsx"

    @property
    def delai_xlsx(self) -> Path:
        return self.data_source_dir / "NB_DELAI_3_TOT19694778149800.xlsx"

    @property
    def trar_nace88_xlsx(self) -> Path:
        return self.data_source_dir / "DATAVIZ_TRAR_NACE88.xlsx"

    @property
    def trar_reg_xlsx(self) -> Path:
        return self.data_source_dir / "DATAVIZ_TRAR_NV_REGION_NACE28.xlsx"

    @property
    def trar_dep_xlsx(self) -> Path:
        return self.data_source_dir / "DATAVIZ_TRAR_DEP_NACE5.xlsx"

    @property
    def nace88_labels_csv(self) -> Path:
        return self.data_source_dir / "nace88-insee-naf-rev2.csv"

    @property
    def geo_regions_path(self) -> Path:
        return self.assets_dir / "Geo" / "france_regions_source.geojson"

    @property
    def geo_europe_path(self) -> Path:
        return self.assets_dir / "Geo" / "europe_context.json"

    @property
    def logo_svg_path(self) -> Path:
        return self.assets_dir / "logo" / "Urssaf.svg"
