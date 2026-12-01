"""Bandeau des rubriques utilisé dans les deux niveaux de lecture."""
from html import escape

from ..config import REPORT_PAGE
from ..security import local_asset_url


HEADINGS = {
    "chiffres": ("01", "Les chiffres du ", "mois"),
    "entreprises": ("02", "Santé des ", "entreprises"),
    "emploi": ("03", "Conjoncture de ", "l’emploi"),
}

HOME_ICON_SVG = (
    '<svg class="topic-header-dock-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 0 0 1 1h4v-5.5h3V21h4a1 1 0 0 0 1-1V9.5"/>'
    "</svg>"
)

PDF_ICON_SVG = (
    '<svg class="topic-header-dock-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    '<path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/>'
    '<polyline points="14 2 14 7 19 7"/><path d="M12 11v6"/><path d="m9.5 14.5 2.5 2.5 2.5-2.5"/>'
    "</svg>"
)


def render_topic_header_dock(*, trailing_html: str = "") -> str:
    """Rendre la capsule dock segmentée (Accueil, Générer un PDF et contrôle éventuel)."""
    dock_class = "topic-header-dock" if trailing_html else "topic-header-dock topic-header-dock--links-only"
    aria_label = "Navigation et périmètre" if trailing_html else "Navigation rapide"
    report_href = escape(REPORT_PAGE, quote=True)
    return (
        f'<div class="{dock_class}" role="group" aria-label="{aria_label}">'
        f'<a class="topic-header-dock-link" href="index.html">{HOME_ICON_SVG}<span>Accueil</span></a>'
        '<span class="topic-header-dock-sep" aria-hidden="true"></span>'
        f'<a data-report-link class="topic-header-dock-link topic-header-dock-link--pdf" href="{report_href}">'
        f'{PDF_ICON_SVG}<span>Générer un PDF</span></a>'
        f"{trailing_html}"
        "</div>"
    )


def render_topic_header(
    topic: str, *, logo_path: str, meta: dict, action_html: str,
    description: str, description_id: str | None = None,
) -> str:
    number, prefix, highlight = HEADINGS[topic]
    logo = escape(local_asset_url(logo_path), quote=True)
    date = escape(meta["publicationDateLabel"])
    issue = escape(meta["publicationIssueNumber"])
    description_attributes = f' id="{escape(description_id, quote=True)}"' if description_id else ""
    return f"""<header class="topic-header" data-topic="{topic}">
      <div class="topic-header-main">
        <span class="topic-header-number" aria-hidden="true">{number}</span>
        <div class="topic-header-copy">
          <div class="topic-header-meta">
            <img src="{logo}" alt="Urssaf">
            <span class="topic-header-brand">Panorama économique</span>
            <span class="topic-header-edition"><strong>{date}</strong> · N°{issue}</span>
          </div>
          <h1>{prefix}<span class="topic-header-highlight">{highlight}</span></h1>
          <p class="topic-header-description"{description_attributes}>{escape(description)}</p>
        </div>
      </div>
      {action_html}
    </header>"""
