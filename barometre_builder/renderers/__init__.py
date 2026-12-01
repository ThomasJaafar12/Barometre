"""Moteurs de rendu sans effet de bord sur les fichiers de sortie."""
from functools import partial

from ..config import REPORT_PAGE

from .brief import render_brief
from .details import render_details
from .landing import render_landing
from .report import render_report

RENDERERS = {
    "index.html": render_landing,
    "barometre_bref.html": render_brief,
    "barometre_emploi.html": partial(render_details, topic="emploi"),
    "barometre_entreprises.html": partial(render_details, topic="entreprises"),
    "barometre_chiffres.html": partial(render_details, topic="chiffres"),
    REPORT_PAGE: render_report,
}
