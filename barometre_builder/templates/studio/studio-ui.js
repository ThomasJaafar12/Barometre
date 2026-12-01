/* Contrôleur d'interface du Studio PDF Baromètre Urssaf */
(() => {
  'use strict';

  const CFG = globalThis.BarometreConfig;
  const ENG = globalThis.BarometreEngine;
  const CORE = globalThis.BarometreSvgCore;
  const PDF = globalThis.BarometrePdfExporter;

  const state = ENG.createDefaultState({
    viewMode: 'single',
    activePage: 0,
    scope: null,
    pages: [],
    pdfUrl: null,
  });

  function byId(id) {
    return document.getElementById(id);
  }

  function setStatus(msg = '', tone = 'ok') {
    const el = byId('statusMsg');
    if (!el) return;
    const text = String(msg || '').trim();
    el.textContent = text;
    if (text) {
      el.dataset.state = tone;
      el.hidden = false;
    } else {
      delete el.dataset.state;
      el.hidden = true;
    }
  }

  function writeHashState(meta) {
    const h = `#${ENG.buildHashParams(meta, state)}`;
    if (globalThis.location.hash !== h) {
      history.replaceState(null, '', h);
    }
  }

  function sameSetValues(setObj, arr) {
    return setObj.size === arr.length && arr.every(v => setObj.has(v));
  }

  function renderPickers(meta) {
    const regBox = byId('regionOptions');
    const regNodes = [];
    for (const [code, name, sigle, isDrom] of meta.regions) {
      const label = document.createElement('label');
      label.className = 'opt-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.name = 'region';
      cb.value = code;
      cb.checked = state.regions.has(code);
      const span = document.createElement('span');
      span.className = 'opt-txt';
      const strong = document.createElement('strong');
      strong.textContent = name;
      const small = document.createElement('small');
      small.textContent = code === 'FR' ? '17 régions' : (isDrom ? `DROM · ${sigle}` : sigle);
      span.append(strong, small);
      label.append(cb, span);
      label.dataset.search = ENG.normSearch(`${code} ${name} ${sigle}`);
      regNodes.push(label);
    }
    regBox.replaceChildren(...regNodes);

    const secBox = byId('sectorOptions');
    const secNodes = [];
    for (const [code, , cleanLabel, parent] of meta.sectors) {
      const label = document.createElement('label');
      label.className = `opt-item ${parent ? 'opt-child' : 'opt-parent'}`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.name = 'secteur';
      cb.value = code;
      cb.checked = state.sectors.has(code);
      const span = document.createElement('span');
      span.className = 'opt-txt';
      const strong = document.createElement('strong');
      strong.textContent = cleanLabel;
      const small = document.createElement('small');
      small.textContent = `${code}${parent ? ` · ${parent}` : ''}`;
      span.append(strong, small);
      label.append(cb, span);
      label.dataset.parent = parent || '';
      label.dataset.search = ENG.normSearch(`${code} ${cleanLabel} ${parent || ''}`);
      secNodes.push(label);
    }
    secBox.replaceChildren(...secNodes);
  }

  function syncPickerUI(meta) {
    byId('regionOptions').querySelectorAll('input[name="region"]').forEach(cb => {
      cb.checked = state.regions.has(cb.value);
    });
    byId('sectorOptions').querySelectorAll('label.opt-item').forEach(lbl => {
      const cb = lbl.querySelector('input');
      const parent = lbl.dataset.parent;
      cb.checked = state.sectors.has(cb.value);
      const coveredByParent = Boolean(parent && state.sectors.has(parent));
      cb.disabled = coveredByParent;
      lbl.classList.toggle('is-disabled', coveredByParent);
    });

    document.querySelectorAll('input[name="indicator"]').forEach(cb => {
      cb.checked = state.indicators.has(cb.value);
    });
    byId('optSeasonal').checked = state.showSeasonal;
    byId('optMatrix').checked = state.optMatrix;
    byId('optNa28Ref').checked = state.optNa28Ref;

    const regs = ENG.effectiveRegions(meta, state);
    const secs = ENG.effectiveSectors(meta, state);
    const indCount = state.indicators.size;
    byId('regionCountBadge').textContent = regs.includes('FR') ? 'France' : `${regs.length} rég.`;
    byId('sectorCountBadge').textContent = secs.includes('ALL') ? 'Tous' : `${secs.length} sélect.`;
    const indBadge = byId('indicatorCountBadge');
    if (indBadge) indBadge.textContent = `${indCount} / ${CFG.ALL_INDICATORS.length}`;
    byId('btnResetAll').disabled = ENG.isDefaultConfig(meta, state);

    byId('presetFR')?.classList.toggle('is-active', regs.length === 1 && regs[0] === 'FR');
    byId('presetMetro')?.classList.toggle('is-active', !regs.includes('FR') && sameSetValues(new Set(regs), CFG.METRO_CODES));
    byId('presetDrom')?.classList.toggle('is-active', !regs.includes('FR') && sameSetValues(new Set(regs), CFG.DROM_CODES));
    byId('presetAllSec')?.classList.toggle('is-active', secs.length === 1 && secs[0] === 'ALL');
    byId('presetBaroAll')?.classList.toggle('is-active', sameSetValues(state.indicators, CFG.ALL_INDICATORS));
    byId('presetCatChiffres')?.classList.toggle('is-active', sameSetValues(state.indicators, CFG.CAT_CHIFFRES));
    byId('presetCatEntreprises')?.classList.toggle('is-active', sameSetValues(state.indicators, CFG.CAT_ENTREPRISES));
    byId('presetCatEmploi')?.classList.toggle('is-active', sameSetValues(state.indicators, CFG.CAT_EMPLOI));
  }

  function renderActiveChips(meta) {
    const box = byId('activeChips');
    const chips = [];
    const regs = ENG.effectiveRegions(meta, state);
    const secs = ENG.effectiveSectors(meta, state);
    const regNames = new Map(meta.regions.map(r => [r[0], r[1]]));
    const secNames = new Map(meta.sectors.map(s => [s[0], s[2]]));

    if (!regs.includes('FR')) {
      for (const rc of regs) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.title = `Retirer ${regNames.get(rc) || rc}`;
        const cross = document.createElement('span');
        cross.setAttribute('aria-hidden', 'true');
        cross.textContent = '×';
        chip.append(`${regNames.get(rc) || rc} `, cross);
        chip.addEventListener('click', () => {
          state.regions.delete(rc);
          if (!state.regions.size) state.regions = new Set(['FR']);
          refreshReport();
        });
        chips.push(chip);
      }
    }
    if (!secs.includes('ALL')) {
      for (const sc of secs) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip chip-sec';
        chip.title = `Retirer ${secNames.get(sc) || sc}`;
        const cross = document.createElement('span');
        cross.setAttribute('aria-hidden', 'true');
        cross.textContent = '×';
        chip.append(`${sc} · ${secNames.get(sc) || sc} `, cross);
        chip.addEventListener('click', () => {
          state.sectors.delete(sc);
          if (!state.sectors.size) state.sectors = new Set(['ALL']);
          refreshReport();
        });
        chips.push(chip);
      }
    }
    box.replaceChildren(...chips);
    box.hidden = chips.length === 0;
  }

  function renderPreview() {
    const NLG = globalThis.BarometreNLG;
    const scope = state.scope;
    if (!scope) return;

    const pages = state.pages;
    if (state.activePage >= pages.length) state.activePage = 0;

    byId('summaryScopeReg').textContent = scope.regionLabel;
    byId('summaryScopeSec').textContent = scope.sectorLabel;
    byId('summaryScopeInd').textContent = `${scope.themeLabels.join(' · ')} (${scope.indicators.length} ind.)`;
    byId('summaryPageCount').textContent = `${pages.length} pages A4`;
    const badge = byId('btnPageBadge');
    if (badge) badge.textContent = `${pages.length} p.`;

    const nav = byId('pageTabs');
    const tabBtns = pages.map((pg, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(idx === state.activePage));
      btn.className = `page-tab${idx === state.activePage ? ' is-active' : ''}`;
      const numSpan = document.createElement('span');
      numSpan.textContent = String(idx + 1).padStart(2, '0');
      btn.append(numSpan, ` ${pg.title}`);
      btn.addEventListener('click', () => {
        state.activePage = idx;
        if (state.viewMode === 'all') {
          nav.querySelectorAll('.page-tab').forEach((b, bi) => {
            b.classList.toggle('is-active', bi === idx);
            b.setAttribute('aria-selected', String(bi === idx));
          });
          byId('pageCounter').textContent = `${idx + 1} / ${pages.length}`;
          byId('previewStage').querySelector(`[data-page="${idx + 1}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          renderPreview();
        }
      });
      return btn;
    });
    nav.replaceChildren(...tabBtns);

    const isAll = state.viewMode === 'all';
    const stage = byId('previewStage');
    stage.classList.toggle('is-all', isAll);
    if (isAll) {
      const sheets = pages.map((pg, idx) => {
        const sheet = document.createElement('div');
        sheet.className = 'preview-sheet';
        sheet.dataset.page = String(idx + 1);
        const svgEl = CORE.parseSvgToElement(PDF.namespaceSvgIds(pg.svg, `pv_p${idx}_`));
        if (svgEl) sheet.append(svgEl);
        return sheet;
      });
      stage.replaceChildren(...sheets);
    } else {
      const svgEl = CORE.parseSvgToElement(PDF.namespaceSvgIds(pages[state.activePage].svg, `pv_p${state.activePage}_`));
      if (svgEl) stage.replaceChildren(svgEl);
      else stage.replaceChildren();
    }

    byId('pageCounter').textContent = `${state.activePage + 1} / ${pages.length}`;
    byId('btnPrevPage').disabled = isAll || state.activePage <= 0;
    byId('btnNextPage').disabled = isAll || state.activePage >= pages.length - 1;
    const viewBtn = byId('btnViewMode');
    viewBtn.setAttribute('aria-pressed', String(isAll));
    viewBtn.textContent = isAll ? 'Page par page' : 'Toutes les pages';

    const horizonTxt = scope.headlineDate ? NLG.fmtMonthFr(scope.headlineDate) : NLG.dateFr(scope.latestDate);
    byId('kpiPreviewNote').textContent = `Dernier arrêté actif : ${horizonTxt}`;
  }

  async function refreshReport() {
    const meta = globalThis.BAROMETRE_META;
    syncPickerUI(meta);
    renderActiveChips(meta);

    if (!state.regions.size || !state.sectors.size || !state.indicators.size) {
      byId('btnExportPdf').disabled = true;
      setStatus('Sélectionnez au moins un territoire, un secteur et un indicateur.', 'warn');
      return;
    }
    byId('btnExportPdf').disabled = false;
    setStatus('');

    writeHashState(meta);
    await ENG.ensureDataForScope(meta, state);
    const scope = ENG.buildScope(meta, state);
    const pages = globalThis.BarometreSvgPages.buildPages(meta, scope);
    state.scope = scope;
    state.pages = pages;
    renderPreview();
  }

  async function exportPdfDirect() {
    if (!state.pages.length) return;
    const btn = byId('btnExportPdf');
    const spinner = btn.querySelector('.btn-spinner');
    const t0 = performance.now();

    btn.disabled = true;
    btn.classList.add('is-busy');
    if (spinner) spinner.hidden = false;

    try {
      const { pdfBytes, filename, pageCount, sizeKb } = await PDF.buildPdfBytes(
        state.pages,
        state.scope,
        {
          onProgress: msg => { setStatus(msg, 'ok'); },
        },
      );

      if (state.pdfUrl) URL.revokeObjectURL(state.pdfUrl);
      state.pdfUrl = URL.createObjectURL(new Blob([pdfBytes], { type: 'application/pdf' }));

      const tempLink = document.createElement('a');
      tempLink.href = state.pdfUrl;
      tempLink.download = filename;
      tempLink.hidden = true;
      document.body.append(tempLink);
      tempLink.click();
      tempLink.remove();

      const elapsed = ((performance.now() - t0) / 1000).toFixed(2).replace('.', ',');
      setStatus(`PDF généré en ${elapsed} s (${pageCount} pages · ${sizeKb} Ko).`, 'ok');
    } catch (err) {
      console.error(err);
      setStatus(`Erreur lors de la génération PDF : ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-busy');
      if (spinner) spinner.hidden = true;
    }
  }

  function wireEvents(meta) {
    byId('regionSearch').addEventListener('input', e => {
      const q = ENG.normSearch(e.target.value);
      byId('regionOptions').querySelectorAll('label.opt-item').forEach(lbl => {
        lbl.hidden = Boolean(q) && !lbl.dataset.search.includes(q);
      });
    });

    byId('sectorSearch').addEventListener('input', e => {
      const q = ENG.normSearch(e.target.value);
      byId('sectorOptions').querySelectorAll('label.opt-item').forEach(lbl => {
        lbl.hidden = Boolean(q) && !lbl.dataset.search.includes(q);
      });
    });

    byId('presetFR').addEventListener('click', () => { state.regions = new Set(['FR']); refreshReport(); });
    byId('presetMetro').addEventListener('click', () => { state.regions = new Set(CFG.METRO_CODES); refreshReport(); });
    byId('presetDrom').addEventListener('click', () => { state.regions = new Set(CFG.DROM_CODES); refreshReport(); });
    byId('presetAllSec').addEventListener('click', () => { state.sectors = new Set(['ALL']); refreshReport(); });

    const byCat = {
      chiffres: CFG.CAT_CHIFFRES,
      entreprises: CFG.CAT_ENTREPRISES,
      emploi: CFG.CAT_EMPLOI,
    };
    byId('presetBaroAll')?.addEventListener('click', () => {
      state.indicators = new Set(CFG.ALL_INDICATORS);
      refreshReport();
    });
    byId('presetCatChiffres')?.addEventListener('click', () => {
      state.indicators = new Set(CFG.CAT_CHIFFRES);
      refreshReport();
    });
    byId('presetCatEntreprises')?.addEventListener('click', () => {
      state.indicators = new Set(CFG.CAT_ENTREPRISES);
      refreshReport();
    });
    byId('presetCatEmploi')?.addEventListener('click', () => {
      state.indicators = new Set(CFG.CAT_EMPLOI);
      refreshReport();
    });

    document.querySelectorAll('[data-cat-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = byCat[btn.dataset.catToggle] || [];
        const allChecked = list.every(k => state.indicators.has(k));
        if (allChecked) list.forEach(k => state.indicators.delete(k));
        else list.forEach(k => state.indicators.add(k));
        refreshReport();
      });
    });

    byId('regionOptions').addEventListener('change', e => {
      const cb = e.target;
      if (cb.name !== 'region') return;
      if (cb.checked) {
        if (cb.value === 'FR') state.regions = new Set(['FR']);
        else {
          state.regions.delete('FR');
          state.regions.add(cb.value);
        }
      } else {
        state.regions.delete(cb.value);
      }
      refreshReport();
    });

    byId('sectorOptions').addEventListener('change', e => {
      const cb = e.target;
      if (cb.name !== 'secteur') return;
      if (cb.checked) {
        if (cb.value === 'ALL') state.sectors = new Set(['ALL']);
        else {
          state.sectors.delete('ALL');
          state.sectors.add(cb.value);
          if (cb.value.startsWith('GS')) {
            meta.sectors.filter(s => s[3] === cb.value).forEach(s => state.sectors.delete(s[0]));
          }
        }
      } else {
        state.sectors.delete(cb.value);
      }
      refreshReport();
    });

    document.querySelectorAll('input[name="indicator"]').forEach(cb => {
      cb.addEventListener('change', () => {
        if (cb.checked) state.indicators.add(cb.value);
        else state.indicators.delete(cb.value);
        refreshReport();
      });
    });
    byId('optSeasonal').addEventListener('change', e => { state.showSeasonal = e.target.checked; refreshReport(); });
    byId('optMatrix').addEventListener('change', e => { state.optMatrix = e.target.checked; refreshReport(); });
    byId('optNa28Ref').addEventListener('change', e => { state.optNa28Ref = e.target.checked; refreshReport(); });

    byId('btnResetAll').addEventListener('click', () => {
      state.regions = new Set(['FR']);
      state.sectors = new Set(['ALL']);
      state.indicators = new Set(CFG.ALL_INDICATORS);
      state.showSeasonal = true;
      state.optMatrix = true;
      state.optNa28Ref = true;
      state.activePage = 0;
      byId('regionSearch').value = '';
      byId('sectorSearch').value = '';
      byId('regionOptions').querySelectorAll('label.opt-item').forEach(l => { l.hidden = false; });
      byId('sectorOptions').querySelectorAll('label.opt-item').forEach(l => { l.hidden = false; });
      refreshReport();
    });

    byId('btnPrevPage').addEventListener('click', () => {
      if (state.viewMode === 'single' && state.activePage > 0) {
        state.activePage--;
        renderPreview();
      }
    });
    byId('btnNextPage').addEventListener('click', () => {
      if (state.viewMode === 'single' && state.activePage < state.pages.length - 1) {
        state.activePage++;
        renderPreview();
      }
    });
    byId('btnViewMode').addEventListener('click', () => {
      state.viewMode = state.viewMode === 'single' ? 'all' : 'single';
      renderPreview();
    });

    document.addEventListener('keydown', e => {
      if (state.viewMode !== 'single' || !state.pages.length) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' && state.activePage > 0) {
        state.activePage--;
        renderPreview();
      } else if (e.key === 'ArrowRight' && state.activePage < state.pages.length - 1) {
        state.activePage++;
        renderPreview();
      }
    });

    globalThis.addEventListener('hashchange', () => {
      ENG.parseHash(meta, state);
      refreshReport();
    });

    byId('btnExportPdf').addEventListener('click', exportPdfDirect);
  }

  async function init() {
    if (!globalThis.BAROMETRE_META) {
      const { dataPath } = CFG.getPaths();
      try {
        await ENG.loadScript(`${dataPath}/meta_snapshot.js`);
      } catch (err) {
        setStatus(`Données manquantes (${err.message}).`, 'error');
        return;
      }
    }
    const meta = globalThis.BAROMETRE_META;
    if (!meta) {
      setStatus('Données manquantes (meta_snapshot.js).', 'error');
      return;
    }
    ENG.parseHash(meta, state);

    const logoHost = byId('headerLogo');
    if (logoHost && !logoHost.childElementCount && meta.logoInner) {
      const logoSvg = CORE.parseSvgToElement(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 199 55.14" width="136" height="38" aria-label="Urssaf">${meta.logoInner}</svg>`,
      );
      if (logoSvg) logoHost.replaceChildren(logoSvg);
    }

    const latestDate = meta.dates[meta.dates.length - 1];
    const baroDate = meta.baroSummary?.trar_3h?.dates?.[0] || latestDate;
    const edStrong = document.createElement('strong');
    edStrong.textContent = globalThis.BarometreNLG.fmtMonthFr(baroDate);
    byId('headerEdition').replaceChildren(edStrong, ' · Baromètre complet');

    renderPickers(meta);
    wireEvents(meta);
    await refreshReport();
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => {
        if (state.scope && state.pages.length) {
          state.pages = globalThis.BarometreSvgPages.buildPages(meta, state.scope);
          renderPreview();
        }
      }).catch(() => {});
    }
    const idle = globalThis.requestIdleCallback || (fn => setTimeout(fn, 250));
    idle(() => PDF.preload().catch(() => {}));
  }

  document.addEventListener('DOMContentLoaded', init);
})();
