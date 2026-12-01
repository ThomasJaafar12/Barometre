"""Utilitaires de normalisation, calculs d'évolution et parsing de dates."""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Any


def slug(val: Any) -> str:
    txt = str(val or "").replace("\ufffd", "")
    txt = unicodedata.normalize("NFD", txt)
    txt = "".join(ch for ch in txt if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", txt.lower()).strip("-")


def norm_geo_code(val: Any) -> str:
    s = str(val or "").strip()
    if s.endswith(".0"):
        s = s[:-2]
    if s.isdigit() and len(s) == 1:
        return s.zfill(2)
    return s.upper() if len(s) == 2 and s[0].isdigit() and s[1].isalpha() else s


def reg_slug_index(names_map: dict[str, str]) -> dict[str, str]:
    idx: dict[str, str] = {}
    for code, name in names_map.items():
        damaged = "".join(ch if ch.isascii() else "\ufffd" for ch in name)
        for lbl in (name, damaged):
            idx[slug(lbl)] = code
    if "la-reunion" in idx:
        idx["reunion"] = idx["la-reunion"]
    return idx


def pct(cur: float | None, prev: float | None, dec: int = 2) -> float | None:
    if cur is None or prev is None or prev == 0:
        return None
    return round(((cur / prev) - 1.0) * 100.0, dec)


def pt_diff(cur: float | None, prev: float | None, dec: int = 3) -> float | None:
    if cur is None or prev is None:
        return None
    return round(cur - prev, dec)


def prev_month(m: str, steps: int = 1) -> str:
    y, mo = int(m[:4]), int(m[5:7])
    total = y * 12 + (mo - 1) - steps
    ny, nm = divmod(total, 12)
    return f"{ny:04d}-{nm + 1:02d}-01"


def prev_year_q(d: str) -> str:
    return f"{int(d[:4]) - 1}{d[4:]}"


def to_month_iso(val: Any) -> str:
    if hasattr(val, "strftime"):
        return f"{val:%Y-%m}-01"
    s = str(val or "").strip()
    if "/" in s:
        _, m, y = s.split("/")[:3]
        return f"{int(y):04d}-{int(m):02d}-01"
    return f"{s[:7]}-01"


def to_date_iso(val: Any) -> str:
    if hasattr(val, "strftime"):
        return val.strftime("%Y-%m-%d")
    s = str(val or "").strip()
    if "/" in s:
        d, m, y = s.split("/")[:3]
        return f"{int(y):04d}-{int(m):02d}-{int(d):02d}"
    return s[:10]


def num(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        f = float(val)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def auto_gs_group(sec_code: str) -> str:
    if sec_code.startswith("CZ"):
        return "GS1"
    if sec_code.startswith("F"):
        return "GS2"
    if sec_code.startswith("G"):
        return "GS3"
    if sec_code.startswith("IZ"):
        return "GS4"
    if sec_code.startswith(("HZ", "JZ", "KZ", "LZ", "M", "N", "R", "S")):
        return "GS5"
    if sec_code in ("PZ", "QZ"):
        return "GS7"
    return "ALL"
