(() => {
  const DATA = BAROMETRE_BRIEF;

  const TOPIC_META = {
    chiffres: {
      num: "01",
      prefix: "Les chiffres du ",
      highlight: "mois",
      short: "Chiffres du mois",
      detailUrl: "barometre_chiffres.html",
      desc: "Suivez les rémunérations, les impayés de cotisations et les intentions d’embauche en France et dans les régions.",
      keys: ["payrollEarly", "trar90", "dpae"],
    },
    entreprises: {
      num: "02",
      prefix: "Santé des ",
      highlight: "entreprises",
      short: "Santé des entreprises",
      detailUrl: "barometre_entreprises.html",
      desc: "Suivez les procédures collectives, les embauches déclarées, les impayés et les délais de paiement des entreprises.",
      keys: ["pcol", "jobs", "dpae", "trar90", "delai", "delaiAmount"],
    },
    emploi: {
      num: "03",
      prefix: "Conjoncture de ",
      highlight: "l’emploi",
      short: "Conjoncture de l’emploi",
      detailUrl: "barometre_emploi.html",
      desc: "Suivez les effectifs, les rémunérations du secteur privé et les travailleurs indépendants.",
      keys: ["payroll", "headcount", "auto"],
    },
  };

  const OPEN_DATA_URLS = {
    payrollEarly: "https://open.urssaf.fr/explore/?q=masse+salariale+secteur+prive",
    payroll: "https://open.urssaf.fr/explore/dataset/effectifs-salaries-et-masse-salariale-du-secteur-prive-par-region-x-na38/information/",
    headcount: "https://open.urssaf.fr/explore/dataset/effectifs-salaries-et-masse-salariale-du-secteur-prive-par-region-x-na38/information/",
    auto: "https://open.urssaf.fr/explore/?q=auto-entrepreneurs",
    trar90: "https://open.urssaf.fr/explore/?q=taux+de+reste+a+recouvrer",
    dpae: "https://open.urssaf.fr/explore/?q=DPAE+declarations+prealables+embauche",
    pcol: "https://open.urssaf.fr/explore/?q=procedures+collectives",
    jobs: "https://open.urssaf.fr/explore/?q=procedures+collectives",
    delai: "https://open.urssaf.fr/explore/?q=delais+de+paiement+travailleurs+independants",
    delaiAmount: "https://open.urssaf.fr/explore/?q=delais+de+paiement+travailleurs+independants",
  };

  const CITIZEN_COPY = {
    payrollEarly: {
      plainTitle: "Salaires versés ce mois-ci",
      analogy: "C’est la somme totale des salaires bruts et primes versés par les entreprises privées.",
    },
    payroll: {
      plainTitle: "Salaires versés (trimestre)",
      analogy: "Addition de toutes les rémunérations brutes versées aux salariés du privé sur 3 mois (corrigée des effets saisonniers).",
    },
    headcount: {
      plainTitle: "Salariés du secteur privé",
      analogy: "Combien de personnes travaillent comme salariées dans les entreprises privées à la fin du trimestre.",
    },
    auto: {
      plainTitle: "Auto-entrepreneurs actifs",
      analogy: "Nombre de micro-entrepreneurs ayant réellement déclaré un chiffre d’affaires positif (pas les comptes inactifs).",
    },
    trar90: {
      plainTitle: "Cotisations impayées à 90 jours",
      analogy: "Proportion des cotisations sociales qui restent à encaisser 3 mois après la date limite.",
    },
    dpae: {
      plainTitle: "Intentions d’embauche",
      analogy: "Nombre de formulaires envoyés par les employeurs juste avant qu’un nouveau contrat ne démarre.",
    },
    pcol: {
      plainTitle: "Entreprises en difficulté",
      analogy: "Nombre de procédures ouvertes (sauvegarde, redressement ou liquidation judiciaire) sur le trimestre.",
    },
    jobs: {
      plainTitle: "Emplois menacés",
      analogy: "Nombre total de postes dans les entreprises qui entrent en procédure collective ce trimestre.",
    },
    delai: {
      plainTitle: "Délais de paiement accordés",
      analogy: "Nombre d’accords permettant aux travailleurs indépendants de payer leurs cotisations en plusieurs fois.",
    },
    delaiAmount: {
      plainTitle: "Montants étalés (indépendants)",
      analogy: "Montant total des cotisations reportées ou échelonnées via un accord de délai sur le trimestre.",
    },
  };

  const params = new URLSearchParams(window.location.search);
  const requestedTopic = params.get("rubrique");
  const requestedScope = params.get("territoire") || "national";

  const state = {
    topic: Object.hasOwn(TOPIC_META, requestedTopic) ? requestedTopic : "chiffres",
    scope: DATA.regions.some(region => region.code === requestedScope) ? requestedScope : "national",
    carouselPage: 0,
  };

  const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
  const compactFmt = new Intl.NumberFormat("fr-FR", { notation: "compact", compactDisplay: "long", maximumSignificantDigits: 3 });
  const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
  const axisFmt = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" });

  let uidCounter = 0;
  let globalEscapeBound = false;
  const nextUid = (prefix = "id") => `${prefix}-${++uidCounter}`;
  const isNum = value => typeof value === "number" && Number.isFinite(value);

  const app = document.getElementById("brefApp");
  const header = document.getElementById("brefHeader");
  const heading = document.getElementById("brefHeading");
  const subtitle = document.getElementById("brefSubtitle");
  const geoSelect = document.getElementById("territorySelect");
  const deck = document.getElementById("contenu");
  const footerCenter = document.getElementById("brefFooterCenter");
  const detailLink = document.getElementById("brefDetailLink");
  const topicButtons = [...document.querySelectorAll(".bref-topic-btn")];

  function announceSR(message) {
    const node = document.getElementById("srAnnouncer");
    if (!node) return;
    node.textContent = "";
    window.setTimeout(() => { node.textContent = message; }, 20);
  }

  function syncUrl() {
    try {
      const next = new URLSearchParams(window.location.search);
      if (state.topic === "chiffres") next.delete("rubrique");
      else next.set("rubrique", state.topic);
      if (state.scope === "national") next.delete("territoire");
      else next.set("territoire", state.scope);
      const query = next.toString();
      const target = query ? `${window.location.pathname}?${query}` : window.location.pathname;
      window.history.replaceState(null, "", target);
    } catch (_) {}
  }

  function fmtPeriod(dateStr, freq) {
    if (!dateStr) return "Période indisponible";
    const date = new Date(dateStr + "T00:00:00");
    if (freq === "month") return monthFmt.format(date);
    const quarter = Math.floor(date.getMonth() / 3) + 1;
    return `${quarter}${quarter === 1 ? "er" : "e"} trim. ${date.getFullYear()}`;
  }

  function fmtAxisDate(dateStr) {
    if (!dateStr) return "";
    return axisFmt.format(new Date(dateStr + "T00:00:00"));
  }

  const COUNT_UNITS = {
    salaries: { noun: "salariés", of: "de salariés" },
    declarations: { noun: "déclarations", of: "de déclarations" },
    procedures: { noun: "procédures", of: "de procédures" },
    emplois: { noun: "emplois", of: "d’emplois" },
    accords: { noun: "accords", of: "d’accords" },
    autoEntrepreneurs: { noun: "auto-entrepreneurs", of: "d’auto-entrepreneurs" },
  };

  function splitHeadlineValue(value, unit) {
    if (!isNum(value)) return { main: "Données indisponibles", unitText: "" };
    if (unit === "percent") return { main: `${nf2.format(value)}\u00a0%`, unitText: "" };
    if (unit === "euros") {
      if (value >= 1e9) return { main: nf1.format(value / 1e9), unitText: "milliards d’euros" };
      if (value >= 1e6) return { main: nf1.format(value / 1e6), unitText: "millions d’euros" };
      return { main: `${nf0.format(value)}\u00a0€`, unitText: "" };
    }
    const countUnit = COUNT_UNITS[unit] || { noun: unit, of: `de ${unit}` };
    if (value >= 1e6) {
      const parts = compactFmt.formatToParts(value);
      const numPart = parts.filter(part => part.type !== "compact" && part.type !== "literal")
        .map(part => part.value).join("").replaceAll("\u202f", "\u00a0");
      const word = parts.find(part => part.type === "compact")?.value || "";
      return { main: numPart, unitText: `${word} ${countUnit.of}` };
    }
    return { main: nf0.format(value).replaceAll("\u202f", "\u00a0"), unitText: countUnit.noun };
  }

  function fullValueLabel(value, unit) {
    if (!isNum(value)) return "Données indisponibles";
    if (unit === "percent") return `${nf2.format(value)}\u00a0%`;
    if (unit === "euros") {
      if (value >= 1e9) return `${nf1.format(value / 1e9)}\u00a0Md\u00a0€`;
      if (value >= 1e6) return `${nf1.format(value / 1e6)}\u00a0M\u00a0€`;
      return `${nf0.format(value)}\u00a0€`;
    }
    const countUnit = COUNT_UNITS[unit] || { noun: unit, of: `de ${unit}` };
    return `${nf0.format(value)} ${countUnit.noun}`;
  }

  function signedChangeLabel(change, unit) {
    if (!isNum(change)) return "Indisponible";
    const sign = change > 0 ? "+" : "";
    if (unit === "percent") {
      const suffix = Math.abs(change) >= 2 ? "pts" : "pt";
      return `${sign}${nf2.format(change)}\u00a0${suffix}`;
    }
    return `${sign}${nf1.format(change)}\u00a0%`;
  }

  function getTone(change, indicator) {
    if (!isNum(change) || change === 0) return "neutral";
    const inverse = indicator.polarity === "inverse" || indicator.unit === "percent";
    if (inverse) return change < 0 ? "good" : "bad";
    return change > 0 ? "good" : "bad";
  }

  function getDir(change) {
    if (!isNum(change) || change === 0) return "flat";
    return change > 0 ? "up" : "down";
  }

  function getScopeName(code) {
    if (code === "national") return "France entière";
    return DATA.regions.find(region => region.code === code)?.name || "Territoire";
  }

  function getTopicBundle(topicKey, scopeCode) {
    const meta = TOPIC_META[topicKey];
    if (topicKey === "chiffres") {
      return { indicators: DATA.monthly.indicators, scopes: DATA.monthly.scopes[scopeCode] || {} };
    }
    const allowed = new Set(meta.keys);
    const ordered = meta.keys.map(key => DATA.indicators.find(indicator => indicator.key === key)).filter(Boolean);
    return { indicators: ordered.filter(indicator => allowed.has(indicator.key)), scopes: DATA.scopes[scopeCode] || {} };
  }

  function getLatestPoint(points) {
    for (let i = points.length - 1; i >= 0; i--) {
      if (isNum(points[i].value)) return points[i];
    }
    return null;
  }

  function el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null && text !== "") node.textContent = text;
    return node;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  }

  const ICON_SHAPES = {
    clock: [
      ["circle", { cx: 12, cy: 12, r: 9 }],
      ["path", { d: "M12 7.5v4.5l3 2" }],
    ],
    db: [
      ["ellipse", { cx: 12, cy: 5, rx: 8, ry: 3 }],
      ["path", { d: "M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5" }],
      ["path", { d: "M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" }],
    ],
    ext: [["path", { d: "M7 17 17 7M9 7h8v8" }]],
    chevronUp: [["path", { d: "m18 15-6-6-6 6" }]],
    chevLeft: [["path", { d: "m15 18-6-6 6-6" }]],
    chevRight: [["path", { d: "m9 18 6-6-6-6" }]],
    excel: [
      ["rect", { x: 3, y: 3, width: 18, height: 18, rx: 2 }],
      ["path", { d: "M3 9h18M3 15h18M9 3v18" }],
    ],
    copy: [
      ["rect", { x: 9, y: 9, width: 13, height: 13, rx: 2 }],
      ["path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" }],
    ],
    table: [
      ["rect", { x: 3, y: 4, width: 18, height: 16, rx: 2 }],
      ["path", { d: "M3 10h18M9 4v16" }],
    ],
  };

  function iconSvg(type) {
    const svg = svgEl("svg", {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      focusable: "false",
    });
    (ICON_SHAPES[type] || []).forEach(([tag, attrs]) => svg.append(svgEl(tag, attrs)));
    return svg;
  }

  function makeTrendInline(change, indicator) {
    const wrap = el("span", "bref-trend");
    wrap.dataset.tone = getTone(change, indicator);
    wrap.dataset.dir = getDir(change);
    if (!isNum(change)) {
      wrap.append(el("span", "bref-trend-horizon", "Comparaison annuelle indisponible"));
      return wrap;
    }
    const arrow = el("span", "bref-trend-arrow");
    arrow.setAttribute("aria-hidden", "true");
    wrap.append(arrow);
    if (change === 0) {
      wrap.append(el("span", "bref-trend-num", "0,0\u00a0%"), el("span", "bref-trend-horizon", "stable sur un an"));
      return wrap;
    }
    wrap.append(el("strong", "bref-trend-num", signedChangeLabel(change, indicator.unit)), el("span", "bref-trend-horizon", "sur un an"));
    return wrap;
  }

  function makeKpiBlock(value, unit) {
    const { main, unitText } = splitHeadlineValue(value, unit);
    const wrap = el("div", "bref-kpi");
    wrap.append(el("span", "", main));
    if (unitText) wrap.append(el("span", "bref-kpi-unit", unitText));
    return wrap;
  }

  function smoothPath(coords) {
    if (coords.length < 2) return "";
    let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[i === 0 ? i : i - 1];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[i + 2 < coords.length ? i + 2 : i + 1];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }
    return d;
  }

  function createInteractiveChart(container, indicator, allPoints) {
    const valid = allPoints.filter(point => isNum(point.value));
    if (valid.length < 2) {
      const empty = el("div", "bref-chart-empty", "Aucune donnée disponible pour ce territoire.");
      container.replaceChildren(empty);
      return null;
    }

    const W = 540;
    const H = 200;
    const pad = { top: 16, right: 14, bottom: 26, left: 50 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const vals = valid.map(point => point.value);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const range = rawMax - rawMin || Math.abs(rawMax) * 0.05 || 1;
    const yMin = Math.max(0, rawMin - range * 0.14);
    const yMax = rawMax + range * 0.14;

    const div = indicator.unit === "percent" ? 1 : rawMax >= 1e9 ? 1e9 : rawMax >= 1e6 ? 1e6 : rawMax >= 1e3 ? 1e3 : 1;
    const fmtTick = value => {
      const scaled = value / div;
      if (indicator.unit === "percent") return nf2.format(scaled) + "%";
      if (div === 1e9) return nf1.format(scaled) + "Md";
      if (div === 1e6) return nf1.format(scaled) + "M";
      if (div === 1e3) return nf0.format(scaled) + "k";
      return nf0.format(scaled);
    };

    const times = valid.map(point => new Date(point.date + "T00:00:00").getTime());
    const tMin = times[0];
    const tSpan = (times[times.length - 1] - tMin) || 1;
    const coords = valid.map((point, index) => ({
      x: pad.left + ((times[index] - tMin) / tSpan) * plotW,
      y: pad.top + plotH - ((point.value - yMin) / (yMax - yMin)) * plotH,
      point,
    }));

    const scopeName = getScopeName(state.scope);
    const descId = nextUid("chart-desc");
    const plot = el("div", "bref-chart-plot");
    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "bref-chart-svg",
      role: "group",
      "aria-label": `Évolution de ${indicator.label} — ${scopeName}`,
      "aria-describedby": descId,
    });

    const desc = svgEl("desc", { id: descId });
    desc.textContent = `Courbe de ${indicator.label}. Utilisez les flèches gauche et droite pour parcourir les périodes.`;
    svg.append(desc);

    const uid = nextUid("grad");
    const defs = svgEl("defs");
    const grad = svgEl("linearGradient", { id: uid, x1: 0, y1: 0, x2: 0, y2: 1 });
    grad.append(
      svgEl("stop", { offset: "0%", "stop-color": "var(--topic-accent)", "stop-opacity": "0.22" }),
      svgEl("stop", { offset: "100%", "stop-color": "var(--topic-accent)", "stop-opacity": "0" }),
    );
    defs.append(grad);
    svg.append(defs);

    for (let i = 0; i <= 3; i++) {
      const ratio = i / 3;
      const val = yMin + (yMax - yMin) * ratio;
      const yPos = pad.top + plotH - ratio * plotH;
      svg.append(svgEl("line", {
        x1: pad.left,
        x2: W - pad.right,
        y1: yPos.toFixed(1),
        y2: yPos.toFixed(1),
        class: i === 0 ? "chart-axis-line" : "chart-grid-line",
      }));
      const txt = svgEl("text", {
        x: pad.left - 8,
        y: (yPos + 3.5).toFixed(1),
        "text-anchor": "end",
        class: "chart-tick-text",
        "aria-hidden": "true",
      });
      txt.textContent = fmtTick(val);
      svg.append(txt);
    }

    [0, Math.floor((coords.length - 1) / 2), coords.length - 1].forEach((coordIndex, pos) => {
      const coord = coords[coordIndex];
      const txt = svgEl("text", {
        x: coord.x.toFixed(1),
        y: H - 6,
        "text-anchor": pos === 0 ? "start" : pos === 2 ? "end" : "middle",
        class: "chart-tick-text",
        "aria-hidden": "true",
      });
      txt.textContent = fmtAxisDate(coord.point.date);
      svg.append(txt);
    });

    const lineD = smoothPath(coords);
    const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} Z`;
    svg.append(
      svgEl("path", { d: areaD, fill: `url(#${uid})` }),
      svgEl("path", { d: lineD, class: "chart-line-path" }),
    );

    const hoverG = svgEl("g", { visibility: "hidden", "aria-hidden": "true" });
    hoverG.style.pointerEvents = "none";
    const guide = svgEl("line", { y1: pad.top, y2: pad.top + plotH, class: "chart-guide-line" });
    const dot = svgEl("circle", { r: 5, class: "chart-active-dot" });
    hoverG.append(guide, dot);
    svg.append(hoverG);

    const pill = el("div", "bref-cursor-pill");
    pill.hidden = true;
    pill.setAttribute("aria-hidden", "true");
    const pPeriod = el("span");
    const pVal = el("span", "bref-cursor-val");
    const pDelta = el("span", "bref-cursor-delta");
    pill.append(pPeriod, el("span", "", "·"), pVal, pDelta);

    const hit = svgEl("rect", {
      x: pad.left,
      y: pad.top,
      width: plotW,
      height: plotH,
      fill: "transparent",
      class: "chart-hit",
      tabindex: 0,
      role: "slider",
      "aria-orientation": "horizontal",
      "aria-valuemin": 1,
      "aria-valuemax": coords.length,
      "aria-label": `Parcourir les valeurs de ${indicator.label}`,
    });
    svg.append(hit);

    let activeIdx = coords.length - 1;
    const syncSlider = idx => {
      const point = coords[idx].point;
      hit.setAttribute("aria-valuenow", String(idx + 1));
      hit.setAttribute(
        "aria-valuetext",
        `${fmtPeriod(point.date, indicator.frequency)} : ${fullValueLabel(point.value, indicator.unit)}, évolution sur un an : ${signedChangeLabel(point.yearlyChange, indicator.unit)}`,
      );
    };
    syncSlider(activeIdx);

    function showIdx(idx) {
      activeIdx = Math.max(0, Math.min(coords.length - 1, idx));
      const coord = coords[activeIdx];
      guide.setAttribute("x1", coord.x.toFixed(1));
      guide.setAttribute("x2", coord.x.toFixed(1));
      dot.setAttribute("cx", coord.x.toFixed(1));
      dot.setAttribute("cy", coord.y.toFixed(1));
      hoverG.setAttribute("visibility", "visible");
      pPeriod.textContent = fmtPeriod(coord.point.date, indicator.frequency);
      pVal.textContent = fullValueLabel(coord.point.value, indicator.unit);
      pDelta.textContent = `(${signedChangeLabel(coord.point.yearlyChange, indicator.unit)}/an)`;
      pDelta.dataset.tone = getTone(coord.point.yearlyChange, indicator);
      pill.hidden = false;
      const xRatio = coord.x / W;
      pill.style.left = xRatio > 0.62 ? "auto" : `${Math.max(8, xRatio * 100 - 12)}%`;
      pill.style.right = xRatio > 0.62 ? "8px" : "auto";
      syncSlider(activeIdx);
    }

    function hide() {
      hoverG.setAttribute("visibility", "hidden");
      pill.hidden = true;
    }

    hit.addEventListener("pointermove", event => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((event.clientX - rect.left) / rect.width) * W;
      let best = 0;
      let bestDist = Infinity;
      coords.forEach((coord, index) => {
        const dist = Math.abs(coord.x - svgX);
        if (dist < bestDist) {
          bestDist = dist;
          best = index;
        }
      });
      showIdx(best);
    });
    hit.addEventListener("pointerleave", hide);
    hit.addEventListener("focus", () => showIdx(activeIdx));
    hit.addEventListener("blur", hide);
    hit.addEventListener("keydown", event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowDown") { event.preventDefault(); showIdx(activeIdx - 1); }
      else if (event.key === "ArrowRight" || event.key === "ArrowUp") { event.preventDefault(); showIdx(activeIdx + 1); }
      else if (event.key === "Home") { event.preventDefault(); showIdx(0); }
      else if (event.key === "End") { event.preventDefault(); showIdx(coords.length - 1); }
      else if (event.key === "Escape") { event.preventDefault(); hide(); }
    });

    plot.append(svg, pill);
    container.replaceChildren(plot);
    return {
      selectDate(dateStr) {
        const idx = coords.findIndex(coord => coord.point.date === dateStr);
        if (idx >= 0) showIdx(idx);
      },
    };
  }

  function escapeHtml(text) {
    return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  async function writeClipboard(text, html = null) {
    if (html && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      try {
        await navigator.clipboard.write([new ClipboardItem({
          "text/plain": new Blob([text], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }),
        })]);
        return true;
      } catch (_) {}
    }
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
    document.body.append(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (_) {}
    ta.remove();
    return true;
  }

  function closeValuesDrawer(drawer, restoreFocus = false) {
    if (!drawer || drawer.hidden) return;
    drawer.hidden = true;
    const card = drawer.closest(".bref-card");
    if (card) card.classList.remove("is-drawer-open");
    const trigger = document.querySelector(`[aria-controls="${drawer.id}"]`);
    if (trigger) {
      trigger.setAttribute("aria-expanded", "false");
      if (restoreFocus) trigger.focus({ preventScroll: true });
    }
  }

  function buildDrawerPanel(drawer, indicator, points, scopeName, getChartHandle) {
    const validPts = [...points].filter(point => isNum(point.value) || isNum(point.yearlyChange)).reverse();
    const head = el("div", "bref-values-head");
    head.append(el("span", "bref-values-title", CITIZEN_COPY[indicator.key]?.plainTitle || indicator.label));

    const tools = el("div", "bref-values-tools");
    const excelBtn = el("button", "bref-copy-btn bref-copy-btn--excel");
    excelBtn.type = "button";
    const excelLbl = el("span", "", "Excel");
    excelBtn.setAttribute("aria-label", `Copier les valeurs de ${indicator.label} pour Excel`);
    excelBtn.append(iconSvg("excel"), excelLbl);

    const csvBtn = el("button", "bref-copy-btn bref-copy-btn--csv");
    csvBtn.type = "button";
    const csvLbl = el("span", "", "CSV");
    csvBtn.setAttribute("aria-label", `Copier les valeurs de ${indicator.label} en CSV`);
    csvBtn.append(iconSvg("copy"), csvLbl);

    const closeBtn = el("button", "bref-values-close", "×");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", `Fermer le tableau des valeurs de ${indicator.label}`);
    closeBtn.addEventListener("click", () => closeValuesDrawer(drawer, true));

    const rawNum = value => (isNum(value) ? String(value).replace(".", ",") : "");
    const headers = ["Période", `Niveau (${indicator.unit})`, "Évolution sur 1 an"];

    excelBtn.addEventListener("click", async () => {
      const tsv = [
        headers.join("\t"),
        ...validPts.map(point => [fmtPeriod(point.date, indicator.frequency), rawNum(point.value), rawNum(point.yearlyChange)].join("\t")),
      ].join("\r\n");
      const html = `<table><thead><tr>${headers.map(label => `<th>${escapeHtml(label)}</th>`).join("")}</tr></thead><tbody>${validPts.map(point => `<tr><td>${escapeHtml(fmtPeriod(point.date, indicator.frequency))}</td><td>${escapeHtml(rawNum(point.value))}</td><td>${escapeHtml(rawNum(point.yearlyChange))}</td></tr>`).join("")}</tbody></table>`;
      await writeClipboard(tsv, html);
      excelLbl.textContent = "Copié ✓";
      announceSR(`Tableau ${indicator.label} copié pour Excel`);
      window.setTimeout(() => { excelLbl.textContent = "Excel"; }, 1600);
    });

    csvBtn.addEventListener("click", async () => {
      const csv = [
        headers.join(";"),
        ...validPts.map(point => [fmtPeriod(point.date, indicator.frequency), rawNum(point.value), rawNum(point.yearlyChange)].join(";")),
      ].join("\n");
      await writeClipboard(csv);
      csvLbl.textContent = "Copié ✓";
      announceSR(`Tableau ${indicator.label} copié au format CSV`);
      window.setTimeout(() => { csvLbl.textContent = "CSV"; }, 1600);
    });

    tools.append(excelBtn, csvBtn, closeBtn);
    head.append(tools);

    const scroll = el("div", "bref-values-scroll");
    scroll.setAttribute("tabindex", "0");
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", `Tableau des valeurs — ${indicator.label}`);

    const table = el("table", "bref-values-table");
    table.append(el("caption", "", `${indicator.label} · ${scopeName}`));
    const thead = el("thead");
    const hRow = el("tr");
    ["Période", "Niveau", "Évol. 1 an"].forEach(col => {
      const th = el("th", "", col);
      th.scope = "col";
      hRow.append(th);
    });
    thead.append(hRow);

    const tbody = el("tbody");
    validPts.forEach((point, rowIdx) => {
      const tr = el("tr");
      tr.dataset.date = point.date;
      if (rowIdx === 0) tr.classList.add("is-active");
      const rowTh = el("th", "", fmtPeriod(point.date, indicator.frequency));
      rowTh.scope = "row";
      const valTd = el("td", "is-primary-val", fullValueLabel(point.value, indicator.unit));
      const varTd = el("td");
      const trend = el("span", "values-trend");
      trend.dataset.tone = getTone(point.yearlyChange, indicator);
      trend.dataset.dir = getDir(point.yearlyChange);
      const arrow = el("span", "values-trend-arrow");
      arrow.setAttribute("aria-hidden", "true");
      trend.append(arrow, el("span", "", signedChangeLabel(point.yearlyChange, indicator.unit)));
      varTd.append(trend);
      tr.append(rowTh, valTd, varTd);
      tbody.append(tr);
    });

    tbody.addEventListener("click", event => {
      const tr = event.target.closest("tr[data-date]");
      if (!tr) return;
      tbody.querySelectorAll("tr").forEach(row => row.classList.toggle("is-active", row === tr));
      getChartHandle?.()?.selectDate(tr.dataset.date);
    });

    table.append(thead, tbody);
    scroll.append(table);
    drawer.replaceChildren(head, scroll);
  }

  function wireDrawerToggle(trigger, drawer, card, indicator, points, scopeName, getChartHandle) {
    let built = false;
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", drawer.id);

    if (!globalEscapeBound) {
      globalEscapeBound = true;
      document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        document.querySelectorAll(".bref-values-drawer:not([hidden])").forEach(openDrawer => closeValuesDrawer(openDrawer, true));
      });
    }

    trigger.addEventListener("click", () => {
      if (trigger.disabled) return;
      const nextOpen = drawer.hidden;
      document.querySelectorAll(".bref-values-drawer:not([hidden])").forEach(openDrawer => {
        if (openDrawer !== drawer) closeValuesDrawer(openDrawer, false);
      });
      if (nextOpen && !built) {
        buildDrawerPanel(drawer, indicator, points, scopeName, getChartHandle);
        built = true;
      }
      drawer.hidden = !nextOpen;
      trigger.setAttribute("aria-expanded", String(nextOpen));
      if (card) card.classList.toggle("is-drawer-open", nextOpen);
    });
  }

  function buildCard(indicator, scopes, scopeName) {
    const pts = scopes[indicator.key]?.points || [];
    const pt = getLatestPoint(pts);
    const hasNumericRows = pts.some(point => isNum(point.value) || isNum(point.yearlyChange));
    const citizen = CITIZEN_COPY[indicator.key] || {};

    const card = el("article", "bref-card");
    card.id = `indicateur-${indicator.key}`;
    card.dataset.indicator = indicator.key;

    const cTop = el("div", "bref-card-top");
    const h2 = el("h2", "", citizen.plainTitle || indicator.label);
    h2.id = `${card.id}-titre`;
    card.setAttribute("aria-labelledby", h2.id);
    const pTag = el("span", "bref-period");
    pTag.append(iconSvg("clock"), el("span", "", pt ? fmtPeriod(pt.date, indicator.frequency) : "Indisponible"));
    cTop.append(h2, pTag);

    card.append(cTop, makeKpiBlock(pt?.value, indicator.unit), makeTrendInline(pt?.yearlyChange, indicator));

    let concrete = citizen.analogy || indicator.definition;
    if (indicator.key === "trar90" && pt && isNum(pt.value)) {
      concrete = `Concrètement : sur 100 € attendus par l’Urssaf, ${nf2.format(100 - pt.value)} € sont déjà réglés à 90 jours — il reste ${nf2.format(pt.value)} € en attente.`;
    }
    card.append(el("div", "bref-analogy", concrete));

    const chartWrap = el("div", "bref-chart-wrap");
    const chartHead = el("div", "bref-chart-head");
    chartHead.append(el("span", "bref-chart-caption", "Évolution sur 10 ans"));
    const chartMount = el("div");
    chartWrap.append(chartHead, chartMount);
    card.append(chartWrap);
    const chartHandle = createInteractiveChart(chartMount, indicator, pts);

    card.append(el("p", "bref-source", indicator.source || ""));

    const foot = el("div", "bref-card-foot");
    const actions = el("div", "bref-card-actions");

    const drawerId = nextUid(`drawer-${indicator.key}`);
    const drawer = el("div", "bref-values-drawer");
    drawer.id = drawerId;
    drawer.setAttribute("role", "region");
    drawer.setAttribute("aria-label", `Tableau des valeurs — ${indicator.label}`);
    drawer.hidden = true;

    const tabBtn = el("button", "bref-action-btn");
    tabBtn.type = "button";
    tabBtn.disabled = !hasNumericRows;
    tabBtn.setAttribute("aria-label", `Tableau — Consulter les valeurs du graphique de ${indicator.label}`);
    const chev = iconSvg("chevronUp");
    chev.classList.add("bref-chev-up");
    tabBtn.append(iconSvg("table"), el("span", "", "Tableau"), chev);

    const odLink = el("a", "bref-action-link");
    odLink.href = OPEN_DATA_URLS[indicator.key] || "https://open.urssaf.fr/";
    odLink.target = "_blank";
    odLink.rel = "noopener noreferrer";
    odLink.setAttribute("aria-label", `Open Data — Consulter les données Open Data de ${indicator.label} (nouvelle fenêtre)`);
    odLink.append(iconSvg("db"), el("span", "", "Open Data"), iconSvg("ext"));

    actions.append(tabBtn, odLink);
    foot.append(el("span", "bref-card-scope", scopeName), actions);
    card.append(foot, drawer);

    wireDrawerToggle(tabBtn, drawer, card, indicator, pts, scopeName, () => chartHandle);
    return card;
  }

  function renderDeck(indicators, scopes, scopeName) {
    const cards = indicators.map(indicator => buildCard(indicator, scopes, scopeName));

    if (indicators.length <= 3) {
      const grid = el("div", "bref-grid");
      cards.forEach(card => grid.append(card));
      deck.replaceChildren(grid);
      return null;
    }

    const carousel = el("div", "bref-carousel");
    const viewport = el("div", "bref-carousel-viewport");
    const track = el("div", "bref-carousel-track");
    track.setAttribute("tabindex", "0");
    track.setAttribute("role", "region");
    track.setAttribute("aria-label", "Indicateurs Santé des entreprises — glissement horizontal");
    cards.forEach(card => track.append(card));

    const prevEdge = el("button", "bref-edge-nav bref-edge-nav--prev");
    prevEdge.type = "button";
    prevEdge.setAttribute("aria-label", "Afficher les indicateurs 1 à 3");
    prevEdge.append(iconSvg("chevLeft"));
    prevEdge.hidden = true;

    const nextEdge = el("button", "bref-edge-nav bref-edge-nav--next");
    nextEdge.type = "button";
    nextEdge.setAttribute("aria-label", "Afficher les indicateurs 4 à 6");
    nextEdge.append(iconSvg("chevRight"));

    viewport.append(prevEdge, track, nextEdge);
    carousel.append(viewport);
    deck.replaceChildren(carousel);

    let onPageChange = null;
    function syncEdges() {
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      const page = maxScroll > 0 && track.scrollLeft > maxScroll * 0.45 ? 1 : 0;
      state.carouselPage = page;
      prevEdge.hidden = track.scrollLeft <= 12;
      nextEdge.hidden = maxScroll === 0 || track.scrollLeft + track.clientWidth >= track.scrollWidth - 12;
      onPageChange?.(page);
    }

    function goToPage(pageIdx) {
      const target = pageIdx === 1 ? Math.max(0, track.scrollWidth - track.clientWidth) : 0;
      track.scrollTo({ left: target, behavior: "smooth" });
      state.carouselPage = pageIdx;
      prevEdge.hidden = pageIdx === 0;
      nextEdge.hidden = pageIdx === 1;
      onPageChange?.(pageIdx);
      announceSR(pageIdx === 1 ? "Indicateurs 4 à 6 affichés" : "Indicateurs 1 à 3 affichés");
    }

    prevEdge.addEventListener("click", () => goToPage(0));
    nextEdge.addEventListener("click", () => goToPage(1));
    track.addEventListener("scroll", () => window.requestAnimationFrame(syncEdges), { passive: true });
    window.requestAnimationFrame(syncEdges);

    return {
      goToPage,
      subscribe(fn) { onPageChange = fn; },
    };
  }

  function renderFooterCenter(indicatorCount, carouselController) {
    if (indicatorCount > 3 && carouselController) {
      const pagerWrap = el("div", "bref-pager-wrap");
      const grp = el("div", "bref-pager");
      grp.setAttribute("role", "group");
      grp.setAttribute("aria-label", "Pages d’indicateurs");
      const b1 = el("button", "bref-pager-btn", "1–3");
      b1.type = "button";
      b1.dataset.page = "0";
      b1.setAttribute("aria-pressed", "true");
      const b2 = el("button", "bref-pager-btn", "4–6");
      b2.type = "button";
      b2.dataset.page = "1";
      b2.setAttribute("aria-pressed", "false");
      b1.addEventListener("click", () => carouselController.goToPage(0));
      b2.addEventListener("click", () => carouselController.goToPage(1));
      grp.append(b1, b2);
      carouselController.subscribe(page => {
        b1.setAttribute("aria-pressed", String(page === 0));
        b2.setAttribute("aria-pressed", String(page === 1));
      });
      pagerWrap.append(grp, el("span", "bref-pager-count", `${indicatorCount} indicateurs`));
      footerCenter.replaceChildren(pagerWrap);
    } else {
      footerCenter.replaceChildren(
        el("span", "bref-edition", `Panorama économique · ${DATA.meta.publicationDateLabel} · N°${DATA.meta.publicationIssueNumber}`),
      );
    }
  }

  function render() {
    state.carouselPage = 0;
    const meta = TOPIC_META[state.topic];
    const scopeName = getScopeName(state.scope);
    const { indicators, scopes } = getTopicBundle(state.topic, state.scope);

    app.dataset.topic = state.topic;
    header.dataset.topic = state.topic;

    heading.replaceChildren(
      document.createTextNode(meta.prefix),
      el("span", "topic-header-highlight", meta.highlight),
    );
    subtitle.textContent = meta.desc;
    document.title = `${meta.prefix}${meta.highlight} · En bref · Urssaf`;

    topicButtons.forEach(button => {
      const active = button.dataset.topic === state.topic;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (geoSelect.value !== state.scope) {
      geoSelect.value = state.scope;
    }

    const carouselController = renderDeck(indicators, scopes, scopeName);
    renderFooterCenter(indicators.length, carouselController);

    detailLink.href = meta.detailUrl;
    detailLink.setAttribute("aria-label", `${meta.short} — Voir l’analyse détaillée`);
  }

  function setTopic(nextTopic) {
    if (!Object.hasOwn(TOPIC_META, nextTopic) || nextTopic === state.topic) return;
    state.topic = nextTopic;
    syncUrl();
    render();
    announceSR(`Rubrique affichée : ${TOPIC_META[nextTopic].short}`);
  }

  function setScope(nextScope) {
    const resolved = Object.hasOwn(DATA.scopes, nextScope) || Object.hasOwn(DATA.monthly.scopes, nextScope)
      ? nextScope
      : "national";
    state.scope = resolved;
    syncUrl();
    render();
    announceSR(`Territoire sélectionné : ${getScopeName(resolved)}`);
  }

  topicButtons.forEach(button => {
    button.addEventListener("click", () => setTopic(button.dataset.topic));
  });
  geoSelect.addEventListener("change", () => setScope(geoSelect.value));

  render();
})();
