/* Planches SVG du Baromètre complet (Couverture, Chiffres du mois, Santé des entreprises, Périmètre & Méthode) */
(() => {
  'use strict';

  function deps() {
    return {
      core: globalThis.BarometreSvgCore,
      NLG: globalThis.BarometreNLG,
      emploi: globalThis.BarometreSvgEmploi,
    };
  }

  // -------------------------------------------------------------------------
  // PAGE 1 : COUVERTURE MULTI-CATÉGORIES
  // -------------------------------------------------------------------------
  function renderPage1Cover(meta, scope, pageList) {
    const { core, NLG } = deps();
    const { W, M, CW, FONT_D, FONT_S, C, esc, estWidth, measureHighlightSpan, wrapLines, drawLines, pillBadge, highlightTag, wrapSvg, logoGroup, pageFooter, renderFranceMapBox } = core;

    const titleParts = NLG.coverTitle(scope);
    const titleSize = estWidth(titleParts[0], 33, true, -1.0) > 372 ? 29.5 : 33;
    const hlWord = titleParts[2];
    const hlPrefix = titleParts[1];
    const hlSpan = measureHighlightSpan(hlPrefix, hlWord, titleSize, -1.0);
    const hlX = M + hlSpan.x - 2;
    const hlW = hlSpan.width + 4;

    const headlineLines = wrapLines(NLG.headlineSentence(scope), 308, 10.0, false, 4);

    // Cartes KPI exécutives (jusqu'à 6 selon les indicateurs cochés, style Baromètre Urssaf)
    const cards = buildCoverKpiCards(scope, NLG, C);
    let kpiHtml = '';
    if (cards.length <= 4) {
      const gap = 12;
      const cw = (CW - gap * (Math.max(1, cards.length) - 1)) / Math.max(1, cards.length);
      kpiHtml = cards.map((card, i) => {
        const cx = M + i * (cw + gap), cy = 264, ch = 132;
        const valSize = cards.length >= 4 ? 24.5 : 29;
        return `<g>`
          + `<rect x="${cx.toFixed(1)}" y="${cy}" width="${cw.toFixed(1)}" height="${ch}" rx="12" fill="${C.white}" stroke="${C.lineStrong}" stroke-width="1.0"/>`
          + highlightTag(card.tag, cx + 12, cy + 12, card.bg, card.fg, 8.2)
          + `<text x="${(cx + 12).toFixed(1)}" y="${cy + 64}" font-family="${FONT_D}" font-size="${valSize}" font-weight="800" letter-spacing="-0.8" fill="${C.navyInk}">${esc(card.val)}</text>`
          + drawLines(wrapLines(card.sub, cw - 24, 8.0, false, 2), cx + 12, cy + 82, 11, `font-family="${FONT_S}" font-size="8.0" fill="${C.subtle}"`)
          + `<text x="${(cx + 12).toFixed(1)}" y="${cy + 115.5}" font-family="${FONT_S}" font-size="8.8" font-weight="600" fill="#526278">${esc(card.dateStr)}</text>`
          + pillBadge(card.gaStr, cx + cw - 12, cy + 103.5, card.gaVal, 'right', 7.8, card.invert, card.neutral)
          + `</g>`;
      }).join('');
    } else {
      // Grille compacte 2 x 3 pour 5 ou 6 cartes (tient dans y=256..420)
      const cols = 3, gapX = 10, gapY = 8, ch = 78;
      const cw = (CW - gapX * (cols - 1)) / cols;
      kpiHtml = cards.slice(0, 6).map((card, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const cx = M + col * (cw + gapX);
        const cy = 256 + row * (ch + gapY);
        const valSize = card.val.length > 9 ? 18.5 : 21;
        return `<g>`
          + `<rect x="${cx.toFixed(1)}" y="${cy}" width="${cw.toFixed(1)}" height="${ch}" rx="12" fill="${C.white}" stroke="${C.lineStrong}" stroke-width="1.0"/>`
          + highlightTag(card.tag, cx + 11, cy + 9, card.bg, card.fg, 7.6)
          + `<text x="${(cx + 11).toFixed(1)}" y="${cy + 45}" font-family="${FONT_D}" font-size="${valSize}" font-weight="800" letter-spacing="-0.6" fill="${C.navyInk}">${esc(card.val)}</text>`
          + `<text x="${(cx + 11).toFixed(1)}" y="${cy + 67.5}" font-family="${FONT_S}" font-size="8.1" font-weight="600" fill="#526278">${esc(card.dateStr)}</text>`
          + pillBadge(card.gaStr, cx + cw - 11, cy + 55.5, card.gaVal, 'right', 7.4, card.invert, card.neutral)
          + `</g>`;
      }).join('');
    }

    const mapX = M;
    const mapY = cards.length <= 4 ? 412 : 428;
    const mapH = cards.length <= 4 ? 446 : 430;
    const mapW = 416;
    const rightX = mapX + mapW + 14;
    const rightW = CW - mapW - 14;

    const bullets = NLG.coverBullets(scope);
    let bY = mapY + 36;
    const bulletsSvg = bullets.map(b => {
      const dotCol = b.tone === 'pos' ? C.emerald : b.tone === 'neg' ? C.rose : C.orange;
      const lines = wrapLines(b.text, rightW - 36, 8.4, false, 3);
      const block = `<g>`
        + `<circle cx="${rightX + 16}" cy="${bY + 3}" r="3.4" fill="${dotCol}"/>`
        + `<text x="${rightX + 25}" y="${bY + 6}" font-family="${FONT_D}" font-size="8.0" font-weight="800" fill="${C.ink}">${esc(b.tag.toUpperCase())}</text>`
        + drawLines(lines, rightX + 25, bY + 17.5, 10.8, `font-family="${FONT_S}" font-size="8.4" fill="${C.muted}"`)
        + `</g>`;
      bY += 17 + lines.length * 10.8 + 6;
      return block;
    }).join('');

    const sumY = Math.max(bY + 4, mapY + 236);
    const sumH = (mapY + mapH) - sumY;
    const themeForSec = sec => core.SECTION_THEMES[sec] || core.SECTION_THEMES.meta;
    let tocItems = '';
    if (pageList.length <= 7) {
      const step = Math.min(24, (sumH - 36) / Math.max(1, pageList.length));
      tocItems = pageList.map((pg, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const iy = sumY + 33 + idx * step;
        const t = themeForSec(pg.section);
        return `<g>`
          + `<rect x="${rightX + 12}" y="${iy.toFixed(1)}" width="20" height="15" rx="4" fill="${t.tint}"/>`
          + `<text x="${rightX + 22}" y="${(iy + 10.6).toFixed(1)}" text-anchor="middle" font-family="${FONT_D}" font-size="7.8" font-weight="800" fill="${t.accent}">${num}</text>`
          + `<text x="${rightX + 39}" y="${(iy + 10.6).toFixed(1)}" font-family="${FONT_D}" font-size="8.6" font-weight="700" fill="${C.ink}">${esc(pg.tocTitle)}</text>`
          + `</g>`;
      }).join('');
    } else {
      // Grille 2 colonnes compacte pour 8..12 pages
      const perCol = Math.ceil(pageList.length / 2);
      const colW = (rightW - 22) / 2;
      const step = Math.min(26, (sumH - 36) / Math.max(1, perCol));
      tocItems = pageList.map((pg, idx) => {
        const colIdx = Math.floor(idx / perCol);
        const rowIdx = idx % perCol;
        const num = String(idx + 1).padStart(2, '0');
        const ix = rightX + 10 + colIdx * (colW + 4);
        const iy = sumY + 34 + rowIdx * step;
        const t = themeForSec(pg.section);
        const shortT = pg.tocTitle.length > 20 ? `${pg.tocTitle.slice(0, 19)}…` : pg.tocTitle;
        return `<g>`
          + `<rect x="${ix.toFixed(1)}" y="${iy.toFixed(1)}" width="17" height="13.5" rx="3.5" fill="${t.tint}"/>`
          + `<text x="${(ix + 8.5).toFixed(1)}" y="${(iy + 9.6).toFixed(1)}" text-anchor="middle" font-family="${FONT_D}" font-size="7.1" font-weight="800" fill="${t.accent}">${num}</text>`
          + `<text x="${(ix + 21).toFixed(1)}" y="${(iy + 9.6).toFixed(1)}" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="${C.ink}">${esc(shortT)}</text>`
          + `</g>`;
      }).join('');
    }

    const activeSections = [...new Set(pageList.map(pg => pg.section).filter(s => s && s !== 'meta'))];
    const coverHlFill = activeSections.length === 1 ? themeForSec(activeSections[0]).highlight : C.highlight;

    const scopeLines = wrapLines(`${scope.regionLabel} · ${scope.sectorLabel}`, CW - 28, 9.2, true, 2);
    const themeTags = scope.themeLabels.join(' · ');
    const pillTxt = scope.regionShortLabel;

    return wrapSvg(`
      <rect x="0" y="0" width="${W}" height="68" fill="${C.white}"/>
      <line x1="0" y1="68" x2="${W}" y2="68" stroke="#EDF1F8" stroke-width="1.2"/>
      ${logoGroup(meta, M, 17, 32)}
      <text x="${M + 132}" y="31" font-family="${FONT_D}" font-size="12.5" font-weight="800" fill="${C.ink}">Panorama économique</text>
      <text x="${M + 132}" y="45" font-family="${FONT_S}" font-size="9.2" fill="${C.muted}">Les chiffres de vos territoires · Baromètre Urssaf</text>
      <text x="${W - M}" y="38" text-anchor="end" font-family="${FONT_S}" font-size="9.4" fill="${C.muted}"><tspan font-weight="700" fill="${C.ink}">${esc(themeTags)}</tspan></text>

      <rect x="${M}" y="86" width="${(estWidth(pillTxt + ' · ' + NLG.fmtMonthFr(scope.headlineDate || scope.latestDate), 8.8, true) + 22).toFixed(1)}" height="20" rx="10" fill="${C.blueTint}"/>
      <text x="${M + 10}" y="99.5" font-family="${FONT_D}" font-size="8.8" font-weight="800" fill="${C.blue}">${esc(pillTxt)} · ${esc(NLG.fmtMonthFr(scope.headlineDate || scope.latestDate))}</text>

      <text x="${M}" y="142" font-family="${FONT_D}" font-size="${titleSize}" font-weight="800" letter-spacing="-1.0" fill="${C.ink}">${esc(titleParts[0])}</text>
      <rect data-title-highlight="1" x="${hlX.toFixed(1)}" y="175" width="${hlW.toFixed(1)}" height="9" rx="1" fill="${coverHlFill}"/>
      <text x="${M}" y="180" font-family="${FONT_D}" font-size="${titleSize}" font-weight="800" letter-spacing="-1.0" fill="${C.ink}">${esc(hlPrefix)} <tspan fill="${C.ink}">${esc(hlWord)}</tspan></text>

      <rect x="428" y="108" width="${W - M - 428}" height="82" rx="10" fill="${C.soft}" stroke="${C.line}"/>
      <text x="442" y="126" font-family="${FONT_D}" font-size="8.3" font-weight="800" letter-spacing="0.6" fill="${C.blue}">ESSENTIEL DU BAROMÈTRE</text>
      ${drawLines(headlineLines, 442, 143, 14.2, `font-family="${FONT_S}" font-size="9.8" fill="${C.ink}"`)}

      <rect x="${M}" y="204" width="${CW}" height="42" rx="10" fill="${C.soft}" stroke="${C.line}"/>
      <text x="${M + 14}" y="220" font-family="${FONT_D}" font-size="8" font-weight="800" letter-spacing="0.6" fill="${C.muted}">PÉRIMÈTRE ACTIF</text>
      ${drawLines(scopeLines, M + 14, 234, 11.5, `font-family="${FONT_D}" font-size="9.4" font-weight="700" fill="${C.ink}"`)}

      ${kpiHtml}
      ${renderFranceMapBox(meta, scope, mapX, mapY, mapW, mapH)}

      <rect x="${rightX}" y="${mapY}" width="${rightW}" height="${(sumY - mapY - 10).toFixed(1)}" rx="12" fill="${C.soft}" stroke="${C.line}"/>
      <text x="${rightX + 14}" y="${mapY + 21}" font-family="${FONT_D}" font-size="10.5" font-weight="800" fill="${C.ink}">Repères de lecture</text>
      <line x1="${rightX + 12}" y1="${mapY + 28}" x2="${rightX + rightW - 12}" y2="${mapY + 28}" stroke="${C.line}"/>
      ${bulletsSvg}

      <rect x="${rightX}" y="${sumY.toFixed(1)}" width="${rightW}" height="${sumH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>
      <text x="${rightX + 14}" y="${(sumY + 20).toFixed(1)}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">Dans ce rapport (${pageList.length} pages)</text>
      <line x1="${rightX + 12}" y1="${(sumY + 27).toFixed(1)}" x2="${rightX + rightW - 12}" y2="${(sumY + 27).toFixed(1)}" stroke="${C.line}"/>
      ${tocItems}

      <rect x="${M}" y="874" width="${CW}" height="156" rx="12" fill="${C.soft}" stroke="${C.line}"/>
      <text x="${M + 14}" y="895" font-family="${FONT_D}" font-size="10.5" font-weight="800" fill="${C.ink}">Architecture statistique &amp; champ couvert</text>
      <text x="${W - M - 14}" y="895" text-anchor="end" font-family="${FONT_D}" font-size="8.4" font-weight="700" fill="${C.blue}">${scope.indicators.length} indicateur(s) actif(s) · ${esc(themeTags)}</text>
      <line x1="${M + 14}" y1="904" x2="${W - M - 14}" y2="904" stroke="${C.line}"/>
      ${drawLines(wrapLines('Chiffres mensuels (MS mensuelle brute, TRAR CVS, DPAE) et indicateurs trimestriels (Sinistralité PCOL, Délais indépendants, Emploi & MS CVS, Auto-entrepreneurs) issus des bases Urssaf et combinés à la volée sur les territoires et secteurs sélectionnés.', (CW - 44) / 2, 8.6, false, 6), M + 14, 922, 13, `font-family="${FONT_S}" font-size="8.6" fill="${C.muted}"`)}
      ${drawLines(wrapLines(`Règles de calcul : sommes exactes sans double compte pour les volumes et montants ; moyenne pondérée par la masse salariale pour les taux d’impayés multi-régions ; durée moyenne exacte des délais recalculée via Σ(durée)/Σ(accords). Champ : secteur privé hors Mayotte.`, (CW - 44) / 2, 8.6, false, 6), M + 14 + (CW - 16) / 2, 922, 13, `font-family="${FONT_S}" font-size="8.6" fill="${C.muted}"`)}

      ${pageFooter(scope, 1, pageList.length)}
    `);
  }

  function buildCoverKpiCards(scope, NLG, C) {
    const cards = [];
    const k = scope.kpis, sum = scope.baro || {};
    const inds = new Set(scope.indicators);

    if (inds.has('ms_mens') && sum.ms_mens && NLG.finite(sum.ms_mens.val)) {
      cards.push({
        tag: 'MS mensuelle brute', bg: C.hlPayrollEarly, fg: '#FFFFFF',
        dateStr: NLG.fmtMonthShort(sum.ms_mens.date),
        val: NLG.fmtMsCompact(sum.ms_mens.val),
        sub: NLG.finite(sum.ms_mens.yoyDiff) ? `Données brutes non CVS (${NLG.fmtDeltaCompact('pay', sum.ms_mens.yoyDiff)} sur 1 an)` : 'Masse salariale brute mensuelle (non CVS)',
        gaStr: `${NLG.fmtPct(sum.ms_mens.yoyPct, 2)} sur 1 an`,
        gaVal: sum.ms_mens.yoyPct,
      });
    }
    if (inds.has('trar90') && sum.trar90 && NLG.finite(sum.trar90.val)) {
      cards.push({
        tag: 'Impayés à 90 jours (CVS)', bg: C.hlTrar, fg: '#FFFFFF',
        dateStr: NLG.fmtMonthShort(sum.trar90.date),
        val: NLG.fmtRate(sum.trar90.val),
        sub: `Var. mensuelle : ${NLG.fmtPts(sum.trar90.momPt)}`,
        gaStr: `${NLG.fmtPts(sum.trar90.yoyPt, 2)} sur 1 an`,
        gaVal: sum.trar90.yoyPt,
        invert: true,
      });
    }
    if (inds.has('dpae_mens') && sum.dpae_mens && NLG.finite(sum.dpae_mens.tot)) {
      cards.push({
        tag: 'DPAE > 1 mois', bg: C.hlDpae, fg: C.navyInk,
        dateStr: NLG.fmtMonthShort(sum.dpae_mens.date),
        val: NLG.fmtCountCompact(sum.dpae_mens.tot),
        sub: `CDI ${NLG.fmtCountCompact(sum.dpae_mens.cdi)} · CDD long ${NLG.fmtCountCompact(sum.dpae_mens.cddlong)}`,
        gaStr: `${NLG.fmtPct(sum.dpae_mens.yoyPct, 2)} sur 1 an`,
        gaVal: sum.dpae_mens.yoyPct,
      });
    }
    if (inds.has('pcol') && sum.pcol && NLG.finite(sum.pcol.nb)) {
      cards.push({
        tag: 'Procédures collectives', bg: C.hlPcol, fg: '#FFFFFF',
        dateStr: NLG.quarterLabel(sum.pcol.date),
        val: NLG.fmtInt(sum.pcol.nb),
        sub: `${NLG.fmtInt(sum.pcol.emp)} emplois menacés ou détruits`,
        gaStr: `${NLG.fmtPct(sum.pcol.nbYoy, 1)} sur 1 an`,
        gaVal: sum.pcol.nbYoy,
        invert: true,
      });
    }
    if (inds.has('delai') && sum.delai && NLG.finite(sum.delai.nb)) {
      cards.push({
        tag: 'Délais de paiement', bg: C.hlDelai, fg: C.navyInk,
        dateStr: NLG.quarterLabel(sum.delai.date),
        val: NLG.fmtInt(sum.delai.nb),
        sub: `${NLG.fmtMsCompact(sum.delai.mt)} · ${NLG.fmtDec(sum.delai.durAvg, 1)} mois moy.`,
        gaStr: `${NLG.fmtPct(sum.delai.nbYoy, 1)} sur 1 an`,
        gaVal: sum.delai.nbYoy,
        invert: true,
      });
    }
    if (inds.has('dpae_all') && !inds.has('dpae_mens') && sum.dpae_all && NLG.finite(sum.dpae_all.tot)) {
      cards.push({
        tag: 'DPAE · Tous contrats', bg: C.hlDpae, fg: C.navyInk,
        dateStr: NLG.fmtMonthShort(sum.dpae_all.date),
        val: NLG.fmtCountCompact(sum.dpae_all.tot),
        sub: `CDI ${NLG.fmtCountCompact(sum.dpae_all.cdi)} · CDD courts ${NLG.fmtCountCompact(sum.dpae_all.cddcourt)}`,
        gaStr: `${NLG.fmtPct(sum.dpae_all.yoyPct, 2)} sur 1 an`,
        gaVal: sum.dpae_all.yoyPct,
      });
    }
    if (inds.has('trar_3h') && !inds.has('trar90') && sum.trar_3h && NLG.finite(sum.trar_3h.j90)) {
      cards.push({
        tag: 'Impayés +90j (CVS)', bg: C.hlTrar, fg: '#FFFFFF',
        dateStr: NLG.fmtMonthShort(sum.trar_3h.d90),
        val: NLG.fmtRate(sum.trar_3h.j90),
        sub: `Fin mois ${NLG.fmtRate(sum.trar_3h.j0)} · +30j ${NLG.fmtRate(sum.trar_3h.j30)}`,
        gaStr: `${NLG.fmtPts(sum.trar_3h.y90, 2)} sur 1 an`,
        gaVal: sum.trar_3h.y90,
        invert: true,
      });
    }
    if (inds.has('eff') && NLG.finite(k.eff.cur)) {
      cards.push({
        tag: 'Effectifs salariés', bg: C.hlHeadcount, fg: '#FFFFFF',
        dateStr: scope.period,
        val: NLG.fmtEffCompact(k.eff.cur),
        sub: `${NLG.fmtInt(k.eff.cur)} postes (${NLG.fmtDeltaCompact('eff', k.eff.gaDiff)})`,
        gaStr: `${NLG.fmtPct(k.eff.gaPct, 2)} sur 1 an`,
        gaVal: k.eff.gaPct,
      });
    }
    if (inds.has('pay') && NLG.finite(k.pay.cur)) {
      cards.push({
        tag: 'Masse salariale CVS', bg: C.hlPayroll, fg: '#FFFFFF',
        dateStr: scope.period,
        val: NLG.fmtMsCompact(k.pay.cur),
        sub: `Cumul ${scope.latestYear} : ${NLG.fmtMsCompact(k.pay.annCur)}`,
        gaStr: `${NLG.fmtPct(k.pay.gaPct, 2)} sur 1 an`,
        gaVal: k.pay.gaPct,
      });
    }
    if (inds.has('auto') && sum.auto && NLG.finite(sum.auto.eco) && cards.length < 6) {
      cards.push({
        tag: 'Auto-entrepreneurs', bg: C.hlAuto, fg: C.navyInk,
        dateStr: NLG.quarterLabel(sum.auto.date),
        val: NLG.fmtCountCompact(sum.auto.eco),
        sub: `${NLG.fmtCountCompact(sum.auto.adm)} inscrits · CA ${NLG.fmtMsCompact(sum.auto.ca)}`,
        gaStr: `${NLG.fmtPct(sum.auto.ecoYoy, 1)} sur 1 an`,
        gaVal: sum.auto.ecoYoy,
      });
    }
    return cards;
  }

  // -------------------------------------------------------------------------
  // CATÉGORIE 01 — LES CHIFFRES DU MOIS : TENDANCES MENSUELLES
  // -------------------------------------------------------------------------
  function renderChiffresTrendsPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, H, CW, C, esc, FONT_D, FONT_S, deltaCell, wrapSvg, interiorMasthead, pageFooter, drawMiniKpiRow, drawSeriesChart } = core;
    const cm = scope.chiffres;
    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), 'Les chiffres', 'du mois',
      NLG.chiffresTakeaway(scope), C.blue, C.blueTint, cm.periodText
    );

    const kpiCards = [];
    if (cm.msMens && NLG.finite(cm.msMens.cur)) {
      kpiCards.push({
        tag: 'Masse salariale mensuelle', color: C.hlPayrollEarly, date: NLG.fmtMonthFr(cm.msMens.date), value: NLG.fmtMsCompact(cm.msMens.cur),
        subDelta: NLG.finite(cm.msMens.yoyDiff) ? { prefix: 'Brut (non CVS) · 1 an : ', txt: NLG.fmtDeltaCompact('pay', cm.msMens.yoyDiff), val: cm.msMens.yoyDiff, invert: false } : undefined,
        sub: !NLG.finite(cm.msMens.yoyDiff) ? 'Série brute (non CVS) · glissement annuel' : undefined,
        pillTxt: `${NLG.fmtPct(cm.msMens.yoyPct)} sur 1 an`, pillVal: cm.msMens.yoyPct,
      });
    }
    if (cm.trar90 && NLG.finite(cm.trar90.cur)) {
      kpiCards.push({
        tag: 'Impayés à 90 jours (CVS)', color: C.hlTrar, date: NLG.fmtMonthFr(cm.trar90.date), value: NLG.fmtRate(cm.trar90.cur),
        subDelta: { prefix: 'Var. mensuelle : ', txt: NLG.fmtPts(cm.trar90.momPt), val: cm.trar90.momPt, invert: true },
        pillTxt: `${NLG.fmtPts(cm.trar90.yoyPt)} sur 1 an`, pillVal: cm.trar90.yoyPt, invert: true,
      });
    }
    if (cm.dpaeMens && NLG.finite(cm.dpaeMens.cur)) {
      kpiCards.push({ tag: 'DPAE · CDI & CDD > 1 mois', color: C.hlDpae, tagInk: C.navyInk, date: NLG.fmtMonthFr(cm.dpaeMens.date), value: NLG.fmtCountCompact(cm.dpaeMens.cur), sub: `CDI : ${NLG.fmtCountCompact(cm.dpaeMens.cdi)} · CDD > 1m : ${NLG.fmtCountCompact(cm.dpaeMens.cddlong)}`, pillTxt: `${NLG.fmtPct(cm.dpaeMens.yoyPct)} sur 1 an`, pillVal: cm.dpaeMens.yoyPct });
    }
    const kpiRow = drawMiniKpiRow({ x: M, y: 110, w: CW, h: 88, cards: kpiCards });

    const charts = [];
    if (cm.msMens) charts.push({ kind: 'ms' });
    if (cm.trar90) charts.push({ kind: 'trar' });
    if (cm.dpaeMens) charts.push({ kind: 'dpae' });

    const renderChartSpec = (kind, cx, cy, cw, ch) => {
      if (kind === 'ms') {
        return drawSeriesChart({
          x: cx, y: cy, w: cw, h: ch,
          title: `Masse salariale mensuelle brute (48 derniers mois · ${NLG.fmtMonthShort(cm.msMens.date)})`,
          dates: cm.msMens.dates.slice(-48),
          series: [{ label: 'Masse salariale brute', color: C.blue, vals: cm.msMens.series.slice(-48) }],
          fmtY: v => NLG.fmtMsCompact(v),
          clampZero: true,
        });
      }
      if (kind === 'trar') {
        return drawSeriesChart({
          x: cx, y: cy, w: cw, h: ch,
          title: `Taux d’impayés à 90 jours CVS (48 derniers mois · ${NLG.fmtMonthShort(cm.trar90.date)})`,
          dates: cm.trar90.dates.slice(-48),
          series: [{ label: 'Impayés +90j (%)', color: C.magenta, vals: cm.trar90.series.slice(-48) }],
          fmtY: v => NLG.fmtRate(v, 2),
          clampZero: false,
        });
      }
      return drawSeriesChart({
        x: cx, y: cy, w: cw, h: ch,
        title: `DPAE mensuelles : CDI vs CDD > 1 mois (${NLG.fmtMonthShort(cm.dpaeMens.date)})`,
        dates: cm.dpaeMens.dates.slice(-48),
        series: [
          { label: 'CDI', color: C.blue, vals: cm.dpaeMens.cdiSeries.slice(-48) },
          { label: 'CDD > 1 mois', color: C.indigo, vals: cm.dpaeMens.cddSeries.slice(-48), dash: '4,2' },
        ],
        fmtY: v => NLG.fmtCountCompact(v),
        clampZero: true,
      });
    };

    let chartsSvg = '';
    let tblY = 696;
    if (charts.length === 3) {
      chartsSvg = renderChartSpec(charts[0].kind, M, 212, CW, 224)
        + renderChartSpec(charts[1].kind, M, 448, 352, 232)
        + renderChartSpec(charts[2].kind, M + 366, 448, CW - 366, 232);
      tblY = 694;
    } else if (charts.length === 2) {
      chartsSvg = renderChartSpec(charts[0].kind, M, 212, CW, 234)
        + renderChartSpec(charts[1].kind, M, 460, CW, 234);
      tblY = 708;
    } else if (charts.length === 1) {
      chartsSvg = renderChartSpec(charts[0].kind, M, 212, CW, 326);
      tblY = 554;
    }

    // Tableau conjoncturel mensuel récent (8 derniers mois alignés par indicateur)
    const monthsCount = charts.length === 1 ? 10 : 7;
    const recentRows = cm.recentMonths.slice(-monthsCount);
    const headY = tblY + 32;
    const rowH = Math.min(31, (H - 50 - (headY + 23)) / Math.max(1, recentRows.length));
    const tblH = 32 + 23 + recentRows.length * rowH + 8;

    const cols = [{ label: 'Mois d’observation', x: M + 14, align: 'start', key: 'label' }];
    let cxPos = M + CW - 14;
    const addC = (label, key, width) => { cols.push({ label, x: cxPos, align: 'end', key }); cxPos -= width; };
    if (cm.dpaeMens) { addC('GA DPAE', 'dpaeYoy', 68); addC('CDI', 'cdi', 68); addC('DPAE >1m', 'dpae', 72); }
    if (cm.trar90) { addC('GA 90j', 'trarYoy', 66); addC('TRAR 90j', 'trar', 68); }
    if (cm.msMens) { addC('GA MS', 'msYoy', 68); addC('MS mensuelle', 'ms', 84); }

    const headerCells = cols.map(c =>
      `<text x="${c.x}" y="${headY + 15}" text-anchor="${c.align}" font-family="${FONT_D}" font-size="7.8" font-weight="700" fill="#FFFFFF">${esc(c.label)}</text>`
    ).join('');

    const rowsSvg = recentRows.map((r, i) => {
      const ry = headY + 23 + i * rowH;
      const isLast = i === recentRows.length - 1;
      const bg = isLast ? C.blueTint : (i % 2 === 1 ? C.soft : C.white);
      const cells = cols.map(c => {
        if (c.key === 'label') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" font-family="${FONT_D}" font-size="8.4" font-weight="700" fill="${C.ink}">${esc(NLG.fmtMonthFr(r.month))}</text>`;
        if (c.key === 'ms') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.3" font-weight="${isLast ? 700 : 400}" fill="${C.ink}">${esc(NLG.fmtMsCompact(r.ms))}</text>`;
        if (c.key === 'msYoy') return deltaCell(NLG.fmtPct(r.msYoy, 2), c.x, ry + rowH * 0.64, r.msYoy, 8.2, false, isLast ? 700 : 600);
        if (c.key === 'trar') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_D}" font-size="8.3" font-weight="700" fill="${C.ink}">${esc(NLG.fmtRate(r.trar))}</text>`;
        if (c.key === 'trarYoy') return deltaCell(NLG.fmtPts(r.trarYoy, 2), c.x, ry + rowH * 0.64, r.trarYoy, 8.2, true, isLast ? 700 : 600);
        if (c.key === 'dpae') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.3" font-weight="${isLast ? 700 : 400}" fill="${C.ink}">${esc(NLG.fmtInt(r.dpae))}</text>`;
        if (c.key === 'cdi') return `<text x="${c.x}" y="${(ry + rowH * 0.64).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.1" fill="${C.muted}">${esc(NLG.fmtInt(r.cdi))}</text>`;
        if (c.key === 'dpaeYoy') return deltaCell(NLG.fmtPct(r.dpaeYoy, 2), c.x, ry + rowH * 0.64, r.dpaeYoy, 8.2, false, isLast ? 700 : 600);
        return '';
      }).join('');
      return `<rect x="${M + 1}" y="${ry.toFixed(1)}" width="${CW - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
        + `<line x1="${M + 10}" y1="${(ry + rowH).toFixed(1)}" x2="${M + CW - 10}" y2="${(ry + rowH).toFixed(1)}" stroke="${C.line}" stroke-width="0.5"/>`
        + cells;
    }).join('');

    const tblSvg = `<g>`
      + `<rect x="${M}" y="${tblY}" width="${CW}" height="${tblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${M + 14}" y="${tblY + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">Suivi mensuel récent (${monthsCount} derniers mois couverts)</text>`
      + `<rect x="${M + 1}" y="${headY}" width="${CW - 2}" height="23" rx="4" fill="${C.ink}"/>`
      + headerCells + rowsSvg
      + `</g>`;

    return wrapSvg(mh + kpiRow + chartsSvg + tblSvg + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // CATÉGORIE 01 — LES CHIFFRES DU MOIS : RÉGIONS & SECTEURS NACE
  // -------------------------------------------------------------------------
  function renderChiffresTerritPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, H, CW, C, esc, FONT_D, FONT_S, deltaCell, wrapSvg, interiorMasthead, pageFooter, drawHorizontalBarsBox } = core;
    const cm = scope.chiffres;
    const selectedSet = new Set(scope.selectedRegions);
    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), 'Chiffres du mois ·', 'territoires & NACE',
      NLG.chiffresTerritTakeaway(scope), C.blue, C.blueTint, cm.periodText, C.highlight
    );

    const tblY = 110, headY = tblY + 32, rowH = 26.2;
    const regRows = cm.regionTable;
    const tblH = 32 + 23 + regRows.length * rowH + 8;

    const cols = [{ label: 'Territoire', x: M + 12, align: 'start', key: 'name' }];
    let cxPos = M + CW - 12;
    const addC = (label, key, width) => { cols.push({ label, x: cxPos, align: 'end', key }); cxPos -= width; };
    if (cm.dpaeMens) { addC('GA DPAE', 'dpaeYoy', 68); addC('Part CDI', 'cdiPart', 58); addC('DPAE >1m', 'dpae', 74); }
    if (cm.trar90) { addC('GA 90j', 'trarYoy', 68); addC('TRAR 90j', 'trar', 68); }
    if (cm.msMens) { addC('GA MS', 'msYoy', 70); addC(`MS ${NLG.fmtMonthShort(cm.msMens.date)}`, 'ms', 82); }

    const headerCells = cols.map(c =>
      `<text x="${c.x}" y="${headY + 15}" text-anchor="${c.align}" font-family="${FONT_D}" font-size="7.6" font-weight="700" fill="#FFFFFF">${esc(c.label)}</text>`
    ).join('');

    const rowsSvg = regRows.map((r, i) => {
      const ry = headY + 23 + i * rowH;
      const isSel = !r.isTotal && !scope.isFR && selectedSet.has(r.code);
      const bg = r.isTotal ? C.blueTint : isSel ? '#EEF4FF' : (i % 2 === 1 ? C.soft : C.white);
      const cells = cols.map(c => {
        if (c.key === 'name') {
          return `<text x="${c.x}" y="${(ry + 17).toFixed(1)}" font-family="${FONT_D}" font-size="8.0" font-weight="${r.isTotal || isSel ? 800 : 600}" fill="${isSel ? C.blue : C.ink}">${esc((isSel ? '▸ ' : '') + r.name)} <tspan font-weight="500" fill="${C.muted}">(${esc(r.sigle)})</tspan></text>`;
        }
        if (c.key === 'ms') return `<text x="${c.x}" y="${(ry + 17).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.0" font-weight="${r.isTotal ? 800 : 500}" fill="${C.ink}">${esc(NLG.fmtMsCompact(r.ms))}</text>`;
        if (c.key === 'msYoy') return deltaCell(NLG.fmtPct(r.msYoy, 2), c.x, ry + 17, r.msYoy, 7.9, false, r.isTotal ? 700 : 600);
        if (c.key === 'trar') return `<text x="${c.x}" y="${(ry + 17).toFixed(1)}" text-anchor="end" font-family="${FONT_D}" font-size="8.0" font-weight="700" fill="${C.ink}">${esc(NLG.fmtRate(r.trar))}</text>`;
        if (c.key === 'trarYoy') return deltaCell(NLG.fmtPts(r.trarYoy, 2), c.x, ry + 17, r.trarYoy, 7.9, true, r.isTotal ? 700 : 600);
        if (c.key === 'dpae') return `<text x="${c.x}" y="${(ry + 17).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="8.0" fill="${C.ink}">${esc(NLG.fmtInt(r.dpae))}</text>`;
        if (c.key === 'cdiPart') return `<text x="${c.x}" y="${(ry + 17).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${esc(NLG.fmtDec(r.cdiShare, 1))} %</text>`;
        if (c.key === 'dpaeYoy') return deltaCell(NLG.fmtPct(r.dpaeYoy, 2), c.x, ry + 17, r.dpaeYoy, 7.9, false, r.isTotal ? 700 : 600);
        return '';
      }).join('');
      return `<rect x="${M + 1}" y="${ry.toFixed(1)}" width="${CW - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
        + `<line x1="${M + 10}" y1="${(ry + rowH).toFixed(1)}" x2="${M + CW - 10}" y2="${(ry + rowH).toFixed(1)}" stroke="${r.isTotal ? C.blue : C.line}" stroke-width="${r.isTotal ? 1.1 : 0.5}"/>`
        + cells;
    }).join('');

    const tblSvg = `<g>`
      + `<rect x="${M}" y="${tblY}" width="${CW}" height="${tblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${M + 14}" y="${tblY + 20}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">Comparaison des 17 régions — indicateurs mensuels</text>`
      + `<rect x="${M + 1}" y="${headY}" width="${CW - 2}" height="23" rx="4" fill="${C.ink}"/>`
      + headerCells + rowsSvg
      + `</g>`;

    const botY = tblY + tblH + 16;
    const botH = Math.max(180, (H - 48) - botY);
    let bottomBox = '';
    if (cm.trar90 && cm.trarSectorBars.length) {
      const bars = cm.trarSectorBars.slice(0, 14);
      bottomBox = drawHorizontalBarsBox({
        x: M, y: botY, w: CW, h: Math.min(botH, 36 + bars.length * 24),
        title: cm.trarSectorTitle,
        rightNote: `Variation annuelle (pt) · ${NLG.fmtMonthShort(cm.trar90.date)}`,
        rows: bars.map(b => ({ label: b.label, val: b.j90, yoy: b.y90, isSel: b.isSel })),
        fmtVal: r => NLG.fmtRate(r.val, 2),
        fmtDelta: r => `(${NLG.fmtPts(r.yoy, 2)})`,
        deltaVal: r => r.yoy,
        deltaInvert: true,
        valColor: r => (r.isSel ? C.indigo : (r.val >= 2.0 ? C.hlTrar : '#0284C7')),
        highlightFn: r => r.isSel,
      });
    } else {
      const useMs = Boolean(cm.msMens);
      const sortedReg = [...regRows.filter(r => !r.isTotal)].sort((a, b) => (useMs ? (b.msYoy ?? -99) - (a.msYoy ?? -99) : (b.dpaeYoy ?? -99) - (a.dpaeYoy ?? -99)));
      bottomBox = drawHorizontalBarsBox({
        x: M, y: botY, w: CW, h: Math.min(botH, 36 + sortedReg.slice(0, 14).length * 24),
        title: useMs ? 'Glissement annuel de la masse salariale mensuelle par région (%)' : 'Glissement annuel des DPAE > 1 mois par région (%)',
        rows: sortedReg.slice(0, 14).map(r => ({ label: r.name, val: Math.max(0.1, (useMs ? r.msYoy : r.dpaeYoy) || 0), raw: useMs ? r.msYoy : r.dpaeYoy, isSel: selectedSet.has(r.code) })),
        fmtVal: r => NLG.fmtPct(r.raw, 2),
        valColor: r => ((r.raw ?? 0) >= 0 ? C.emerald : C.rose),
        highlightFn: r => r.isSel,
      });
    }

    return wrapSvg(mh + tblSvg + bottomBox + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // CATÉGORIE 02A — PROCÉDURES COLLECTIVES & DÉLAIS DE PAIEMENT
  // -------------------------------------------------------------------------
  function renderSantePcolDelaiPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, H, CW, C, esc, FONT_D, FONT_S, deltaCell, wrapSvg, interiorMasthead, pageFooter, drawMiniKpiRow, drawSeriesChart, drawHorizontalBarsBox } = core;
    const ent = scope.entreprises;
    const hasPcol = Boolean(ent.pcol);
    const hasDelai = Boolean(ent.delai);

    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), 'Procédures &', 'délais de paiement',
      NLG.pcolDelaiTakeaway(scope), C.emerald, C.emeraldTint, ent.periodPcolDelai, C.emeraldHighlight
    );

    let bodySvg = '';
    const singleMode = (hasPcol && !hasDelai) || (!hasPcol && hasDelai);

    if (hasPcol) {
      const p = ent.pcol;
      const topY = 110;
      const pKpis = drawMiniKpiRow({
        x: M, y: topY, w: CW, h: 82,
        cards: [
          { tag: 'Procédures collectives', color: C.hlPcol, date: NLG.quarterLabel(p.date), value: NLG.fmtInt(p.nbCur), pillTxt: `${NLG.fmtPct(p.nbYoy, 1)} sur 1 an`, pillVal: p.nbYoy, invert: true },
          { tag: 'Emplois menacés ou détruits', color: C.hlJobs, date: NLG.quarterLabel(p.date), value: NLG.fmtInt(p.empCur), pillTxt: `${NLG.fmtPct(p.empYoy, 1)} sur 1 an`, pillVal: p.empYoy, invert: true },
          { tag: 'Répartition LJ / RJ / SJ', color: C.navy, date: NLG.quarterLabel(p.date), value: `${NLG.fmtDec(p.ljShare, 0)} % LJ`, pillTxt: `VT ${NLG.fmtPct(p.nbQt, 1)}`, pillVal: p.nbQt, invert: true },
        ],
      });
      const chartH = singleMode ? 245 : 340;
      const pChart = drawSeriesChart({
        x: M, y: topY + 94, w: 350, h: chartH,
        title: 'Procédures collectives trimestrielles (2014–2026)',
        dates: p.dates,
        series: [
          { label: 'Total procédures', color: '#9333EA', vals: p.seriesAll },
          { label: 'Liquidations (LJ)', color: C.ink, vals: p.seriesLj, width: 1.7 },
          { label: 'Redressements (RJ)', color: C.orange, vals: p.seriesRj, dash: '3,2', width: 1.5 },
        ],
        fmtY: v => NLG.fmtCountCompact(v),
        clampZero: true,
      });
      const nBars = singleMode ? 10 : 8;
      const pBars = drawHorizontalBarsBox({
        x: M + 362, y: topY + 94, w: CW - 362, h: chartH,
        title: 'Top secteurs NACE 17 (procédures / emplois)',
        rows: p.secRows.slice(0, nBars).map(s => ({ label: `${s.code} · ${s.label}`, val: s.nb, emp: s.emp, yoy: s.nbYoy, isSel: s.isSel })),
        fmtVal: r => NLG.fmtInt(r.val),
        fmtDelta: r => `(${NLG.fmtPct(r.yoy, 1)})`,
        deltaVal: r => r.yoy,
        deltaInvert: true,
        valColor: r => (r.isSel ? C.blue : '#7C3AED'),
        highlightFn: r => r.isSel,
      });
      bodySvg += pKpis + pChart + pBars;

      if (singleMode) {
        const regY = topY + 94 + chartH + 16;
        bodySvg += renderSanteRegionTable(scope, M, regY, CW, H - 50 - regY, 'pcol', C, esc, FONT_D, FONT_S, NLG, deltaCell);
      }
    }

    if (hasDelai) {
      const dl = ent.delai;
      const topY = hasPcol ? 560 : 110;
      const dKpis = drawMiniKpiRow({
        x: M, y: topY, w: CW, h: 82,
        cards: [
          { tag: 'Délais de paiement', color: C.hlDelai, tagInk: C.navyInk, date: NLG.quarterLabel(dl.date), value: NLG.fmtInt(dl.nbCur), pillTxt: `${NLG.fmtPct(dl.nbYoy, 1)} sur 1 an`, pillVal: dl.nbYoy, invert: true },
          { tag: 'Montant accordé', color: C.hlHeadcount, date: NLG.quarterLabel(dl.date), value: NLG.fmtMsCompact(dl.mtCur), pillTxt: `${NLG.fmtPct(dl.mtYoy, 1)} sur 1 an`, pillVal: dl.mtYoy, invert: true },
          { tag: 'Durée moyenne', color: C.hlRar, date: NLG.quarterLabel(dl.date), value: `${NLG.fmtDec(dl.durCur, 1)} mois`, pillTxt: `${NLG.fmtDec(dl.proShare, 1)} % proactifs`, pillVal: 0, neutral: true },
        ],
      });
      const chartH = singleMode ? 245 : Math.min(395, H - 50 - (topY + 94));
      const dChart = drawSeriesChart({
        x: M, y: topY + 94, w: 350, h: chartH,
        title: 'Accords de délais : proactifs vs sur demande',
        dates: dl.dates,
        series: [
          { label: 'Total accords', color: C.indigo, vals: dl.seriesAll },
          { label: 'Proactifs', color: C.blue, vals: dl.seriesPro, width: 1.7 },
          { label: 'Sur demande', color: C.orange, vals: dl.seriesCla, dash: '3,2', width: 1.6 },
        ],
        fmtY: v => NLG.fmtCountCompact(v),
        clampZero: true,
      });
      const nBars = singleMode ? 10 : 8;
      const dBars = drawHorizontalBarsBox({
        x: M + 362, y: topY + 94, w: CW - 362, h: chartH,
        title: 'Principaux secteurs NACE 17 (montant accordé)',
        rows: dl.secRows.slice(0, nBars).map(s => ({ label: `${s.code} · ${s.label}`, val: s.mt, nb: s.nb, yoy: s.mtYoy, isSel: s.isSel })),
        fmtVal: r => `${NLG.fmtMsCompact(r.val)}`,
        valColor: r => (r.isSel ? C.blue : C.indigo),
        highlightFn: r => r.isSel,
      });
      bodySvg += dKpis + dChart + dBars;

      if (singleMode) {
        const regY = topY + 94 + chartH + 16;
        bodySvg += renderSanteRegionTable(scope, M, regY, CW, H - 50 - regY, 'delai', C, esc, FONT_D, FONT_S, NLG, deltaCell);
      }
    }

    return wrapSvg(mh + bodySvg + pageFooter(scope, pageNum, totalPages));
  }

  function renderSanteRegionTable(scope, x, y, w, availH, kind, C, esc, FONT_D, FONT_S, NLG, deltaCell) {
    const selectedSet = new Set(scope.selectedRegions);
    const rows = kind === 'pcol' ? scope.entreprises.pcol.regRows : scope.entreprises.delai.regRows;
    const headY = y + 30;
    const rowH = Math.min(25, (availH - 60) / Math.max(1, rows.length));
    const tblH = 30 + 22 + rows.length * rowH + 6;

    const rowsSvg = rows.map((r, i) => {
      const ry = headY + 22 + i * rowH;
      const isSel = !r.isTotal && !scope.isFR && selectedSet.has(r.code);
      const bg = r.isTotal ? C.blueTint : isSel ? '#EEF4FF' : (i % 2 === 1 ? C.soft : C.white);
      if (kind === 'pcol') {
        return `<rect x="${x + 1}" y="${ry.toFixed(1)}" width="${w - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
          + `<text x="${x + 12}" y="${(ry + rowH * 0.65).toFixed(1)}" font-family="${FONT_D}" font-size="7.8" font-weight="${r.isTotal || isSel ? 800 : 600}" fill="${isSel ? C.blue : C.ink}">${esc((isSel ? '▸ ' : '') + r.name)}</text>`
          + `<text x="${x + 390}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" font-weight="700" fill="${C.ink}">${esc(NLG.fmtInt(r.nb))}</text>`
          + deltaCell(NLG.fmtPct(r.nbYoy, 1), x + 470, ry + rowH * 0.65, r.nbYoy, 7.8, true, r.isTotal ? 700 : 600)
          + `<text x="${x + 585}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.ink}">${esc(NLG.fmtInt(r.emp))}</text>`
          + deltaCell(NLG.fmtPct(r.empYoy, 1), x + w - 12, ry + rowH * 0.65, r.empYoy, 7.8, true, r.isTotal ? 700 : 600);
      }
      return `<rect x="${x + 1}" y="${ry.toFixed(1)}" width="${w - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
        + `<text x="${x + 12}" y="${(ry + rowH * 0.65).toFixed(1)}" font-family="${FONT_D}" font-size="7.8" font-weight="${r.isTotal || isSel ? 800 : 600}" fill="${isSel ? C.blue : C.ink}">${esc((isSel ? '▸ ' : '') + r.name)}</text>`
        + `<text x="${x + 365}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" font-weight="700" fill="${C.ink}">${esc(NLG.fmtInt(r.nb))}</text>`
        + deltaCell(NLG.fmtPct(r.nbYoy, 1), x + 445, ry + rowH * 0.65, r.nbYoy, 7.8, true, r.isTotal ? 700 : 600)
        + `<text x="${x + 555}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.ink}">${esc(NLG.fmtMsCompact(r.mt))}</text>`
        + `<text x="${x + 635}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${esc(NLG.fmtDec(r.durAvg, 1))} m.</text>`
        + deltaCell(NLG.fmtPct(r.mtYoy, 1), x + w - 12, ry + rowH * 0.65, r.mtYoy, 7.8, true, r.isTotal ? 700 : 600);
    }).join('');

    const hdrCols = kind === 'pcol'
      ? `<text x="${x + 12}" y="${headY + 14.5}" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Territoire</text>`
        + `<text x="${x + 390}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Procédures</text>`
        + `<text x="${x + 470}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">GA Proc.</text>`
        + `<text x="${x + 585}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Emplois menacés</text>`
        + `<text x="${x + w - 12}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">GA Empl.</text>`
      : `<text x="${x + 12}" y="${headY + 14.5}" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Territoire</text>`
        + `<text x="${x + 365}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Accords</text>`
        + `<text x="${x + 445}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">GA Acc.</text>`
        + `<text x="${x + 555}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Montant</text>`
        + `<text x="${x + 635}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Durée moy.</text>`
        + `<text x="${x + w - 12}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">GA Mont.</text>`;

    return `<g>`
      + `<rect x="${x}" y="${y}" width="${w}" height="${tblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${x + 14}" y="${y + 19}" font-family="${FONT_D}" font-size="9.8" font-weight="800" fill="${C.ink}">Comparaison régionale (${kind === 'pcol' ? 'procédures collectives' : 'délais de paiement'})</text>`
      + `<rect x="${x + 1}" y="${headY}" width="${w - 2}" height="22" rx="4" fill="${C.ink}"/>`
      + hdrCols + rowsSvg
      + `</g>`;
  }

  // -------------------------------------------------------------------------
  // CATÉGORIE 02B — DPAE TOUS CONTRATS & IMPAYÉS AUX 3 HORIZONS
  // -------------------------------------------------------------------------
  function renderSanteDpaeTrarPage(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { M, H, CW, C, esc, FONT_D, FONT_S, deltaCell, wrapSvg, interiorMasthead, pageFooter, drawMiniKpiRow, drawSeriesChart, drawHorizontalBarsBox } = core;
    const da = scope.entreprises?.dpaeAll;
    const tr = scope.trar3h;
    const hasDpae = Boolean(da);
    const hasTrar = Boolean(tr);

    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), 'Embauches DPAE &', 'risque impayés',
      NLG.dpaeTrarTakeaway(scope), C.emerald, C.emeraldTint, scope.entreprises?.periodDpaeTrar || scope.period, C.emeraldHighlight
    );

    let bodySvg = '';
    if (hasDpae) {
      const topY = 110;
      const kRow = drawMiniKpiRow({
        x: M, y: topY, w: CW, h: 78,
        cards: [
          { tag: 'DPAE · Tous contrats', color: C.hlDpae, tagInk: C.navyInk, date: NLG.fmtMonthShort(da.date), value: NLG.fmtCountCompact(da.totCur), pillTxt: `${NLG.fmtPct(da.totYoy, 1)} / 1 an`, pillVal: da.totYoy },
          { tag: 'CDI', color: C.hlHeadcount, date: NLG.fmtMonthShort(da.date), value: NLG.fmtCountCompact(da.cdiCur), pillTxt: `${NLG.fmtPct(da.cdiYoy, 1)} / 1 an`, pillVal: da.cdiYoy },
          { tag: 'CDD > 1 mois', color: C.hlJobs, date: NLG.fmtMonthShort(da.date), value: NLG.fmtCountCompact(da.cddLongCur), pillTxt: `${NLG.fmtPct(da.cddLongYoy, 1)} / 1 an`, pillVal: da.cddLongYoy },
          { tag: 'CDD ≤ 1 mois', color: C.hlDelai, tagInk: C.navyInk, date: NLG.fmtMonthShort(da.date), value: NLG.fmtCountCompact(da.cddCourtCur), pillTxt: `${NLG.fmtPct(da.cddCourtYoy, 1)} / 1 an`, pillVal: da.cddCourtYoy },
        ],
      });
      const chartH = hasTrar ? 270 : 340;
      const dChart = drawSeriesChart({
        x: M, y: topY + 90, w: 350, h: chartH,
        title: 'Contrats longs : CDI vs CDD +30J (48 derniers mois)',
        dates: da.dates.slice(-48),
        series: [
          { label: 'CDI', color: C.blue, vals: da.seriesCdi.slice(-48) },
          { label: 'CDD +30J', color: C.indigo, vals: da.seriesCddLong.slice(-48), dash: '4,2' },
        ],
        fmtY: v => NLG.fmtCountCompact(v),
        clampZero: true,
      });
      const regBars = drawHorizontalBarsBox({
        x: M + 362, y: topY + 90, w: CW - 362, h: chartH,
        title: 'Principales régions — DPAE tous contrats',
        rows: da.regRows.slice(0, hasTrar ? 9 : 14).map(r => ({ label: r.name, val: r.tot, yoy: r.yoy, isSel: r.isSel })),
        fmtVal: r => NLG.fmtCountCompact(r.val),
        fmtDelta: r => `(${NLG.fmtPct(r.yoy, 1)})`,
        deltaVal: r => r.yoy,
        deltaInvert: false,
        valColor: r => (r.isSel ? C.blue : '#0E7490'),
        highlightFn: r => r.isSel,
      });
      bodySvg += kRow + dChart + regBars;

      if (!hasTrar) {
        // Table 17 régions complète si TRAR 3 horizons n'est pas actif
        const tblY = topY + 90 + chartH + 16;
        const rows = da.regRows;
        const headY = tblY + 30;
        const rowH = Math.min(25, (H - 50 - (headY + 22)) / Math.max(1, rows.length));
        const tblH = 30 + 22 + rows.length * rowH + 6;
        const rowsSvg = rows.map((r, i) => {
          const ry = headY + 22 + i * rowH;
          const bg = r.isSel ? '#EEF4FF' : (i % 2 === 1 ? C.soft : C.white);
          return `<rect x="${M + 1}" y="${ry.toFixed(1)}" width="${CW - 2}" height="${rowH.toFixed(1)}" fill="${bg}"/>`
            + `<text x="${M + 12}" y="${(ry + rowH * 0.65).toFixed(1)}" font-family="${FONT_D}" font-size="7.8" font-weight="${r.isSel ? 800 : 600}" fill="${r.isSel ? C.blue : C.ink}">${esc(r.name)}</text>`
            + `<text x="${M + 335}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" font-weight="700" fill="${C.ink}">${esc(NLG.fmtInt(r.tot))}</text>`
            + `<text x="${M + 435}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.ink}">${esc(NLG.fmtInt(r.cdi))}</text>`
            + `<text x="${M + 535}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.ink}">${esc(NLG.fmtInt(r.cddLong))}</text>`
            + `<text x="${M + 635}" y="${(ry + rowH * 0.65).toFixed(1)}" text-anchor="end" font-family="${FONT_S}" font-size="7.8" fill="${C.muted}">${esc(NLG.fmtInt(r.cddCourt))}</text>`
            + deltaCell(NLG.fmtPct(r.yoy, 1), M + CW - 12, ry + rowH * 0.65, r.yoy, 7.8, false, r.isSel ? 700 : 600);
        }).join('');
        bodySvg += `<g>`
          + `<rect x="${M}" y="${tblY}" width="${CW}" height="${tblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
          + `<text x="${M + 14}" y="${tblY + 19}" font-family="${FONT_D}" font-size="9.8" font-weight="800" fill="${C.ink}">Ventilation régionale par nature de contrat (${NLG.fmtMonthFr(da.date)})</text>`
          + `<rect x="${M + 1}" y="${headY}" width="${CW - 2}" height="22" rx="4" fill="${C.ink}"/>`
          + `<text x="${M + 12}" y="${headY + 14.5}" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Région</text>`
          + `<text x="${M + 335}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">Total DPAE</text>`
          + `<text x="${M + 435}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">CDI</text>`
          + `<text x="${M + 535}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">CDD +30J</text>`
          + `<text x="${M + 635}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">CDD -30J</text>`
          + `<text x="${M + CW - 12}" y="${headY + 14.5}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="#FFFFFF">GA Total</text>`
          + rowsSvg + `</g>`;
      }
    }

    if (hasTrar) {
      const topY = hasDpae ? 492 : 110;
      const tKpis = drawMiniKpiRow({
        x: M, y: topY, w: CW, h: 78,
        cards: [
          { tag: 'Fin de mois d’échéance', color: C.hlRar, date: NLG.fmtMonthShort(tr.d0), value: NLG.fmtRate(tr.j0Cur), pillTxt: `${NLG.fmtPts(tr.y0)} sur 1 an`, pillVal: tr.y0, invert: true },
          { tag: 'Échéance + 30 jours', color: C.hlHeadcount, date: NLG.fmtMonthShort(tr.d30), value: NLG.fmtRate(tr.j30Cur), pillTxt: `${NLG.fmtPts(tr.y30)} sur 1 an`, pillVal: tr.y30, invert: true },
          { tag: 'Reste à recouvrer 90j', color: C.hlTrar, date: NLG.fmtMonthShort(tr.d90), value: NLG.fmtRate(tr.j90Cur), pillTxt: `${NLG.fmtPts(tr.y90)} sur 1 an`, pillVal: tr.y90, invert: true },
        ],
      });
      const chartY = topY + 90;
      const chartH = hasDpae ? 248 : 300;
      const tChart = drawSeriesChart({
        x: M, y: chartY, w: 350, h: chartH,
        title: 'Profil d’apurement des cotisations (2019–2026)',
        dates: tr.dates,
        series: [
          { label: 'Fin de mois', color: C.orange, vals: tr.series0 },
          { label: '+30 jours', color: C.blue, vals: tr.series30, dash: '4,2' },
          { label: '+90 jours', color: C.magenta, vals: tr.series90 },
        ],
        fmtY: v => NLG.fmtRate(v, 2),
        clampZero: true,
      });

      const n5Bars = drawHorizontalBarsBox({
        x: M + 362, y: chartY, w: CW - 362, h: hasDpae ? 182 : 210,
        title: '5 grands secteurs départementaux (+90j)',
        rows: tr.nace5Rows.map(s => ({ label: s.label, val: s.j90, yoy: s.y90, isSel: s.isSel })),
        fmtVal: r => NLG.fmtRate(r.val, 2),
        fmtDelta: r => `(${NLG.fmtPts(r.yoy, 2)})`,
        deltaVal: r => r.yoy,
        deltaInvert: true,
        valColor: r => (r.isSel ? C.indigo : (r.val >= 1.5 ? C.hlTrar : '#0284C7')),
        highlightFn: r => r.isSel,
      });

      const n5NoteY = chartY + (hasDpae ? 190 : 218);
      const n5NoteH = chartY + chartH - n5NoteY;
      const topS5 = tr.nace5Rows[0];
      const botS5 = tr.nace5Rows[tr.nace5Rows.length - 1];
      const n5SummaryCard = n5NoteH >= 48 && topS5 && botS5
        ? `<g><rect x="${M + 362}" y="${n5NoteY}" width="${CW - 362}" height="${n5NoteH}" rx="10" fill="${C.soft}" stroke="${C.line}"/>`
          + `<text x="${M + 374}" y="${n5NoteY + 18}" font-family="${FONT_D}" font-size="8.0" font-weight="800" fill="${C.blue}">AMPLITUDE SECTORIELLE (+90J)</text>`
          + `<text x="${M + 374}" y="${n5NoteY + 34}" font-family="${FONT_S}" font-size="8.2" fill="${C.ink}">De <tspan font-weight="700">${esc(topS5.label)}</tspan> (${esc(NLG.fmtRate(topS5.j90, 2))}) à <tspan font-weight="700">${esc(botS5.label)}</tspan> (${esc(NLG.fmtRate(botS5.j90, 2))})</text></g>`
        : '';

      const depY = chartY + chartH + 12;
      const depH = (H - 48) - depY;
      const depsShown = tr.depTop.slice(0, hasDpae ? 7 : 12);
      const depChart = drawHorizontalBarsBox({
        x: M, y: depY, w: CW, h: depH,
        title: `Départements les plus exposés à 90 jours (${scope.regionShortLabel})`,
        rightNote: `Taux CVS +90j · ${NLG.fmtMonthShort(tr.d90)}`,
        rows: depsShown.map(d => ({ label: `${d.code} · ${d.name}`, val: d.j90, yoy: d.y90, j0: d.j0 })),
        fmtVal: r => NLG.fmtRate(r.val, 2),
        fmtDelta: r => `(${NLG.fmtPts(r.yoy, 2)})`,
        deltaVal: r => r.yoy,
        deltaInvert: true,
        valColor: r => (r.val >= 2.0 ? C.hlTrar : '#0284C7'),
      });

      bodySvg += tKpis + tChart + n5Bars + n5SummaryCard + depChart;
    }

    return wrapSvg(mh + bodySvg + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // DERNIÈRE PAGE : PÉRIMÈTRE DÉTAILLÉ, SOURCES MULTI-CATÉGORIES & MÉTHODE
  // -------------------------------------------------------------------------
  function renderLastPageScope(meta, scope, pageNum, totalPages) {
    const { core, NLG } = deps();
    const { W, M, H, CW, C, esc, FONT_D, FONT_S, wrapSvg, wrapLines, drawLines, interiorMasthead, pageFooter } = core;

    const mh = interiorMasthead(
      meta, scope, String(pageNum).padStart(2, '0'), 'Périmètre &', 'méthodologie',
      'Détail exact de la sélection active, millésimes d’arrêté et règles statistiques', C.neutralAccent, C.neutralTint, null, C.neutralHighlight
    );

    const regEntries = scope.isFR
      ? [['FR', 'France hors Mayotte (17 régions : 13 métropolitaines + 4 DROM)']]
      : scope.selectedRegions.map(code => {
        const r = meta.regions.find(it => it[0] === code);
        return [code, r ? r[1] : code];
      });
    const secEntries = scope.isAllSectors
      ? [['ALL', 'Tous secteurs d’activité (7 grands secteurs GS1–GS7 · 28 branches NA28i)']]
      : scope.selectedSectors.map(code => {
        const s = meta.sectors.find(it => it[0] === code);
        return [code, s ? s[2] : code];
      });

    const maxItems = Math.max(regEntries.length, secEntries.length);
    const listRowH = maxItems === 1 ? 34 : maxItems <= 7 ? 24 : 20;
    const listH = Math.min(350, Math.max(88, 44 + maxItems * listRowH));

    const renderListCard = (x, y, w, h, title, items) => {
      const rowH = Math.min(34, (h - 44) / Math.max(1, items.length));
      const maxL = rowH >= 22 ? 2 : 1;
      const baseY = rowH >= 22 ? 13.0 : rowH * 0.72;
      const rows = items.slice(0, 20).map(([code, name], i) => {
        const ry = y + 36 + i * rowH;
        const nLines = wrapLines(name, w - 86, 7.9, false, maxL);
        return `<rect x="${x + 10}" y="${ry.toFixed(1)}" width="${w - 20}" height="${rowH.toFixed(1)}" fill="${i % 2 === 0 ? C.soft : C.white}"/>`
          + `<text x="${x + 18}" y="${(ry + baseY).toFixed(1)}" font-family="${FONT_D}" font-size="7.7" font-weight="800" fill="${C.blue}">${esc(code)}</text>`
          + drawLines(nLines, x + 70, ry + baseY, 10.2, `font-family="${FONT_S}" font-size="7.9" fill="${C.ink}"`);
      }).join('');
      return `<g>`
        + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
        + `<text x="${x + 14}" y="${y + 21}" font-family="${FONT_D}" font-size="10.2" font-weight="800" fill="${C.ink}">${esc(title)}</text>`
        + `<line x1="${x + 12}" y1="${y + 29}" x2="${x + w - 12}" y2="${y + 29}" stroke="${C.line}"/>`
        + rows + `</g>`;
    };

    const c1 = renderListCard(M, 112, 342, listH, `Territoires retenus (${regEntries.length})`, regEntries);
    const c2 = renderListCard(M + 354, 112, CW - 354, listH, `Secteurs et branches retenus (${secEntries.length})`, secEntries);

    // Tableau synthétique des sources et dates d'arrêté des indicateurs actifs
    const srcY = 112 + listH + 14;
    const activeSources = scope.activeSourcesList || [];
    const sRowH = Math.min(20, Math.max(15.5, 190 / Math.max(1, activeSources.length)));
    const srcTblH = 48 + activeSources.length * sRowH + 6;
    const srcRowsSvg = activeSources.map((s, i) => {
      const ry = srcY + 46 + i * sRowH;
      return `<rect x="${M + 1}" y="${ry.toFixed(1)}" width="${CW - 2}" height="${sRowH.toFixed(1)}" fill="${i % 2 === 0 ? C.soft : C.white}"/>`
        + `<text x="${M + 12}" y="${(ry + sRowH * 0.68).toFixed(1)}" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="${C.ink}">${esc(s.label)}</text>`
        + `<text x="${M + 260}" y="${(ry + sRowH * 0.68).toFixed(1)}" font-family="${FONT_S}" font-size="7.4" fill="${C.muted}">${esc(s.freq)}</text>`
        + `<text x="${M + 335}" y="${(ry + sRowH * 0.68).toFixed(1)}" font-family="${FONT_S}" font-size="7.4" fill="${C.muted}">${esc(s.ventilation)}</text>`
        + `<text x="${M + CW - 12}" y="${(ry + sRowH * 0.68).toFixed(1)}" text-anchor="end" font-family="${FONT_D}" font-size="7.5" font-weight="700" fill="${C.blue}">${esc(s.horizon)}</text>`;
    }).join('');
    const srcTableSvg = `<g>`
      + `<rect x="${M}" y="${srcY}" width="${CW}" height="${srcTblH.toFixed(1)}" rx="12" fill="${C.white}" stroke="${C.line}"/>`
      + `<text x="${M + 14}" y="${srcY + 19}" font-family="${FONT_D}" font-size="9.8" font-weight="800" fill="${C.ink}">Millésimes et sources des indicateurs actifs</text>`
      + `<rect x="${M + 1}" y="${srcY + 25}" width="${CW - 2}" height="20" rx="3" fill="${C.ink}"/>`
      + `<text x="${M + 12}" y="${srcY + 38}" font-family="${FONT_D}" font-size="7.3" font-weight="700" fill="#FFFFFF">Indicateur</text>`
      + `<text x="${M + 260}" y="${srcY + 38}" font-family="${FONT_D}" font-size="7.3" font-weight="700" fill="#FFFFFF">Période</text>`
      + `<text x="${M + 335}" y="${srcY + 38}" font-family="${FONT_D}" font-size="7.3" font-weight="700" fill="#FFFFFF">Ventilation</text>`
      + `<text x="${M + CW - 12}" y="${srcY + 38}" text-anchor="end" font-family="${FONT_D}" font-size="7.3" font-weight="700" fill="#FFFFFF">Dernier point</text>`
      + srcRowsSvg + `</g>`;

    const methY = srcY + srcTblH + 14;
    const methCards = [
      ['Agrégation multi-régions & taux', 'Les effectifs, masses salariales, DPAE, procédures collectives, accords de délais et auto-entrepreneurs sont sommés sans double compte. Les taux d’impayés multi-régions sont pondérés par la masse salariale.'],
      ['Règles CVS & Délais', 'Les séries CVS corrigent la saisonnalité (emploi, MS trim., TRAR). La MS mensuelle étant brute (non CVS), elle n’est analysée qu’en glissement annuel. Durée moyenne des délais : Σ(durée)/Σ(accords).'],
      ['Champ territorial & secteurs', 'Secteur privé régime général, 17 régions hors Mayotte (les agrégats nationaux PCOL et Délais conservent les dossiers non régionalisés conformément aux publications Urssaf).'],
      ['Traçabilité & reproductibilité Studio', `Urssaf Caisse nationale (open.urssaf.fr · Licence ODbL). Clé de partage exacte pour regénérer ce document : ${scope.shareHash || '#r=FR&s=ALL'}`],
    ];
    const availMeth = (H - 46) - methY;
    const mcH = Math.min(118, Math.max(86, (availMeth - 12) / 2));
    const mcW = (CW - 14) / 2;
    const mcSvg = methCards.map(([t, body], idx) => {
      const mx = M + (idx % 2) * (mcW + 14);
      const my = methY + Math.floor(idx / 2) * (mcH + 12);
      return `<g>`
        + `<rect x="${mx}" y="${my}" width="${mcW}" height="${mcH.toFixed(1)}" rx="11" fill="${C.soft}" stroke="${C.line}"/>`
        + `<text x="${mx + 14}" y="${my + 20}" font-family="${FONT_D}" font-size="9.6" font-weight="800" fill="${C.ink}">${esc(t)}</text>`
        + `<line x1="${mx + 14}" y1="${my + 27}" x2="${mx + mcW - 14}" y2="${my + 27}" stroke="${C.line}"/>`
        + drawLines(wrapLines(body, mcW - 28, 8.3, false, 5), mx + 14, my + 43, 12.2, `font-family="${FONT_S}" font-size="8.3" fill="${C.muted}"`)
        + `</g>`;
    }).join('');

    return wrapSvg(mh + c1 + c2 + srcTableSvg + mcSvg + pageFooter(scope, pageNum, totalPages));
  }

  // -------------------------------------------------------------------------
  // ORCHESTRATEUR DYNAMIQUE DES PLANCHES DES 3 CATÉGORIES
  // -------------------------------------------------------------------------
  function buildPages(meta, scope) {
    const { emploi } = deps();
    const inds = new Set(scope.indicators);
    const pages = [
      { id: 'cover', section: 'meta', tocTitle: 'Couverture & synthèse', render: (n, tot) => renderPage1Cover(meta, scope, null) },
    ];

    // Catégorie 01 · Les chiffres du mois
    if (inds.has('ms_mens') || inds.has('trar90') || inds.has('dpae_mens')) {
      pages.push({ id: 'chiffres_trends', section: 'chiffres', tocTitle: 'Chiffres du mois', render: (n, tot) => renderChiffresTrendsPage(meta, scope, n, tot) });
      pages.push({ id: 'chiffres_territ', section: 'chiffres', tocTitle: 'Chiffres · Régions & NACE', render: (n, tot) => renderChiffresTerritPage(meta, scope, n, tot) });
    }

    // Catégorie 02 · Santé des entreprises
    if (inds.has('pcol') || inds.has('delai')) {
      pages.push({ id: 'sante_pcol_delai', section: 'entreprises', tocTitle: 'Procédures & délais', render: (n, tot) => renderSantePcolDelaiPage(meta, scope, n, tot) });
    }
    if (inds.has('dpae_all') || inds.has('trar_3h')) {
      pages.push({ id: 'sante_dpae_trar', section: 'entreprises', tocTitle: 'DPAE & impayés 3h', render: (n, tot) => renderSanteDpaeTrarPage(meta, scope, n, tot) });
    }

    // Catégorie 03 · Conjoncture de l'emploi
    if (inds.has('eff') || inds.has('pay')) {
      const hasEff = inds.has('eff');
      const hasPay = inds.has('pay');
      const hasBoth = hasEff && hasPay;
      const pEmploi = scope.primaryEmploiMetric || 'eff';
      const trendsToc = hasBoth ? 'Emploi & MS · Cycles' : (hasEff ? 'Emploi · Cycles' : 'Masse sal. · Cycles');
      const regToc = hasBoth ? 'Emploi & MS · Rég.' : (hasEff ? 'Emploi · Régions' : 'Masse sal. · Régions');
      const secToc = pEmploi === 'pay' ? 'Masse sal. · Sect.' : 'Emploi · Secteurs';
      const matToc = pEmploi === 'pay' ? 'MS · Matrice & dép.' : 'Emploi · Matrice/Dép';
      pages.push({ id: 'emploi_trends', section: 'emploi', tocTitle: trendsToc, render: (n, tot) => emploi.renderEmploiTrendsPage(meta, scope, n, tot) });
      pages.push({ id: 'emploi_regions', section: 'emploi', tocTitle: regToc, render: (n, tot) => emploi.renderEmploiRegionsPage(meta, scope, n, tot) });
      pages.push({ id: 'emploi_sectors', section: 'emploi', tocTitle: secToc, render: (n, tot) => emploi.renderEmploiSectorsPage(meta, scope, n, tot) });
      if (scope.includeMatrixPage) {
        pages.push({ id: 'emploi_matrix', section: 'emploi', tocTitle: matToc, render: (n, tot) => emploi.renderEmploiMatrixPage(meta, scope, n, tot) });
      }
      if (scope.includeNa28RefPage) {
        const na28TocTitle = hasBoth ? 'Emploi & MS · NA28i'
          : (hasEff ? 'Emploi · NA28i' : 'Masse sal. · NA28i');
        pages.push({ id: 'emploi_na28ref', section: 'emploi', tocTitle: na28TocTitle, render: (n, tot) => emploi.renderEmploiNa28RefPage(meta, scope, n, tot) });
      }
    }
    if (inds.has('auto') || scope.includeDepEffPage) {
      pages.push({ id: 'emploi_dep_auto', section: 'emploi', tocTitle: inds.has('auto') ? 'Indépendants & dép.' : 'Départements', render: (n, tot) => emploi.renderEmploiDepAutoPage(meta, scope, n, tot) });
    }

    pages.push({ id: 'scope', section: 'meta', tocTitle: 'Périmètre & méthode', render: (n, tot) => renderLastPageScope(meta, scope, n, tot) });

    const total = pages.length;
    return pages.map((pg, idx) => ({
      id: pg.id,
      title: pg.tocTitle,
      svg: idx === 0 ? renderPage1Cover(meta, scope, pages) : pg.render(idx + 1, total),
    }));
  }

  globalThis.BarometreSvgPages = { buildPages };
})();
