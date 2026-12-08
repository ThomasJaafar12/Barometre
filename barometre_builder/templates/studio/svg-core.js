/* Noyau SVG partagé (primitifs charte Urssaf, carte Mercator, graphiques & tableaux) */
(() => {
  'use strict';

  const W = 794;
  const H = 1123;
  const M = 38;
  const CW = W - 2 * M; // 718

  const FONT_D = "'Plus Jakarta Sans', 'Segoe UI Variable', 'Segoe UI', Arial, sans-serif";
  const FONT_S = "'Inter', 'Segoe UI Variable', 'Segoe UI', Arial, sans-serif";

  const C = {
    ink: '#0F1C35',
    navy: '#0B1D3A',
    navyInk: '#07172F',
    muted: '#55647A',
    subtle: '#7B8A9E',
    line: '#E4EBF5',
    lineStrong: '#DCE5F3',
    soft: '#F8FAFD',
    white: '#FFFFFF',
    blue: '#1C59C2',
    blueTint: '#EAF1FF',
    highlight: '#D8E8FC',
    magenta: '#E62B8A',
    magentaTint: '#FDF0F6',
    emerald: '#00816D',
    emeraldTint: '#E6F5F2',
    emeraldHighlight: '#C6EBE4',
    orange: '#C95416',
    orangeTint: '#FFF0E5',
    orangeHighlight: '#FCDCC8',
    neutralAccent: '#334155',
    neutralTint: '#EDF2F8',
    neutralHighlight: '#DCE5F3',
    indigo: '#4F46E5',
    indigoTint: '#EEF2FF',
    gold: '#FFD400',
    goldInk: '#07172F',
    rose: '#B32340',
    roseTint: '#FFF0F2',
    sea: '#E4EEF7',
    land: '#D6DFEA',
    landStroke: '#F7FAFD',
    regIdle: '#B8CBE0',
    regBase: '#5D87B0',
    // Palette exacte des surlignages Baromètre Urssaf
    hlPayrollEarly: '#E11D48',
    hlPayroll: '#E62B8A',
    hlTrar: '#0369A1',
    hlHeadcount: '#2DA8FF',
    hlAuto: '#FFD400',
    hlPcol: '#F43F5E',
    hlJobs: '#A78BFA',
    hlDpae: '#FACC15',
    hlDelai: '#2DD4BF',
    hlRar: '#6D28D9',
  };

  const SECTION_THEMES = {
    chiffres: { accent: C.blue, tint: C.blueTint, highlight: C.highlight },
    entreprises: { accent: C.emerald, tint: C.emeraldTint, highlight: C.emeraldHighlight },
    emploi: { accent: C.orange, tint: C.orangeTint, highlight: C.orangeHighlight },
    meta: { accent: C.neutralAccent, tint: C.neutralTint, highlight: C.neutralHighlight },
  };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripVarTags(s) {
    return String(s ?? '').replace(/\{\{(?:pos|neg)\|([^}]+)\}\}/g, '$1');
  }

  function estWidth(str, size, bold = false, letterSpacing = 0) {
    const s = stripVarTags(str);
    let units = 0;
    for (const ch of s) {
      if ('mwMW@%'.includes(ch)) units += 0.90;
      else if ('ijlfrtI1.,:;|\u202f '.includes(ch)) units += 0.32;
      else if (ch >= 'A' && ch <= 'Z') units += 0.70;
      else units += 0.56;
    }
    const raw = units * size * (bold ? 1.09 : 1.01);
    return Math.max(0, raw + Math.max(0, s.length - 1) * letterSpacing);
  }

  let _svgMeasurer = null;
  function measureHighlightSpan(prefix, highlight, fontSize, letterSpacing) {
    if (typeof document !== 'undefined' && document.body) {
      try {
        const ns = 'http://www.w3.org/2000/svg';
        if (!_svgMeasurer) {
          const svg = document.createElementNS(ns, 'svg');
          svg.setAttribute('width', '0');
          svg.setAttribute('height', '0');
          svg.style.cssText = 'position:fixed;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;';
          const txt = document.createElementNS(ns, 'text');
          const spHl = document.createElementNS(ns, 'tspan');
          svg.append(txt);
          document.body.append(svg);
          _svgMeasurer = { txt, spHl };
        }
        const { txt, spHl } = _svgMeasurer;
        txt.setAttribute('x', '0');
        txt.setAttribute('y', '40');
        txt.setAttribute('font-family', FONT_D);
        txt.setAttribute('font-size', String(fontSize));
        txt.setAttribute('font-weight', '800');
        txt.setAttribute('letter-spacing', String(letterSpacing));
        txt.textContent = '';
        if (prefix) txt.append(document.createTextNode(`${prefix} `));
        spHl.textContent = String(highlight ?? '');
        txt.append(spHl);
        const box = spHl.getBBox();
        if (box && box.width > 0) return { x: box.x, width: box.width };
      } catch {
        // Fallback statique sans moteur de rendu SVG
      }
    }
    const x = prefix ? estWidth(`${prefix} `, fontSize, true, letterSpacing) : 0;
    const width = estWidth(highlight, fontSize, true, letterSpacing);
    return { x, width };
  }

  function niceDomain(minV, maxV, targetTicks = 4, clampZero = false) {
    let lo0 = minV;
    let hi0 = maxV;
    if (!Number.isFinite(lo0) || !Number.isFinite(hi0)) {
      return { lo: 0, hi: 100, step: 25, ticks: [0, 25, 50, 75, 100] };
    }
    if (clampZero && lo0 >= 0) lo0 = Math.max(0, lo0);
    let rawSpan = hi0 - lo0;
    if (rawSpan < 1e-6) {
      const pad = Math.max(1, Math.abs(lo0) * 0.1);
      lo0 -= pad;
      hi0 += pad;
      rawSpan = hi0 - lo0;
    }
    const roughStep = rawSpan / Math.max(1, targetTicks);
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const norm = roughStep / mag;
    const mult = norm <= 1.2 ? 1 : norm <= 2.2 ? 2 : norm <= 3.0 ? 2.5 : norm <= 6.0 ? 5 : 10;
    const step = mult * mag;
    let lo = Math.floor(lo0 / step) * step;
    if (clampZero && minV >= 0) lo = Math.max(0, lo);
    let hi = Math.ceil(hi0 / step) * step;
    if (hi <= lo) hi = lo + step;
    const ticks = [];
    const nSteps = Math.min(12, Math.round((hi - lo) / step));
    for (let i = 0; i <= nSteps; i++) {
      const v = Number((lo + i * step).toPrecision(10));
      ticks.push(Math.abs(v) < step * 1e-6 ? 0 : v);
    }
    return { lo, hi: ticks[ticks.length - 1], step, ticks };
  }

  function tokenizeRichWords(text) {
    const raw = String(text ?? '').trim();
    if (!raw) return [];
    const segs = [];
    const re = /\{\{(pos|neg)\|([^}]+)\}\}/g;
    let last = 0;
    let m;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > last) segs.push({ txt: raw.slice(last, m.index), tone: null });
      segs.push({ txt: m[2], tone: m[1] });
      last = m.index + m[0].length;
    }
    if (last < raw.length) segs.push({ txt: raw.slice(last), tone: null });

    const words = [];
    let curPieces = [];
    const pushWord = () => {
      if (curPieces.length) {
        words.push({
          plain: curPieces.map(p => p.txt).join(''),
          pieces: curPieces,
        });
        curPieces = [];
      }
    };
    for (const seg of segs) {
      const parts = seg.txt.split(/( +)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^ +$/.test(part)) pushWord();
        else curPieces.push({ txt: part, tone: seg.tone });
      }
    }
    pushWord();
    return words;
  }

  function joinRichLine(words) {
    const merged = [];
    for (let wi = 0; wi < words.length; wi++) {
      if (wi > 0) merged.push({ txt: ' ', tone: null });
      for (const p of words[wi].pieces) merged.push(p);
    }
    const collapsed = [];
    for (let i = 0; i < merged.length; i++) {
      const cur = { ...merged[i] };
      if (cur.tone === null && cur.txt === ' ' && i > 0 && i < merged.length - 1) {
        if (merged[i - 1].tone && merged[i - 1].tone === merged[i + 1].tone) {
          cur.tone = merged[i - 1].tone;
        }
      }
      const prev = collapsed[collapsed.length - 1];
      if (prev && prev.tone === cur.tone) prev.txt += cur.txt;
      else collapsed.push(cur);
    }
    return collapsed.map(p => (p.tone ? `{{${p.tone}|${p.txt}}}` : p.txt)).join('');
  }

  function wrapLines(text, maxWidth, fontSize, bold = false, maxLines = 6) {
    const words = tokenizeRichWords(text);
    const lines = [];
    let curWords = [];
    let curPlain = '';
    for (const w of words) {
      const candPlain = curPlain ? `${curPlain} ${w.plain}` : w.plain;
      if (curWords.length && estWidth(candPlain, fontSize, bold) > maxWidth) {
        lines.push(joinRichLine(curWords));
        curWords = [w];
        curPlain = w.plain;
        if (lines.length >= maxLines) break;
      } else {
        curWords.push(w);
        curPlain = candPlain;
      }
    }
    if (curWords.length && lines.length < maxLines) lines.push(joinRichLine(curWords));
    return lines;
  }

  function renderRichText(str) {
    const raw = String(str ?? '');
    if (!raw.includes('{{')) return esc(raw);
    const re = /\{\{(pos|neg)\|([^}]+)\}\}/g;
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > last) out += esc(raw.slice(last, m.index));
      const col = m[1] === 'pos' ? C.emerald : C.rose;
      out += `<tspan fill="${col}" font-weight="700">${esc(m[2])}</tspan>`;
      last = m.index + m[0].length;
    }
    if (last < raw.length) out += esc(raw.slice(last));
    return out;
  }

  function drawLines(lines, x, y, lineH, attrs = '') {
    return lines
      .map((ln, idx) => `<text x="${x.toFixed(1)}" y="${(y + idx * lineH).toFixed(1)}" ${attrs}>${renderRichText(ln)}</text>`)
      .join('');
  }

  function divergingColor(val, scale = 1.0, invert = false) {
    const NLG = globalThis.BarometreNLG;
    if (!NLG.finite(val)) return { bg: '#EDF2F7', fg: C.muted };
    const signedVal = invert ? -val : val;
    const stops = [
      [-1.0, [179, 35, 64]],
      [-0.45, [235, 92, 118]],
      [-0.15, [252, 186, 198]],
      [0.0, [241, 245, 249]],
      [0.35, [132, 225, 200]],
      [1.0, [20, 163, 138]],
      [2.1, [0, 129, 109]],
    ];
    const v = Math.max(stops[0][0], Math.min(stops[stops.length - 1][0], signedVal / Math.max(scale, 1e-6)));
    let rgb = stops[0][1];
    for (let i = 0; i < stops.length - 1; i++) {
      const [x0, c0] = stops[i];
      const [x1, c1] = stops[i + 1];
      if (v >= x0 && v <= x1) {
        const t = x1 > x0 ? (v - x0) / (x1 - x0) : 0;
        rgb = [0, 1, 2].map(k => Math.round(c0[k] + t * (c1[k] - c0[k])));
        break;
      }
    }
    const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
    const hex = `#${rgb.map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    return { bg: hex, fg: lum < 0.57 ? '#FFFFFF' : C.ink };
  }

  function toneColors(v, invert = false, neutral = false) {
    const NLG = globalThis.BarometreNLG;
    if (neutral || !NLG.finite(v) || Math.abs(v) < 0.004) {
      return { bg: '#FFFFFF', stroke: '#D9E2EC', fg: '#475569' };
    }
    const positiveGood = invert ? v < 0 : v > 0;
    return positiveGood
      ? { bg: '#ECFDF5', stroke: '#A7F3D0', fg: '#047857' }
      : { bg: '#FFF1F2', stroke: '#FECDD3', fg: '#C81E45' };
  }

  function deltaTextColor(v, invert = false) {
    const NLG = globalThis.BarometreNLG;
    if (!NLG.finite(v) || Math.abs(v) < 0.004) return C.muted;
    return (invert ? v < 0 : v > 0) ? '#047857' : '#C81E45';
  }

  function deltaCell(txt, x, y, val, fontSize = 8.0, invert = false, fontWeight = 600) {
    const col = deltaTextColor(val, invert);
    return `<text x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${col}">${esc(txt)}</text>`;
  }

  function trendMarkerSvg(val, mx, cy, color, w = 4.8, h = 4.2) {
    if (val >= 0.004) {
      return `<polygon points="${mx.toFixed(1)},${(cy - h / 2).toFixed(1)} ${(mx - w / 2).toFixed(1)},${(cy + h / 2).toFixed(1)} ${(mx + w / 2).toFixed(1)},${(cy + h / 2).toFixed(1)}" fill="${color}"/>`;
    }
    if (val <= -0.004) {
      return `<polygon points="${mx.toFixed(1)},${(cy + h / 2).toFixed(1)} ${(mx - w / 2).toFixed(1)},${(cy - h / 2).toFixed(1)} ${(mx + w / 2).toFixed(1)},${(cy - h / 2).toFixed(1)}" fill="${color}"/>`;
    }
    return `<circle cx="${mx.toFixed(1)}" cy="${cy.toFixed(1)}" r="1.5" fill="${color}"/>`;
  }

  function pillBadge(txt, x, y, val, align = 'left', fontSize = 9.2, invert = false, neutral = false) {
    const NLG = globalThis.BarometreNLG;
    const t = toneColors(val, invert, neutral);
    const baseY = y + 11.4;
    if (neutral) {
      const anchor = align === 'right' ? 'end' : align === 'center' ? 'middle' : 'start';
      return `<text x="${Number(x).toFixed(1)}" y="${baseY.toFixed(1)}" text-anchor="${anchor}" font-family="${FONT_S}" font-size="${fontSize.toFixed(1)}" font-weight="600" fill="#526278">${esc(txt)}</text>`;
    }
    const raw = String(txt ?? '').trim();
    const numFs = fontSize + 0.6;
    const horFs = Math.max(6.8, fontSize - 0.3);
    let prefixPart = '';
    let numPart = raw;
    let horPart = '';
    const mHorizon = raw.match(/^([+\u2212-]?\s*[\d\s\u00a0\u202f,.]+\s*(?:%|pt))\s+((?:sur|\/)\s+1\s+an)$/i);
    const mPrefix = !mHorizon && raw.match(/^(VT)\s+([+\u2212-]?\s*[\d\s\u00a0\u202f,.]+\s*(?:%|pt))$/i);
    if (mHorizon) {
      numPart = mHorizon[1].trim();
      horPart = mHorizon[2].trim();
    } else if (mPrefix) {
      prefixPart = `${mPrefix[1]} `;
      numPart = mPrefix[2].trim();
    }
    const textW = (prefixPart ? estWidth(prefixPart, horFs, false) : 0)
      + estWidth(numPart, numFs, true)
      + (horPart ? estWidth(` ${horPart}`, horFs, false) : 0);
    const hasMarker = NLG.finite(val);
    const markerOffset = 5.0;
    const markerGap = hasMarker ? 7.6 : 0;
    let textX = Number(x);
    let anchor = 'start';
    let mx = textX - markerOffset;
    if (align === 'right') {
      anchor = 'end';
      mx = textX - textW - markerOffset;
    } else if (align === 'center') {
      const totalW = textW + markerGap;
      textX = textX - totalW / 2 + markerGap;
      mx = textX - markerOffset;
    } else {
      textX = textX + markerGap;
      mx = textX - markerOffset;
    }
    const marker = hasMarker ? trendMarkerSvg(val, mx, baseY - numFs * 0.34, t.fg) : '';
    const tspans = (prefixPart ? `<tspan font-size="${horFs.toFixed(1)}" font-weight="600" fill="#526278">${esc(prefixPart)}</tspan>` : '')
      + `<tspan font-size="${numFs.toFixed(1)}" font-weight="800" fill="${t.fg}">${esc(numPart)}</tspan>`
      + (horPart ? `<tspan font-size="${horFs.toFixed(1)}" font-weight="500" fill="#526278"> ${esc(horPart)}</tspan>` : '');
    return `<g>${marker}<text x="${textX.toFixed(1)}" y="${baseY.toFixed(1)}" text-anchor="${anchor}" font-family="${FONT_S}">${tspans}</text></g>`;
  }

  function highlightTag(txt, x, y, bg, fg, fontSize = 9.2) {
    const pw = estWidth(txt, fontSize, true) + 10;
    const ph = Math.max(14.5, Math.round(fontSize * 1.85));
    const ty = y + ph * 0.71;
    return `<g>`
      + `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph}" rx="0" fill="${bg}"/>`
      + `<text x="${(x + 5).toFixed(1)}" y="${ty.toFixed(1)}" font-family="${FONT_D}" font-size="${fontSize}" font-weight="800" fill="${fg}">${esc(txt)}</text>`
      + `</g>`;
  }

  function wrapSvg(bodyContent) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="font-variant-numeric:tabular-nums;">`
      + `<rect width="${W}" height="${H}" fill="${C.white}"/>`
      + bodyContent
      + `</svg>`;
  }

  function logoGroup(meta, x, y, height = 24) {
    const scale = height / 55.14;
    return `<g transform="translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(4)})">${meta.logoInner}</g>`;
  }

  function interiorMasthead(meta, scope, numStr, titlePrefix, titleHighlight, subLine, accent = C.blue, tint = C.blueTint, periodTag = null, highlight = null) {
    const logo = logoGroup(meta, M + 52, 27, 20);
    const span = measureHighlightSpan(titlePrefix, titleHighlight, 22, -0.6);
    const hlX = M + 52 + span.x - 2;
    const hlW = span.width + 4;
    const pTxt = periodTag || scope.period;
    const hlFill = highlight || (
      accent === C.emerald ? C.emeraldHighlight
        : accent === C.orange ? C.orangeHighlight
          : accent === C.neutralAccent ? C.neutralHighlight
            : C.highlight
    );
    return `<g>`
      + `<rect x="${M}" y="22" width="${CW}" height="74" rx="14" fill="${C.soft}" stroke="${C.line}"/>`
      + `<rect x="${M + 14}" y="34" width="30" height="30" rx="8" fill="${tint}"/>`
      + `<text x="${M + 29}" y="53.5" text-anchor="middle" font-family="${FONT_D}" font-size="12.5" font-weight="800" fill="${accent}">${esc(numStr)}</text>`
      + logo
      + `<line x1="${M + 132}" y1="29" x2="${M + 132}" y2="45" stroke="${C.lineStrong}" stroke-width="1"/>`
      + `<text x="${M + 140}" y="40.5" font-family="${FONT_D}" font-size="9.5" fill="${C.muted}"><tspan font-weight="700" fill="${C.ink}">Panorama économique</tspan><tspan font-family="${FONT_S}" font-size="9.2" fill="${C.muted}">  ·  ${esc(pTxt)}  ·  ${esc(scope.regionShortLabel)}  ·  ${esc(scope.sectorShortLabel)}</tspan></text>`
      + `<rect data-title-highlight="1" x="${hlX.toFixed(1)}" y="${68}" width="${hlW.toFixed(1)}" height="7" rx="1" fill="${hlFill}"/>`
      + `<text x="${M + 52}" y="72" font-family="${FONT_D}" font-size="22" font-weight="800" letter-spacing="-0.6" fill="${C.ink}">`
      + (titlePrefix ? `${esc(titlePrefix)} ` : '')
      + `<tspan fill="${C.ink}">${esc(titleHighlight)}</tspan></text>`
      + `<text x="${M + 52}" y="88" font-family="${FONT_S}" font-size="9.6" fill="${C.muted}">${renderRichText(subLine)}</text>`
      + `</g>`;
  }

  function pageFooter(scope, pageNum, totalPages) {
    const NLG = globalThis.BarometreNLG;
    const pStr = String(pageNum).padStart(2, '0');
    const tStr = String(totalPages).padStart(2, '0');
    const src = scope.indicators.includes('eff')
      ? 'Source : Urssaf · Dares (intérim)'
      : 'Source : Urssaf Caisse nationale';
    const horizon = scope.headlineDate ? `Dernier arrêté : ${NLG.fmtMonthFr(scope.headlineDate)}` : `Arrêté au ${NLG.dateFr(scope.latestDate)}`;
    return `<g>`
      + `<line x1="${M}" y1="${H - 36}" x2="${W - M}" y2="${H - 36}" stroke="${C.line}"/>`
      + `<text x="${M}" y="${H - 19}" font-family="${FONT_S}" font-size="8.4" fill="${C.muted}">${esc(src)} · ${esc(horizon)} · France hors Mayotte</text>`
      + `<text x="${W - M}" y="${H - 19}" text-anchor="end" font-family="${FONT_D}" font-size="8.8" font-weight="700" fill="${C.ink}">Page ${pStr} / ${tStr}</text>`
      + `</g>`;
  }

  // Carte vectorielle officielle adaptée à l'indicateur cartographique principal actif
  function renderFranceMapBox(meta, scope, x, y, w, h) {
    const NLG = globalThis.BarometreNLG;
    const spec = scope.mapSpec;
    const selectedSet = new Set(scope.selectedRegions);
    const isSingle = !scope.isFR && scope.selectedRegions.length === 1;
    const regNameByCode = new Map(meta.regions.slice(1).map(r => [r[0], { name: r[1], sigle: r[2] }]));

    const mapX = x + 84;
    const mapY = y + 32;
    const mapW = w - 90;
    const mapH = h - 70;
    const vbW = 980;
    const vbH = 885;
    const sc = Math.min(mapW / vbW, mapH / vbH);
    const tx = mapX + (mapW - vbW * sc) / 2 - (-360) * sc;
    const ty = mapY + (mapH - vbH * sc) / 2 - (-470) * sc;

    const euPaths = meta.map.eu.map(item =>
      `<path d="${item.d}" fill="${C.land}" stroke="${C.landStroke}" stroke-width="1.2"/>`
    ).join('');
    const euLabels = meta.map.eu
      .filter(item => item.name)
      .map(item => {
        const lx = tx + item.ax * sc;
        const ly = ty + item.ay * sc;
        if (lx < mapX + 18 || lx > mapX + mapW - 18 || ly < mapY + 12 || ly > mapY + mapH - 12) return '';
        return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="6.8" font-weight="700" letter-spacing="0.8" fill="#687B92">${esc(item.name)}</text>`;
      }).join('');

    const fmtMapVal = v => {
      if (!NLG.finite(v)) return 'n.d.';
      if (spec.unit === 'pt') return NLG.fmtDec(v, 2, true) + 'pt';
      return NLG.fmtPct(v, 1, true).replace(' %', '%');
    };

    const metroCodes = Object.keys(meta.map.metro);
    const metroPolys = [];
    const metroLabels = [];

    for (const code of metroCodes) {
      const geo = meta.map.metro[code];
      const val = spec.values[code];
      const isSel = scope.isFR || selectedSet.has(code);
      const info = regNameByCode.get(code) || { name: code, sigle: code };

      let fill = C.regIdle;
      let txtColor = C.ink;
      let strokeCol = '#FFFFFF';
      let strokeW = 1.8;

      if (isSingle) {
        if (isSel) { fill = C.blue; txtColor = '#FFFFFF'; strokeW = 2.6; }
        else { fill = '#C8D6E6'; txtColor = '#465B75'; }
      } else if (isSel) {
        const dc = divergingColor(val, spec.scale, spec.invert);
        fill = dc.bg;
        txtColor = dc.fg;
        if (!scope.isFR) strokeW = 2.2;
      } else {
        fill = '#DFE6EE';
        txtColor = '#748498';
      }

      metroPolys.push(`<path d="${geo.d}" fill="${fill}" stroke="${strokeCol}" stroke-width="${strokeW}" stroke-linejoin="round"/>`);

      const cx = tx + geo.cx * sc;
      const cy = ty + geo.cy * sc;
      const valTxt = fmtMapVal(val);

      if (code === '11' || code === '94') {
        const pw = 38;
        metroLabels.push(
          `<g>`
          + `<rect x="${(cx - pw / 2).toFixed(1)}" y="${(cy - 9).toFixed(1)}" width="${pw}" height="17" rx="3" fill="${isSel ? C.ink : '#55647A'}" fill-opacity="0.88" stroke="#FFFFFF" stroke-width="0.6"/>`
          + `<text x="${cx.toFixed(1)}" y="${(cy - 1).toFixed(1)}" text-anchor="middle" font-family="${FONT_D}" font-size="6.4" font-weight="800" fill="#FFFFFF">${esc(info.sigle)}</text>`
          + `<text x="${cx.toFixed(1)}" y="${(cy + 6.2).toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="6.2" font-weight="700" fill="#A5F3FC">${esc(valTxt)}</text>`
          + `</g>`
        );
      } else {
        metroLabels.push(
          `<g>`
          + `<text x="${cx.toFixed(1)}" y="${(cy - 1).toFixed(1)}" text-anchor="middle" font-family="${FONT_D}" font-size="7.4" font-weight="800" fill="${txtColor}">${esc(info.sigle)}</text>`
          + `<text x="${cx.toFixed(1)}" y="${(cy + 7.5).toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="7.0" font-weight="700" fill="${txtColor}">${esc(valTxt)}</text>`
          + `</g>`
        );
      }
    }

    const dromCodes = ['01', '02', '03', '04'];
    const dromW = 72;
    const dromH = 74;
    const dromCards = dromCodes.map((code, idx) => {
      const dx = x + 8;
      const dy = y + 36 + idx * (dromH + 7);
      const val = spec.values[code];
      const info = regNameByCode.get(code) || { name: code, sigle: code };
      const isSel = scope.isFR || selectedSet.has(code);
      let fill = '#C8D6E6';
      if (isSingle) fill = isSel ? C.blue : '#C8D6E6';
      else if (isSel) fill = divergingColor(val, spec.scale, spec.invert).bg;

      const t = toneColors(val, spec.invert, false);
      const valTxt = fmtMapVal(val);
      const scD = 0.36;
      const oxD = dx + (dromW - 100 * scD) / 2;
      const oyD = dy + 16;
      const valW = estWidth(valTxt, 7.2, true);
      const dromMarker = (globalThis.BarometreNLG.finite(val) && Math.abs(val) >= 0.004)
        ? trendMarkerSvg(val, dx + dromW - 5 - valW - 4.0, dy + dromH - 8.9, t.fg, 4.0, 3.5)
        : '';
      return `<g>`
        + `<rect x="${dx}" y="${dy}" width="${dromW}" height="${dromH}" rx="7" fill="${C.white}" fill-opacity="0.95" stroke="${isSel && !scope.isFR ? C.blue : C.lineStrong}" stroke-width="${isSel && !scope.isFR ? 1.4 : 0.8}"/>`
        + `<text x="${dx + 6}" y="${dy + 12}" font-family="${FONT_D}" font-size="7.2" font-weight="700" fill="${C.ink}">${esc(info.name)}</text>`
        + `<g transform="translate(${oxD.toFixed(1)}, ${oyD.toFixed(1)}) scale(${scD})"><path d="${meta.map.drom[code].d}" fill="${fill}" stroke="#475569" stroke-width="1.4"/></g>`
        + dromMarker
        + `<text x="${dx + dromW - 5}" y="${dy + dromH - 6.5}" text-anchor="end" font-family="${FONT_S}" font-size="7.2" font-weight="800" fill="${t.fg}">${esc(valTxt)}</text>`
        + `</g>`;
    }).join('');

    const legX = x + 104;
    const legY = y + h - 22;
    const legW = w - 122;
    let legend = '';
    if (isSingle) {
      legend = `<rect x="${legX - 8}" y="${legY}" width="12" height="9" rx="2" fill="${C.blue}"/>`
        + `<text x="${legX + 9}" y="${legY + 7.5}" font-family="${FONT_S}" font-size="7.8" font-weight="700" fill="${C.ink}">Territoire sélectionné : ${esc(scope.regionLabel)}</text>`;
    } else {
      const sBase = spec.scale;
      const stops = [-1.0, -0.4, 0.0, 0.6, 2.0].map(f => f * sBase);
      const loS = stops[0], hiS = stops[stops.length - 1];
      const gradStops = stops.map(sv => {
        const pctPos = ((sv - loS) / (hiS - loS)) * 100;
        return `<stop offset="${pctPos.toFixed(1)}%" stop-color="${divergingColor(sv, sBase, spec.invert).bg}"/>`;
      }).join('');
      const barW = legW - 14;
      const tickVals = [loS, 0, sBase, hiS];
      const ticks = tickVals.map((sv, idx) => {
        const txL = legX + ((sv - loS) / (hiS - loS)) * barW;
        const dec = spec.unit === 'pt' ? 2 : 1;
        const lbl = NLG.fmtDec(sv, dec, sv !== 0).replace(/^-/, '−') + (spec.unit === 'pt' ? ' pt' : ' %');
        const anchor = idx === 0 ? 'start' : idx === tickVals.length - 1 ? 'end' : 'middle';
        return `<text x="${txL.toFixed(1)}" y="${legY + 17}" text-anchor="${anchor}" font-family="${FONT_S}" font-size="7.3" font-weight="600" fill="${C.muted}">${esc(lbl)}</text>`;
      }).join('');
      legend = `<defs><linearGradient id="baroMapGrad" x1="0" y1="0" x2="1" y2="0">${gradStops}</linearGradient></defs>`
        + `<rect x="${legX}" y="${legY}" width="${barW.toFixed(1)}" height="7" rx="3.5" fill="url(#baroMapGrad)" stroke="${C.lineStrong}" stroke-width="0.6"/>`
        + ticks;
    }

    return `<g>`
      + `<defs><clipPath id="baroMapClip"><rect x="${x + 2}" y="${y + 28}" width="${w - 4}" height="${h - 56}" rx="8"/></clipPath></defs>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.sea}" stroke="${C.lineStrong}"/>`
      + `<rect x="${x}" y="${y}" width="${w}" height="28" rx="12" fill="${C.soft}"/>`
      + `<rect x="${x}" y="${y + 18}" width="${w}" height="10" fill="${C.soft}"/>`
      + `<line x1="${x}" y1="${y + 28}" x2="${x + w}" y2="${y + 28}" stroke="${C.line}"/>`
      + `<text x="${x + 12}" y="${y + 18}" font-family="${FONT_D}" font-size="9.8" font-weight="800" fill="${C.ink}">${esc(spec.title)}</text>`
      + `<g clip-path="url(#baroMapClip)">`
      + `<g transform="translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${sc.toFixed(5)})">${euPaths}${metroPolys.join('')}</g>`
      + euLabels + metroLabels.join('')
      + `</g>`
      + dromCards
      + `<rect x="${x + 82}" y="${y + h - 30}" width="${w - 84}" height="28" rx="8" fill="${C.white}" fill-opacity="0.9"/>`
      + legend
      + `</g>`;
  }

  // Utilitaire partagé : graphique multi-courbes propre avec niceDomain et anti-collision d'étiquettes
  function drawSeriesChart({ x, y, w, h, title, rightNote = '', dates = [], series = [], fmtY, clampZero = true, targetTicks = 4 }) {
    const NLG = globalThis.BarometreNLG;
    const allVals = series.flatMap(s => s.vals).filter(NLG.finite);
    const hasLeg = series.length >= 2;
    const padL = 56, padR = 16, padT = hasLeg ? 44 : 34, padB = 24;
    const pw = w - padL - padR, ph = h - padT - padB;
    if (!allVals.length || !dates.length) {
      return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
        + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.0" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
        + `<text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" font-family="${FONT_S}" font-size="9.5" fill="${C.muted}">Série non disponible pour cette sélection</text></g>`;
    }
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const span = Math.max(maxV - minV, 1e-6);
    const loPad = clampZero && minV >= 0 ? Math.max(0, minV - span * 0.05) : minV - span * 0.06;
    const dom = niceDomain(loPad, maxV + span * 0.08, targetTicks, clampZero);
    const sx = i => x + padL + (i / Math.max(1, dates.length - 1)) * pw;
    const sy = v => y + padT + (1 - (v - dom.lo) / Math.max(dom.hi - dom.lo, 1e-6)) * ph;

    const grid = dom.ticks.map(v => {
      const yy = sy(v);
      return `<line x1="${x + padL}" y1="${yy.toFixed(1)}" x2="${x + padL + pw}" y2="${yy.toFixed(1)}" stroke="${C.line}" stroke-width="0.9"/>`
        + `<text x="${x + padL - 6}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.6" fill="${C.muted}">${esc(fmtY(v))}</text>`;
    }).join('');

    const yearTicks = [];
    const yrsSeen = new Set();
    const minYrGap = dates.length > 65 ? 2 : 1;
    let lastYr = -99;
    let lastTickPx = -1e9;
    dates.forEach((d, idx) => {
      const yr = Number(d.slice(0, 4));
      const xx = sx(idx);
      if (!yrsSeen.has(yr) && (yr - lastYr >= minYrGap) && (xx - lastTickPx >= 34)) {
        yrsSeen.add(yr);
        lastYr = yr;
        lastTickPx = xx;
        yearTicks.push(
          `<line x1="${xx.toFixed(1)}" y1="${y + padT + ph}" x2="${xx.toFixed(1)}" y2="${y + padT + ph + 3}" stroke="#CBD5E1"/>`
          + `<text x="${xx.toFixed(1)}" y="${y + h - 7}" text-anchor="middle" font-family="${FONT_S}" font-size="7.5" fill="${C.muted}">${yr}</text>`
        );
      }
    });

    const paths = series.map(sp => {
      let dPath = '';
      let lastPt = null;
      sp.vals.forEach((v, idx) => {
        if (!NLG.finite(v)) return;
        const px = sx(idx), py = sy(v);
        dPath += (dPath ? ' L ' : 'M ') + `${px.toFixed(1)},${py.toFixed(1)}`;
        lastPt = { px, py, v };
      });
      if (!dPath) return '';
      return `<path d="${dPath}" fill="none" stroke="${sp.color}" stroke-width="${sp.width || 2.1}" ${sp.dash ? `stroke-dasharray="${sp.dash}"` : ''} stroke-linejoin="round"/>`
        + (lastPt ? `<circle cx="${lastPt.px.toFixed(1)}" cy="${lastPt.py.toFixed(1)}" r="3.0" fill="${sp.color}" stroke="#FFFFFF" stroke-width="0.9"/>` : '');
    }).join('');

    let legSvg = '';
    if (hasLeg) {
      let lx = x + 14;
      legSvg = series.map(sp => {
        const seg = `<line x1="${lx.toFixed(1)}" y1="${y + 32}" x2="${(lx + 14).toFixed(1)}" y2="${y + 32}" stroke="${sp.color}" stroke-width="2.1" ${sp.dash ? `stroke-dasharray="${sp.dash}"` : ''}/>`
          + `<text x="${(lx + 18).toFixed(1)}" y="${y + 34.8}" font-family="${FONT_S}" font-size="7.5" font-weight="700" fill="${C.ink}">${esc(sp.label)}</text>`;
        lx += 24 + estWidth(sp.label, 7.5, true) + 8;
        return seg;
      }).join('');
    }

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.0" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
      + (rightNote ? `<text x="${x + w - 14}" y="${y + 20}" text-anchor="end" font-family="${FONT_S}" font-size="7.6" font-weight="600" fill="${C.muted}">${esc(rightNote)}</text>` : '')
      + legSvg + grid + yearTicks.join('') + paths
      + `</g>`;
  }

  // Utilitaire partagé : barres horizontales classées propres
  function drawHorizontalBarsBox({ x, y, w, h, title, rightNote = '', rows = [], fmtVal, fmtDelta = null, deltaVal = null, deltaInvert = false, valColor, highlightFn = null, barHeightRatio = 0.62 }) {
    const NLG = globalThis.BarometreNLG;
    if (!rows.length) {
      return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
        + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.0" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
        + `<text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" font-family="${FONT_S}" font-size="9" fill="${C.muted}">Aucune donnée disponible</text></g>`;
    }
    const labelStr = fmtDelta ? (r => `${fmtVal(r)} ${fmtDelta(r)}`) : fmtVal;
    const maxValW = Math.max(60, ...rows.map(r => estWidth(labelStr(r), 7.5, true)));
    const padL = Math.min(242, Math.max(145, Math.round(w * 0.44)));
    const padR = Math.min(155, Math.ceil(maxValW + 18));
    const padT = 32, padB = 10;
    const pw = Math.max(60, w - padL - padR), ph = h - padT - padB;
    const maxV = Math.max(...rows.map(r => r.val).filter(NLG.finite), 1e-6);
    const rowH = Math.min(26, ph / rows.length);
    const body = rows.map((r, i) => {
      const ry = y + padT + i * rowH;
      const cy = ry + rowH * 0.5;
      const isHl = highlightFn ? highlightFn(r) : false;
      const bg = isHl ? '#EEF4FF' : (i % 2 === 0 ? C.soft : C.white);
      const col = valColor ? valColor(r) : C.blue;
      const bw = Math.max(2, (Math.max(0, r.val) / maxV) * pw);
      const maxLblChars = Math.max(18, Math.floor((padL - 22) / 4.3));
      const lbl = r.label.length > maxLblChars ? `${r.label.slice(0, maxLblChars - 1)}…` : r.label;
      let annSvg = '';
      if (fmtDelta) {
        const dv = deltaVal ? deltaVal(r) : r.yoy;
        const dCol = deltaTextColor(dv, deltaInvert);
        annSvg = `<text x="${(x + padL + bw + 5).toFixed(1)}" y="${(cy + 2.7).toFixed(1)}" font-family="${FONT_D}" font-size="7.3" font-weight="700"><tspan fill="${C.ink}">${esc(fmtVal(r))}</tspan> <tspan fill="${dCol}">${esc(fmtDelta(r))}</tspan></text>`;
      } else {
        annSvg = `<text x="${(x + padL + bw + 5).toFixed(1)}" y="${(cy + 2.7).toFixed(1)}" font-family="${FONT_D}" font-size="7.3" font-weight="700" fill="${col}">${esc(fmtVal(r))}</text>`;
      }
      return `<rect x="${x + 1}" y="${ry.toFixed(1)}" width="${w - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
        + `<text x="${x + 12}" y="${(cy + 2.7).toFixed(1)}" font-family="${FONT_S}" font-size="7.4" font-weight="${isHl ? 700 : 500}" fill="${isHl ? C.blue : C.ink}">${esc(lbl)}</text>`
        + `<rect x="${x + padL}" y="${(cy - rowH * barHeightRatio / 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${(rowH * barHeightRatio).toFixed(1)}" rx="2" fill="${col}" fill-opacity="${isHl ? 1 : 0.85}"/>`
        + annSvg;
    }).join('');

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.0" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
      + (rightNote ? `<text x="${x + w - 14}" y="${y + 20}" text-anchor="end" font-family="${FONT_S}" font-size="7.6" fill="${C.muted}">${esc(rightNote)}</text>` : '')
      + body
      + `</g>`;
  }

  // Rangée de cartes KPI style Baromètre Urssaf (cartouche carré, valeur dense, date en bas à gauche + pilule tendance)
  function drawMiniKpiRow({ x, y, w, h, cards }) {
    if (!cards.length) return '';
    const gap = 10;
    const cw = (w - gap * (cards.length - 1)) / cards.length;
    const tall = h >= 88;
    return cards.map((card, i) => {
      const cx = x + i * (cw + gap);
      const valSize = card.value.length > 10 ? 18.5 : (cards.length >= 4 ? 21 : 24.5);
      const valY = tall ? y + 48 : y + 46;
      const pillFs = cards.length >= 4 ? 7.3 : 7.8;
      let subSvg = '';
      if (tall && card.subDelta) {
        const dCol = deltaTextColor(card.subDelta.val, Boolean(card.subDelta.invert));
        subSvg = `<text x="${(cx + 11).toFixed(1)}" y="${y + 60.5}" font-family="${FONT_S}" font-size="7.2"><tspan fill="${C.subtle}">${esc(card.subDelta.prefix)}</tspan><tspan font-weight="700" fill="${dCol}">${esc(card.subDelta.txt)}</tspan></text>`;
      } else if (tall && card.sub) {
        subSvg = `<text x="${(cx + 11).toFixed(1)}" y="${y + 60.5}" font-family="${FONT_S}" font-size="7.2" fill="${C.subtle}">${esc(card.sub)}</text>`;
      }
      return `<g>`
        + `<rect x="${cx.toFixed(1)}" y="${y}" width="${cw.toFixed(1)}" height="${h}" rx="12" fill="${C.white}" stroke="${C.lineStrong}" stroke-width="1.0"/>`
        + highlightTag(card.tag, cx + 11, y + 10, card.color, card.tagInk || '#FFFFFF', cards.length >= 4 ? 7.6 : 8.2)
        + `<text x="${(cx + 11).toFixed(1)}" y="${valY}" font-family="${FONT_D}" font-size="${valSize}" font-weight="800" letter-spacing="-0.6" fill="${C.navyInk}">${esc(card.value)}</text>`
        + subSvg
        + (card.date ? `<text x="${(cx + 11).toFixed(1)}" y="${(y + h - 10.5).toFixed(1)}" font-family="${FONT_S}" font-size="8.0" font-weight="600" fill="#526278">${esc(card.date)}</text>` : '')
        + (card.pillTxt ? pillBadge(card.pillTxt, cx + cw - 11, y + h - 22, card.pillVal, 'right', pillFs, card.invert, card.neutral) : '')
        + `</g>`;
    }).join('');
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ALLOWED_SVG_TAGS = new Set([
    'svg', 'defs', 'style', 'g', 'rect', 'path', 'line', 'circle',
    'polygon', 'polyline', 'ellipse', 'text', 'tspan',
    'clipPath', 'linearGradient', 'stop',
  ]);

  function decodeXmlEntities(str) {
    if (!str || !str.includes('&')) return str;
    return str.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (_, ent) => {
      if (ent === 'amp') return '&';
      if (ent === 'lt') return '<';
      if (ent === 'gt') return '>';
      if (ent === 'quot') return '"';
      if (ent === 'apos') return "'";
      const cp = ent.startsWith('#x') ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
  }

  /** Construit un arbre DOM SVG natif via createElementNS à partir d'une chaîne SVG restreinte. */
  function parseSvgToElement(svgStr) {
    const src = String(svgStr || '');
    const stack = [];
    let root = null;
    let pos = 0;
    const len = src.length;

    while (pos < len) {
      const lt = src.indexOf('<', pos);
      if (lt === -1) {
        const tail = decodeXmlEntities(src.slice(pos));
        if (tail && stack.length && stack[stack.length - 1].el) {
          stack[stack.length - 1].el.append(document.createTextNode(tail));
        }
        break;
      }
      if (lt > pos) {
        const txt = decodeXmlEntities(src.slice(pos, lt));
        if (txt && stack.length && stack[stack.length - 1].el) {
          stack[stack.length - 1].el.append(document.createTextNode(txt));
        }
      }
      const gt = src.indexOf('>', lt + 1);
      if (gt === -1) break;
      pos = gt + 1;

      const rawTag = src.slice(lt + 1, gt).trim();
      if (!rawTag || rawTag.startsWith('?') || rawTag.startsWith('!')) continue;

      if (rawTag.startsWith('/')) {
        const closeName = rawTag.slice(1).trim();
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].tag === closeName) {
            stack.length = i;
            break;
          }
        }
        continue;
      }

      const selfClosing = rawTag.endsWith('/');
      const body = selfClosing ? rawTag.slice(0, -1).trim() : rawTag;
      const spaceIdx = body.search(/\s/);
      const tagName = spaceIdx === -1 ? body : body.slice(0, spaceIdx);
      const attrPart = spaceIdx === -1 ? '' : body.slice(spaceIdx + 1);

      if (!ALLOWED_SVG_TAGS.has(tagName)) {
        if (!selfClosing) stack.push({ tag: tagName, el: null });
        continue;
      }

      const el = document.createElementNS(SVG_NS, tagName);
      if (attrPart) {
        const attrRe = /([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
        let m;
        while ((m = attrRe.exec(attrPart)) !== null) {
          const attrName = m[1];
          if (/^on/i.test(attrName) || attrName === 'xmlns') continue;
          const attrVal = decodeXmlEntities(m[2] !== undefined ? m[2] : (m[3] || ''));
          if (/^(?:javascript|vbscript):/i.test(attrVal.trim())) continue;
          el.setAttribute(attrName, attrVal);
        }
      }

      const parent = stack.length ? stack[stack.length - 1].el : null;
      if (parent) parent.append(el);
      else if (!root && tagName === 'svg') root = el;

      if (!selfClosing) stack.push({ tag: tagName, el });
    }

    return root;
  }

  globalThis.BarometreSvgCore = {
    W, H, M, CW, FONT_D, FONT_S, C, SECTION_THEMES,
    esc, stripVarTags, estWidth, measureHighlightSpan, niceDomain, wrapLines, renderRichText, drawLines,
    divergingColor, toneColors, deltaTextColor, deltaCell, pillBadge, highlightTag,
    wrapSvg, parseSvgToElement, logoGroup, interiorMasthead, pageFooter,
    renderFranceMapBox, drawSeriesChart, drawHorizontalBarsBox, drawMiniKpiRow,
  };
})();
