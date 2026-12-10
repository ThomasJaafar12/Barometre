"""Bandeau et pied de page des rubriques détaillées (langage visuel En bref unifié)."""

from html import escape

from ..config import REPORT_PAGE
from ..security import local_asset_url


HEADINGS = {
    "chiffres": ("01", "Les chiffres du ", "mois"),
    "entreprises": ("02", "Santé des ", "entreprises"),
    "emploi": ("03", "Conjoncture de ", "l’emploi"),
}

FOOTER_TOPICS = (
    ("chiffres", "01", "Chiffres du mois", "barometre_chiffres.html"),
    ("entreprises", "02", "Santé des entreprises", "barometre_entreprises.html"),
    ("emploi", "03", "Conjoncture de l’emploi", "barometre_emploi.html"),
)

HOME_ICON_SVG = (
    '<svg class="topic-header-dock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
    '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 0 0 1 1h4v-5.5h3V21h4a1 1 0 0 0 1-1V9.5"/></svg>'
)

PDF_ICON_SVG = (
    '<svg class="topic-header-dock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
    '<path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"/>'
    '<polyline points="14 2 14 7 19 7"/><path d="M12 11v6"/><path d="m9.5 14.5 2.5 2.5 2.5-2.5"/></svg>'
)


def render_topic_header_dock(*, trailing_html: str = "") -> str:
    """Rendre les actions de navigation (Accueil, Générer un PDF et contrôle géographique)."""
    dock_class = "topic-header-dock" if trailing_html else "topic-header-dock topic-header-dock--links-only"
    aria_label = "Navigation et périmètre" if trailing_html else "Navigation rapide"
    report_href = escape(REPORT_PAGE, quote=True)
    return (
        f'<div class="{dock_class}" role="group" aria-label="{aria_label}">'
        '<div class="bref-header-links">'
        f'<a class="topic-header-dock-link" href="index.html">{HOME_ICON_SVG}<span>Accueil</span></a>'
        f'<a data-report-link class="topic-header-dock-link topic-header-dock-link--pdf" href="{report_href}">'
        f'{PDF_ICON_SVG}<span>Générer un PDF</span></a>'
        "</div>"
        f"{trailing_html}"
        "</div>"
    )


def render_topic_header(
    topic: str,
    *,
    logo_path: str,
    meta: dict,
    action_html: str,
    description: str,
    description_id: str | None = None,
) -> str:
    """Rendre l'en-tête harmonisé En bref d'une rubrique détaillée."""
    _, prefix, highlight = HEADINGS[topic]
    logo = escape(local_asset_url(logo_path), quote=True)
    date = escape(meta["publicationDateLabel"])
    issue = escape(meta["publicationIssueNumber"])
    description_attributes = f' id="{escape(description_id, quote=True)}"' if description_id else ""
    return f"""<header class="topic-header" data-topic="{topic}">
        <div class="bref-header-copy">
          <div class="bref-eyebrow">
            <img class="urssaf-logo-svg" src="{logo}" alt="Urssaf" width="199" height="55">
            <span class="bref-kicker">Panorama économique · {date} · N°{issue}</span>
          </div>
          <h1>{prefix}<span class="topic-header-highlight">{highlight}</span></h1>
          <p class="bref-subtitle"{description_attributes}>{escape(description)}</p>
        </div>
        <div class="bref-header-controls">
          {action_html}
        </div>
      </header>"""


def render_detail_footer(topic: str, *, meta: dict, brief_href: str) -> str:
    """Rendre la barre de navigation basse (rubriques 01-03, édition et lien Voir en bref)."""
    date = escape(meta["publicationDateLabel"])
    issue = escape(meta["publicationIssueNumber"])
    href_brief = escape(brief_href, quote=True)
    short_label = next(label for key, _, label, _ in FOOTER_TOPICS if key == topic)
    nav_items = []
    for key, num, label, url in FOOTER_TOPICS:
        active = key == topic
        cls = "bref-topic-btn is-active" if active else "bref-topic-btn"
        aria_current = ' aria-current="page"' if active else ""
        nav_items.append(
            f'<a class="{cls}" href="{escape(url, quote=True)}"{aria_current}>'
            f'<span class="bref-topic-num">{num}</span><span>{escape(label)}</span></a>'
        )
    return (
        '<footer class="detail-bref-footer">'
        '<nav class="bref-topic-nav" aria-label="Rubriques">'
        + "".join(nav_items)
        + "</nav>"
        f'<div class="bref-footer-center"><span class="bref-edition">Panorama économique · {date} · N°{issue}</span></div>'
        f'<div class="bref-footer-cta-wrap"><a class="bref-cta-primary" href="{href_brief}" '
        f'aria-label="{escape(short_label, quote=True)} — Voir en bref">Voir en bref <span aria-hidden="true">→</span></a></div>'
        "</footer>"
    )
