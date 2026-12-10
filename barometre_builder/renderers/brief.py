from html import escape

from ..config import REPORT_PAGE
from ..security import local_asset_url, script_json, secure_html
from .common import read_template, render_template


BRIEF_TOPICS = (
    {
        "key": "chiffres",
        "num": "01",
        "prefix": "Les chiffres du ",
        "highlight": "mois",
        "short": "Chiffres du mois",
        "detailUrl": "barometre_chiffres.html",
        "indicatorKeys": "",
        "desc": "Suivez les rémunérations, les impayés de cotisations et les intentions d’embauche en France et dans les régions.",
    },
    {
        "key": "entreprises",
        "num": "02",
        "prefix": "Santé des ",
        "highlight": "entreprises",
        "short": "Santé des entreprises",
        "detailUrl": "barometre_entreprises.html",
        "indicatorKeys": "pcol jobs dpae trar90 delai delaiAmount",
        "desc": "Suivez les procédures collectives, les embauches déclarées, les impayés et les délais de paiement des entreprises.",
    },
    {
        "key": "emploi",
        "num": "03",
        "prefix": "Conjoncture de ",
        "highlight": "l’emploi",
        "short": "Conjoncture de l’emploi",
        "detailUrl": "barometre_emploi.html",
        "indicatorKeys": "payroll headcount auto",
        "desc": "Suivez les effectifs, les rémunérations du secteur privé et les travailleurs indépendants.",
    },
)


def render_brief(context) -> str:
    meta = context.boot["meta"]
    options = '<option value="national">France entière</option>' + "".join(
        f'<option value="{escape(region["code"], quote=True)}">{escape(region["name"])}</option>'
        for region in context.brief["regions"]
    )
    buttons = []
    for index, topic in enumerate(BRIEF_TOPICS):
        key = topic["key"]
        active = index == 0
        buttons.append(
            f'<button type="button" class="bref-topic-btn{" is-active" if active else ""}" '
            f'data-topic="{key}" data-brief-topic="{key}" data-indicator-keys="{topic["indicatorKeys"]}" '
            f'aria-pressed="{"true" if active else "false"}">'
            f'<span class="bref-topic-num">{topic["num"]}</span><span>{escape(topic["short"])}</span></button>'
        )
    default_topic = BRIEF_TOPICS[0]
    values = {
        "__BRIEF_CSS__": read_template("brief.css"),
        "__LOGO_PATH__": escape(local_asset_url("Assets/logo/Urssaf.svg"), quote=True),
        "__PUBLICATION_DATE_LABEL__": escape(meta["publicationDateLabel"]),
        "__PUBLICATION_ISSUE_NUMBER__": escape(meta["publicationIssueNumber"]),
        "__DEFAULT_PREFIX__": escape(default_topic["prefix"]),
        "__DEFAULT_HIGHLIGHT__": escape(default_topic["highlight"]),
        "__DEFAULT_DESC__": escape(default_topic["desc"]),
        "__DEFAULT_SHORT__": escape(default_topic["short"]),
        "__DEFAULT_DETAIL_URL__": escape(default_topic["detailUrl"], quote=True),
        "__TOPIC_BUTTONS__": "\n            ".join(buttons),
        "__REGION_OPTIONS__": options,
        "__REPORT_PAGE__": escape(REPORT_PAGE, quote=True),
        "__BRIEF_JSON__": script_json(context.brief),
        "__BRIEF_SCRIPT__": read_template("brief.js"),
    }
    return secure_html(render_template(read_template("brief.html"), values), "barometre_bref.html")
