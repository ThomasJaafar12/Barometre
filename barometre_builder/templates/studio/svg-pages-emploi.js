/* Planches SVG de la catégorie 03 — Conjoncture de l'emploi (Salariat CVS & Auto-entrepreneurs) */
(() => {
  'use strict';

  function deps() {
    const core = globalThis.BarometreSvgCore;
    const NLG = globalThis.BarometreNLG;
    return { core, NLG };
  }

  // -------------------------------------------------------------------------
  // TRAJECTOIRE HISTORIQUE & 8 DERNIERS TRIMESTRES
  // -------------------------------------------------------------------------
  function renderLongHistoryChart(scope, x, y, w, h) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, niceDomain } = core;
    const dates = scope.dates;
    const hist = scope.history;

    const wantEff = scope.indicators.includes('eff');
    const wantPay = scope.indicators.includes('pay');

    const seriesSpecs = [];
    if (wantEff) seriesSpecs.push({ key: 'effCvs', label: 'Effectifs salariés', color: C.blue });
    if (wantPay) seriesSpecs.push({ key: 'msCvs', label: 'Masse salariale', color: C.magenta });

    let startIdx = 0;
    if (wantPay) {
      const firstValid = hist.findIndex((_, idx) =>
        hist.slice(idx).every(pt => seriesSpecs.every(sp => NLG.finite(pt[sp.key])))
      );
      startIdx = firstValid >= 0 ? firstValid : 0;
    }

    const subDates = dates.slice(startIdx);
    const subHist = hist.slice(startIdx);
    const useIndex = seriesSpecs.length >= 2;
    const base2019 = subDates.indexOf('2019-12-31');
    const baseIdx = base2019 >= 0 ? base2019 : 0;

    const plotSeries = seriesSpecs.map(sp => {
      const baseVal = subHist[baseIdx]?.[sp.key];
      const vals = subHist.map(pt => {
        const v = pt[sp.key];
        if (!NLG.finite(v)) return null;
        if (useIndex) return NLG.finite(baseVal) && baseVal !== 0 ? (v / baseVal) * 100 : null;
        return v;
      });
      return { ...sp, vals };
    });

    const allVals = plotSeries.flatMap(s => s.vals).filter(NLG.finite);
    const padL = 56, padR = useIndex ? 136 : 112, padT = 36, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    if (!allVals.length) {
      return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
        + `<text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" font-family="${FONT_S}" font-size="11" fill="${C.muted}">Historique indisponible pour cette sélection.</text></g>`;
    }

    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const span = Math.max(maxV - minV, 1e-6);
    const loPad = (!useIndex && minV >= 0) ? Math.max(0, minV - span * 0.04) : minV - span * 0.04;
    const dom = niceDomain(loPad, maxV + span * 0.06, 4, !useIndex);
    const yLo = dom.lo, yHi = dom.hi;

    const sx = i => x + padL + (i / Math.max(1, subDates.length - 1)) * pw;
    const sy = v => y + padT + (1 - (v - yLo) / Math.max(yHi - yLo, 1e-6)) * ph;

    const grid = dom.ticks.map(v => {
      const yy = sy(v);
      let lbl = '';
      if (useIndex) lbl = NLG.fmtDec(v, Number.isInteger(dom.step) ? 0 : 1);
      else if (plotSeries[0].key === 'effCvs') lbl = NLG.fmtEffCompact(v);
      else lbl = NLG.fmtMsCompact(v);
      return `<line x1="${x + padL}" y1="${yy.toFixed(1)}" x2="${x + padL + pw}" y2="${yy.toFixed(1)}" stroke="${C.line}" stroke-width="0.9"/>`
        + `<text x="${x + padL - 8}" y="${(yy + 3.2).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.2" fill="${C.muted}">${esc(lbl)}</text>`;
    });

    let baseLine = '';
    if (useIndex && yLo < 100 && yHi > 100) {
      const y100 = sy(100);
      baseLine = `<line x1="${x + padL}" y1="${y100.toFixed(1)}" x2="${x + padL + pw}" y2="${y100.toFixed(1)}" stroke="#94A3B8" stroke-dasharray="4,3" stroke-width="1.1"/>`;
    }

    const xticks = [];
    const stepYr = subDates.length > 70 ? 4 : 2;
    subDates.forEach((d, idx) => {
      if (d.endsWith('-03-31')) {
        const yr = Number(d.slice(0, 4));
        if (yr % stepYr === 0 || idx === 0) {
          const xx = sx(idx);
          xticks.push(
            `<line x1="${xx.toFixed(1)}" y1="${y + padT + ph}" x2="${xx.toFixed(1)}" y2="${y + padT + ph + 4}" stroke="#CBD5E1"/>`
            + `<text x="${xx.toFixed(1)}" y="${y + h - 8}" text-anchor="middle" font-family="${FONT_S}" font-size="8.2" fill="${C.muted}">${yr}</text>`
          );
        }
      }
    });

    const paths = [];
    const ends = [];
    for (const sp of plotSeries) {
      let dPath = '';
      let lastPt = null;
      sp.vals.forEach((v, idx) => {
        if (!NLG.finite(v)) return;
        const px = sx(idx), py = sy(v);
        dPath += (dPath ? ' L ' : 'M ') + `${px.toFixed(1)},${py.toFixed(1)}`;
        lastPt = { x: px, y: py, v };
      });
      if (dPath) {
        paths.push(`<path d="${dPath}" fill="none" stroke="${sp.color}" stroke-width="2.2" stroke-linejoin="round"/>`);
        if (lastPt) {
          paths.push(`<circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="3.4" fill="${sp.color}" stroke="#FFFFFF" stroke-width="1"/>`);
          ends.push({ rawY: lastPt.y, y: lastPt.y, sp, val: lastPt.v });
        }
      }
    }

    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) {
      if (ends[i].y - ends[i - 1].y < 22) ends[i].y = ends[i - 1].y + 22;
    }

    const endLabels = ends.map(e => {
      if (useIndex) {
        const dVal = e.val - 100;
        const dCol = core.deltaTextColor(dVal, false);
        return `<g>`
          + `<text x="${x + padL + pw + 8}" y="${(e.y - 1).toFixed(1)}" font-family="${FONT_D}" font-size="8.4" font-weight="800" fill="${e.sp.color}">${esc(e.sp.label)}</text>`
          + `<text x="${x + padL + pw + 8}" y="${(e.y + 9.5).toFixed(1)}" font-family="${FONT_S}" font-size="8.2" font-weight="700"><tspan fill="${C.ink}">${esc(NLG.fmtDec(e.val, 1))}</tspan> <tspan fill="${dCol}">(${esc(NLG.fmtPct(dVal, 1))})</tspan></text>`
          + `</g>`;
      }
      const valStr = e.sp.key === 'effCvs' ? NLG.fmtEffCompact(e.val) : NLG.fmtMsCompact(e.val);
      return `<g>`
        + `<text x="${x + padL + pw + 8}" y="${(e.y - 1).toFixed(1)}" font-family="${FONT_D}" font-size="8.4" font-weight="800" fill="${e.sp.color}">${esc(e.sp.label)}</text>`
        + `<text x="${x + padL + pw + 8}" y="${(e.y + 9.5).toFixed(1)}" font-family="${FONT_S}" font-size="8.2" font-weight="700" fill="${C.ink}">${esc(valStr)}</text>`
        + `</g>`;
    }).join('');

    const title = useIndex
      ? `Trajectoire comparée depuis ${NLG.quarterLabel(subDates[0])} (Base 100 = ${NLG.quarterLabel(subDates[baseIdx])})`
      : `Évolution longue depuis ${NLG.quarterLabel(subDates[0])}`;

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 16}" y="${y + 21}" font-family="${FONT_D}" font-size="10.8" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
      + grid.join('') + baseLine + xticks.join('') + paths.join('') + endLabels
      + `</g>`;
  }

  function renderQoqBarsBox(scope, x, y, w, h) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, niceDomain } = core;
    const p = scope.primaryEmploiMetric || 'eff';
    const key = p === 'eff' ? 'effCvs' : 'msCvs';
    const hist = scope.history;
    const dates = scope.dates;
    const startIdx = Math.max(1, dates.length - 40);
    const items = [];
    for (let i = startIdx; i < dates.length; i++) {
      const cur = hist[i]?.[key];
      const prev = hist[i - 1]?.[key];
      const diff = NLG.finite(cur) && NLG.finite(prev) ? cur - prev : null;
      items.push({ date: dates[i], diff });
    }
    const valid = items.map(it => it.diff).filter(NLG.finite);
    const padL = 50, padR = 22, padT = 48, padB = 26;
    const pw = w - padL - padR, ph = h - padT - padB;
    if (!valid.length) return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/></g>`;

    const sorted = [...valid].sort((a, b) => a - b);
    const p10 = sorted[Math.floor(sorted.length * 0.08)];
    const p90 = sorted[Math.floor(sorted.length * 0.92)];
    const rawBound = Math.max(Math.abs(p10), Math.abs(p90), 1e-6) * 1.3;
    const symHalf = niceDomain(0, rawBound, 2, true);
    const bound = symHalf.hi;
    const yLo = -bound, yHi = bound;

    const sy = v => y + padT + (1 - (Math.max(yLo, Math.min(yHi, v)) - yLo) / (yHi - yLo)) * ph;
    const y0 = sy(0);
    const step = pw / items.length;
    const bw = step * 0.72;

    const fmtTick = v => {
      if (key === 'effCvs') return Math.abs(v) >= 1000 ? `${NLG.fmtDec(v / 1000, 0, true)}k` : NLG.fmtInt(v, true);
      return Math.abs(v) >= 1e9 ? `${NLG.fmtDec(v / 1e9, 1, true)} Md` : Math.abs(v) >= 1e6 ? `${NLG.fmtDec(v / 1e6, 0, true)} M` : `${NLG.fmtDec(v / 1e3, 0, true)} k`;
    };
    const fmtBarLbl = v => {
      if (key === 'effCvs') {
        if (Math.abs(v) >= 10000) return `${NLG.fmtDec(v / 1000, 0, true)}k`;
        if (Math.abs(v) >= 1000) return `${NLG.fmtDec(v / 1000, 1, true)}k`;
        return NLG.fmtInt(v, true);
      }
      return Math.abs(v) >= 1e9 ? `${NLG.fmtDec(v / 1e9, 1, true)} Md` : Math.abs(v) >= 1e6 ? `${NLG.fmtDec(v / 1e6, 0, true)} M` : `${NLG.fmtDec(v / 1e3, 0, true)} k`;
    };
    let lastValidIdx = -1;
    for (let i = items.length - 1; i >= 0; i--) {
      if (NLG.finite(items[i].diff)) { lastValidIdx = i; break; }
    }

    const grid = [-bound / 2, 0, bound / 2].map(tk => {
      const yy = sy(tk);
      return `<line x1="${x + padL}" y1="${yy.toFixed(1)}" x2="${x + padL + pw}" y2="${yy.toFixed(1)}" stroke="${tk === 0 ? '#64748B' : C.line}" stroke-width="${tk === 0 ? 1 : 0.8}"/>`
        + `<text x="${x + padL - 5}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.6" fill="${C.muted}">${esc(tk === 0 ? '0' : fmtTick(tk))}</text>`;
    }).join('');

    let posClipCount = 0;
    let negClipCount = 0;
    const bars = items.map((it, idx) => {
      if (!NLG.finite(it.diff)) return '';
      const cx = x + padL + (idx + 0.5) * step;
      const bx = cx - bw / 2;
      const yy = sy(it.diff);
      const topY = Math.min(yy, y0);
      const bh = Math.max(1.2, Math.abs(yy - y0));
      const col = it.diff >= 0 ? C.emerald : C.rose;
      const isClipped = it.diff > yHi || it.diff < yLo;
      let barTxt = '';
      if (isClipped) {
        const lbl = fmtBarLbl(it.diff);
        let ly;
        if (it.diff > 0) { ly = y + padT - 4 - (posClipCount % 2) * 9; posClipCount++; }
        else { ly = y + padT + ph + 9 + (negClipCount % 2) * 8; negClipCount++; }
        barTxt = `<text x="${cx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="6.8" font-weight="700" fill="${col}">${esc(lbl)}</text>`;
      } else if (idx === lastValidIdx) {
        const lbl = fmtBarLbl(it.diff);
        const ly = it.diff >= 0 ? Math.max(y + padT - 4, topY - 4) : Math.min(y + padT + ph + 9, topY + bh + 9);
        barTxt = `<text x="${cx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="6.8" font-weight="700" fill="${col}">${esc(lbl)}</text>`;
      }
      const yrTick = it.date.endsWith('-03-31') && Number(it.date.slice(0, 4)) % 2 === 0
        ? `<text x="${cx.toFixed(1)}" y="${y + h - 7}" text-anchor="middle" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${it.date.slice(0, 4)}</text>`
        : '';
      return `<rect x="${bx.toFixed(1)}" y="${topY.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="1"/>${barTxt}${yrTick}`;
    }).join('');

    const title = key === 'effCvs' ? 'Variations trimestrielles nettes (emplois CVS)'
      : 'Variations trimestrielles nettes (masse salariale)';

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
      + grid + bars
      + `</g>`;
  }

  function renderSeasonalOrAnnualBox(scope, x, y, w, h) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, niceDomain } = core;
    const p = scope.primaryEmploiMetric || 'eff';
    const isSeasonal = scope.showSeasonal;
    if (isSeasonal) {
      const keyCvs = p === 'eff' ? 'effCvs' : 'msCvs';
      const keyBrut = p === 'eff' ? 'effBrut' : 'msBrut';
      const sub = scope.history.slice(-16);
      const subD = scope.dates.slice(-16);
      const vals = sub.flatMap(pt => [pt[keyCvs], pt[keyBrut]]).filter(NLG.finite);
      const padL = 52, padR = 14, padT = 50, padB = 26;
      const pw = w - padL - padR, ph = h - padT - padB;
      if (!vals.length) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`;
      const rawMin = Math.min(...vals), rawMax = Math.max(...vals);
      const padS = Math.max((rawMax - rawMin) * 0.05, 1e-6);
      const rawLo = rawMin >= 0 ? Math.max(0, rawMin - padS) : rawMin - padS;
      const domS = niceDomain(rawLo, rawMax + padS, 3, true);
      const lo = domS.lo, hi = domS.hi;
      const sx = i => x + padL + (i / Math.max(1, sub.length - 1)) * pw;
      const sy = v => y + padT + (1 - (v - lo) / Math.max(hi - lo, 1e-6)) * ph;
      const fmtT = v => p === 'eff' ? NLG.fmtEffCompact(v) : NLG.fmtMsCompact(v);
      const grid = domS.ticks.map(v => {
        const yy = sy(v);
        return `<line x1="${x + padL}" y1="${yy.toFixed(1)}" x2="${x + padL + pw}" y2="${yy.toFixed(1)}" stroke="${C.line}"/>`
          + `<text x="${x + padL - 5}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.6" fill="${C.muted}">${esc(fmtT(v))}</text>`;
      }).join('');
      const pathFor = k => {
        let d = '';
        sub.forEach((pt, idx) => {
          if (!NLG.finite(pt[k])) return;
          d += (d ? ' L ' : 'M ') + `${sx(idx).toFixed(1)},${sy(pt[k]).toFixed(1)}`;
        });
        return d;
      };
      const xticks = subD.map((d, i) => d.endsWith('-03-31')
        ? `<text x="${sx(i).toFixed(1)}" y="${y + h - 7}" text-anchor="middle" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${d.slice(0, 4)}</text>`
        : ''
      ).join('');
      return `<g>`
        + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
        + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">Saisonnalité : Brut vs CVS (2022–2025)</text>`
        + `<line x1="${x + 14}" y1="${y + 30}" x2="${x + 28}" y2="${y + 30}" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="3,2"/>`
        + `<text x="${x + 32}" y="${y + 33}" font-family="${FONT_S}" font-size="7.5" fill="${C.muted}">Brut</text>`
        + `<line x1="${x + 68}" y1="${y + 30}" x2="${x + 82}" y2="${y + 30}" stroke="${C.blue}" stroke-width="2.2"/>`
        + `<text x="${x + 86}" y="${y + 33}" font-family="${FONT_S}" font-size="7.5" font-weight="700" fill="${C.blue}">CVS</text>`
        + grid + xticks
        + `<path d="${pathFor(keyBrut)}" fill="none" stroke="#94A3B8" stroke-width="1.8" stroke-dasharray="4,2"/>`
        + `<path d="${pathFor(keyCvs)}" fill="none" stroke="${C.blue}" stroke-width="2.3"/>`
        + `</g>`;
    }

    const key = p === 'eff' ? 'effCvs' : 'msCvs';
    const barsData = [];
    for (let yr = scope.latestYear - 4; yr <= scope.latestYear; yr++) {
      const idx = scope.dates.findIndex(d => d.startsWith(`${yr}-12-`));
      const fallbackIdx = idx >= 0 ? idx : scope.dates.length - 1;
      barsData.push({ yr, v: scope.history[fallbackIdx]?.[key] });
    }
    const valid = barsData.map(b => b.v).filter(NLG.finite);
    const padL = 48, padR = 14, padT = 36, padB = 26;
    const pw = w - padL - padR, ph = h - padT - padB;
    const lo = valid.length ? Math.max(0, Math.min(...valid) * 0.92) : 0;
    const hi = valid.length ? Math.max(...valid) * 1.03 : 100;
    const sy = v => y + padT + (1 - (v - lo) / Math.max(hi - lo, 1e-6)) * ph;
    const slot = pw / barsData.length;
    const bw = slot * 0.56;
    const fmtT = v => key === 'effCvs' ? NLG.fmtEffCompact(v) : NLG.fmtMsCompact(v);
    const barsSvg = barsData.map((b, i) => {
      if (!NLG.finite(b.v)) return '';
      const cx = x + padL + (i + 0.5) * slot;
      const topY = sy(b.v);
      const bh = y + padT + ph - topY;
      return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${topY.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(4, bh).toFixed(1)}" rx="4" fill="${i === barsData.length - 1 ? C.blue : '#8BA9D0'}"/>`
        + `<text x="${cx.toFixed(1)}" y="${(topY - 4).toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="7.4" font-weight="700" fill="${C.ink}">${esc(fmtT(b.v))}</text>`
        + `<text x="${cx.toFixed(1)}" y="${y + h - 8}" text-anchor="middle" font-family="${FONT_S}" font-size="8" fill="${C.muted}">${b.yr}</text>`;
    }).join('');
    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">Niveaux en fin d’année (T4, 5 ans)</text>`
      + `<line x1="${x + padL}" y1="${y + padT + ph}" x2="${x + padL + pw}" y2="${y + padT + ph}" stroke="${C.lineStrong}"/>`
      + barsSvg
      + `</g>`;
  }

  function render8QuartersTable(scope, x, y, w, h) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, deltaCell } = core;
    const wantEff = scope.indicators.includes('eff');
    const wantPay = scope.indicators.includes('pay');

    const cols = [{ label: 'Trimestre', x: x + 14, align: 'start', key: 'period' }];
    let curX = x + w - 14;
    const pushRight = (label, key, width) => { cols.push({ label, x: curX, align: 'end', key }); curX -= width; };
    if (wantPay) { pushRight('GA MS', 'msGa', 86); pushRight('VT MS', 'msVt', 84); pushRight('Masse sal.', 'ms', 102); }
    if (wantEff) { pushRight('GA 1 an', 'effGa', 86); pushRight('VT', 'effVt', 84); pushRight('Effectifs CVS', 'eff', 104); }

    const headY = y + 32;
    const rowH = 34;
    const headerCells = cols.map(c =>
      `<text x="${c.x}" y="${headY + 15}" text-anchor="${c.align}" font-family="${FONT_D}" font-size="8.2" font-weight="700" fill="#FFFFFF">${esc(c.label)}</text>`
    ).join('');

    const rowsSvg = scope.recent8.map((r, idx) => {
      const ry = headY + 24 + idx * rowH;
      const isLast = idx === scope.recent8.length - 1;
      const bg = isLast ? C.blueTint : (idx % 2 === 1 ? C.soft : C.white);
      const cells = cols.map(c => {
        if (c.key === 'period') return `<text x="${c.x}" y="${ry + 20.5}" font-family="${FONT_D}" font-size="8.8" font-weight="700" fill="${C.ink}">${esc(r.period)}</text>`;
        if (c.key === 'eff') return `<text x="${c.x}" y="${ry + 20.5}" text-anchor="end" font-family="${FONT_S}" font-size="8.7" font-weight="${isLast ? 700 : 400}" fill="${C.ink}">${esc(NLG.fmtInt(r.effCvs))}</text>`;
        if (c.key === 'effVt') return deltaCell(NLG.fmtPct(r.effVt, 2), c.x, ry + 20.5, r.effVt, 8.5, false, isLast ? 700 : 600);
        if (c.key === 'effGa') return deltaCell(NLG.fmtPct(r.effGa, 2), c.x, ry + 20.5, r.effGa, 8.5, false, isLast ? 700 : 600);
        if (c.key === 'ms') return `<text x="${c.x}" y="${ry + 20.5}" text-anchor="end" font-family="${FONT_S}" font-size="8.7" font-weight="${isLast ? 700 : 400}" fill="${C.ink}">${esc(NLG.fmtMsCompact(r.msCvs))}</text>`;
        if (c.key === 'msVt') return deltaCell(NLG.fmtPct(r.msVt, 2), c.x, ry + 20.5, r.msVt, 8.5, false, isLast ? 700 : 600);
        if (c.key === 'msGa') return deltaCell(NLG.fmtPct(r.msGa, 2), c.x, ry + 20.5, r.msGa, 8.5, false, isLast ? 700 : 600);
        return '';
      }).join('');
      return `<rect x="${x + 1}" y="${ry}" width="${w - 2}" height="${rowH}" fill="${bg}"/>`
        + `<line x1="${x + 10}" y1="${ry + rowH}" x2="${x + w - 10}" y2="${ry + rowH}" stroke="${C.line}" stroke-width="0.6"/>`
        + cells;
    }).join('');

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.4" font-weight="800" fill="${C.ink}">Suivi conjoncturel des 8 derniers trimestres (CVS)</text>`
      + `<rect x="${x + 1}" y="${headY}" width="${w - 2}" height="24" rx="4" fill="${C.ink}"/>`
      + headerCells + rowsSvg
      + `</g>`;
  }

  function renderEmploiTrendsPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, CW, C, wrapSvg, interiorMasthead, pageFooter } = core;
    const wantEff = scope.indicators.includes('eff');
    const wantPay = scope.indicators.includes('pay');
    const titlePrefix = wantEff && wantPay ? 'Emploi et masse salariale :' : wantEff ? 'Emploi salarié :' : 'Masse salariale :';
    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), titlePrefix, 'trajectoire',
      NLG.historicalTakeaway(scope), C.orange, C.orangeTint, null, C.orangeHighlight
    );
    const c1 = renderLongHistoryChart(scope, M, 112, CW, 290);
    const c2 = renderQoqBarsBox(scope, M, 416, 386, 236);
    const c3 = renderSeasonalOrAnnualBox(scope, M + 398, 416, CW - 398, 236);
    const tbl = render8QuartersTable(scope, M, 666, CW, 342);
    return wrapSvg(mh + c1 + c2 + c3 + tbl + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // TERRITOIRES & COMPARAISONS (Scatter ou barres + tableau 17 régions)
  // -------------------------------------------------------------------------
  function renderRegionTopChart(scope, x, y, w, h) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, estWidth } = core;
    const rows = scope.regionRows.filter(r => !r.isTotal);
    const tot = scope.regionRows.find(r => r.isTotal);
    const selectedSet = new Set(scope.selectedRegions);
    const useScatter = scope.indicators.includes('eff') && scope.indicators.includes('pay');

    if (useScatter) {
      const valid = rows.filter(r => NLG.finite(r.eff.gaPct) && NLG.finite(r.pay.gaPct) && NLG.finite(r.eff.cur));
      const padL = 52, padR = 22, padT = 36, padB = 34;
      const pw = w - padL - padR, ph = h - padT - padB;
      if (!valid.length) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`;

      const xMin = Math.min(-1.1, ...valid.map(r => r.eff.gaPct)) - 0.25;
      const xMax = Math.max(2.3, ...valid.map(r => r.eff.gaPct)) + 0.25;
      const yMin = Math.min(0.5, ...valid.map(r => r.pay.gaPct)) - 0.35;
      const yMax = Math.max(4.35, ...valid.map(r => r.pay.gaPct)) + 0.55;

      const sx = v => x + padL + ((v - xMin) / (xMax - xMin)) * pw;
      const sy = v => y + padT + (1 - (v - yMin) / (yMax - yMin)) * ph;

      const totEffGa = tot?.eff?.gaPct;
      const totPayGa = tot?.pay?.gaPct;
      const x0 = sx(0);
      const yNat = sy(NLG.finite(totPayGa) ? totPayGa : 1.5);
      const maxEff = Math.max(...valid.map(r => r.eff.cur), 1);

      const pillBox = (txt, bx, by, align, col) => {
        const pwB = estWidth(txt, 7.6, true) + 8;
        const rx = align === 'end' ? bx - pwB : align === 'middle' ? bx - pwB / 2 : bx;
        return {
          rect: [rx, by - 9, rx + pwB, by + 3],
          svg: `<rect x="${rx.toFixed(1)}" y="${(by - 8.5).toFixed(1)}" width="${pwB.toFixed(1)}" height="11.5" rx="3" fill="#FFFFFF" fill-opacity="0.86"/>`
            + `<text x="${(align === 'end' ? bx - 4 : bx + 4).toFixed(1)}" y="${by.toFixed(1)}" text-anchor="${align}" font-family="${FONT_D}" font-size="7.6" font-weight="800" fill="${col}">${esc(txt)}</text>`,
        };
      };
      const q1Box = pillBox('PÔLE DYNAMIQUE', x + padL + pw - 4, y + padT + 13, 'end', C.emerald);
      const q2Box = pillBox('EFFET SALARIAL', x + padL + 4, y + padT + 13, 'start', C.blue);
      const q3Box = pillBox('ZONE DE TENSION', x + padL + 4, y + padT + ph - 5, 'start', C.rose);
      const natTxt = NLG.finite(totPayGa) ? `Moy. France MS : ${NLG.fmtPct(totPayGa, 2)}` : '';
      const natBox = natTxt ? pillBox(natTxt, x + padL + pw - 4, yNat - 4, 'end', C.blue) : null;

      const quads = `<rect x="${x0.toFixed(1)}" y="${y + padT}" width="${(x + padL + pw - x0).toFixed(1)}" height="${(yNat - (y + padT)).toFixed(1)}" fill="#ECFDF5" opacity="0.55"/>`
        + `<rect x="${x + padL}" y="${yNat.toFixed(1)}" width="${(x0 - (x + padL)).toFixed(1)}" height="${(y + padT + ph - yNat).toFixed(1)}" fill="#FFF1F2" opacity="0.55"/>`;
      const quadLabels = q1Box.svg + q2Box.svg + q3Box.svg + (natBox ? natBox.svg : '');

      const grid = [];
      for (const xv of [-1, -0.5, 0, 0.5, 1, 1.5, 2]) {
        if (xv >= xMin && xv <= xMax) {
          const xx = sx(xv);
          grid.push(`<line x1="${xx.toFixed(1)}" y1="${y + padT}" x2="${xx.toFixed(1)}" y2="${y + padT + ph}" stroke="${C.line}"/>`
            + `<text x="${xx.toFixed(1)}" y="${y + h - 16}" text-anchor="middle" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${esc(NLG.fmtDec(xv, 1, xv !== 0))} %</text>`);
        }
      }
      for (const yv of [1, 1.5, 2, 2.5, 3, 3.5, 4]) {
        if (yv >= yMin && yv <= yMax) {
          const yy = sy(yv);
          grid.push(`<line x1="${x + padL}" y1="${yy.toFixed(1)}" x2="${x + padL + pw}" y2="${yy.toFixed(1)}" stroke="${C.line}"/>`
            + `<text x="${x + padL - 6}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${esc(NLG.fmtDec(yv, 1))} %</text>`);
        }
      }

      const hasNatDiamond = NLG.finite(totEffGa) && NLG.finite(totPayGa);
      const nx = hasNatDiamond ? sx(totEffGa) : 0;
      const ny = hasNatDiamond ? sy(totPayGa) : 0;
      const natDiamond = hasNatDiamond
        ? `<polygon points="${nx.toFixed(1)},${(ny - 5.2).toFixed(1)} ${(nx + 5.2).toFixed(1)},${ny.toFixed(1)} ${nx.toFixed(1)},${(ny + 5.2).toFixed(1)} ${(nx - 5.2).toFixed(1)},${ny.toFixed(1)}" fill="${C.ink}" stroke="#FFFFFF" stroke-width="1.2"/>`
        : '';

      const refLines = `<line x1="${x0.toFixed(1)}" y1="${y + padT}" x2="${x0.toFixed(1)}" y2="${y + padT + ph}" stroke="#475569" stroke-dasharray="4,3" stroke-width="1.1"/>`
        + `<line x1="${x + padL}" y1="${yNat.toFixed(1)}" x2="${x + padL + pw}" y2="${yNat.toFixed(1)}" stroke="${C.blue}" stroke-dasharray="4,3" stroke-width="1.1"/>`
        + `<text x="${x + padL + pw / 2}" y="${y + h - 4}" text-anchor="middle" font-family="${FONT_S}" font-size="7.8" font-weight="600" fill="${C.muted}">Glissement annuel effectifs CVS (%)</text>`;

      const pts = valid.map(r => {
        const cx = sx(r.eff.gaPct), cy = sy(r.pay.gaPct);
        const rad = 4.2 + 12 * Math.sqrt(r.eff.cur / maxEff);
        const isSel = scope.isFR || selectedSet.has(r.code);
        const fill = !isSel ? '#CBD5E1' : (r.eff.gaPct >= 0 ? C.emerald : (r.pay.gaPct >= (tot?.pay?.gaPct ?? 0) ? C.blue : C.rose));
        return { r, cx, cy, rad, fill, isSel };
      });

      const placed = [
        q1Box.rect, q2Box.rect, q3Box.rect,
        ...(natBox ? [natBox.rect] : []),
        ...(hasNatDiamond ? [[nx - 6, ny - 6, nx + 6, ny + 6]] : []),
        ...pts.map(p => [p.cx - p.rad - 1, p.cy - p.rad - 1, p.cx + p.rad + 1, p.cy + p.rad + 1]),
      ];
      const labelsSvg = [];
      for (const p of pts) {
        const txt = p.r.sigle;
        const bw = txt.length * 5.3 + 8, bh = 12;
        let best = null, bestScore = 1e9;
        for (const dist of [p.rad + 7, p.rad + 15, p.rad + 25, p.rad + 36, p.rad + 48, p.rad + 60]) {
          for (let deg = 0; deg < 360; deg += 20) {
            const radA = deg * Math.PI / 180;
            const lx = p.cx + dist * Math.cos(radA), ly = p.cy + dist * Math.sin(radA);
            const bx1 = lx - bw / 2, by1 = ly - bh / 2, bx2 = lx + bw / 2, by2 = ly + bh / 2;
            if (bx1 < x + padL + 2 || bx2 > x + padL + pw - 2 || by1 < y + padT + 15 || by2 > y + padT + ph - 15) continue;
            let ov = 0;
            for (const [ox1, oy1, ox2, oy2] of placed) {
              ov += Math.max(0, Math.min(bx2, ox2) - Math.max(bx1, ox1)) * Math.max(0, Math.min(by2, oy2) - Math.max(by1, oy1));
            }
            const score = ov * 200 + dist * 0.1;
            if (score < bestScore) { bestScore = score; best = { lx, ly, bx1, by1, bx2, by2 }; if (ov === 0 && dist <= p.rad + 15) break; }
          }
          if (best && bestScore < 4) break;
        }
        if (!best) best = { lx: p.cx, ly: p.cy - p.rad - 8, bx1: p.cx - bw / 2, by1: p.cy - p.rad - 14, bx2: p.cx + bw / 2, by2: p.cy - p.rad - 2 };
        placed.push([best.bx1 - 1.5, best.by1 - 1.5, best.bx2 + 1.5, best.by2 + 1.5]);
        if (Math.hypot(best.lx - p.cx, best.ly - p.cy) > p.rad + 9) {
          labelsSvg.push(`<line x1="${p.cx.toFixed(1)}" y1="${p.cy.toFixed(1)}" x2="${best.lx.toFixed(1)}" y2="${best.ly.toFixed(1)}" stroke="#94A3B8" stroke-width="0.7"/>`);
        }
        labelsSvg.push(
          `<rect x="${best.bx1.toFixed(1)}" y="${best.by1.toFixed(1)}" width="${bw}" height="${bh}" rx="3" fill="${p.isSel && !scope.isFR ? C.blueTint : C.white}" fill-opacity="0.93" stroke="${p.isSel && !scope.isFR ? C.blue : C.lineStrong}" stroke-width="0.7"/>`
          + `<text x="${best.lx.toFixed(1)}" y="${(best.ly + 2.8).toFixed(1)}" text-anchor="middle" font-family="${FONT_D}" font-size="7.3" font-weight="800" fill="${C.ink}">${esc(txt)}</text>`
        );
      }

      const bubblesSvg = pts.map(p =>
        `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${p.rad.toFixed(1)}" fill="${p.fill}" fill-opacity="0.78" stroke="#FFFFFF" stroke-width="1.2"/>`
      ).join('');

      return `<g>`
        + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
        + `<text x="${x + 14}" y="${y + 21}" font-family="${FONT_D}" font-size="10.5" font-weight="800" fill="${C.ink}">Positionnement régional : Emploi vs Masse salariale (${esc(scope.sectorShortLabel)})</text>`
        + `<text x="${x + w - 14}" y="${y + 21}" text-anchor="end" font-family="${FONT_S}" font-size="7.6" fill="${C.muted}">◆ Moyenne France · Taille = effectifs</text>`
        + quads + grid.join('') + refLines + quadLabels + bubblesSvg + natDiamond + labelsSvg.join('')
        + `</g>`;
    }

    const p = scope.primaryEmploiMetric || 'eff';
    const sorted = [...rows].filter(r => NLG.finite(r[p].gaPct)).sort((a, b) => b[p].gaPct - a[p].gaPct);
    const padL = 152, padR = 54, padT = 32, padB = 12;
    const pw = w - padL - padR, ph = h - padT - padB;
    const rowH = ph / Math.max(1, sorted.length);
    const minV = Math.min(0, ...sorted.map(r => r[p].gaPct)) - 0.1;
    const maxV = Math.max(0.2, ...sorted.map(r => r[p].gaPct)) + 0.1;
    const x0 = x + padL + ((0 - minV) / (maxV - minV)) * pw;
    const bars = sorted.map((r, i) => {
      const v = r[p].gaPct;
      const cy = y + padT + (i + 0.5) * rowH;
      const xv = x + padL + ((v - minV) / (maxV - minV)) * pw;
      const bx = Math.min(x0, xv), bw = Math.max(2, Math.abs(xv - x0));
      const isSel = scope.isFR || selectedSet.has(r.code);
      const col = !isSel ? '#CBD5E1' : (v >= 0 ? C.emerald : C.rose);
      return `<text x="${x + padL - 8}" y="${(cy + 2.8).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" font-weight="${isSel ? 700 : 400}" fill="${C.ink}">${esc(r.name)}</text>`
        + `<rect x="${bx.toFixed(1)}" y="${(cy - rowH * 0.32).toFixed(1)}" width="${bw.toFixed(1)}" height="${(rowH * 0.64).toFixed(1)}" fill="${col}" rx="1.5"/>`
        + `<text x="${(v >= 0 ? xv + 4 : xv - 4).toFixed(1)}" y="${(cy + 2.8).toFixed(1)}" text-anchor="${v >= 0 ? 'start' : 'end'}" font-family="${FONT_S}" font-size="7.4" font-weight="700" fill="${col}">${esc(NLG.fmtPct(v, 2))}</text>`;
    }).join('');
    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.5" font-weight="800" fill="${C.ink}">Classement des 17 régions — glissement annuel (%)</text>`
      + `<line x1="${x0.toFixed(1)}" y1="${y + padT}" x2="${x0.toFixed(1)}" y2="${y + padT + ph}" stroke="#64748B" stroke-width="1"/>`
      + bars + `</g>`;
  }

  function renderRegionTable(scope, x, y, w, h) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, deltaCell } = core;
    const wantEff = scope.indicators.includes('eff');
    const wantPay = scope.indicators.includes('pay');
    const selectedSet = new Set(scope.selectedRegions);

    const cols = [{ label: 'Territoire', x: x + 12, align: 'start', key: 'name' }];
    let curX = x + w - 12;
    const addCol = (label, key, width) => { cols.push({ label, x: curX, align: 'end', key }); curX -= width; };
    if (wantPay) { addCol('GA MS', 'msGa', 68); addCol(`MS ${scope.period}`, 'ms', 80); }
    if (wantEff) {
      addCol('vs T4 19', 'eff19', 64);
      addCol('Solde 1 an', 'effDiff', 72);
      addCol('GA 1 an', 'effGa', 68);
      addCol('VT', 'effVt', 64);
      addCol('Part', 'part', 48);
      addCol('Effectifs CVS', 'eff', 82);
    }

    const headY = y + 32;
    const rowH = 29;
    const headerCells = cols.map(c =>
      `<text x="${c.x}" y="${headY + 15}" text-anchor="${c.align}" font-family="${FONT_D}" font-size="7.8" font-weight="700" fill="#FFFFFF">${esc(c.label)}</text>`
    ).join('');

    const rowsSvg = scope.regionRows.map((r, idx) => {
      const ry = headY + 23 + idx * rowH;
      const isSel = !r.isTotal && !scope.isFR && selectedSet.has(r.code);
      const bg = r.isTotal ? C.blueTint : isSel ? '#EEF4FF' : (idx % 2 === 1 ? C.soft : C.white);
      const fw = r.isTotal || isSel ? 700 : 400;
      const cells = cols.map(c => {
        if (c.key === 'name') {
          const mark = isSel ? '▸ ' : '';
          return `<text x="${c.x}" y="${ry + 18}" font-family="${FONT_D}" font-size="8.2" font-weight="${r.isTotal || isSel ? 800 : 600}" fill="${isSel ? C.blue : C.ink}">${esc(mark + r.name)} <tspan font-weight="500" fill="${C.muted}">(${esc(r.sigle)})</tspan></text>`;
        }
        if (c.key === 'eff') return `<text x="${c.x}" y="${ry + 18}" text-anchor="end" font-family="${FONT_S}" font-size="8.2" font-weight="${fw}" fill="${C.ink}">${esc(NLG.fmtInt(r.eff.cur))}</text>`;
        if (c.key === 'part') return `<text x="${c.x}" y="${ry + 18}" text-anchor="end" font-family="${FONT_S}" font-size="8.0" fill="${C.muted}">${esc(NLG.fmtDec(r.eff.part, 1))} %</text>`;
        if (c.key === 'effVt') return deltaCell(NLG.fmtPct(r.eff.vtPct, 2), c.x, ry + 18, r.eff.vtPct, 8.0, false, r.isTotal || isSel ? 700 : 600);
        if (c.key === 'effGa') return deltaCell(NLG.fmtPct(r.eff.gaPct, 2), c.x, ry + 18, r.eff.gaPct, 8.0, false, r.isTotal || isSel ? 700 : 600);
        if (c.key === 'effDiff') {
          const col = !NLG.finite(r.eff.gaDiff) ? C.muted : (r.eff.gaDiff >= 0 ? C.emerald : C.rose);
          return `<text x="${c.x}" y="${ry + 18}" text-anchor="end" font-family="${FONT_S}" font-size="8.1" font-weight="700" fill="${col}">${esc(NLG.fmtInt(r.eff.gaDiff, true))}</text>`;
        }
        if (c.key === 'eff19') {
          const col = core.deltaTextColor(r.eff.vs19Pct, false);
          return `<text x="${c.x}" y="${ry + 18}" text-anchor="end" font-family="${FONT_S}" font-size="8.0" font-weight="600" fill="${col}">${esc(NLG.fmtPct(r.eff.vs19Pct, 1))}</text>`;
        }
        if (c.key === 'ms') return `<text x="${c.x}" y="${ry + 18}" text-anchor="end" font-family="${FONT_S}" font-size="8.2" font-weight="${fw}" fill="${C.ink}">${esc(NLG.fmtMsCompact(r.pay.cur))}</text>`;
        if (c.key === 'msGa') return deltaCell(NLG.fmtPct(r.pay.gaPct, 2), c.x, ry + 18, r.pay.gaPct, 8.0, false, r.isTotal || isSel ? 700 : 600);
        return '';
      }).join('');
      return `<rect x="${x + 1}" y="${ry}" width="${w - 2}" height="${rowH}" fill="${bg}"/>`
        + `<line x1="${x + 10}" y1="${ry + rowH}" x2="${x + w - 10}" y2="${ry + rowH}" stroke="${r.isTotal ? C.blue : C.line}" stroke-width="${r.isTotal ? 1.2 : 0.6}"/>`
        + cells;
    }).join('');

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 12}" y="${y + 20}" font-family="${FONT_D}" font-size="10.4" font-weight="800" fill="${C.ink}">Comparaison des 17 régions (à périmètre sectoriel actif : ${esc(scope.sectorShortLabel)})</text>`
      + `<rect x="${x + 1}" y="${headY}" width="${w - 2}" height="23" rx="4" fill="${C.ink}"/>`
      + headerCells + rowsSvg
      + `</g>`;
  }

  function renderEmploiRegionsPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, CW, C, wrapSvg, interiorMasthead, pageFooter } = core;
    const wantEff = scope.indicators.includes('eff');
    const wantPay = scope.indicators.includes('pay');
    const titlePrefix = wantEff && wantPay ? 'Emploi et masse salariale' : wantEff ? 'Emploi salarié' : 'Masse salariale';
    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), titlePrefix, 'par région',
      NLG.territorialTakeaway(scope), C.orange, C.orangeTint, null, C.orangeHighlight
    );
    const top = renderRegionTopChart(scope, M, 110, CW, 344);
    const tbl = renderRegionTable(scope, M, 466, CW, 590);
    return wrapSvg(mh + top + tbl + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // SECTEURS & BRANCHES NA28i
  // -------------------------------------------------------------------------
  function renderGsWaterfallBox(scope, x, y, w, h, activeGsSet) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S } = core;
    const p = scope.primaryEmploiMetric || 'eff';
    const rows = scope.gsRows.filter(r => NLG.finite(r[p].gaDiff));
    const ordered = [...rows].sort((a, b) => b[p].gaDiff - a[p].gaDiff);
    const totDiff = ordered.reduce((acc, r) => acc + r[p].gaDiff, 0);

    const padL = 16, padR = 14, padT = 46, padB = 34;
    const pw = w - padL - padR, ph = h - padT - padB;
    const diffs = ordered.map(r => r[p].gaDiff);
    const lo = Math.min(0, ...diffs), hi = Math.max(0, ...diffs);
    const span = Math.max(hi - lo, 1e-6);
    const yLo = lo - span * 0.18, yHi = hi + span * 0.18;
    const sy = v => y + padT + (1 - (v - yLo) / (yHi - yLo)) * ph;

    const fmtS = v => p === 'eff'
      ? (Math.abs(v) >= 1000 ? `${NLG.fmtDec(v / 1000, 1, true)}k` : NLG.fmtInt(v, true))
      : NLG.fmtDeltaCompact('pay', v);

    const slot = pw / Math.max(1, ordered.length);
    const bw = slot * 0.62;
    const y0 = sy(0);
    const gsAbbr = { GS1: 'Industrie', GS2: 'Construct.', GS3: 'Commerce', GS4: 'Hôt.-rest.', GS5: 'Serv. mar.', GS6: 'Intérim', GS7: 'Non march.' };
    const isFilteredSec = !scope.isAllSectors && activeGsSet;

    const bars = ordered.map((r, i) => {
      const d = r[p].gaDiff;
      const cx = x + padL + (i + 0.5) * slot;
      const yVal = sy(d);
      const topY = Math.min(y0, yVal);
      const botY = Math.max(y0, yVal);
      const col = d >= 0 ? C.emerald : C.rose;
      const isAct = !isFilteredSec || activeGsSet.has(r.code);
      const ly = d >= 0 ? topY - 4 : botY + 9;
      const sub = r.short.split(' ')[0].replace(/,$/, '');
      const hlPill = isFilteredSec && activeGsSet.has(r.code)
        ? `<rect x="${(cx - bw / 2 - 2).toFixed(1)}" y="${y + h - 27}" width="${(bw + 4).toFixed(1)}" height="11.5" rx="3" fill="${C.blueTint}" stroke="${C.blue}" stroke-width="0.7"/>`
        : '';
      return `<g opacity="${isAct ? 1 : 0.4}">`
        + `<rect x="${(cx - bw / 2).toFixed(1)}" y="${topY.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, botY - topY).toFixed(1)}" fill="${col}" rx="2"/>`
        + `<text x="${cx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="7.1" font-weight="700" fill="${col}">${esc(fmtS(d))}</text>`
        + hlPill
        + `<text x="${cx.toFixed(1)}" y="${y + h - 18}" text-anchor="middle" font-family="${FONT_D}" font-size="7.3" font-weight="800" fill="${isFilteredSec && activeGsSet.has(r.code) ? C.blue : C.ink}">${esc(r.code)}</text>`
        + `<text x="${cx.toFixed(1)}" y="${y + h - 8}" text-anchor="middle" font-family="${FONT_S}" font-size="6.4" fill="${C.muted}">${esc(gsAbbr[r.code] || sub)}</text>`
        + `</g>`;
    }).join('');

    const wfTitle = scope.isAllSectors
      ? 'Contributions des grands secteurs sur 1 an'
      : `Contributions des 7 grands secteurs (${scope.regionShortLabel})`;
    const totCol = totDiff >= 0 ? C.emerald : C.rose;
    const totUnit = p === 'eff' ? ' postes' : '';

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.0" font-weight="800" fill="${C.ink}">${esc(wfTitle)}</text>`
      + `<text x="${x + 14}" y="${y + 32}" font-family="${FONT_S}" font-size="7.5" fill="${C.muted}">Solde net sur 1 an : <tspan font-weight="700" fill="${totCol}">${esc(fmtS(totDiff))}${totUnit}</tspan></text>`
      + `<line x1="${x + padL}" y1="${y0.toFixed(1)}" x2="${x + padL + pw}" y2="${y0.toFixed(1)}" stroke="#475569" stroke-width="1.1"/>`
      + bars + `</g>`;
  }

  function renderGsTrajBox(scope, x, y, w, h, activeGsSet) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S } = core;
    const palette = { GS4: '#0891B2', GS7: '#2563EB', GS5: '#1E3A8A', GS3: '#D97706', GS2: '#7C3AED', GS1: '#64748B', GS6: '#C026D3' };
    const gsSeries = scope.gsTraj;
    const allV = gsSeries.flatMap(g => g.vals).filter(NLG.finite);
    const padL = 34, padR = 144, padT = 34, padB = 24;
    const pw = w - padL - padR, ph = h - padT - padB;
    if (!allV.length) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`;

    const lo = Math.min(82, ...allV) - 3, hi = Math.max(114, ...allV) + 3;
    const sx = i => x + padL + (i / Math.max(1, scope.gsTrajDates.length - 1)) * pw;
    const sy = v => y + padT + (1 - (v - lo) / (hi - lo)) * ph;

    const grid = [80, 90, 100, 110].filter(v => v >= lo && v <= hi).map(v => {
      const yy = sy(v);
      return `<line x1="${x + padL}" y1="${yy.toFixed(1)}" x2="${x + padL + pw}" y2="${yy.toFixed(1)}" stroke="${v === 100 ? '#64748B' : C.line}" stroke-dasharray="${v === 100 ? '4,3' : ''}"/>`
        + `<text x="${x + padL - 5}" y="${(yy + 3).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.6" fill="${C.muted}">${v}</text>`;
    }).join('');

    const isFilteredSec = !scope.isAllSectors && activeGsSet;
    const ends = [];
    const linesSvg = gsSeries.map(gs => {
      const col = palette[gs.code] || C.blue;
      const isAct = !isFilteredSec || activeGsSet.has(gs.code);
      let d = '', last = null;
      gs.vals.forEach((v, i) => {
        if (!NLG.finite(v)) return;
        const px = sx(i), py = sy(v);
        d += (d ? ' L ' : 'M ') + `${px.toFixed(1)},${py.toFixed(1)}`;
        last = { x: px, y: py, v };
      });
      if (last) ends.push({ rawY: last.y, y: last.y, col, lbl: gs.code, short: gs.short.split(' ')[0], v: last.v, isAct });
      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${isAct ? (isFilteredSec ? 2.4 : 1.9) : 1.3}" stroke-opacity="${isAct ? 1 : 0.36}" stroke-linejoin="round"/>`;
    }).join('');

    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
    const maxY = y + padT + ph + 4;
    if (ends.length && ends[ends.length - 1].y > maxY) {
      ends[ends.length - 1].y = maxY;
      for (let i = ends.length - 2; i >= 0; i--) if (ends[i + 1].y - ends[i].y < 16) ends[i].y = ends[i + 1].y - 16;
    }
    const gsShortEnd = { GS1: 'Industrie', GS2: 'Construct.', GS3: 'Commerce', GS4: 'Hôt.-rest.', GS5: 'Serv. mar.', GS6: 'Intérim', GS7: 'Non march.' };
    const labels = ends.map(e => {
      const dVal = e.v - 100;
      const dCol = core.deltaTextColor(dVal, false);
      const nameTxt = `${e.lbl} ${gsShortEnd[e.lbl] || e.short}`;
      const deltaTxt = `(${NLG.fmtPct(dVal, 1).replace(' %', '%')})`;
      return `<g opacity="${e.isAct ? 1 : 0.45}">`
        + `<line x1="${x + padL + pw + 2}" y1="${e.rawY.toFixed(1)}" x2="${x + padL + pw + 8}" y2="${e.y.toFixed(1)}" stroke="${e.col}" stroke-width="0.7"/>`
        + `<text x="${x + padL + pw + 10}" y="${(e.y + 3).toFixed(1)}" font-family="${FONT_S}" font-size="7.3" font-weight="700"><tspan fill="${e.col}">${esc(nameTxt)}</tspan> <tspan fill="${dCol}">${esc(deltaTxt)}</tspan></text>`
        + `</g>`;
    }).join('');

    const xticks = scope.gsTrajDates.map((d, i) => d.endsWith('-03-31')
      ? `<text x="${sx(i).toFixed(1)}" y="${y + h - 7}" text-anchor="middle" font-family="${FONT_S}" font-size="7.6" fill="${C.muted}">${d.slice(0, 4)}</text>`
      : ''
    ).join('');

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">Trajectoires grands secteurs (Base 100 = T4 2019)</text>`
      + grid + xticks + linesSvg + labels
      + `</g>`;
  }

  function renderNa28DivergingBox(scope, x, y, w, maxH) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, estWidth } = core;
    const p = scope.primaryEmploiMetric || 'eff';
    const sorted = [...scope.na28Rows].filter(r => NLG.finite(r[p].gaDiff)).sort((a, b) => b[p].gaDiff - a[p].gaDiff);

    const padL = 218, padR = 104, padT = 34, padB = 12;
    const rowH = Math.min(28, Math.max(20, (maxH - padT - padB) / Math.max(1, sorted.length)));
    const boxH = Math.min(maxH, Math.round(padT + padB + sorted.length * rowH));
    const pw = w - padL - padR;
    const vals = sorted.map(r => r[p].gaDiff);
    const lo = Math.min(0, ...vals) * 1.08 - 100;
    const hi = Math.max(0, ...vals) * 1.08 + 100;
    const x0 = x + padL + ((0 - lo) / Math.max(hi - lo, 1e-6)) * pw;

    const bars = sorted.map((r, i) => {
      const v = r[p].gaDiff, pct = r[p].gaPct;
      const cy = y + padT + (i + 0.5) * rowH;
      const xv = x + padL + ((v - lo) / Math.max(hi - lo, 1e-6)) * pw;
      const bx = Math.min(x0, xv), bw = Math.max(1.5, Math.abs(xv - x0));
      const col = v >= 0 ? C.emerald : C.rose;
      const bg = i % 2 === 0 ? C.soft : C.white;
      const valStr = p === 'eff' ? `${NLG.fmtInt(v, true)} (${NLG.fmtPct(pct, 2)})`
        : `${NLG.fmtDeltaCompact('pay', v)} (${NLG.fmtPct(pct, 2)})`;
      const txtW = estWidth(valStr, 7.0, true);
      const fitsLeft = xv - txtW - 8 > x + padL;
      const lblX = v >= 0 ? xv + 5 : (fitsLeft ? xv - 5 : x0 + 5);
      const anchor = v >= 0 ? 'start' : (fitsLeft ? 'end' : 'start');

      return `<rect x="${x + 1}" y="${(y + padT + i * rowH).toFixed(1)}" width="${w - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
        + `<text x="${x + 10}" y="${(cy + 2.8).toFixed(1)}" font-family="${FONT_D}" font-size="7.2" font-weight="700" fill="${C.blue}">${esc(r.code)}</text>`
        + `<text x="${x + 54}" y="${(cy + 2.8).toFixed(1)}" font-family="${FONT_S}" font-size="7.3" fill="${C.ink}">${esc(r.cleanLabel)}</text>`
        + `<rect x="${bx.toFixed(1)}" y="${(cy - rowH * 0.31).toFixed(1)}" width="${bw.toFixed(1)}" height="${(rowH * 0.62).toFixed(1)}" fill="${col}" rx="1.5"/>`
        + `<text x="${lblX.toFixed(1)}" y="${(cy + 2.8).toFixed(1)}" text-anchor="${anchor}" font-family="${FONT_S}" font-size="7.0" font-weight="700" fill="${col}">${esc(valStr)}</text>`;
    }).join('');

    const svg = `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${boxH}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.4" font-weight="800" fill="${C.ink}">Branches NA28i du périmètre : contributions nettes sur 1 an (${sorted.length} branches)</text>`
      + bars
      + `<line x1="${x0.toFixed(1)}" y1="${y + padT}" x2="${x0.toFixed(1)}" y2="${(y + padT + sorted.length * rowH).toFixed(1)}" stroke="#475569" stroke-width="1"/>`
      + `</g>`;
    return { svg, usedH: boxH };
  }

  function renderEmploiSectorsPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, CW, C, wrapSvg, interiorMasthead, pageFooter } = core;
    const activeGsSet = new Set();
    if (scope.isAllSectors) scope.gsMeta.forEach(g => activeGsSet.add(g.code));
    else {
      const parentMap = new Map(meta.sectors.map(s => [s[0], s[3]]));
      for (const sc of scope.selectedSectors) {
        if (sc.startsWith('GS')) activeGsSet.add(sc);
        else { const par = parentMap.get(sc); if (par) activeGsSet.add(par); }
      }
    }
    const p = scope.primaryEmploiMetric || 'eff';
    const secTitlePrefix = p === 'pay' ? 'Masse salariale :' : 'Emploi salarié :';
    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), secTitlePrefix, 'dynamique sectorielle',
      NLG.sectoralTakeaway(scope), C.orange, C.orangeTint, null, C.orangeHighlight
    );
    const wf = renderGsWaterfallBox(scope, M, 110, 344, 240, activeGsSet);
    const tr = renderGsTrajBox(scope, M + 356, 110, CW - 356, 240, activeGsSet);
    const naRes = renderNa28DivergingBox(scope, M, 364, CW, 686);
    return wrapSvg(mh + wf + tr + naRes.svg + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // MATRICE CROISÉE 17x7 & DYNAMIQUE DÉPARTEMENTALE
  // -------------------------------------------------------------------------
  function renderHeatmapBox(meta, scope, x, y, w, h, activeGsSet) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, divergingColor } = core;
    const gsCols = scope.gsMeta;
    const matrix = scope.matrix;
    const colW = (w - 144) / (gsCols.length + 1);
    const headY = y + 32;
    const rowH = Math.min(26, (h - 62) / Math.max(1, matrix.length));
    const hmAbbr = { GS1: 'Industrie', GS2: 'Construct.', GS3: 'Commerce', GS4: 'Hôt.-rest.', GS5: 'Serv. mar.', GS6: 'Intérim', GS7: 'Non march.' };
    const isFilteredSec = !scope.isAllSectors && activeGsSet;

    const colHighlights = isFilteredSec
      ? gsCols.map((g, idx) => activeGsSet.has(g.code)
        ? `<rect x="${(x + 138 + idx * colW + 0.7).toFixed(1)}" y="${headY}" width="${(colW - 1.4).toFixed(1)}" height="26" rx="3" fill="${C.blue}"/>`
        : '').join('')
      : '';
    const headers = gsCols.map((g, idx) => {
      const cx = x + 138 + (idx + 0.5) * colW;
      const isAct = !isFilteredSec || activeGsSet.has(g.code);
      return `<text x="${cx.toFixed(1)}" y="${headY + 12}" text-anchor="middle" font-family="${FONT_D}" font-size="7.6" font-weight="800" fill="${isAct ? '#FFFFFF' : '#94A3B8'}">${esc(g.code)}</text>`
        + `<text x="${cx.toFixed(1)}" y="${headY + 21}" text-anchor="middle" font-family="${FONT_S}" font-size="6.4" fill="${isAct ? '#E2E8F0' : '#64748B'}">${esc(hmAbbr[g.code] || g.short)}</text>`;
    }).join('')
      + `<text x="${(x + 138 + (gsCols.length + 0.5) * colW).toFixed(1)}" y="${headY + 15}" text-anchor="middle" font-family="${FONT_D}" font-size="7.6" font-weight="800" fill="#8BF2F6">Total</text>`;

    const rowsSvg = matrix.map((r, ri) => {
      const ry = headY + 26 + ri * rowH;
      const cells = gsCols.map((g, ci) => {
        const cell = r.cells[g.code];
        const dc = divergingColor(cell?.gaPct, 2.2);
        const lqMark = cell && NLG.finite(cell.lq) && cell.lq >= 1.25 ? '*' : '';
        const cx = x + 138 + ci * colW;
        return `<rect x="${(cx + 0.7).toFixed(1)}" y="${(ry + 0.7).toFixed(1)}" width="${(colW - 1.4).toFixed(1)}" height="${(rowH - 1.4).toFixed(1)}" rx="2" fill="${dc.bg}"/>`
          + `<text x="${(cx + colW / 2).toFixed(1)}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="7.4" font-weight="700" fill="${dc.fg}">${esc(NLG.fmtPct(cell?.gaPct, 2))}${lqMark}</text>`;
      }).join('');
      const totDc = divergingColor(r.totalGaPct, 2.2);
      const txC = x + 138 + gsCols.length * colW;
      return `<rect x="${x + 1}" y="${ry.toFixed(1)}" width="136" height="${rowH.toFixed(1)}" fill="${r.isTotal ? C.blueTint : (ri % 2 === 0 ? C.soft : C.white)}"/>`
        + `<text x="${x + 10}" y="${(ry + rowH * 0.64).toFixed(1)}" font-family="${FONT_D}" font-size="7.7" font-weight="${r.isTotal ? 800 : 700}" fill="${C.ink}">${esc(r.name)}</text>`
        + cells
        + `<rect x="${(txC + 1.5).toFixed(1)}" y="${(ry + 0.7).toFixed(1)}" width="${(colW - 2.2).toFixed(1)}" height="${(rowH - 1.4).toFixed(1)}" rx="2" fill="${totDc.bg}"/>`
        + `<text x="${(txC + colW / 2).toFixed(1)}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="7.4" font-weight="800" fill="${totDc.fg}">${esc(NLG.fmtPct(r.totalGaPct, 2))}</text>`;
    }).join('');

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.4" font-weight="800" fill="${C.ink}">Matrice Régions × Grands secteurs — glissement annuel (%)</text>`
      + `<text x="${x + w - 14}" y="${y + 20}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">* sur-spécialisation régionale (LQ ≥ 1,25)</text>`
      + `<rect x="${x + 1}" y="${headY}" width="${w - 2}" height="26" rx="4" fill="${C.ink}"/>`
      + colHighlights + headers + rowsSvg
      + `</g>`;
  }

  function renderDepPolarizationBox(scope, x, y, w, h) {
    const { core, NLG } = deps();
    const { C, esc, FONT_D, FONT_S, niceDomain } = core;
    const p = scope.primaryEmploiMetric || 'eff';
    const gaKey = p === 'pay' ? 'msGa' : 'effGa';
    const sorted = [...(scope.depEffRows || [])]
      .filter(d => NLG.finite(d[gaKey]))
      .sort((a, b) => b[gaKey] - a[gaKey]);
    if (sorted.length < 2) return '';

    const n = sorted.length;
    const vals = sorted.map(d => d[gaKey]);
    const nPos = vals.filter(v => v > 0).length;
    const mid = Math.floor(n / 2);
    const medGa = n % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
    const maxV = vals[0];
    const minV = vals[n - 1];
    const amp = maxV - minV;
    const refGa = scope.kpis?.[p]?.gaPct;
    const showSigle = scope.isFR || scope.selectedRegions.length > 1;

    // Colonne gauche : barres divergentes (extrêmes ou classement complet si <= 14 dép.)
    const lx = x + 10;
    const lw = 440;
    const padL = 148;
    const padT = 48;
    const rowsList = n > 14
      ? [
        ...sorted.slice(0, 7).map(d => ({ kind: 'bar', d })),
        { kind: 'sep' },
        ...sorted.slice(-7).map(d => ({ kind: 'bar', d })),
      ]
      : sorted.map(d => ({ kind: 'bar', d }));
    const rowH = Math.min(26, (h - padT - 10) / rowsList.length);

    const negSpan = Math.max(0, -minV);
    const posSpan = Math.max(0, maxV);
    const plotL = lx + padL + (negSpan > 0 ? 78 : 8);
    const plotR = lx + lw - (posSpan > 0 ? 78 : 8);
    const plotW = Math.max(80, plotR - plotL);
    const totalSpan = Math.max(negSpan + posSpan, 0.2);
    const x0 = plotL + (negSpan / totalSpan) * plotW;
    const sx = v => x0 + (v / totalSpan) * plotW;

    const barsSvg = rowsList.map((item, idx) => {
      const cy = y + padT + (idx + 0.5) * rowH;
      if (item.kind === 'sep') {
        return `<line x1="${lx + 10}" y1="${cy.toFixed(1)}" x2="${lx + lw - 10}" y2="${cy.toFixed(1)}" stroke="${C.lineStrong}" stroke-dasharray="3,3"/>`
          + `<text x="${lx + 12}" y="${(cy + 2.5).toFixed(1)}" font-family="${FONT_D}" font-size="6.8" font-weight="800" fill="${C.muted}">7 PLUS FORTS REPLIS</text>`;
      }
      const d = item.d;
      const v = d[gaKey];
      const xv = sx(v);
      const bx = Math.min(x0, xv);
      const bw = Math.max(2.0, Math.abs(xv - x0));
      const col = v >= 0 ? C.emerald : C.rose;
      const bg = idx % 2 === 0 ? C.soft : C.white;
      const maxNameLen = Math.max(8, 21 - d.code.length);
      const shortName = d.name.length > maxNameLen ? `${d.name.slice(0, maxNameLen - 1)}…` : d.name;
      const sigleSpan = showSigle ? ` <tspan fill="${C.subtle}" font-size="6.7">(${esc(d.regSigle)})</tspan>` : '';
      const diffStr = p === 'pay' ? NLG.fmtDeltaCompact('pay', d.msDiff) : NLG.fmtInt(d.effDiff, true);
      const valTxt = `${NLG.fmtPct(v, 2)} (${diffStr})`;
      const txtX = v >= 0 ? xv + 5 : xv - 5;
      const anchor = v >= 0 ? 'start' : 'end';
      return `<rect x="${lx + 4}" y="${(cy - rowH / 2).toFixed(1)}" width="${lw - 8}" height="${rowH.toFixed(1)}" fill="${bg}" rx="3"/>`
        + `<text x="${lx + 12}" y="${(cy + 2.7).toFixed(1)}" font-family="${FONT_S}" font-size="7.4" font-weight="600" fill="${C.ink}"><tspan font-family="${FONT_D}" font-weight="700" fill="${C.blue}">${esc(d.code)}</tspan> ${esc(shortName)}${sigleSpan}</text>`
        + `<rect x="${bx.toFixed(1)}" y="${(cy - 6.5).toFixed(1)}" width="${bw.toFixed(1)}" height="13" rx="2" fill="${col}" fill-opacity="0.88"/>`
        + `<text x="${txtX.toFixed(1)}" y="${(cy + 2.6).toFixed(1)}" text-anchor="${anchor}" font-family="${FONT_S}" font-size="7.0" font-weight="700" fill="${col}">${esc(valTxt)}</text>`;
    }).join('');

    const leftHeader = n > 14
      ? `<text x="${lx + 12}" y="${y + padT - 6}" font-family="${FONT_D}" font-size="6.8" font-weight="800" fill="${C.emerald}">7 PLUS FORTES HAUSSES</text>`
      : `<text x="${lx + 12}" y="${y + padT - 6}" font-family="${FONT_D}" font-size="6.8" font-weight="800" fill="${C.blue}">CLASSEMENT DES ${n} DÉPARTEMENTS</text>`;
    const leftAxis = leftHeader
      + `<line x1="${x0.toFixed(1)}" y1="${y + padT}" x2="${x0.toFixed(1)}" y2="${(y + padT + rowsList.length * rowH).toFixed(1)}" stroke="#475569" stroke-width="1"/>`;

    // Filet vertical de séparation entre colonnes
    const colSep = `<line x1="${x + 454}" y1="${y + 38}" x2="${x + 454}" y2="${y + h - 18}" stroke="${C.line}" stroke-width="1"/>`;

    // Colonne droite sans cadre : 3 indicateurs + histogramme de répartition
    const rx = x + 462;
    const rw = w - 474;
    const unitAmp = Math.abs(amp) >= 2 ? 'pts' : 'pt';
    const tiles = [
      { k: 'EN HAUSSE', val: `${nPos} / ${n}`, sub: 'en progression', col: C.emerald },
      { k: 'MÉDIANE', val: NLG.fmtPct(medGa, 2), sub: `${scope.isFR ? 'France' : 'Moyenne'} : ${NLG.fmtPct(refGa, 2)}`, col: medGa >= 0 ? C.emerald : C.rose },
      { k: 'ÉCART MAX', val: `${NLG.fmtDec(amp, 2)} ${unitAmp}`, sub: `entre ${sorted[0].code} et ${sorted[n - 1].code}`, col: C.blue },
    ];
    const tw = rw / 3;
    const tilesSvg = tiles.map((t, i) => {
      const tx = rx + i * tw;
      const padX = i === 0 ? 0 : 8;
      const div = i > 0 ? `<line x1="${tx.toFixed(1)}" y1="${y + 44}" x2="${tx.toFixed(1)}" y2="${y + 96}" stroke="${C.line}" stroke-width="0.9"/>` : '';
      return div
        + `<text x="${(tx + padX).toFixed(1)}" y="${y + 54}" font-family="${FONT_D}" font-size="6.5" font-weight="800" fill="${t.col}">${esc(t.k)}</text>`
        + `<text x="${(tx + padX).toFixed(1)}" y="${y + 76}" font-family="${FONT_D}" font-size="12.2" font-weight="800" fill="${C.ink}">${esc(t.val)}</text>`
        + `<text x="${(tx + padX).toFixed(1)}" y="${y + 92}" font-family="${FONT_S}" font-size="6.5" fill="${C.muted}">${esc(t.sub)}</text>`;
    }).join('') + `<line x1="${rx}" y1="${y + 106}" x2="${rx + rw}" y2="${y + 106}" stroke="${C.line}" stroke-width="1"/>`;

    // Histogramme sans cadre aligné sur 0 %
    const absMax = Math.max(Math.abs(minV), Math.abs(maxV), 0.5);
    const step = absMax <= 1.2 ? 0.25 : absMax <= 2.5 ? 0.5 : absMax <= 5.0 ? 1.0 : Math.ceil(absMax / 5);
    const loBin = Math.min(-step, Math.floor(minV / step) * step);
    const hiBin = Math.max(step, Math.ceil(maxV / step) * step);
    const nBins = Math.max(2, Math.round((hiBin - loBin) / step));
    const bins = [];
    for (let i = 0; i < nBins; i++) {
      const bLo = Number((loBin + i * step).toPrecision(6));
      const bHi = Number((loBin + (i + 1) * step).toPrecision(6));
      const cnt = vals.filter(v => (i === nBins - 1 ? (v >= bLo && v <= bHi + 1e-9) : (v >= bLo && v < bHi))).length;
      bins.push({ bLo, bHi, cnt });
    }
    const maxCnt = Math.max(...bins.map(b => b.cnt), 3);
    const yDom = niceDomain(0, maxCnt * 1.12, 3, true);
    const yHi = Math.max(yDom.hi, 1);

    const hy = y + 116;
    const hh = h - 128;
    const hPadL = 20, hPadR = 6, hPadT = 46, hPadB = 34;
    const hpw = rw - hPadL - hPadR;
    const hph = Math.max(60, hh - hPadT - hPadB);
    const slot = hpw / nBins;
    const bw = Math.min(26, slot * 0.76);
    const binSpan = hiBin - loBin;
    const hxOf = v => rx + hPadL + ((v - loBin) / binSpan) * hpw;

    const histGrid = yDom.ticks.filter(gv => Number.isInteger(gv)).map(gv => {
      const gy = hy + hPadT + hph - (gv / yHi) * hph;
      return `<line x1="${rx + hPadL}" y1="${gy.toFixed(1)}" x2="${rx + hPadL + hpw}" y2="${gy.toFixed(1)}" stroke="${C.line}" stroke-width="0.7"/>`
        + `<text x="${rx + hPadL - 4}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="6.8" fill="${C.muted}">${gv}</text>`;
    }).join('');

    const histBars = bins.map((b, i) => {
      if (b.cnt <= 0) return '';
      const bh = (b.cnt / yHi) * hph;
      const bx = rx + hPadL + i * slot + (slot - bw) / 2;
      const by = hy + hPadT + hph - bh;
      const col = (b.bLo + b.bHi) / 2 >= 0 ? C.emerald : C.rose;
      return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="2" fill="${col}" fill-opacity="0.86"/>`
        + `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by - 4).toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="7.1" font-weight="700" fill="${C.ink}">${b.cnt}</text>`;
    }).join('');

    const hx0 = hxOf(0);
    const tickStep = nBins >= 8 ? step * 2 : step;
    const tickDec = tickStep < 1 ? (Math.round(tickStep * 100) % 10 !== 0 ? 2 : 1) : 0;
    const xTicks = [];
    const kMin = Math.ceil(loBin / tickStep - 1e-6);
    const kMax = Math.floor(hiBin / tickStep + 1e-6);
    for (let k = kMin; k <= kMax; k++) {
      const tv = Number((k * tickStep).toPrecision(6));
      if (tv < loBin - 1e-6 || tv > hiBin + 1e-6) continue;
      const tx = hxOf(tv);
      if (tx < rx + hPadL + 4 || tx > rx + hPadL + hpw - 4) continue;
      xTicks.push(`<text x="${tx.toFixed(1)}" y="${(hy + hPadT + hph + 13).toFixed(1)}" text-anchor="middle" font-family="${FONT_S}" font-size="7.0" fill="${C.muted}">${esc(NLG.fmtDec(tv, tickDec, tv !== 0))}%</text>`);
    }

    const stepDec = step < 1 ? (Math.round(step * 100) % 10 !== 0 ? 2 : 1) : 0;
    const unitPt = step >= 2 ? 'pts' : 'pt';
    const histSvg = `<text x="${rx}" y="${hy + 14}" font-family="${FONT_D}" font-size="8.8" font-weight="800" fill="${C.ink}">Répartition des ${n} départements</text>`
      + `<text x="${rx}" y="${hy + 26}" font-family="${FONT_S}" font-size="6.9" fill="${C.muted}">Nombre de départements par tranche de ${esc(NLG.fmtDec(step, stepDec))} ${unitPt}</text>`
      + histGrid
      + `<line x1="${hx0.toFixed(1)}" y1="${hy + hPadT}" x2="${hx0.toFixed(1)}" y2="${hy + hPadT + hph}" stroke="#475569" stroke-width="1.0"/>`
      + histBars
      + xTicks.join('')
      + `<text x="${(rx + hPadL + hpw / 2).toFixed(1)}" y="${hy + hh - 4}" text-anchor="middle" font-family="${FONT_S}" font-size="7.0" fill="${C.muted}">Variation sur 1 an (${p === 'pay' ? 'masse salariale' : 'effectifs'}, %)</text>`;

    const title = scope.isFR
      ? `Dynamique des ${n} départements : extrêmes et répartition${scope.isAllSectors ? '' : ` (${scope.sectorShortLabel})`}`
      : `Dynamique départementale : ${scope.regionShortLabel} (${n} départements)`;
    const rightNote = `${p === 'pay' ? 'Masse salariale' : 'Emploi salarié'} · variation sur 1 an (${scope.period})`;

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 20}" font-family="${FONT_D}" font-size="10.4" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
      + `<text x="${x + w - 14}" y="${y + 20}" text-anchor="end" font-family="${FONT_S}" font-size="7.4" fill="${C.muted}">${esc(rightNote)}</text>`
      + leftAxis + barsSvg + colSep + tilesSvg + histSvg
      + `</g>`;
  }

  function renderEmploiMatrixPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, H, CW, C, wrapSvg, interiorMasthead, pageFooter } = core;
    const activeGsSet = new Set();
    if (scope.isAllSectors) scope.gsMeta.forEach(g => activeGsSet.add(g.code));
    else {
      const parentMap = new Map(meta.sectors.map(s => [s[0], s[3]]));
      for (const sc of scope.selectedSectors) {
        if (sc.startsWith('GS')) activeGsSet.add(sc);
        else { const par = parentMap.get(sc); if (par) activeGsSet.add(par); }
      }
    }
    const p = scope.primaryEmploiMetric || 'eff';
    const matTitlePrefix = p === 'pay' ? 'Masse salariale :' : 'Emploi salarié :';
    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), matTitlePrefix, 'matrice & départements',
      NLG.matrixTakeaway(scope), C.orange, C.orangeTint, null, C.orangeHighlight
    );
    const gaKey = p === 'pay' ? 'msGa' : 'effGa';
    const depCount = (scope.depEffRows || []).filter(d => NLG.finite(d[gaKey])).length;
    const hasDepBox = depCount >= 2;
    const hmN = scope.matrix.length;
    const hmRowH = hasDepBox ? Math.min(26, Math.max(20, 445 / Math.max(1, hmN))) : Math.min(28, 840 / Math.max(1, hmN));
    const hmH = Math.round(64 + hmN * hmRowH);
    const hm = renderHeatmapBox(meta, scope, M, 110, CW, hmH, activeGsSet);
    let depBox = '';
    if (hasDepBox) {
      const depY = 110 + hmH + 16;
      const nBars = depCount > 14 ? 15 : depCount;
      const availH = (H - 48) - depY;
      const depH = Math.min(availH, Math.max(330, Math.min(440, 72 + nBars * 25.5)));
      depBox = renderDepPolarizationBox(scope, M, depY, CW, depH);
    }
    return wrapSvg(mh + hm + depBox + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // RÉFÉRENTIEL EXHAUSTIF DES 28 BRANCHES NA28i
  // -------------------------------------------------------------------------
  function renderEmploiNa28RefPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, H, CW, C, esc, FONT_D, FONT_S, wrapSvg, wrapLines, drawLines, deltaCell, interiorMasthead, pageFooter } = core;
    const wantEff = scope.indicators.includes('eff');
    const wantPay = scope.indicators.includes('pay');
    const p = scope.primaryEmploiMetric || 'eff';

    const titlePrefix = wantEff && wantPay ? 'Emploi et masse salariale'
      : wantEff ? 'Emploi salarié' : 'Masse salariale';
    const tableTitle = wantEff && wantPay
      ? `Emploi salarié et masse salariale par branche NA28i (${scope.period})`
      : wantEff
        ? `Emploi salarié CVS par branche NA28i (${scope.period})`
        : `Masse salariale trimestrielle par branche NA28i (${scope.period})`;

    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), titlePrefix, 'par branche',
      `Données détaillées des ${scope.na28Rows.length} branches NA28i actives au ${NLG.dateFr(scope.latestDate)}`,
      C.orange, C.orangeTint, null, C.orangeHighlight
    );

    const x = M, y = 110, w = CW;
    const sorted = [...scope.na28Rows].sort((a, b) => (b[p].cur ?? -1) - (a[p].cur ?? -1));
    const allRows = [...sorted, scope.naTotalRow];

    const cols = [
      { label: 'Code', x: x + 10, align: 'start', key: 'code' },
      { label: 'Branche NA28i', x: x + 64, align: 'start', key: 'name' },
    ];
    let curX = x + w - 10;
    const add = (label, key, width) => { cols.push({ label, x: curX, align: 'end', key }); curX -= width; };
    if (wantPay) { add('GA MS', 'msGa', 64); add(`MS ${scope.period}`, 'ms', 74); }
    if (wantEff) {
      add('vs T4 19', 'eff19', 60); add('Solde 1 an', 'effDiff', 66); add('GA 1 an', 'effGa', 64);
      add('VT', 'effVt', 60); add('Part', 'part', 46); add('Effectifs CVS', 'eff', 76);
    }

    const headY = y + 32;
    const rowH = Math.min(25.5, 742 / Math.max(1, allRows.length));
    const tblH = 32 + 23 + allRows.length * rowH + 8;
    const headerCells = cols.map(c =>
      `<text x="${c.x}" y="${headY + 15}" text-anchor="${c.align}" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">${esc(c.label)}</text>`
    ).join('');

    const rowsSvg = allRows.map((r, i) => {
      const ry = headY + 23 + i * rowH;
      const bg = r.isTotal ? C.blueTint : (i % 2 === 1 ? C.soft : C.white);
      const cells = cols.map(c => {
        if (c.key === 'code') return `<text x="${c.x}" y="${ry + 16}" font-family="${FONT_D}" font-size="7.7" font-weight="800" fill="${r.isTotal ? C.ink : C.blue}">${esc(r.code)}</text>`;
        if (c.key === 'name') return `<text x="${c.x}" y="${ry + 16}" font-family="${FONT_S}" font-size="7.9" font-weight="${r.isTotal ? 800 : 600}" fill="${C.ink}">${esc(r.cleanLabel)}</text>`;
        if (c.key === 'eff') return `<text x="${c.x}" y="${ry + 16}" text-anchor="end" font-family="${FONT_S}" font-size="7.9" font-weight="${r.isTotal ? 800 : 400}" fill="${C.ink}">${esc(NLG.fmtInt(r.eff.cur))}</text>`;
        if (c.key === 'part') return `<text x="${c.x}" y="${ry + 16}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${esc(NLG.fmtDec(r.eff.part, 1))} %</text>`;
        if (c.key === 'effVt') return deltaCell(NLG.fmtPct(r.eff.vtPct, 2), c.x, ry + 16, r.eff.vtPct, 7.8, false, r.isTotal ? 700 : 600);
        if (c.key === 'effGa') return deltaCell(NLG.fmtPct(r.eff.gaPct, 2), c.x, ry + 16, r.eff.gaPct, 7.8, false, r.isTotal ? 700 : 600);
        if (c.key === 'effDiff') {
          const col = !NLG.finite(r.eff.gaDiff) ? C.muted : (r.eff.gaDiff >= 0 ? C.emerald : C.rose);
          return `<text x="${c.x}" y="${ry + 16}" text-anchor="end" font-family="${FONT_S}" font-size="7.9" font-weight="700" fill="${col}">${esc(NLG.fmtInt(r.eff.gaDiff, true))}</text>`;
        }
        if (c.key === 'eff19') {
          const col = core.deltaTextColor(r.eff.vs19Pct, false);
          return `<text x="${c.x}" y="${ry + 16}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" font-weight="600" fill="${col}">${esc(NLG.fmtPct(r.eff.vs19Pct, 1))}</text>`;
        }
        if (c.key === 'ms') return `<text x="${c.x}" y="${ry + 16}" text-anchor="end" font-family="${FONT_S}" font-size="7.9" font-weight="${r.isTotal ? 800 : 400}" fill="${C.ink}">${esc(NLG.fmtMsCompact(r.pay.cur))}</text>`;
        if (c.key === 'msGa') return deltaCell(NLG.fmtPct(r.pay.gaPct, 2), c.x, ry + 16, r.pay.gaPct, 7.8, false, r.isTotal ? 700 : 600);
        return '';
      }).join('');
      return `<rect x="${x + 1}" y="${ry}" width="${w - 2}" height="${rowH}" fill="${bg}"/>`
        + `<line x1="${x + 8}" y1="${ry + rowH}" x2="${x + w - 8}" y2="${ry + rowH}" stroke="${r.isTotal ? C.blue : C.line}" stroke-width="${r.isTotal ? 1.2 : 0.5}"/>`
        + cells;
    }).join('');

    let summaryCardsSvg = '';
    const statY = y + tblH + 16;
    if (statY + 90 <= H - 44 && sorted.length > 0) {
      const cw = CW / 4;
      const leader = scope.naLeader, trailer = scope.naTrailer;
      const topBranch = sorted[0];
      const partKey = wantEff ? 'eff' : 'pay';
      const top3Part = sorted.slice(0, 3).reduce((acc, r) => acc + (r[partKey].part || 0), 0);
      const growN = sorted.filter(r => NLG.finite(r[p].gaPct) && r[p].gaPct > 0).length;

      const cards = [
        { kicker: 'PLUS FORTE HAUSSE', accent: leader && leader[p].gaPct < 0 ? C.rose : C.emerald, mainPrefix: leader ? leader.code : 'n. d.', mainDelta: leader ? `(${NLG.fmtPct(leader[p].gaPct, 2)})` : '', sub: leader ? leader.cleanLabel : '' },
        { kicker: trailer && trailer[p].gaPct < 0 ? 'PLUS FORT RECUL' : 'MOINDRE PROGRESSION', accent: trailer && trailer[p].gaPct >= 0 ? C.emerald : C.rose, mainPrefix: trailer ? trailer.code : 'n. d.', mainDelta: trailer ? `(${NLG.fmtPct(trailer[p].gaPct, 2)})` : '', sub: trailer ? trailer.cleanLabel : '' },
        { kicker: 'PREMIER POIDS', accent: C.blue, main: topBranch ? `${topBranch.code} · ${p === 'pay' ? NLG.fmtMsCompact(topBranch.pay.cur) : NLG.fmtEffCompact(topBranch.eff.cur)}` : 'n. d.', sub: topBranch ? topBranch.cleanLabel : '' },
        { kicker: 'CONCENTRATION TOP 3', accent: C.blue, main: NLG.finite(top3Part) && top3Part > 0 ? `${NLG.fmtDec(top3Part, 1)} % du total` : `${growN}/${sorted.length} en hausse`, sub: `${growN} branches sur ${sorted.length} en hausse sur 1 an` },
      ];
      summaryCardsSvg = cards.map((c, idx) => {
        const cx = M + idx * cw;
        const padX = idx === 0 ? 4 : 14;
        const mainHtml = c.mainDelta
          ? `<tspan fill="${C.ink}">${esc(c.mainPrefix)}</tspan> <tspan fill="${c.accent}">${esc(c.mainDelta)}</tspan>`
          : esc(c.main);
        const div = idx > 0
          ? `<line x1="${cx.toFixed(1)}" y1="${(statY + 6).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(statY + 72).toFixed(1)}" stroke="${C.line}" stroke-width="1"/>`
          : '';
        return `<g>`
          + div
          + `<text x="${(cx + padX).toFixed(1)}" y="${(statY + 18).toFixed(1)}" font-family="${FONT_D}" font-size="7.4" font-weight="800" fill="${c.accent}">${esc(c.kicker)}</text>`
          + `<text x="${(cx + padX).toFixed(1)}" y="${(statY + 39).toFixed(1)}" font-family="${FONT_D}" font-size="11.8" font-weight="800" fill="${C.ink}">${mainHtml}</text>`
          + drawLines(wrapLines(c.sub, cw - padX - 10, 7.8, false, 2), cx + padX, statY + 56, 11, `font-family="${FONT_S}" font-size="7.8" fill="${C.muted}"`)
          + `</g>`;
      }).join('');
    }

    return wrapSvg(mh
      + `<rect x="${x}" y="${y}" width="${w}" height="${tblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 21}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">${esc(tableTitle)}</text>`
      + `<rect x="${x + 1}" y="${headY}" width="${w - 2}" height="23" rx="4" fill="${C.ink}"/>`
      + headerCells + rowsSvg + summaryCardsSvg
      + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // AUTO-ENTREPRENEURS & DÉCLINAISON DÉPARTEMENTALE
  // -------------------------------------------------------------------------
  function renderEmploiDepAutoPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, H, CW, C, esc, FONT_D, FONT_S, deltaCell, wrapSvg, interiorMasthead, pageFooter, drawMiniKpiRow, drawSeriesChart, drawHorizontalBarsBox } = core;
    const hasAuto = scope.indicators.includes('auto') && scope.autoExt?.available;
    const hasSal = scope.indicators.includes('eff') || scope.indicators.includes('pay');

    if (hasAuto) {
      const au = scope.autoExt;
      const actRate = au.admCur > 0 ? (au.ecoCur / au.admCur) * 100 : null;
      const caPerEco = au.ecoCur > 0 ? au.caCur / au.ecoCur : null;
      const mh = interiorMasthead(
        meta, scope, String(pageNum).padStart(2, '0'), 'Indépendants &', 'départements',
        NLG.autoTakeaway(scope), C.orange, C.orangeTint, NLG.quarterLabel(au.latestDate), C.orangeHighlight
      );

      const kpiRow = drawMiniKpiRow({
        x: M, y: 110, w: CW, h: 88,
        cards: [
          { tag: 'Auto-entrep. éco. actifs', color: C.hlAuto, tagInk: C.navyInk, date: NLG.quarterLabel(au.latestDate), value: NLG.fmtCountCompact(au.ecoCur), sub: `${NLG.fmtInt(au.ecoCur)} comptes actifs`, pillTxt: `${NLG.fmtPct(au.ecoYoy, 1)} / 1 an`, pillVal: au.ecoYoy },
          { tag: 'Inscrits administratifs', color: C.hlRar, date: NLG.quarterLabel(au.latestDate), value: NLG.fmtCountCompact(au.admCur), sub: `Taux d’activité : ${NLG.fmtDec(actRate, 1)} %`, pillTxt: `${NLG.fmtPct(au.admYoy, 1)} / 1 an`, pillVal: au.admYoy },
          { tag: 'Chiffre d’affaires déclaré', color: C.hlDelai, tagInk: C.navyInk, date: NLG.quarterLabel(au.latestDate), value: NLG.fmtMsCompact(au.caCur), sub: 'Assiette trimestrielle', pillTxt: `${NLG.fmtPct(au.caYoy, 1)} / 1 an`, pillVal: au.caYoy },
          { tag: 'CA moyen / actif éco.', color: C.hlHeadcount, date: NLG.quarterLabel(au.latestDate), value: NLG.fmtEur(caPerEco), sub: 'Moyenne par compte actif', pillTxt: `${NLG.fmtPct(au.caPerEcoYoy, 1)} / 1 an`, pillVal: au.caPerEcoYoy },
        ],
      });

      const chartSvg = drawSeriesChart({
        x: M, y: 212, w: 350, h: 242,
        title: 'Trajectoire des auto-entrepreneurs (2015–2025)',
        dates: au.dates,
        series: [
          { label: 'Économiquement actifs', color: '#0284C7', vals: au.seriesEco },
          { label: 'Administrativement actifs', color: C.hlRar, vals: au.seriesAdm, dash: '4,2', width: 1.8 },
        ],
        fmtY: v => NLG.fmtCountCompact(v),
        clampZero: true,
      });

      const secBars = drawHorizontalBarsBox({
        x: M + 362, y: 212, w: CW - 362, h: 242,
        title: `Principaux secteurs d’activité (${scope.regionShortLabel})`,
        rows: au.topSectors.slice(0, 8).map(s => ({ label: `${s.code} · ${s.label}`, val: s.eco, ca: s.ca, isSel: s.isSel })),
        fmtVal: r => `${NLG.fmtCountCompact(r.val)}`,
        valColor: r => (r.isSel ? C.blue : '#0E7490'),
        highlightFn: r => r.isSel,
      });

      // Tableau départemental croisé Salariés CVS + Auto-entrepreneurs
      const depsRows = au.deptRows.slice(0, 14);
      const tblY = 468;
      const headY = tblY + 32;
      const rowH = Math.min(28, (H - 50 - (headY + 23)) / Math.max(1, depsRows.length));
      const tblH = 32 + 23 + depsRows.length * rowH + 8;

      const cols = [{ label: 'Département', x: M + 12, align: 'start', key: 'name' }];
      let cxPos = M + CW - 12;
      const addC = (label, key, width) => { cols.push({ label, x: cxPos, align: 'end', key }); cxPos -= width; };
      addC('GA CA', 'caYoy', 64);
      addC('CA trimestriel', 'ca', 78);
      addC('Taux act.', 'rate', 58);
      addC('Actifs admin.', 'adm', 76);
      addC('GA Éco.', 'ecoYoy', 64);
      addC('Actifs éco.', 'eco', 74);
      if (hasSal && scope.depEffMap) {
        addC('GA Salariés', 'salGa', 66);
        addC('Salariés CVS', 'sal', 78);
      }

      const headerCells = cols.map(c =>
        `<text x="${c.x}" y="${headY + 15}" text-anchor="${c.align}" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">${esc(c.label)}</text>`
      ).join('');

      const rowsSvg = depsRows.map((d, i) => {
        const ry = headY + 23 + i * rowH;
        const bg = i % 2 === 1 ? C.soft : C.white;
        const rateD = d.adm > 0 ? (d.eco / d.adm) * 100 : null;
        const salInfo = scope.depEffMap?.[d.code];
        const cells = cols.map(c => {
          if (c.key === 'name') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" font-family="${FONT_D}" font-size="7.9" font-weight="700" fill="${C.ink}"><tspan fill="${C.blue}">${esc(d.code)}</tspan> ${esc(d.name)}</text>`;
          if (c.key === 'sal') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.9" fill="${C.ink}">${esc(NLG.fmtInt(salInfo?.eff))}</text>`;
          if (c.key === 'salGa') return deltaCell(NLG.fmtPct(salInfo?.effGa, 2), c.x, ry + rowH * 0.64, salInfo?.effGa, 7.8, false, 600);
          if (c.key === 'eco') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_D}" font-size="7.9" font-weight="700" fill="${C.ink}">${esc(NLG.fmtInt(d.eco))}</text>`;
          if (c.key === 'ecoYoy') return deltaCell(NLG.fmtPct(d.ecoYoy, 1), c.x, ry + rowH * 0.64, d.ecoYoy, 7.8, false, 600);
          if (c.key === 'adm') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.9" fill="${C.muted}">${esc(NLG.fmtInt(d.adm))}</text>`;
          if (c.key === 'rate') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${esc(NLG.fmtDec(rateD, 1))} %</text>`;
          if (c.key === 'ca') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.9" font-weight="600" fill="${C.ink}">${esc(NLG.fmtMsCompact(d.ca))}</text>`;
          if (c.key === 'caYoy') return deltaCell(NLG.fmtPct(d.caYoy, 1), c.x, ry + rowH * 0.64, d.caYoy, 7.8, false, 600);
          return '';
        }).join('');
        return `<rect x="${M + 1}" y="${ry.toFixed(1)}" width="${CW - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
          + `<line x1="${M + 10}" y1="${(ry + rowH).toFixed(1)}" x2="${M + CW - 10}" y2="${(ry + rowH).toFixed(1)}" stroke="${C.line}" stroke-width="0.5"/>`
          + cells;
      }).join('');

      const tblTitle = scope.isFR
        ? `Principaux départements par nombre d’auto-entrepreneurs actifs (${NLG.quarterLabel(au.latestDate)})`
        : `Déclinaison départementale du périmètre (${au.deptRows.length} départements)`;
      const tblSvg = `<g>`
        + `<rect x="${M}" y="${tblY}" width="${CW}" height="${tblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
        + `<text x="${M + 14}" y="${tblY + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">${esc(tblTitle)}</text>`
        + `<rect x="${M + 1}" y="${headY}" width="${CW - 2}" height="23" rx="4" fill="${C.ink}"/>`
        + headerCells + rowsSvg
        + `</g>`;

      return wrapSvg(mh + kpiRow + chartSvg + secBars + tblSvg + pageFooter(scope, pageNum, totalPages));
    }

    // Mode B : déclinaison départementale salariale pure (si auto décoché & 1..3 régions sélectionnées)
    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), 'Focus', 'départemental',
      `Déclinaison départementale de l’emploi et des salaires CVS (${scope.sectorShortLabel})`,
      C.orange, C.orangeTint, null, C.orangeHighlight
    );
    const depRows = (scope.depEffRows || []).slice(0, 22);
    const barBox = drawHorizontalBarsBox({
      x: M, y: 110, w: CW, h: Math.min(340, 44 + depRows.slice(0, 12).length * 24),
      title: `Effectifs salariés CVS par département (${scope.regionShortLabel})`,
      rows: depRows.slice(0, 12).map(d => ({ label: `${d.code} · ${d.name}`, val: d.eff || 0, ga: d.effGa })),
      fmtVal: r => NLG.fmtEffCompact(r.val),
      fmtDelta: r => `(${NLG.fmtPct(r.ga, 2)})`,
      deltaVal: r => r.ga,
      deltaInvert: false,
      valColor: () => C.blue,
    });
    const tblY = 110 + Math.min(340, 44 + depRows.slice(0, 12).length * 24) + 16;
    const headY = tblY + 32;
    const rowH = Math.min(26, Math.max(18, (H - 50 - (headY + 23)) / Math.max(1, depRows.length)));
    const tblH = 32 + 23 + depRows.length * rowH + 8;
    const rowsSvg = depRows.map((d, i) => {
      const ry = headY + 23 + i * rowH;
      const bg = i % 2 === 1 ? C.soft : C.white;
      return `<rect x="${M + 1}" y="${ry.toFixed(1)}" width="${CW - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
        + `<text x="${M + 12}" y="${(ry + rowH * 0.64).toFixed(1)}" font-family="${FONT_D}" font-size="8.0" font-weight="700" fill="${C.ink}"><tspan fill="${C.blue}">${esc(d.code)}</tspan> ${esc(d.name)}</text>`
        + `<text x="${M + 410}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.0" fill="${C.ink}">${esc(NLG.fmtInt(d.eff))}</text>`
        + deltaCell(NLG.fmtPct(d.effGa, 2), M + 500, ry + rowH * 0.64, d.effGa, 7.9, false, 600)
        + `<text x="${M + 616}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.0" fill="${C.ink}">${esc(NLG.fmtMsCompact(d.ms))}</text>`
        + deltaCell(NLG.fmtPct(d.msGa, 2), M + CW - 12, ry + rowH * 0.64, d.msGa, 7.9, false, 600);
    }).join('');
    const tblSvg = `<g>`
      + `<rect x="${M}" y="${tblY}" width="${CW}" height="${tblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${M + 14}" y="${tblY + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">Tableau détaillé des départements</text>`
      + `<rect x="${M + 1}" y="${headY}" width="${CW - 2}" height="23" rx="4" fill="${C.ink}"/>`
      + `<text x="${M + 12}" y="${headY + 15}" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">Département</text>`
      + `<text x="${M + 410}" y="${headY + 15}" text-anchor="end" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">Effectifs CVS</text>`
      + `<text x="${M + 500}" y="${headY + 15}" text-anchor="end" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">GA Eff.</text>`
      + `<text x="${M + 616}" y="${headY + 15}" text-anchor="end" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">Masse sal. CVS</text>`
      + `<text x="${M + CW - 12}" y="${headY + 15}" text-anchor="end" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">GA MS</text>`
      + rowsSvg + `</g>`;

    return wrapSvg(mh + barBox + tblSvg + pageFooter(scope, pageNum, totalPages));
  }

  globalThis.BarometreSvgEmploi = {
    renderEmploiTrendsPage,
    renderEmploiRegionsPage,
    renderEmploiSectorsPage,
    renderEmploiMatrixPage,
    renderEmploiNa28RefPage,
    renderEmploiDepAutoPage,
  };
})();
