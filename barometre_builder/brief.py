"""Projection légère des données existantes pour un public non spécialiste."""
from __future__ import annotations

import math


HISTORY_YEARS = 10
TRAR90_LABEL = "Taux de reste à recouvrer à 90 jours"


INDICATORS = (
    {"key": "payroll", "label": "Masse salariale", "unit": "euros", "frequency": "quarter",
     "definition": "La somme des rémunérations brutes versées par les employeurs du secteur privé au cours du trimestre.",
     "explanation": "Elle évolue avec le nombre de salariés, les salaires et le temps de travail. Une hausse ne signifie donc pas forcément que les salaires de chacun augmentent.",
     "source": "Urssaf · Masse salariale du secteur privé, corrigée des variations saisonnières."},
    {"key": "headcount", "label": "Effectifs salariés", "unit": "salaries", "frequency": "quarter",
     "definition": "Le nombre de salariés du secteur privé à la fin du trimestre.",
     "explanation": "Cet indicateur permet de suivre l’emploi salarié. Il ne décrit pas l’ensemble des emplois publics ou des travailleurs indépendants.",
     "source": "Urssaf · Effectifs salariés du secteur privé, corrigés des variations saisonnières."},
    {"key": "auto", "label": "Travailleurs indépendants", "unit": "autoEntrepreneurs", "frequency": "quarter",
     "definition": "Le nombre d’auto-entrepreneurs économiquement actifs ayant déclaré un chiffre d’affaires positif au cours du trimestre.",
     "explanation": "Un auto-entrepreneur est compté comme économiquement actif dès lors qu’il déclare un chiffre d’affaires non nul sur le trimestre. Les indépendants classiques hors micro-entreprise ne sont pas inclus.",
     "source": "Urssaf · Auto-entrepreneurs économiquement actifs, tous secteurs confondus."},
    {"key": "pcol", "label": "Procédures collectives", "unit": "procedures", "frequency": "quarter", "polarity": "inverse",
     "definition": "Les procédures ouvertes pour des entreprises en difficulté : sauvegarde, redressement ou liquidation judiciaire.",
     "explanation": "Toutes ces procédures n’entraînent pas une fermeture : la sauvegarde et le redressement visent aussi à permettre la poursuite de l’activité.",
     "source": "Urssaf · Ensemble des procédures collectives, tous secteurs confondus."},
    {"key": "jobs", "label": "Emplois menacés ou détruits", "unit": "emplois", "frequency": "quarter", "polarity": "inverse",
     "definition": "Le nombre d’emplois salariés menacés ou détruits par les procédures collectives ouvertes au cours du trimestre.",
     "explanation": "Cet indicateur reflète les effectifs des entreprises placées en sauvegarde, redressement ou liquidation judiciaire. Tous ces emplois ne sont pas nécessairement supprimés.",
     "source": "Urssaf · Ensemble des procédures collectives, tous secteurs confondus."},
    {"key": "dpae", "label": "Déclarations préalables à l’embauche", "unit": "declarations", "frequency": "month",
     "definition": "Les déclarations envoyées par les employeurs avant une embauche, pour les CDI, les CDD +30J et les CDD -30J.",
     "explanation": "Une personne peut faire l’objet de plusieurs déclarations. Les DPAE signalent des intentions d’embauche, pas le nombre de créations nettes d’emplois.",
     "source": "Urssaf · Fichier mensuel DPAE fourni, tous contrats confondus."},
    {"key": "trar90", "label": TRAR90_LABEL, "unit": "percent", "frequency": "month", "polarity": "inverse",
     "definition": "La part des cotisations dues qui reste à recouvrer 90 jours après leur échéance.",
     "explanation": "L’évolution sur un an est exprimée en points de pourcentage. Un passage de 1 % à 1,2 % correspond à une hausse de 0,2 point.",
     "source": "Urssaf · Taux de reste à recouvrer à 90 jours, corrigé des variations saisonnières."},
    {"key": "delai", "label": "Accords de délais de paiement", "unit": "accords", "frequency": "quarter", "polarity": "inverse",
     "definition": "Le nombre d’accords de délais de paiement accordés aux travailleurs indépendants au cours du trimestre.",
     "explanation": "Ces accords permettent d’étaler le paiement des cotisations sur plusieurs mois, de manière proactive ou sur demande.",
     "source": "Urssaf · Travailleurs indépendants, accords proactifs et sur demande, tous secteurs confondus."},
    {"key": "delaiAmount", "label": "Montant des délais accordés", "unit": "euros", "frequency": "quarter", "polarity": "inverse",
     "definition": "Le montant total des cotisations ayant fait l’objet d’un accord de délai de paiement pour les travailleurs indépendants.",
     "explanation": "Il évolue à la fois avec le nombre d’accords octroyés et le montant moyen des échéanciers accordés.",
     "source": "Urssaf · Travailleurs indépendants, accords proactifs et sur demande, tous secteurs confondus."},
)


MONTHLY_INDICATORS = (
    {"key": "payrollEarly", "label": "Masse salariale", "unit": "euros", "frequency": "month",
     "definition": "La somme des rémunérations brutes versées par les employeurs du secteur privé au cours du mois.",
     "explanation": "Le total mensuel varie avec les effectifs et les montants versés, notamment les primes. Les données sont brutes.",
     "source": "Urssaf · Masse salariale mensuelle brute."},
    {"key": "trar90", "label": TRAR90_LABEL, "unit": "percent", "frequency": "month",
     "definition": "La part des cotisations dues qui reste à recouvrer 90 jours après leur échéance.",
     "explanation": "L’évolution sur un an est exprimée en points de pourcentage. Un passage de 1 % à 1,2 % correspond à une hausse de 0,2 point.",
     "source": "Urssaf · Taux de reste à recouvrer à 90 jours, corrigé des variations saisonnières."},
    {"key": "dpae", "label": "Déclarations préalables à l’embauche", "unit": "declarations", "frequency": "month",
     "showAxisNote": False,
     "definition": "Les déclarations envoyées par les employeurs avant une embauche en CDI ou en CDD de plus d’un mois.",
     "explanation": "Ces déclarations mesurent les intentions d’embauche. Une même personne peut faire l’objet de plusieurs déclarations.",
     "source": "Urssaf · Déclarations mensuelles en CDI ou en CDD de plus d’un mois."},
)


def finite_value(value):
    return value if isinstance(value, (int, float)) and math.isfinite(value) else None


def percent_change(value, previous):
    if finite_value(value) is None or finite_value(previous) in (None, 0):
        return None
    return (value / previous - 1) * 100


def indicator_series(
    points: list[dict], frequency: str, *, history_years: int | None = HISTORY_YEARS,
    percentage_points: bool = False, trim_trailing_missing: bool = False, include_monthly_change: bool = False,
) -> dict:
    ordered = sorted(points, key=lambda point: point["date"])
    values = {point["date"]: finite_value(point["value"]) for point in ordered}
    enriched = []
    for point in ordered:
        date = point["date"]
        value = values[date]
        previous = values.get(f"{int(date[:4]) - 1}{date[4:]}")
        if percentage_points:
            change = round(value - previous, 2) if value is not None and previous is not None else None
        else:
            change = percent_change(value, previous)
        enriched_point = {"date": date, "value": value, "yearlyChange": change}
        if include_monthly_change:
            year, month = int(date[:4]), int(date[5:7])
            previous_month = f"{year - 1:04d}-12-01" if month == 1 else f"{year:04d}-{month - 1:02d}-01"
            enriched_point["monthlyChange"] = percent_change(value, values.get(previous_month))
        enriched.append(enriched_point)
    if trim_trailing_missing and enriched and enriched[-1]["value"] is None:
        latest = next((index for index in range(len(enriched) - 2, -1, -1)
                       if enriched[index]["value"] is not None), len(enriched) - 1)
        del enriched[latest + 1:]
    # Conserver les deux bornes pour couvrir des années entières dans la synthèse.
    if history_years is not None:
        enriched = enriched[-(history_years * (12 if frequency == "month" else 4) + 1):]
    return {"points": enriched}


def build_monthly_payload(
    boot: dict, deferred: dict, *, history_years: int | None = HISTORY_YEARS, detailed: bool = False,
) -> dict:
    modules = deferred["modules"]
    sources = {key: modules.get(module, {}) for key, module in (
        ("payrollEarly", "payrollEarly"), ("trar90", "trar90"), ("dpae", "dpaeMonthly"),
    )}

    def build_scope(code: str) -> dict:
        series = {}
        for indicator in MONTHLY_INDICATORS:
            key = indicator["key"]
            source = sources[key]
            scope = source.get("national", {}) if code == "national" else source.get("regions", {}).get(code, {})
            points = scope.get("points", [])
            series[key] = indicator_series(
                points, indicator["frequency"], history_years=history_years,
                percentage_points=indicator["unit"] == "percent", trim_trailing_missing=True,
                include_monthly_change=detailed and key != "trar90",
            )
            if scope.get("coverageNote"):
                series[key]["coverageNote"] = scope["coverageNote"]
            if detailed and key == "dpae":
                series[key]["contracts"] = {
                    contract: indicator_series(
                        [{"date": point["date"], "value": point.get(contract)} for point in points],
                        "month", history_years=history_years, trim_trailing_missing=True, include_monthly_change=True,
                    )
                    for contract in ("cdi", "cddlong")
                }
        return series

    return {
        "indicators": list(MONTHLY_INDICATORS),
        "scopes": {code: build_scope(code) for code in ["national", *(r["code"] for r in boot["regions"])]},
    }


def decode_department_series(series: list) -> list[int | float | None]:
    """Décoder une série départementale encodée par écarts successifs."""
    decoded = []
    value = 0
    for delta in series:
        if delta is None:
            decoded.append(None)
            continue
        value = delta[0] if isinstance(delta, list) else value + delta
        decoded.append(finite_value(value))
    return decoded


def build_bref_payload(boot: dict, deferred: dict, dpae: dict, *, history_years: int | None = HISTORY_YEARS) -> dict:
    modules = deferred["modules"]
    regional = modules.get("sector", {}).get("regional", {})
    auto = modules.get("auto", {})
    auto_history = auto.get("history", {})
    auto_dates = auto_history.get("dates", [])
    auto_departments = auto_history.get("departments", {})
    auto_decoded = {
        dept: series
        for dept, sectors in auto_departments.items()
        if (raw := sectors.get("population-entiere", {}).get("economically_active")) is not None
        and len(series := decode_department_series(raw)) == len(auto_dates)
    }
    pcol = modules.get("pcol", {})
    delai = modules.get("delai", {})
    trar90 = modules.get("trar90", {})

    def scope(module: dict, code: str) -> dict:
        return module.get("national", {}) if code == "national" else module.get("regions", {}).get(code, {})

    def build_scope(code: str) -> dict:
        sector_scope = scope(regional, code)
        sector_points = sector_scope.get("series", {}).get("population-entiere", {}).get("points", [])
        auto_codes = list(auto_decoded) if code == "national" else auto.get("regions", {}).get(code, {}).get("departmentCodes", [])
        auto_series = [auto_decoded[dept] for dept in auto_codes if dept in auto_decoded]
        if auto_dates and auto_codes and len(auto_series) == len(auto_codes):
            auto_points = [
                {
                    "date": date,
                    "value": sum(values) if all(v is not None for v in values) else None,
                }
                for date, values in zip(auto_dates, zip(*auto_series))
            ]
        else:
            auto_points = []
        pcol_scope = scope(pcol, code)
        pcol_points = pcol_scope.get("modes", {}).get("all", {}).get("population-entiere", [])
        dpae_scope = scope(dpae, code)
        delai_scope = scope(delai, code)
        delai_points = delai_scope.get("modes", {}).get("all", {}).get("ensemble", [])
        trar90_scope = scope(trar90, code)
        trar90_points = trar90_scope.get("points", [])
        points_by_indicator = {
            "payroll": [{"date": p["date"], "value": p.get("masse_cvs")} for p in sector_points],
            "headcount": [{"date": p["date"], "value": p.get("effectifs_cvs")} for p in sector_points],
            "auto": auto_points,
            "pcol": [{"date": p[0], "value": p[1]} for p in pcol_points],
            "jobs": [{"date": p[0], "value": p[2]} for p in pcol_points],
            "dpae": dpae_scope.get("points", []),
            "trar90": trar90_points,
            "delai": [{"date": p[0], "value": p[1]} for p in delai_points],
            "delaiAmount": [{"date": p[0], "value": p[2]} for p in delai_points],
        }
        return {
            indicator["key"]: indicator_series(
                points_by_indicator[indicator["key"]], indicator["frequency"], history_years=history_years,
                percentage_points=indicator["unit"] == "percent",
                trim_trailing_missing=indicator["unit"] == "percent",
            )
            for indicator in INDICATORS
        }

    return {
        "meta": boot["meta"],
        "indicators": list(INDICATORS),
        "regions": [{"code": r["code"], "name": r["name"]} for r in boot["regions"]],
        "scopes": {code: build_scope(code) for code in ["national", *(r["code"] for r in boot["regions"])]},
        "monthly": build_monthly_payload(boot, deferred, history_years=history_years),
    }
