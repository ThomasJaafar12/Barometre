/* Moteur de données et d'agrégation multi-catégories (sans dépendance DOM) */
(() => {
  'use strict';

  const CFG = globalThis.BarometreConfig;
  const loadedScripts = new Set();
  const loadingPromises = new Map();

  function normSearch(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function pctDiff(cur, prev) {
    if (cur == null || prev == null || !Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null;
    return ((cur - prev) / Math.abs(prev)) * 100;
  }

  function absDiff(cur, prev) {
    if (cur == null || prev == null || !Number.isFinite(cur) || !Number.isFinite(prev)) return null;
    return cur - prev;
  }

  function arrGet(arr, idx) {
    if (!arr || idx < 0 || idx >= arr.length) return null;
    return arr[idx];
  }

  function numVal(pt) {
    if (pt == null) return null;
    return Array.isArray(pt) ? pt[0] : pt;
  }

  /** Charge dynamiquement un script JS une seule fois (shards de données ou moteur PDF). */
  function loadScript(relPath) {
    if (loadedScripts.has(relPath)) return Promise.resolve();
    if (loadingPromises.has(relPath)) return loadingPromises.get(relPath);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = relPath;
      s.async = true;
      s.onload = () => { loadedScripts.add(relPath); loadingPromises.delete(relPath); resolve(); };
      s.onerror = () => { loadingPromises.delete(relPath); reject(new Error(`Impossible de charger ${relPath}`)); };
      document.head.appendChild(s);
    });
    loadingPromises.set(relPath, p);
    return p;
  }

  /** Crée un objet d'état par défaut (utilisable en autonomie hors interface Studio). */
  function createDefaultState(overrides = {}) {
    return {
      regions: new Set(['FR']),
      sectors: new Set(['ALL']),
      indicators: new Set(CFG.ALL_INDICATORS),
      showSeasonal: true,
      optMatrix: true,
      optNa28Ref: true,
      ...overrides,
    };
  }

  function effectiveRegions(meta, state) {
    const valid = new Set(meta.regions.slice(1).map(r => r[0]));
    if (state.regions.has('FR') || state.regions.size === 0) return ['FR'];
    const picked = Array.from(state.regions).filter(c => valid.has(c));
    return picked.length ? picked.sort() : ['FR'];
  }

  function effectiveSectors(meta, state) {
    const valid = new Set(meta.sectors.slice(1).map(s => s[0]));
    if (state.sectors.has('ALL') || state.sectors.size === 0) return ['ALL'];
    const raw = Array.from(state.sectors).filter(c => valid.has(c));
    if (!raw.length) return ['ALL'];
    const parentMap = new Map(meta.sectors.map(s => [s[0], s[3]]));
    const gsSelected = new Set(raw.filter(c => c.startsWith('GS')));
    const dedup = raw.filter(c => !parentMap.get(c) || !gsSelected.has(parentMap.get(c)));
    const orderMap = new Map(meta.sectors.map((s, idx) => [s[0], idx]));
    return dedup.sort((a, b) => (orderMap.get(a) ?? 999) - (orderMap.get(b) ?? 999));
  }

  function orderedActiveIndicators(state) {
    const picked = CFG.ALL_INDICATORS.filter(k => state.indicators.has(k));
    return picked.length ? picked : [...CFG.ALL_INDICATORS];
  }

  function isDefaultConfig(meta, state) {
    const regs = effectiveRegions(meta, state);
    const secs = effectiveSectors(meta, state);
    const inds = CFG.ALL_INDICATORS.filter(k => state.indicators.has(k));
    return regs.length === 1 && regs[0] === 'FR'
      && secs.length === 1 && secs[0] === 'ALL'
      && inds.length === CFG.ALL_INDICATORS.length
      && state.showSeasonal && state.optMatrix && state.optNa28Ref;
  }

  function buildHashParams(meta, state) {
    const regs = effectiveRegions(meta, state);
    const secs = effectiveSectors(meta, state);
    const inds = CFG.ALL_INDICATORS.filter(k => state.indicators.has(k));
    const params = new URLSearchParams();
    params.set('r', regs.join(','));
    params.set('s', secs.join(','));
    params.set('i', inds.length === CFG.ALL_INDICATORS.length ? 'ALL' : inds.join(','));
    if (!state.optMatrix) params.set('m', '0');
    if (!state.optNa28Ref) params.set('n', '0');
    if (!state.showSeasonal) params.set('b', '0');
    return params.toString();
  }

  function parseHash(meta, state, rawHash = null) {
    const raw = String(rawHash != null ? rawHash : (globalThis.location?.hash || '')).replace(/^#/, '');
    if (!raw) return false;
    const p = new URLSearchParams(raw);
    const validReg = new Set(meta.regions.map(r => r[0]));
    const validSec = new Set(meta.sectors.map(s => s[0]));
    const validInd = new Set(CFG.ALL_INDICATORS);

    if (p.has('r')) {
      const rVals = p.get('r').split(',').map(s => s.trim()).filter(s => validReg.has(s));
      if (rVals.includes('FR') || !rVals.length) state.regions = new Set(['FR']);
      else state.regions = new Set(rVals);
    }
    if (p.has('s')) {
      const sVals = p.get('s').split(',').map(s => s.trim()).filter(s => validSec.has(s));
      if (sVals.includes('ALL') || !sVals.length) state.sectors = new Set(['ALL']);
      else {
        state.sectors = new Set(sVals);
        state.sectors = new Set(effectiveSectors(meta, state));
      }
    }
    if (p.has('i')) {
      const rawI = p.get('i').trim();
      if (rawI === 'ALL') {
        state.indicators = new Set(CFG.ALL_INDICATORS);
      } else {
        const iVals = rawI.split(',').map(s => s.trim()).filter(s => validInd.has(s));
        if (iVals.length) state.indicators = new Set(iVals);
      }
    }
    if (p.has('m')) state.optMatrix = p.get('m') !== '0';
    if (p.has('n')) state.optNa28Ref = p.get('n') !== '0';
    if (p.has('b')) state.showSeasonal = p.get('b') !== '0';
    return true;
  }

  // -------------------------------------------------------------------------
  // UTILITAIRES DE FILTRAGE SECTORIEL MULTI-NOMENCLATURES
  // -------------------------------------------------------------------------
  function expandSectorScope(meta, secCodes) {
    const isAll = secCodes.includes('ALL');
    const activeGs = new Set();
    const activeNa28 = new Set();
    const parentMap = new Map(meta.sectors.map(s => [s[0], s[3]]));

    if (isAll) {
      meta.sectors.slice(1).forEach(s => {
        if (s[0].startsWith('GS')) activeGs.add(s[0]);
        else activeNa28.add(s[0]);
      });
    } else {
      for (const sc of secCodes) {
        if (sc.startsWith('GS')) {
          activeGs.add(sc);
          meta.sectors.filter(s => s[3] === sc).forEach(s => activeNa28.add(s[0]));
        } else {
          activeNa28.add(sc);
          const par = parentMap.get(sc);
          if (par) activeGs.add(par);
        }
      }
    }

    // Mapping vers NACE 17 (pour pcol et delai)
    const activeN17 = new Set();
    const n17Gs = meta.nace17ToGs || {};
    const n17Na = meta.nace17ToNa28 || {};
    if (isAll) {
      Object.keys(n17Gs).forEach(k => activeN17.add(k));
    } else {
      for (const n17 of Object.keys(n17Gs)) {
        const gsList = n17Gs[n17] || [];
        const naList = n17Na[n17] || [];
        const hitGs = gsList.some(g => activeGs.has(g));
        const hitNa = naList.some(na => activeNa28.has(na));
        const exactMatch = secCodes.some(sc => sc.startsWith('GS') ? gsList.includes(sc) : naList.includes(sc));
        if (exactMatch || (!naList.length && hitGs) || (hitNa && gsList.every(g => !secCodes.includes(g)))) {
          activeN17.add(n17);
        }
      }
    }

    // Mapping vers NACE 5 départementale
    const activeN5 = new Set();
    if (isAll) {
      ['industries', 'industrie-agriculture', 'btp', 'commerce', 'hcr', 'autres-services'].forEach(k => activeN5.add(k));
    } else {
      if (activeGs.has('GS1')) { activeN5.add('industries'); activeN5.add('industrie-agriculture'); }
      if (activeGs.has('GS2')) activeN5.add('btp');
      if (activeGs.has('GS3')) activeN5.add('commerce');
      if (activeGs.has('GS4')) activeN5.add('hcr');
      if (activeGs.has('GS5') || activeGs.has('GS6') || activeGs.has('GS7')) activeN5.add('autres-services');
    }

    return { isAll, activeGs, activeNa28, activeN17, activeN5 };
  }

  // -------------------------------------------------------------------------
  // MOTEUR D'AGRÉGATION 1 : CONJONCTURE DE L'EMPLOI SALARIÉ (CVS / BRUT)
  // -------------------------------------------------------------------------
  function sumPairTuple(tuples) {
    let e = 0, m = 0, cnt = 0;
    for (const tp of tuples) {
      if (!tp) continue;
      if (tp[0] != null) e += tp[0];
      if (tp[1] != null) m += tp[1];
      cnt++;
    }
    if (!cnt) return [null, null];
    return [e, m];
  }

  function sumSnapshot(meta, regCodes, secCodes) {
    const snap = meta.snapshot;
    const regs = regCodes.includes('FR') ? ['FR'] : regCodes;
    const secs = secCodes.includes('ALL') ? ['ALL'] : secCodes;
    const keys = ['cur', 'q1', 'y1', 'y19', 'y98', 'annCur', 'annPrev', 't2Seas'];
    const out = {};
    keys.forEach((k, kIdx) => {
      const tuples = [];
      for (const rc of regs) {
        const regSnap = snap[rc];
        if (!regSnap) continue;
        for (const sc of secs) {
          const cell = regSnap[sc];
          if (cell && cell[kIdx]) tuples.push(cell[kIdx]);
        }
      }
      out[k] = sumPairTuple(tuples);
    });
    return out;
  }

  function buildAggHistory(meta, regCodes, secCodes) {
    const H = globalThis.BAROMETRE_HISTORY || {};
    const regs = regCodes.includes('FR') ? ['FR'] : regCodes;
    const secs = secCodes.includes('ALL') ? ['ALL'] : secCodes;
    const n = meta.dates.length;
    const available = regs.every(rc => Boolean(H[rc]));
    const hist = new Array(n);
    if (!available) {
      for (let i = 0; i < n; i++) hist[i] = { effCvs: null, msCvs: null, effBrut: null, msBrut: null };
      return hist;
    }
    for (let i = 0; i < n; i++) {
      let ec = 0, mc = 0, eb = 0, mb = 0;
      let hasE = false, hasM = false, hasEb = false, hasMb = false;
      for (const rc of regs) {
        const regH = H[rc];
        if (!regH) continue;
        for (const sc of secs) {
          const pt = regH[sc]?.[i];
          if (!pt) continue;
          if (pt[0] != null) { ec += pt[0]; hasE = true; }
          if (pt[1] != null) { mc += pt[1]; hasM = true; }
          if (pt[2] != null) { eb += pt[2]; hasEb = true; }
          if (pt[3] != null) { mb += pt[3]; hasMb = true; }
        }
      }
      const effCvs = hasE ? ec : null;
      const msCvs = hasM ? mc : null;
      hist[i] = { effCvs, msCvs, effBrut: hasEb ? eb : null, msBrut: hasMb ? mb : null };
    }
    return hist;
  }

  function computeMetricPack(agg, totAgg = null) {
    const ec = agg.cur[0], eq1 = agg.q1[0], ey1 = agg.y1[0], ey19 = agg.y19[0];
    const mc = agg.cur[1], mq1 = agg.q1[1], my1 = agg.y1[1], my19 = agg.y19[1];

    const seasEffT2 = (agg.t2Seas && agg.t2Seas[0] > 0 && agg.t2Seas[1] != null)
      ? pctDiff(agg.t2Seas[1], agg.t2Seas[0]) : null;

    return {
      eff: {
        cur: ec, q1: eq1, y1: ey1, y19: ey19,
        vtPct: pctDiff(ec, eq1), vtDiff: absDiff(ec, eq1),
        gaPct: pctDiff(ec, ey1), gaDiff: absDiff(ec, ey1),
        vs19Pct: pctDiff(ec, ey19), vs19Diff: absDiff(ec, ey19),
        part: (totAgg && totAgg.cur[0] > 0 && ec != null) ? (ec / totAgg.cur[0]) * 100 : null,
        seasT2GapPct: seasEffT2,
      },
      pay: {
        cur: mc, q1: mq1, y1: my1, y19: my19,
        annCur: agg.annCur[1], annPrev: agg.annPrev[1],
        annGaPct: pctDiff(agg.annCur[1], agg.annPrev[1]),
        vtPct: pctDiff(mc, mq1), vtDiff: absDiff(mc, mq1),
        gaPct: pctDiff(mc, my1), gaDiff: absDiff(mc, my1),
        vs19Pct: pctDiff(mc, my19),
        part: (totAgg && totAgg.cur[1] > 0 && mc != null) ? (mc / totAgg.cur[1]) * 100 : null,
      },
    };
  }

  function buildEmploiBlock(meta, regCodes, secCodes, NLG, state) {
    const isFR = regCodes.length === 1 && regCodes[0] === 'FR';
    const isAllSectors = secCodes.length === 1 && secCodes[0] === 'ALL';

    const mainAgg = sumSnapshot(meta, regCodes, secCodes);
    const frSecAgg = sumSnapshot(meta, ['FR'], secCodes);
    const mainKpis = computeMetricPack(mainAgg, frSecAgg);
    const history = buildAggHistory(meta, regCodes, secCodes);

    const n = meta.dates.length;
    const recent8 = [];
    for (let i = Math.max(0, n - 8); i < n; i++) {
      const h = history[i];
      const hp1 = i >= 1 ? history[i - 1] : null;
      const hy1 = i >= 4 ? history[i - 4] : null;
      recent8.push({
        date: meta.dates[i],
        period: NLG.quarterLabel(meta.dates[i]),
        effCvs: h.effCvs,
        effVt: pctDiff(h.effCvs, hp1?.effCvs),
        effGa: pctDiff(h.effCvs, hy1?.effCvs),
        msCvs: h.msCvs,
        msVt: pctDiff(h.msCvs, hp1?.msCvs),
        msGa: pctDiff(h.msCvs, hy1?.msCvs),
      });
    }

    const regionRows = meta.regions.slice(1).map(([code, name, sigle, isDrom]) => {
      const agg = sumSnapshot(meta, [code], secCodes);
      return { code, name, sigle, isDrom, isTotal: false, ...computeMetricPack(agg, frSecAgg) };
    });
    const frTotalRow = {
      code: 'FR', name: 'France hors Mayotte', sigle: 'FR', isDrom: false, isTotal: true,
      ...computeMetricPack(frSecAgg, frSecAgg),
    };
    const regionRowsWithTotal = [...regionRows, frTotalRow];

    const gsMeta = meta.sectors
      .filter(s => !s[3] && s[0] !== 'ALL')
      .map(([code, raw, short]) => ({ code, raw, short }));

    const regAllAgg = sumSnapshot(meta, regCodes, ['ALL']);
    const gsRows = gsMeta.map(g => {
      const agg = sumSnapshot(meta, regCodes, [g.code]);
      return { ...g, ...computeMetricPack(agg, regAllAgg) };
    });

    let targetNaCodes;
    if (isAllSectors) {
      targetNaCodes = meta.sectors.filter(s => s[3] !== null);
    } else {
      const selSet = new Set(secCodes);
      targetNaCodes = meta.sectors.filter(s => s[3] !== null && (selSet.has(s[0]) || selSet.has(s[3])));
    }
    const na28Rows = targetNaCodes.map(([code, , cleanLabel, parent]) => {
      const agg = sumSnapshot(meta, regCodes, [code]);
      return { code, cleanLabel, parent, isTotal: false, ...computeMetricPack(agg, mainAgg) };
    });
    const naTotalRow = {
      code: 'TOTAL',
      cleanLabel: isAllSectors ? 'Ensemble du secteur privé' : 'Total du périmètre actif',
      parent: null,
      isTotal: true,
      ...mainKpis,
    };

    const trajStart = Math.max(0, meta.dates.indexOf('2019-12-31'));
    const gsTrajDates = meta.dates.slice(trajStart);
    const gsTraj = gsMeta.map(g => {
      const gh = buildAggHistory(meta, regCodes, [g.code]).slice(trajStart);
      const base = gh[0]?.effCvs;
      return {
        code: g.code,
        short: g.short,
        vals: gh.map(pt => (base > 0 && pt.effCvs != null) ? (pt.effCvs / base) * 100 : null),
      };
    });

    const inds = state.indicators;
    const primaryEmploiMetric = inds.has('eff') ? 'eff' : (inds.has('pay') ? 'pay' : 'eff');

    const regionLeader = [...regionRows].filter(r => Number.isFinite(r[primaryEmploiMetric].gaPct))
      .sort((a, b) => b[primaryEmploiMetric].gaPct - a[primaryEmploiMetric].gaPct)[0] || null;
    const regionTrailer = [...regionRows].filter(r => Number.isFinite(r[primaryEmploiMetric].gaPct))
      .sort((a, b) => a[primaryEmploiMetric].gaPct - b[primaryEmploiMetric].gaPct)[0] || null;

    const gsLeader = [...gsRows].filter(r => Number.isFinite(r[primaryEmploiMetric].gaPct))
      .sort((a, b) => b[primaryEmploiMetric].gaPct - a[primaryEmploiMetric].gaPct)[0] || null;
    const gsTrailer = [...gsRows].filter(r => Number.isFinite(r[primaryEmploiMetric].gaPct))
      .sort((a, b) => a[primaryEmploiMetric].gaPct - b[primaryEmploiMetric].gaPct)[0] || null;

    const naLeader = [...na28Rows].filter(r => Number.isFinite(r[primaryEmploiMetric].gaPct))
      .sort((a, b) => b[primaryEmploiMetric].gaPct - a[primaryEmploiMetric].gaPct)[0] || null;
    const naTrailer = [...na28Rows].filter(r => Number.isFinite(r[primaryEmploiMetric].gaPct))
      .sort((a, b) => a[primaryEmploiMetric].gaPct - b[primaryEmploiMetric].gaPct)[0] || null;

    const matrixRegs = isFR ? meta.regions.slice(1) : meta.regions.filter(r => regCodes.includes(r[0]));
    const idxP = primaryEmploiMetric === 'eff' ? 0 : 1;
    const regNameByCode = new Map(meta.regions.slice(1).map(r => [r[0], r[1]]));

    const matrix = matrixRegs.map(([rc, rname, sigle]) => {
      const regAll = sumSnapshot(meta, [rc], ['ALL']);
      const cells = {};
      for (const g of gsMeta) {
        const cAgg = sumSnapshot(meta, [rc], [g.code]);
        const gaPct = pctDiff(cAgg.cur[idxP], cAgg.y1[idxP]);
        const regShare = (regAll.cur[idxP] > 0 && cAgg.cur[idxP] != null) ? cAgg.cur[idxP] / regAll.cur[idxP] : null;
        const frGs = sumSnapshot(meta, ['FR'], [g.code]);
        const frAll = sumSnapshot(meta, ['FR'], ['ALL']);
        const natShare = (frAll.cur[idxP] > 0 && frGs.cur[idxP] != null) ? frGs.cur[idxP] / frAll.cur[idxP] : null;
        const lq = (regShare != null && natShare != null && natShare > 0) ? regShare / natShare : null;
        cells[g.code] = { gaPct, lq, cur: cAgg.cur[idxP] };
      }
      const totGa = pctDiff(regAll.cur[idxP], regAll.y1[idxP]);
      return { code: rc, name: rname, sigle, isTotal: false, totalGaPct: totGa, cells };
    });

    const natCells = {};
    const frAll = sumSnapshot(meta, ['FR'], ['ALL']);
    for (const g of gsMeta) {
      const frGs = sumSnapshot(meta, ['FR'], [g.code]);
      natCells[g.code] = {
        gaPct: pctDiff(frGs.cur[idxP], frGs.y1[idxP]),
        lq: 1.0,
        cur: frGs.cur[idxP],
      };
    }
    matrix.push({
      code: 'FR', name: 'France hors Mayotte', sigle: 'FR', isTotal: true,
      totalGaPct: pctDiff(frAll.cur[idxP], frAll.y1[idxP]),
      cells: natCells,
    });

    const exposed = [];
    for (const row of matrix.filter(r => !r.isTotal)) {
      for (const g of gsMeta) {
        const c = row.cells[g.code];
        if (c && Number.isFinite(c.gaPct) && Number.isFinite(c.lq) && c.lq >= 1.25 && c.gaPct < 0) {
          exposed.push({ reg: row.name, sigle: row.sigle, gs: g.code, gsShort: g.short, gaPct: c.gaPct, lq: c.lq });
        }
      }
    }
    exposed.sort((a, b) => a.gaPct - b.gaPct);

    const activeMergeCodes = isFR
      ? Object.keys(meta.mergedRegions)
      : regCodes.filter(c => meta.mergedRegions[c]);
    const mergedOldGroups = activeMergeCodes.map(rc => {
      const regRow = regionRows.find(r => r.code === rc);
      const items = (meta.mergedRegions[rc] || []).map(([oc, oname]) => {
        const tuples = secCodes.map(sc => meta.oldSnap[oc]?.[sc]).filter(Boolean);
        let ec = 0, mc = 0, ey = 0, my = 0;
        for (const tp of tuples) { ec += tp[0] || 0; mc += tp[1] || 0; ey += tp[2] || 0; my += tp[3] || 0; }
        const ga = primaryEmploiMetric === 'eff' ? pctDiff(ec, ey) : pctDiff(mc, my);
        return { code: oc, name: oname, cur: primaryEmploiMetric === 'eff' ? ec : mc, gaPct: ga };
      });
      return {
        regCode: rc,
        regName: regNameByCode.get(rc) || rc,
        regGa: regRow ? regRow[primaryEmploiMetric].gaPct : null,
        items,
      };
    });

    return {
      kpis: mainKpis,
      history,
      recent8,
      regionRows: regionRowsWithTotal,
      regionLeader,
      regionTrailer,
      gsMeta,
      gsRows,
      gsLeader,
      gsTrailer,
      gsTrajDates,
      gsTraj,
      na28Rows,
      naTotalRow,
      naLeader,
      naTrailer,
      matrix,
      matrixExposed: exposed,
      mergedOldGroups,
      primaryEmploiMetric,
    };
  }

  // -------------------------------------------------------------------------
  // MOTEUR D'AGRÉGATION 2 : CATÉGORIE 01 — LES CHIFFRES DU MOIS
  // -------------------------------------------------------------------------
  function computeWeightedTrarSeries(meta, C1, regCodes, secScope, isFR) {
    const tr = C1.trar;
    const dates = tr.dates;
    const [i0, i30, i90] = tr.latestIdx;
    const allRegs = meta.regions.slice(1).map(r => r[0]);
    const targetRegs = isFR ? allRegs : regCodes;

    // Poids CVS masse salariale par région
    const regWeights = {};
    let sumRegW = 0;
    for (const rc of targetRegs) {
      const w = sumSnapshot(meta, [rc], ['ALL']).cur[1] || 0;
      regWeights[rc] = w;
      sumRegW += w;
    }

    const computeAllSectorPoint = (tIdx, hIdx) => {
      if (isFR) return tr.allSeries.FR?.[tIdx]?.[hIdx] ?? null;
      if (targetRegs.length === 1) return tr.allSeries[targetRegs[0]]?.[tIdx]?.[hIdx] ?? null;
      let acc = 0, wAcc = 0;
      for (const rc of targetRegs) {
        const v = tr.allSeries[rc]?.[tIdx]?.[hIdx];
        const w = regWeights[rc] || 1;
        if (Number.isFinite(v)) { acc += v * w; wAcc += w; }
      }
      return wAcc > 0 ? acc / wAcc : null;
    };

    const series0 = dates.map((_, ti) => (ti <= i0 ? computeAllSectorPoint(ti, 0) : null));
    const series30 = dates.map((_, ti) => (ti <= i30 ? computeAllSectorPoint(ti, 1) : null));
    const series90 = dates.map((_, ti) => (ti <= i90 ? computeAllSectorPoint(ti, 2) : null));

    // Valeur actuelle selon le filtre sectoriel actif (pondération exacte regNace28 par MS CVS)
    const weightedRegNa = (regsList, naList, slot) => {
      let acc = 0, wAcc = 0;
      for (const rc of regsList) {
        const rMap = tr.regNace28[rc] || {};
        for (const na of naList) {
          const tuple = rMap[na];
          if (!tuple || !Number.isFinite(tuple[slot])) continue;
          const w = sumSnapshot(meta, [rc], [na]).cur[1] || 0;
          if (w > 0) { acc += tuple[slot] * w; wAcc += w; }
        }
      }
      return wAcc > 0 ? acc / wAcc : null;
    };

    let j0Cur = series0[i0];
    let j30Cur = series30[i30];
    let j90Cur = series90[i90];
    let y0 = absDiff(series0[i0], arrGet(series0, i0 - 12));
    let y30 = absDiff(series30[i30], arrGet(series30, i30 - 12));
    let y90 = absDiff(series90[i90], arrGet(series90, i90 - 12));
    const mom90 = absDiff(series90[i90], arrGet(series90, i90 - 1));

    if (!secScope.isAll && secScope.activeNa28.size > 0) {
      const naList = Array.from(secScope.activeNa28);
      const sJ0 = weightedRegNa(targetRegs, naList, 0);
      const sJ30 = weightedRegNa(targetRegs, naList, 1);
      const sJ90 = weightedRegNa(targetRegs, naList, 2);
      const sY0 = weightedRegNa(targetRegs, naList, 3);
      const sY30 = weightedRegNa(targetRegs, naList, 4);
      const sY90 = weightedRegNa(targetRegs, naList, 5);
      if (Number.isFinite(sJ90)) { j90Cur = sJ90; y90 = sY90 ?? y90; }
      if (Number.isFinite(sJ30)) { j30Cur = sJ30; y30 = sY30 ?? y30; }
      if (Number.isFinite(sJ0)) { j0Cur = sJ0; y0 = sY0 ?? y0; }
    }

    const regSnapJ90 = (rc) => {
      if (secScope.isAll) {
        const cur = tr.allSeries[rc]?.[i90]?.[2] ?? null;
        const y1 = tr.allSeries[rc]?.[i90 - 12]?.[2] ?? null;
        return { j90: cur, y90: absDiff(cur, y1) };
      }
      const naList = Array.from(secScope.activeNa28);
      const cur = weightedRegNa([rc], naList, 2);
      const yDiff = weightedRegNa([rc], naList, 5);
      return { j90: cur ?? tr.allSeries[rc]?.[i90]?.[2] ?? null, y90: yDiff ?? null };
    };

    return {
      dates, d0: dates[i0], d30: dates[i30], d90: dates[i90],
      i0, i30, i90,
      j0Cur, j30Cur, j90Cur, y0, y30, y90, mom90,
      series0, series30, series90,
      regSnapJ90, weightedRegNa, sumRegW,
    };
  }

  function buildChiffresBlock(meta, regCodes, secScope, regionShortLabel, trarComp, NLG, state) {
    const C1 = globalThis.BAROMETRE_CAT_CHIFFRES;
    if (!C1) return null;
    const inds = state.indicators;
    const isFR = regCodes.length === 1 && regCodes[0] === 'FR';
    const allRegs = meta.regions.slice(1).map(r => r[0]);
    const targetRegs = isFR ? ['FR'] : regCodes;

    // 1. Masse salariale mensuelle brute
    let msMens = null;
    const msDates = C1.ms_mens.dates;
    const msSumAt = (regsList, idx) => {
      let acc = 0, ok = false;
      for (const rc of regsList) {
        const v = C1.ms_mens.series[rc]?.[idx];
        if (v != null) { acc += v; ok = true; }
      }
      return ok ? acc : null;
    };
    const msSeries = msDates.map((_, idx) => msSumAt(targetRegs, idx));
    const msLastIdx = msDates.length - 1;
    const msCur = msSeries[msLastIdx];
    const msPrevYear = arrGet(msSeries, msLastIdx - 12);
    const msYoy = pctDiff(msCur, msPrevYear);
    const msYoyDiff = absDiff(msCur, msPrevYear);
    if (inds.has('ms_mens')) {
      msMens = {
        date: msDates[msLastIdx],
        cur: msCur,
        yoyPct: msYoy,
        yoyDiff: msYoyDiff,
        dates: msDates,
        series: msSeries,
      };
    }

    // 2. Impayés à 90j (CVS)
    let trar90 = null;
    if (inds.has('trar90') && trarComp) {
      trar90 = {
        date: trarComp.d90,
        cur: trarComp.j90Cur,
        momPt: trarComp.mom90,
        yoyPt: trarComp.y90,
        dates: trarComp.dates.slice(0, trarComp.i90 + 1),
        series: trarComp.series90.slice(0, trarComp.i90 + 1),
      };
    }

    // 3. DPAE mensuelles > 1 mois
    let dpaeMens = null;
    const dmDates = isFR ? C1.dpae_mens.frDates : C1.dpae_mens.regDates;
    const dmAt = (regsList, idx) => {
      if (regsList.length === 1 && regsList[0] === 'FR') {
        const t = C1.dpae_mens.fr[idx];
        return t ? [...t] : [null, null, null];
      }
      let tot = 0, cdi = 0, cddl = 0, ok = false;
      for (const rc of regsList) {
        const t = C1.dpae_mens.regions[rc]?.[idx];
        if (t) { tot += t[0] || 0; cdi += t[1] || 0; cddl += t[2] || 0; ok = true; }
      }
      return ok ? [tot, cdi, cddl] : [null, null, null];
    };
    const dmTuples = dmDates.map((_, idx) => dmAt(targetRegs, idx));
    const dmLast = dmDates.length - 1;
    const dmCurTuple = dmTuples[dmLast] || [null, null, null];
    const dmMom = pctDiff(dmCurTuple[0], dmTuples[dmLast - 1]?.[0]);
    const dmYoy = pctDiff(dmCurTuple[0], dmTuples[dmLast - 12]?.[0]);
    if (inds.has('dpae_mens')) {
      dpaeMens = {
        date: dmDates[dmLast],
        cur: dmCurTuple[0],
        cdi: dmCurTuple[1],
        cddlong: dmCurTuple[2],
        momPct: dmMom,
        yoyPct: dmYoy,
        dates: dmDates,
        cdiSeries: dmTuples.map(t => t[1]),
        cddSeries: dmTuples.map(t => t[2]),
      };
    }

    // 4. Suivi mensuel récent aligné par mois YYYY-MM-01
    const monthSet = new Set();
    if (msMens) msMens.dates.slice(-10).forEach(d => monthSet.add(d));
    if (trar90) trar90.dates.slice(-10).forEach(d => monthSet.add(d));
    if (dpaeMens) dpaeMens.dates.slice(-10).forEach(d => monthSet.add(d));
    const sortedMonths = Array.from(monthSet).sort().slice(-12);

    const msIdxByDate = new Map(msDates.map((d, i) => [d, i]));
    const trIdxByDate = trarComp ? new Map(trarComp.dates.map((d, i) => [d, i])) : new Map();
    const dmIdxByDate = new Map(dmDates.map((d, i) => [d, i]));

    const recentMonths = sortedMonths.map(m => {
      const mi = msIdxByDate.get(m);
      const msVal = mi != null ? msSeries[mi] : null;
      const msY = mi != null && mi >= 12 ? pctDiff(msSeries[mi], msSeries[mi - 12]) : null;

      const ti = trIdxByDate.get(m);
      const trVal = (ti != null && trarComp && ti <= trarComp.i90) ? trarComp.series90[ti] : null;
      const trY = (ti != null && trarComp && ti <= trarComp.i90 && ti >= 12) ? absDiff(trarComp.series90[ti], trarComp.series90[ti - 12]) : null;

      const di = dmIdxByDate.get(m);
      const dmT = di != null ? dmTuples[di] : null;
      const dmY = di != null && di >= 12 ? pctDiff(dmT?.[0], dmTuples[di - 12]?.[0]) : null;

      return {
        month: m,
        ms: msVal, msYoy: msY,
        trar: trVal, trarYoy: trY,
        dpae: dmT?.[0] ?? null, cdi: dmT?.[1] ?? null, dpaeYoy: dmY,
      };
    });

    // 5. Tableau comparatif des 17 régions + France
    const dmRegDates = C1.dpae_mens.regDates;
    const dmRegLast = dmRegDates.length - 1;
    const regionTable = meta.regions.slice(1).map(([rc, name, sigle]) => {
      const msC = msSumAt([rc], msLastIdx);
      const msP12 = msSumAt([rc], msLastIdx - 12);
      const trR = trarComp ? trarComp.regSnapJ90(rc) : { j90: null, y90: null };
      const dmT = C1.dpae_mens.regions[rc]?.[dmRegLast] || [null, null, null];
      const dmT12 = C1.dpae_mens.regions[rc]?.[dmRegLast - 12] || [null, null, null];
      return {
        code: rc, name, sigle, isTotal: false,
        ms: msC, msYoy: pctDiff(msC, msP12),
        trar: trR.j90, trarYoy: trR.y90,
        dpae: dmT[0], cdiShare: dmT[0] > 0 ? (dmT[1] / dmT[0]) * 100 : null,
        dpaeYoy: pctDiff(dmT[0], dmT12[0]),
      };
    });
    const frDmCur = C1.dpae_mens.fr[C1.dpae_mens.fr.length - 1];
    const frDm12 = C1.dpae_mens.fr[C1.dpae_mens.fr.length - 13];
    const msFrC = C1.ms_mens.series.FR[msLastIdx];
    regionTable.push({
      code: 'FR', name: 'France hors Mayotte', sigle: 'FR', isTotal: true,
      ms: msFrC,
      msYoy: pctDiff(msFrC, C1.ms_mens.series.FR[msLastIdx - 12]),
      trar: trarComp ? trarComp.dates && C1.trar.allSeries.FR[trarComp.i90]?.[2] : null,
      trarYoy: trarComp ? absDiff(C1.trar.allSeries.FR[trarComp.i90]?.[2], C1.trar.allSeries.FR[trarComp.i90 - 12]?.[2]) : null,
      dpae: frDmCur?.[0] ?? null,
      cdiShare: frDmCur?.[0] > 0 ? (frDmCur[1] / frDmCur[0]) * 100 : null,
      dpaeYoy: pctDiff(frDmCur?.[0], frDm12?.[0]),
    });

    // 6. Barres sectorielles TRAR (NACE 88 au national Tous secteurs, ou NA28i pondérées sinon)
    let trarSectorBars = [];
    let trarSectorTitle = 'Secteurs NACE 88 les plus exposés aux impayés à 90 jours (CVS)';
    if (trarComp) {
      if (isFR && secScope.isAll) {
        trarSectorBars = [...C1.trar.nace88]
          .filter(it => Number.isFinite(it[4]))
          .sort((a, b) => b[4] - a[4])
          .slice(0, 14)
          .map(it => ({ code: it[0], label: `${it[0]} · ${it[1]}`, j90: it[4], y90: it[7], isSel: false }));
      } else {
        const naBranches = meta.sectors.filter(s => s[3] !== null);
        const regsList = isFR ? allRegs : regCodes;
        trarSectorBars = naBranches.map(([naCode, , cleanLabel]) => {
          const j90 = trarComp.weightedRegNa(regsList, [naCode], 2);
          const y90 = trarComp.weightedRegNa(regsList, [naCode], 5);
          return {
            code: naCode,
            label: `${naCode} · ${cleanLabel}`,
            j90, y90,
            isSel: !secScope.isAll && secScope.activeNa28.has(naCode),
          };
        })
          .filter(r => Number.isFinite(r.j90))
          .sort((a, b) => (Number(b.isSel) - Number(a.isSel)) || (b.j90 - a.j90))
          .slice(0, 14);
        trarSectorTitle = `Branches NA28i — taux d’impayés +90j CVS (${regionShortLabel})`;
      }
    }

    const msLeader = [...regionTable.filter(r => !r.isTotal && Number.isFinite(r.msYoy))]
      .sort((a, b) => b.msYoy - a.msYoy)[0] || null;
    const trarRiskTop = [...trarSectorBars].sort((a, b) => (b.j90 ?? -1) - (a.j90 ?? -1))[0] || null;

    const availDates = [msMens?.date, trar90?.date, dpaeMens?.date].filter(Boolean).sort();
    const periodText = availDates.length
      ? `${NLG.fmtMonthShort(availDates[availDates.length - 1])}`
      : 'Mensuel';

    return {
      periodText,
      msMens,
      trar90,
      dpaeMens,
      recentMonths,
      regionTable,
      trarSectorBars,
      trarSectorTitle,
      trarRiskTop,
      msLeader,
    };
  }

  // -------------------------------------------------------------------------
  // MOTEUR D'AGRÉGATION 3 : CATÉGORIE 02 — SANTÉ DES ENTREPRISES & TRAR 3H
  // -------------------------------------------------------------------------
  function buildEntreprisesBlock(meta, regCodes, secScope, trarComp, NLG, state) {
    const C2 = globalThis.BAROMETRE_CAT_ENTREPRISES;
    const C3 = globalThis.BAROMETRE_CAT_EMPLOI_EXT;
    const C1 = globalThis.BAROMETRE_CAT_CHIFFRES;
    const inds = state.indicators;
    const isFR = regCodes.length === 1 && regCodes[0] === 'FR';
    const allRegs = meta.regions.slice(1).map(r => r[0]);
    const targetRegs = isFR ? ['FR'] : regCodes;

    // 1. Procédures collectives (PCOL)
    let pcol = null;
    if (C2?.pcol && inds.has('pcol')) {
      const pc = C2.pcol;
      const pDates = pc.dates;
      const sumRegSeries = (regsList, key) => pDates.map((_, idx) => {
        let acc = 0, ok = false;
        for (const rc of regsList) {
          const v = numVal(pc.series[rc]?.[key]?.[idx]);
          if (v != null) { acc += v; ok = true; }
        }
        return ok ? acc : null;
      });
      const seriesAll = sumRegSeries(targetRegs, 'all');
      const seriesLj = sumRegSeries(targetRegs, 'lj');
      const seriesRj = sumRegSeries(targetRegs, 'rj');

      const sumSecSnap = (regsList, n17List) => {
        let nb = 0, emp = 0, nbQ1 = 0, nbY1 = 0, empY1 = 0, sj = 0, rj = 0, lj = 0, ok = false;
        for (const rc of regsList) {
          const mapR = pc.secSnap[rc] || {};
          for (const sc of n17List) {
            const t = mapR[sc];
            if (!t) continue;
            nb += t[0] || 0; emp += t[1] || 0; nbQ1 += t[2] || 0;
            nbY1 += t[3] || 0; empY1 += t[4] || 0;
            sj += t[5] || 0; rj += t[6] || 0; lj += t[7] || 0;
            ok = true;
          }
        }
        return ok ? { nb, emp, nbQ1, nbY1, empY1, sj, rj, lj } : null;
      };

      const allN17Codes = pc.sectors.map(s => s[0]);
      const selN17List = secScope.isAll ? allN17Codes : allN17Codes.filter(c => secScope.activeN17.has(c));

      // Sur France + Tous secteurs on préserve le total exact publié (incl. Étranger / non ventilé)
      let nbCur, empCur, sjCur, rjCur, ljCur, nbQt, nbYoy, empYoy;
      const last = pDates.length - 1;
      const empSeriesAt = idx => {
        let e = 0, ok = false;
        for (const rc of targetRegs) {
          const pt = pc.series[rc]?.all?.[idx];
          if (Array.isArray(pt) && pt[1] != null) { e += pt[1]; ok = true; }
        }
        return ok ? e : null;
      };

      if (secScope.isAll) {
        const snapAll = sumSecSnap(targetRegs, allN17Codes);
        nbCur = seriesAll[last];
        empCur = empSeriesAt(last);
        nbQt = pctDiff(nbCur, arrGet(seriesAll, last - 1));
        nbYoy = pctDiff(nbCur, arrGet(seriesAll, last - 4));
        empYoy = pctDiff(empCur, empSeriesAt(last - 4));
        sjCur = snapAll?.sj ?? numVal(pc.series[targetRegs[0]]?.sj?.[last]);
        rjCur = snapAll?.rj ?? numVal(pc.series[targetRegs[0]]?.rj?.[last]);
        ljCur = snapAll?.lj ?? numVal(pc.series[targetRegs[0]]?.lj?.[last]);
      } else {
        const snapF = sumSecSnap(targetRegs, selN17List);
        nbCur = snapF?.nb ?? null;
        empCur = snapF?.emp ?? null;
        sjCur = snapF?.sj ?? null;
        rjCur = snapF?.rj ?? null;
        ljCur = snapF?.lj ?? null;
        nbQt = pctDiff(nbCur, snapF?.nbQ1);
        nbYoy = pctDiff(nbCur, snapF?.nbY1);
        empYoy = pctDiff(empCur, snapF?.empY1);
      }

      const secRows = pc.sectors.map(([code, label]) => {
        const s = sumSecSnap(targetRegs, [code]);
        return {
          code, label,
          nb: s?.nb ?? 0, emp: s?.emp ?? 0,
          nbYoy: pctDiff(s?.nb, s?.nbY1),
          isSel: !secScope.isAll && secScope.activeN17.has(code),
        };
      }).sort((a, b) => (Number(b.isSel) - Number(a.isSel)) || (b.nb - a.nb));

      const regRows = meta.regions.slice(1).map(([rc, name]) => {
        if (secScope.isAll) {
          const curPt = pc.series[rc]?.all?.[last] || [null, null];
          const y1Pt = pc.series[rc]?.all?.[last - 4] || [null, null];
          return {
            code: rc, name, isTotal: false,
            nb: curPt[0], emp: curPt[1],
            nbYoy: pctDiff(curPt[0], y1Pt[0]), empYoy: pctDiff(curPt[1], y1Pt[1]),
          };
        }
        const s = sumSecSnap([rc], selN17List);
        return {
          code: rc, name, isTotal: false,
          nb: s?.nb ?? null, emp: s?.emp ?? null,
          nbYoy: pctDiff(s?.nb, s?.nbY1), empYoy: pctDiff(s?.emp, s?.empY1),
        };
      }).sort((a, b) => (b.nb ?? 0) - (a.nb ?? 0));

      pcol = {
        date: pDates[last],
        nbCur, empCur, sjCur, rjCur, ljCur,
        ljShare: nbCur > 0 && ljCur != null ? (ljCur / nbCur) * 100 : null,
        nbQt, nbYoy, empYoy,
        dates: pDates,
        seriesAll, seriesLj, seriesRj,
        secRows,
        regRows,
      };
    }

    // 2. Délais de paiement (DELAI)
    let delai = null;
    if (C2?.delai && inds.has('delai')) {
      const dl = C2.delai;
      const dDates = dl.dates;
      const sumRegDl = (regsList, key) => dDates.map((_, idx) => {
        let acc = 0, ok = false;
        for (const rc of regsList) {
          const v = numVal(dl.series[rc]?.[key]?.[idx]);
          if (v != null) { acc += v; ok = true; }
        }
        return ok ? acc : null;
      });
      const seriesAll = sumRegDl(targetRegs, 'all');
      const seriesPro = sumRegDl(targetRegs, 'proactif');
      const seriesCla = sumRegDl(targetRegs, 'classique');

      const sumSecDl = (regsList, n17List) => {
        let nb = 0, mt = 0, dur = 0, nbY1 = 0, mtY1 = 0, proNb = 0, proMt = 0, ok = false;
        for (const rc of regsList) {
          const mapR = dl.secSnap[rc] || {};
          for (const sc of n17List) {
            const t = mapR[sc];
            if (!t) continue;
            nb += t[0] || 0; mt += t[1] || 0; dur += t[2] || 0;
            nbY1 += t[3] || 0; mtY1 += t[4] || 0;
            proNb += t[5] || 0; proMt += t[6] || 0;
            ok = true;
          }
        }
        return ok ? { nb, mt, dur, nbY1, mtY1, proNb, proMt } : null;
      };

      const allN17 = dl.sectors.map(s => s[0]);
      const selN17 = secScope.isAll ? allN17 : allN17.filter(c => secScope.activeN17.has(c));
      const last = dDates.length - 1;

      const dlTupleAt = idx => {
        let nb = 0, mt = 0, dur = 0, ok = false;
        for (const rc of targetRegs) {
          const pt = dl.series[rc]?.all?.[idx];
          if (Array.isArray(pt)) { nb += pt[0] || 0; mt += pt[1] || 0; dur += pt[2] || 0; ok = true; }
        }
        return ok ? [nb, mt, dur] : [null, null, null];
      };

      let nbCur, mtCur, durCur, proNbCur, proMtCur, nbYoy, mtYoy;
      const snapDl = sumSecDl(targetRegs, selN17);
      if (secScope.isAll) {
        const tC = dlTupleAt(last);
        const tY = dlTupleAt(last - 4);
        nbCur = tC[0]; mtCur = tC[1];
        durCur = nbCur > 0 ? tC[2] / nbCur : null;
        nbYoy = pctDiff(nbCur, tY[0]);
        mtYoy = pctDiff(mtCur, tY[1]);
        proNbCur = seriesPro[last];
        proMtCur = snapDl?.proMt ?? null;
      } else {
        nbCur = snapDl?.nb ?? null;
        mtCur = snapDl?.mt ?? null;
        durCur = snapDl?.nb > 0 ? snapDl.dur / snapDl.nb : null;
        proNbCur = snapDl?.proNb ?? null;
        proMtCur = snapDl?.proMt ?? null;
        nbYoy = pctDiff(nbCur, snapDl?.nbY1);
        mtYoy = pctDiff(mtCur, snapDl?.mtY1);
      }

      const secRows = dl.sectors.map(([code, label]) => {
        const s = sumSecDl(targetRegs, [code]);
        return {
          code, label,
          nb: s?.nb ?? 0, mt: s?.mt ?? 0,
          mtYoy: pctDiff(s?.mt, s?.mtY1),
          isSel: !secScope.isAll && secScope.activeN17.has(code),
        };
      }).sort((a, b) => (Number(b.isSel) - Number(a.isSel)) || (b.mt - a.mt));

      const regRows = meta.regions.slice(1).map(([rc, name]) => {
        if (secScope.isAll) {
          const c = dl.series[rc]?.all?.[last] || [null, null, null];
          const y1 = dl.series[rc]?.all?.[last - 4] || [null, null, null];
          return {
            code: rc, name, isTotal: false,
            nb: c[0], mt: c[1], durAvg: c[0] > 0 ? c[2] / c[0] : null,
            nbYoy: pctDiff(c[0], y1[0]), mtYoy: pctDiff(c[1], y1[1]),
          };
        }
        const s = sumSecDl([rc], selN17);
        return {
          code: rc, name, isTotal: false,
          nb: s?.nb ?? null, mt: s?.mt ?? null, durAvg: s?.nb > 0 ? s.dur / s.nb : null,
          nbYoy: pctDiff(s?.nb, s?.nbY1), mtYoy: pctDiff(s?.mt, s?.mtY1),
        };
      }).sort((a, b) => (b.mt ?? 0) - (a.mt ?? 0));

      delai = {
        date: dDates[last],
        nbCur, mtCur, durCur,
        proNbCur, proMtCur,
        proShare: nbCur > 0 && proNbCur != null ? (proNbCur / nbCur) * 100 : null,
        nbYoy, mtYoy,
        dates: dDates,
        seriesAll, seriesPro, seriesCla,
        secRows,
        regRows,
      };
    }

    // 3. DPAE tous contrats (CDI, CDD +30J, CDD <=30J)
    let dpaeAll = null;
    if (C2?.dpae_all && inds.has('dpae_all')) {
      const da = C2.dpae_all;
      const dDates = da.dates;
      const atIdx = (regsList, idx) => {
        let cdi = 0, cddl = 0, cddc = 0, ok = false;
        for (const rc of regsList) {
          const pt = da.series[rc]?.[idx];
          if (pt) { cdi += pt[0] || 0; cddl += pt[1] || 0; cddc += pt[2] || 0; ok = true; }
        }
        return ok ? [cdi, cddl, cddc] : [null, null, null];
      };
      const series = dDates.map((_, idx) => atIdx(targetRegs, idx));
      const last = dDates.length - 1;
      const cur = series[last];
      const y1 = series[last - 12] || [null, null, null];
      const totCur = (cur[0] ?? 0) + (cur[1] ?? 0) + (cur[2] ?? 0);
      const totY1 = (y1[0] != null) ? (y1[0] + y1[1] + y1[2]) : null;
      const regSet = new Set(regCodes);

      const regRows = meta.regions.slice(1).map(([rc, name]) => {
        const c = da.series[rc]?.[last] || [0, 0, 0];
        const prev = da.series[rc]?.[last - 12];
        const t = c[0] + c[1] + c[2];
        const tP = prev ? prev[0] + prev[1] + prev[2] : null;
        return {
          code: rc, name,
          tot: t, cdi: c[0], cddLong: c[1], cddCourt: c[2],
          yoy: pctDiff(t, tP),
          isSel: !isFR && regSet.has(rc),
        };
      }).sort((a, b) => (Number(b.isSel) - Number(a.isSel)) || (b.tot - a.tot));

      dpaeAll = {
        date: dDates[last],
        totCur, cdiCur: cur[0], cddLongCur: cur[1], cddCourtCur: cur[2],
        cdiShare: totCur > 0 ? (cur[0] / totCur) * 100 : null,
        cddLongShare: totCur > 0 ? (cur[1] / totCur) * 100 : null,
        cddCourtShare: totCur > 0 ? (cur[2] / totCur) * 100 : null,
        totYoy: pctDiff(totCur, totY1),
        cdiYoy: pctDiff(cur[0], y1[0]),
        cddLongYoy: pctDiff(cur[1], y1[1]),
        cddCourtYoy: pctDiff(cur[2], y1[2]),
        dates: dDates,
        seriesCdi: series.map(t => t[0]),
        seriesCddLong: series.map(t => t[1]),
        regRows,
      };
    }

    // 4. TRAR 3 horizons + 5 grands secteurs + 100 départements
    let trar3h = null;
    if (inds.has('trar_3h') && C1?.trar && trarComp) {
      const tr = C1.trar;
      const regFilterSet = new Set(isFR ? allRegs : regCodes);
      const deptsInScope = meta.departments.filter(d => regFilterSet.has(d[2]));

      // Pondération des 5 grands secteurs départementaux via depEffMs
      const cols5 = tr.depNace5Cols;
      const nace5Rows = [];
      for (let ci = 0; ci < cols5.length; ci++) {
        const colKey = cols5[ci];
        if (colKey === 'ALL') continue;
        let acc90 = 0, accY90 = 0, wAcc = 0;
        for (const [depCode] of deptsInScope) {
          const tuple = tr.depNace5[depCode]?.[ci];
          if (!tuple || !Number.isFinite(tuple[2])) continue;
          const depMs = C3?.depEffMs?.byDep?.[depCode]?.[0]?.[1] || 1;
          acc90 += tuple[2] * depMs;
          if (Number.isFinite(tuple[5])) accY90 += tuple[5] * depMs;
          wAcc += depMs;
        }
        if (wAcc > 0) {
          nace5Rows.push({
            code: colKey,
            label: CFG.DEP_NACE5_LABELS[colKey] || colKey,
            j90: acc90 / wAcc,
            y90: accY90 / wAcc,
            isSel: !secScope.isAll && secScope.activeN5.has(colKey),
          });
        }
      }
      nace5Rows.sort((a, b) => (b.j90 ?? 0) - (a.j90 ?? 0));

      const depTop = deptsInScope.map(([code, name]) => {
        const pt = tr.depNace5[code]?.[0]; // index 0 = ALL
        return {
          code, name,
          j0: pt?.[0] ?? null,
          j90: pt?.[2] ?? null,
          y90: pt?.[5] ?? null,
        };
      }).filter(d => Number.isFinite(d.j90)).sort((a, b) => b.j90 - a.j90);

      trar3h = {
        d0: trarComp.d0, d30: trarComp.d30, d90: trarComp.d90,
        j0Cur: trarComp.j0Cur, j30Cur: trarComp.j30Cur, j90Cur: trarComp.j90Cur,
        y0: trarComp.y0, y30: trarComp.y30, y90: trarComp.y90,
        dates: trarComp.dates,
        series0: trarComp.series0,
        series30: trarComp.series30,
        series90: trarComp.series90,
        nace5Rows,
        depTop,
      };
    }

    const periodPcolDelai = pcol?.date ? NLG.quarterLabel(pcol.date) : (delai?.date ? NLG.quarterLabel(delai.date) : 'Trimestriel');
    const daDate = dpaeAll?.date || trar3h?.d90 || '';
    const periodDpaeTrar = daDate ? NLG.fmtMonthShort(daDate) : 'Mensuel';

    return {
      entreprises: { periodPcolDelai, periodDpaeTrar, pcol, delai, dpaeAll },
      trar3h,
    };
  }

  // -------------------------------------------------------------------------
  // MOTEUR D'AGRÉGATION 4 : DÉPARTEMENTS SALARIÉS & AUTO-ENTREPRENEURS
  // -------------------------------------------------------------------------
  function buildDepAndAutoBlock(meta, regCodes, secScope, state) {
    const C3 = globalThis.BAROMETRE_CAT_EMPLOI_EXT;
    const isFR = regCodes.length === 1 && regCodes[0] === 'FR';
    const allRegs = meta.regions.slice(1).map(r => r[0]);
    const regFilterSet = new Set(isFR ? allRegs : regCodes);
    const deptsInScope = meta.departments.filter(d => regFilterSet.has(d[2]));

    // Départements salariés CVS (depEffMs)
    let depEffMap = null;
    let depEffRows = [];
    if (C3?.depEffMs) {
      const dm = C3.depEffMs;
      const gsCols = dm.cols; // ['ALL','GS1',...,'GS7']
      const colIndices = secScope.isAll
        ? [0]
        : Array.from(secScope.activeGs).map(gs => gsCols.indexOf(gs)).filter(idx => idx > 0);
      const useCols = colIndices.length ? colIndices : [0];
      const regSigleMap = new Map(meta.regions.map(r => [r[0], r[2]]));

      depEffMap = {};
      for (const [depCode, depName, regCode] of deptsInScope) {
        const arr = dm.byDep[depCode];
        if (!arr) continue;
        let eff = 0, ms = 0, effY1 = 0, msY1 = 0, ok = false;
        for (const ci of useCols) {
          const t = arr[ci];
          if (!t) continue;
          eff += t[0] || 0; ms += t[1] || 0; effY1 += t[2] || 0; msY1 += t[3] || 0;
          ok = true;
        }
        if (ok) {
          const entry = {
            code: depCode,
            name: depName,
            regCode,
            regSigle: regSigleMap.get(regCode) || regCode,
            eff,
            ms,
            effDiff: absDiff(eff, effY1),
            msDiff: absDiff(ms, msY1),
            effGa: pctDiff(eff, effY1),
            msGa: pctDiff(ms, msY1),
          };
          depEffMap[depCode] = entry;
          depEffRows.push(entry);
        }
      }
      depEffRows.sort((a, b) => (b.eff ?? 0) - (a.eff ?? 0));
    }

    // Auto-entrepreneurs
    let autoExt = { available: false };
    if (C3?.auto && state.indicators.has('auto')) {
      const au = C3.auto;
      const aDates = au.dates;
      const targetRegs = isFR ? ['FR'] : regCodes;
      const regLoop = isFR ? allRegs : regCodes;

      const atIdx = (idx) => {
        let eco = 0, adm = 0, ca = 0, ok = false;
        for (const rc of targetRegs) {
          const pt = au.series[rc]?.[idx];
          if (pt) { eco += pt[0] || 0; adm += pt[1] || 0; ca += pt[2] || 0; ok = true; }
        }
        return ok ? [eco, adm, ca] : [null, null, null];
      };
      const series = aDates.map((_, idx) => atIdx(idx));
      const last = aDates.length - 1;

      const topSectors = au.sectors.map(([secCode, label, gsGroup]) => {
        let eco = 0, adm = 0, ca = 0, ecoY1 = 0, admY1 = 0, caY1 = 0;
        for (const rc of regLoop) {
          const t = au.byRegSec[rc]?.[secCode];
          if (!t) continue;
          eco += t[0] || 0; adm += t[1] || 0; ca += t[2] || 0;
          ecoY1 += t[3] || 0; admY1 += t[4] || 0; caY1 += t[5] || 0;
        }
        return {
          code: secCode, label, gsGroup,
          eco, adm, ca, ecoY1, admY1, caY1,
          isSel: !secScope.isAll && secScope.activeGs.has(gsGroup),
        };
      }).sort((a, b) => (Number(b.isSel) - Number(a.isSel)) || (b.eco - a.eco));

      let ecoCur, admCur, caCur, ecoYoy, admYoy, caYoy, caPerEcoYoy;
      if (secScope.isAll) {
        const cur = series[last];
        const y1 = series[last - 4] || [null, null, null];
        ecoCur = cur[0]; admCur = cur[1]; caCur = cur[2];
        ecoYoy = pctDiff(ecoCur, y1[0]);
        admYoy = pctDiff(admCur, y1[1]);
        caYoy = pctDiff(caCur, y1[2]);
        const capC = ecoCur > 0 ? caCur / ecoCur : null;
        const capY = y1[0] > 0 ? y1[2] / y1[0] : null;
        caPerEcoYoy = pctDiff(capC, capY);
      } else {
        const matchS = topSectors.filter(s => secScope.activeGs.has(s.gsGroup));
        const usedS = matchS.length ? matchS : topSectors;
        ecoCur = usedS.reduce((a, s) => a + s.eco, 0);
        admCur = usedS.reduce((a, s) => a + s.adm, 0);
        caCur = usedS.reduce((a, s) => a + s.ca, 0);
        const ecoY1 = usedS.reduce((a, s) => a + s.ecoY1, 0);
        const admY1 = usedS.reduce((a, s) => a + s.admY1, 0);
        const caY1 = usedS.reduce((a, s) => a + s.caY1, 0);
        ecoYoy = pctDiff(ecoCur, ecoY1);
        admYoy = pctDiff(admCur, admY1);
        caYoy = pctDiff(caCur, caY1);
        caPerEcoYoy = pctDiff(ecoCur > 0 ? caCur / ecoCur : null, ecoY1 > 0 ? caY1 / ecoY1 : null);
      }

      const deptRows = deptsInScope.map(([code, name]) => {
        const t = au.byDep[code];
        if (!t) return null;
        return {
          code, name,
          eco: t[0], adm: t[1], ca: t[2],
          ecoYoy: pctDiff(t[0], t[3]),
          admYoy: pctDiff(t[1], t[4]),
          caYoy: pctDiff(t[2], t[5]),
        };
      }).filter(Boolean).sort((a, b) => (b.eco ?? 0) - (a.eco ?? 0));

      autoExt = {
        available: true,
        latestDate: au.latestDate,
        ecoCur, admCur, caCur, ecoYoy, admYoy, caYoy, caPerEcoYoy,
        dates: aDates,
        seriesEco: series.map(pt => pt[0]),
        seriesAdm: series.map(pt => pt[1]),
        topSectors,
        deptRows,
      };
    }

    return { depEffMap, depEffRows, autoExt };
  }

  // -------------------------------------------------------------------------
  // SYNTHÈSE BAROMÈTRE + CARTE DYNAMIQUE + LISTE DES SOURCES
  // -------------------------------------------------------------------------
  function buildMapSpec(meta, scopeData) {
    const {
      indicators, sectorShortLabel, isAllSectors,
      emploi, chiffres, entreprises, secScope,
    } = scopeData;
    const inds = new Set(indicators);
    const C1 = globalThis.BAROMETRE_CAT_CHIFFRES;
    const C3 = globalThis.BAROMETRE_CAT_EMPLOI_EXT;

    if (inds.has('eff') || inds.has('pay')) {
      const p = emploi.primaryEmploiMetric;
      const title = p === 'eff'
        ? `Emploi salarié CVS : glissement annuel (${sectorShortLabel}, %)`
        : `Masse salariale CVS : glissement annuel (${sectorShortLabel}, %)`;
      const values = {};
      for (const r of emploi.regionRows.filter(x => !x.isTotal)) values[r.code] = r[p].gaPct;
      return { title, unit: '%', scale: p === 'eff' ? 1.8 : 2.5, invert: false, values };
    }

    if (inds.has('ms_mens') && chiffres?.regionTable) {
      const values = {};
      for (const r of chiffres.regionTable.filter(x => !x.isTotal)) values[r.code] = r.msYoy;
      return { title: 'Masse salariale mensuelle brute : glissement annuel (%)', unit: '%', scale: 2.8, invert: false, values };
    }

    if ((inds.has('trar90') || inds.has('trar_3h')) && C1?.trar) {
      const values = {};
      const tr = C1.trar;
      const i90 = tr.latestIdx[2];
      for (const [rc] of meta.regions.slice(1)) {
        if (!isAllSectors && secScope.activeNa28.size > 0) {
          let acc = 0, wAcc = 0;
          for (const na of secScope.activeNa28) {
            const tuple = tr.regNace28[rc]?.[na];
            const w = sumSnapshot(meta, [rc], [na]).cur[1] || 0;
            if (tuple && Number.isFinite(tuple[5]) && w > 0) { acc += tuple[5] * w; wAcc += w; }
          }
          values[rc] = wAcc > 0 ? acc / wAcc : absDiff(tr.allSeries[rc]?.[i90]?.[2], tr.allSeries[rc]?.[i90 - 12]?.[2]);
        } else {
          values[rc] = absDiff(tr.allSeries[rc]?.[i90]?.[2], tr.allSeries[rc]?.[i90 - 12]?.[2]);
        }
      }
      return { title: 'Impayés à 90 jours CVS : variation sur 1 an (pt)', unit: 'pt', scale: 0.35, invert: true, values };
    }

    if (inds.has('dpae_mens') && chiffres?.regionTable) {
      const values = {};
      for (const r of chiffres.regionTable.filter(x => !x.isTotal)) values[r.code] = r.dpaeYoy;
      return { title: 'DPAE (> 1 mois) : glissement annuel (%)', unit: '%', scale: 5.0, invert: false, values };
    }

    if (inds.has('pcol') && entreprises?.pcol?.regRows) {
      const values = {};
      for (const r of entreprises.pcol.regRows) values[r.code] = r.nbYoy;
      return { title: 'Procédures collectives : variation sur 1 an (%)', unit: '%', scale: 15.0, invert: true, values };
    }

    if (inds.has('delai') && entreprises?.delai?.regRows) {
      const values = {};
      for (const r of entreprises.delai.regRows) values[r.code] = r.nbYoy;
      return { title: 'Délais de paiement : évolution des accords (%)', unit: '%', scale: 18.0, invert: true, values };
    }

    if (inds.has('dpae_all') && entreprises?.dpaeAll?.regRows) {
      const values = {};
      for (const r of entreprises.dpaeAll.regRows) values[r.code] = r.yoy;
      return { title: 'DPAE tous contrats : glissement annuel (%)', unit: '%', scale: 5.0, invert: false, values };
    }

    // Auto-entrepreneurs en repli
    const values = {};
    if (C3?.auto) {
      const ser = C3.auto.series;
      const last = C3.auto.dates.length - 1;
      for (const [rc] of meta.regions.slice(1)) {
        values[rc] = pctDiff(ser[rc]?.[last]?.[0], ser[rc]?.[last - 4]?.[0]);
      }
    }
    return { title: 'Auto-entrepreneurs économiquement actifs : GA (%)', unit: '%', scale: 6.0, invert: false, values };
  }

  /** Agrège l'ensemble des catégories et indicateurs actifs pour le périmètre demandé. */
  function buildScope(meta, state) {
    const NLG = globalThis.BarometreNLG;
    const regCodes = effectiveRegions(meta, state);
    const secCodes = effectiveSectors(meta, state);
    const indicators = orderedActiveIndicators(state);
    const isFR = regCodes.length === 1 && regCodes[0] === 'FR';
    const isAllSectors = secCodes.length === 1 && secCodes[0] === 'ALL';
    const inds = new Set(indicators);

    const activeThemes = [];
    if (CFG.CAT_CHIFFRES.some(k => inds.has(k))) activeThemes.push('chiffres');
    if (CFG.CAT_ENTREPRISES.some(k => inds.has(k))) activeThemes.push('entreprises');
    if (CFG.CAT_EMPLOI.some(k => inds.has(k))) activeThemes.push('emploi');
    const themeLabels = activeThemes.map(t => CFG.THEME_LABELS[t]);

    const regNamesMap = new Map(meta.regions.map(r => [r[0], r[1]]));
    const regSiglesMap = new Map(meta.regions.map(r => [r[0], r[2]]));
    const secCleanMap = new Map(meta.sectors.map(s => [s[0], s[2]]));

    const regionLabel = isFR
      ? 'France hors Mayotte (17 régions)'
      : regCodes.map(c => regNamesMap.get(c) || c).join(' + ');
    const regionShortLabel = isFR
      ? 'France hors Mayotte'
      : regCodes.length <= 2
      ? regCodes.map(c => regNamesMap.get(c) || c).join(' · ')
      : `${regCodes.length} régions (${regCodes.map(c => regSiglesMap.get(c) || c).slice(0, 4).join(', ')}${regCodes.length > 4 ? '…' : ''})`;

    const sectorLabel = isAllSectors
      ? 'Tous secteurs d’activité (secteur privé)'
      : secCodes.map(c => `${secCleanMap.get(c) || c} (${c})`).join(' + ');
    const sectorShortLabel = isAllSectors
      ? 'Tous secteurs'
      : secCodes.length === 1
      ? (secCleanMap.get(secCodes[0]) || secCodes[0])
      : `${secCodes.length} secteurs sélectionnés`;

    const indicatorLabels = indicators.map(k => CFG.IND_LABELS[k] || k);
    const secScope = expandSectorScope(meta, secCodes);

    // 1. Agrégation emploi salarié
    const emploi = buildEmploiBlock(meta, regCodes, secCodes, NLG, state);

    // 2. Pondération TRAR + Catégorie 01
    const C1 = globalThis.BAROMETRE_CAT_CHIFFRES;
    const trarComp = (C1?.trar && (inds.has('trar90') || inds.has('trar_3h')))
      ? computeWeightedTrarSeries(meta, C1, regCodes, secScope, isFR)
      : null;
    const chiffres = (C1 && CFG.CAT_CHIFFRES.some(k => inds.has(k)))
      ? buildChiffresBlock(meta, regCodes, secScope, regionShortLabel, trarComp, NLG, state)
      : null;

    // 3. Catégorie 02 (Entreprises + TRAR 3h)
    const { entreprises, trar3h } = buildEntreprisesBlock(meta, regCodes, secScope, trarComp, NLG, state);

    // 4. Départements + Auto-entrepreneurs
    const { depEffMap, depEffRows, autoExt } = buildDepAndAutoBlock(meta, regCodes, secScope, state);

    // 5. Objets baro consolidés (avec repli sur baroSummary si shard absent)
    const bs = meta.baroSummary || {};
    const baro = {
      ms_mens: chiffres?.msMens ? {
        date: chiffres.msMens.date,
        val: chiffres.msMens.cur,
        yoyPct: chiffres.msMens.yoyPct,
        yoyDiff: chiffres.msMens.yoyDiff,
      } : bs.ms_mens ? { date: bs.ms_mens.date, val: bs.ms_mens.fr[0], yoyPct: bs.ms_mens.fr[1], yoyDiff: bs.ms_mens.fr[2] } : null,
      trar90: chiffres?.trar90 ? {
        date: chiffres.trar90.date,
        val: chiffres.trar90.cur,
        momPt: chiffres.trar90.momPt,
        yoyPt: chiffres.trar90.yoyPt,
      } : bs.trar90 ? { date: bs.trar90.date, val: bs.trar90.fr[0], momPt: bs.trar90.fr[1], yoyPt: bs.trar90.fr[2] } : null,
      dpae_mens: chiffres?.dpaeMens ? {
        date: chiffres.dpaeMens.date,
        tot: chiffres.dpaeMens.cur,
        cdi: chiffres.dpaeMens.cdi,
        cddlong: chiffres.dpaeMens.cddlong,
        momPct: chiffres.dpaeMens.momPct,
        yoyPct: chiffres.dpaeMens.yoyPct,
      } : bs.dpae_mens ? { date: bs.dpae_mens.frDate, tot: bs.dpae_mens.fr[0], cdi: bs.dpae_mens.fr[1], cddlong: bs.dpae_mens.fr[2], momPct: bs.dpae_mens.fr[3], yoyPct: bs.dpae_mens.fr[4] } : null,
      pcol: entreprises?.pcol ? {
        date: entreprises.pcol.date,
        nb: entreprises.pcol.nbCur,
        emp: entreprises.pcol.empCur,
        nbYoy: entreprises.pcol.nbYoy,
        empYoy: entreprises.pcol.empYoy,
      } : bs.pcol ? { date: bs.pcol.date, nb: bs.pcol.fr[0], emp: bs.pcol.fr[1], nbYoy: bs.pcol.fr[2], empYoy: bs.pcol.fr[3] } : null,
      dpae_all: entreprises?.dpaeAll ? {
        date: entreprises.dpaeAll.date,
        tot: entreprises.dpaeAll.totCur,
        cdi: entreprises.dpaeAll.cdiCur,
        cddlong: entreprises.dpaeAll.cddLongCur,
        cddcourt: entreprises.dpaeAll.cddCourtCur,
        yoyPct: entreprises.dpaeAll.totYoy,
      } : bs.dpae_all ? { date: bs.dpae_all.date, tot: bs.dpae_all.fr[0], cdi: bs.dpae_all.fr[1], cddlong: bs.dpae_all.fr[2], cddcourt: bs.dpae_all.fr[3], yoyPct: bs.dpae_all.fr[4] } : null,
      delai: entreprises?.delai ? {
        date: entreprises.delai.date,
        nb: entreprises.delai.nbCur,
        mt: entreprises.delai.mtCur,
        durAvg: entreprises.delai.durCur,
        nbYoy: entreprises.delai.nbYoy,
        mtYoy: entreprises.delai.mtYoy,
      } : bs.delai ? { date: bs.delai.date, nb: bs.delai.fr[0], mt: bs.delai.fr[1], durAvg: bs.delai.fr[2], nbYoy: bs.delai.fr[3], mtYoy: bs.delai.fr[4] } : null,
      trar_3h: trar3h ? {
        d0: trar3h.d0, d30: trar3h.d30, d90: trar3h.d90,
        j0: trar3h.j0Cur, j30: trar3h.j30Cur, j90: trar3h.j90Cur,
        y0: trar3h.y0, y30: trar3h.y30, y90: trar3h.y90,
      } : bs.trar_3h ? {
        d0: bs.trar_3h.dates[0], d30: bs.trar_3h.dates[1], d90: bs.trar_3h.dates[2],
        j0: bs.trar_3h.fr[0][0], y0: bs.trar_3h.fr[0][1],
        j30: bs.trar_3h.fr[1][0], y30: bs.trar_3h.fr[1][1],
        j90: bs.trar_3h.fr[2][0], y90: bs.trar_3h.fr[2][1],
      } : null,
      auto: autoExt?.available ? {
        date: autoExt.latestDate,
        eco: autoExt.ecoCur, adm: autoExt.admCur, ca: autoExt.caCur,
        ecoYoy: autoExt.ecoYoy, admYoy: autoExt.admYoy, caYoy: autoExt.caYoy,
      } : bs.auto ? { date: bs.auto.date, eco: bs.auto.fr[0], adm: bs.auto.fr[1], ca: bs.auto.fr[2], ecoYoy: bs.auto.fr[3], admYoy: bs.auto.fr[4], caYoy: bs.auto.fr[5] } : null,
    };

    // Date d'arrêté éditoriale la plus récente parmi les indicateurs actifs
    const latestDate = meta.dates[meta.dates.length - 1];
    const activeHeadlineDates = [];
    if (inds.has('ms_mens') && baro.ms_mens?.date) activeHeadlineDates.push(baro.ms_mens.date);
    if (inds.has('trar90') && baro.trar90?.date) activeHeadlineDates.push(baro.trar90.date);
    if (inds.has('dpae_mens') && baro.dpae_mens?.date) activeHeadlineDates.push(baro.dpae_mens.date);
    if (inds.has('pcol') && baro.pcol?.date) activeHeadlineDates.push(baro.pcol.date);
    if (inds.has('delai') && baro.delai?.date) activeHeadlineDates.push(baro.delai.date);
    if (inds.has('dpae_all') && baro.dpae_all?.date) activeHeadlineDates.push(baro.dpae_all.date);
    if (inds.has('trar_3h') && baro.trar_3h?.d0) activeHeadlineDates.push(baro.trar_3h.d0);
    if (inds.has('eff') || inds.has('pay')) activeHeadlineDates.push(latestDate);
    if (inds.has('auto') && baro.auto?.date) activeHeadlineDates.push(baro.auto.date);
    const headlineDate = activeHeadlineDates.length ? activeHeadlineDates.sort().slice(-1)[0] : latestDate;

    // Catalogue dynamique des sources pour la dernière page
    const activeSourcesList = [];
    if (inds.has('ms_mens')) activeSourcesList.push({ label: 'Masse salariale mensuelle (brut)', freq: 'Mensuel', ventilation: '17 régions (privé)', horizon: NLG.fmtMonthShort(baro.ms_mens?.date) });
    if (inds.has('trar90')) activeSourcesList.push({ label: 'Impayés à 90 jours (TRAR CVS)', freq: 'Mensuel', ventilation: 'France NA88 · Régions NA28i', horizon: NLG.fmtMonthShort(baro.trar90?.date) });
    if (inds.has('dpae_mens')) activeSourcesList.push({ label: 'DPAE (> 1 mois : CDI + CDD longs)', freq: 'Mensuel', ventilation: 'France & 17 régions', horizon: NLG.fmtMonthShort(baro.dpae_mens?.date) });
    if (inds.has('pcol')) activeSourcesList.push({ label: 'Procédures collectives (SJ, RJ, LJ)', freq: 'Trimestriel', ventilation: '17 régions · 17 sec. NACE 17', horizon: NLG.quarterLabel(baro.pcol?.date) });
    if (inds.has('delai')) activeSourcesList.push({ label: 'Accords de délais de paiement', freq: 'Trimestriel', ventilation: '17 régions · 17 sec. NACE 17', horizon: NLG.quarterLabel(baro.delai?.date) });
    if (inds.has('dpae_all')) activeSourcesList.push({ label: 'DPAE tous contrats (CDI, CDD ±30J)', freq: 'Mensuel', ventilation: '17 régions · nature contrat', horizon: NLG.fmtMonthShort(baro.dpae_all?.date) });
    if (inds.has('trar_3h')) activeSourcesList.push({ label: 'Impayés 3 horizons (J0, +30j, +90j CVS)', freq: 'Mensuel', ventilation: 'FR · Régions · 100 Dép. × 5 sec.', horizon: NLG.fmtMonthShort(baro.trar_3h?.d0) });
    if (inds.has('eff') || inds.has('pay')) {
      activeSourcesList.push({ label: 'Emploi salarié & Masse salariale (CVS)', freq: 'Trimestriel', ventilation: '17 régions · 100 dép. · 28 NA28i', horizon: NLG.quarterLabel(latestDate) });
    }
    if (inds.has('auto')) activeSourcesList.push({ label: 'Auto-entrepreneurs & chiffre d’affaires', freq: 'Trimestriel', ventilation: '100 départements · 36 activités', horizon: NLG.quarterLabel(baro.auto?.date) });

    const mapSpec = buildMapSpec(meta, {
      indicators, sectorShortLabel, isAllSectors,
      emploi, chiffres, entreprises, trar3h, autoExt, secScope,
    });

    const hasSalaried = inds.has('eff') || inds.has('pay');
    const includeMatrixPage = state.optMatrix && hasSalaried && (isAllSectors || secCodes.length > 1 || depEffRows.length >= 2);
    const includeNa28RefPage = state.optNa28Ref && hasSalaried && (isAllSectors || emploi.na28Rows.length > 8);
    const includeDepEffPage = (inds.has('eff') || inds.has('pay')) && !isFR && regCodes.length <= 3 && !inds.has('auto');

    return {
      dates: meta.dates,
      latestDate,
      headlineDate,
      period: NLG.quarterLabel(latestDate),
      firstPeriod: NLG.quarterLabel(meta.dates[0]),
      latestYear: meta.latestYear,
      prevYear: meta.prevYear,
      selectedRegions: regCodes,
      selectedSectors: secCodes,
      indicators,
      primaryEmploiMetric: emploi.primaryEmploiMetric,
      primaryMetric: emploi.primaryEmploiMetric,
      showSeasonal: state.showSeasonal,
      isFR,
      isAllSectors,
      activeThemes,
      themeLabels,
      regionLabel,
      regionShortLabel,
      sectorLabel,
      sectorShortLabel,
      indicatorLabels,
      activeSourcesList,
      mapSpec,
      baro,
      kpis: emploi.kpis,
      history: emploi.history,
      recent8: emploi.recent8,
      regionRows: emploi.regionRows,
      regionLeader: emploi.regionLeader,
      regionTrailer: emploi.regionTrailer,
      gsMeta: emploi.gsMeta,
      gsRows: emploi.gsRows,
      gsLeader: emploi.gsLeader,
      gsTrailer: emploi.gsTrailer,
      gsTrajDates: emploi.gsTrajDates,
      gsTraj: emploi.gsTraj,
      na28Rows: emploi.na28Rows,
      naTotalRow: emploi.naTotalRow,
      naLeader: emploi.naLeader,
      naTrailer: emploi.naTrailer,
      matrix: emploi.matrix,
      matrixExposed: emploi.matrixExposed,
      mergedOldGroups: emploi.mergedOldGroups,
      includeMatrixPage,
      includeNa28RefPage,
      includeDepEffPage,
      chiffres,
      entreprises,
      trar3h,
      autoExt,
      depEffMap,
      depEffRows,
      shareHash: `#${buildHashParams(meta, state)}`,
    };
  }

  /** Charge paresseusement les fichiers de données requis pour un périmètre donné. */
  async function ensureDataForScope(meta, state) {
    const { dataPath } = CFG.getPaths();
    const regs = effectiveRegions(meta, state);
    const inds = state.indicators;
    const jobs = [];

    const needsEmploiHist = inds.has('eff') || inds.has('pay');
    if (needsEmploiHist) {
      const needed = new Set(['FR', ...regs]);
      for (const rc of needed) jobs.push(loadScript(`${dataPath}/history_${rc}.js`));
    }
    if (inds.has('ms_mens') || inds.has('trar90') || inds.has('dpae_mens') || inds.has('trar_3h')) {
      jobs.push(loadScript(`${dataPath}/cat_chiffres.js`));
    }
    if (inds.has('pcol') || inds.has('delai') || inds.has('dpae_all')) {
      jobs.push(loadScript(`${dataPath}/cat_entreprises.js`));
    }
    const needsDepSal = (inds.has('eff') || inds.has('pay')) && (state.optMatrix || (regs[0] !== 'FR' && regs.length <= 3) || inds.has('auto'));
    if (inds.has('auto') || inds.has('trar_3h') || needsDepSal) {
      jobs.push(loadScript(`${dataPath}/cat_emploi_ext.js`));
    }

    await Promise.all(jobs);
  }

  globalThis.BarometreEngine = {
    createDefaultState,
    normSearch,
    pctDiff,
    absDiff,
    loadScript,
    effectiveRegions,
    effectiveSectors,
    orderedActiveIndicators,
    isDefaultConfig,
    buildHashParams,
    parseHash,
    ensureDataForScope,
    buildScope,
  };
})();
