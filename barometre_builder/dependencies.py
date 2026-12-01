"""Versions et empreintes des ressources autorisées dans les pages."""
from dataclasses import dataclass

from .config import REPORT_PAGE


@dataclass(frozen=True)
class ScriptDependency:
    url: str
    integrity: str
    global_name: str


SCRIPTS = {
    "d3": ScriptDependency(
        "https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js",
        "sha384-CjloA8y00+1SDAUkjs099PVfnY2KmDC2BZnws9kh8D/lX1s46w6EPhpXdqMfjK6i",
        "d3",
    ),
    "gsap": ScriptDependency(
        "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js",
        "sha384-g4NTh/Iv5PPU4xPyhEWqPcwtNXOvdaDI8LLnyYfyNZOjKJeYQyjzQ9X5275eBjpt",
        "gsap",
    ),
    "scroll_trigger": ScriptDependency(
        "https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/ScrollTrigger.min.js",
        "sha384-Z3REaz79l2IaAZqJsSABtTbhjgOUYyV3p90XNnAPCSHg3EMTz1fouunq9WZRtj3d",
        "ScrollTrigger",
    ),
    "jspdf": ScriptDependency(
        "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js",
        "sha384-en/ztfPSRkGfME4KIm05joYXynqzUgbsG5nMrj/xEFAHXkeZfO3yMK8QQ+mP7p1/",
        "jspdf",
    ),
    "svg2pdf": ScriptDependency(
        "https://cdn.jsdelivr.net/npm/svg2pdf.js@2.5.0/dist/svg2pdf.umd.min.js",
        "sha384-vNyMZsDT/d+7kwFpauX34njiwXMRe3ZxsLNeO1NooSoUpIkeO77S39xRAJ4VQ+D2",
        "svg2pdf",
    ),
    "pdf_fonts": ScriptDependency(
        "https://local.urssaf/vendor/pdf-fonts.js",
        "sha384-59Fgs5F2uUBNs2Tfs4QJWPZZhP8s6EC3CFQTrD1mNFIhP1MArGTtNyIOhQaqwGTG",
        "BAROMETRE_PDF_FONTS",
    ),
}

PAGE_DEPENDENCIES = {
    "index.html": (),
    "barometre_bref.html": ("d3",),
    "barometre_emploi.html": ("d3", "gsap", "scroll_trigger"),
    "barometre_entreprises.html": ("d3", "gsap", "scroll_trigger"),
    "barometre_chiffres.html": ("d3", "gsap", "scroll_trigger"),
    REPORT_PAGE: (),
}


def script_tags(names: tuple[str, ...]) -> str:
    return "\n".join(
        f'<script src="{SCRIPTS[name].url}" integrity="{SCRIPTS[name].integrity}" crossorigin="anonymous"></script>'
        for name in names
    )
