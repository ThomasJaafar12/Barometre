"""Rendu du Studio PDF du Baromètre, avec chargement différé des données et bibliothèques vectorielles."""
from ..config import PAGE_TEMPLATES_DIR, REPORT_PAGE
from ..security import secure_html
from .common import read_template, render_template

STUDIO_SCRIPT_ORDER = (
    "config.js",
    "nlg-fr.js",
    "svg-core.js",
    "svg-pages-emploi.js",
    "svg-pages-baro.js",
    "data-engine.js",
    "pdf-exporter.js",
    "studio-ui.js",
)


def bundle_studio_script() -> str:
    studio_dir = PAGE_TEMPLATES_DIR / "studio"
    parts = [
        (studio_dir / name).read_text(encoding="utf-8").strip()
        for name in STUDIO_SCRIPT_ORDER
    ]
    return "(() => {\n" + "\n\n".join(parts) + "\n})();"


def render_report(context, *, meta=None) -> str:
    del context, meta
    html = render_template(read_template("report.html"), {
        "__REPORT_CSS__": read_template("report.css"),
        "__REPORT_SCRIPT__": bundle_studio_script(),
    })
    return secure_html(html, REPORT_PAGE)
