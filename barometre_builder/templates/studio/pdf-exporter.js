/* Export PDF 1-clic 100 % vectoriel (jsPDF + svg2pdf.js + polices OFL embarquées) */
(() => {
  'use strict';

  const CFG = globalThis.BarometreConfig;
  const ENG = globalThis.BarometreEngine;
  const CORE = globalThis.BarometreSvgCore;

  let preloadPromise = null;

  /**
   * Préfixe tous les id / url(#...) / href="#..." d'une planche SVG afin
   * d'éviter les collisions entre l'aperçu (#previewStage) et l'export vectoriel.
   */
  function namespaceSvgIds(svg, prefix) {
    return String(svg || '')
      .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
      .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`)
      .replace(/\bhref="#([^"]+)"/g, (_, id) => `href="#${prefix}${id}"`);
  }

  /** Construit un nom de fichier descriptif reflétant le périmètre et les thèmes actifs. */
  function buildExportFilename(scope) {
    const regTag = scope.isFR
      ? 'FR'
      : (scope.selectedRegions.length === 1 ? scope.selectedRegions[0] : `${scope.selectedRegions.length}reg`);
    const secTag = scope.isAllSectors
      ? 'TousSecteurs'
      : (scope.selectedSectors.length === 1 ? scope.selectedSectors[0] : `${scope.selectedSectors.length}sec`);
    const themeTag = scope.activeThemes.length === 3 ? 'Complet' : scope.activeThemes.join('-');
    return `Barometre-Urssaf-${themeTag}-${regTag}-${secTag}.pdf`;
  }

  /** Charge séquentiellement jsPDF puis svg2pdf.js et le bundle de polices OFL. */
  function preload() {
    if (!preloadPromise) {
      const { vendorPath } = CFG.getPaths();
      preloadPromise = ENG.loadScript(`${vendorPath}/jspdf.umd.min.js`)
        .then(() => Promise.all([
          ENG.loadScript(`${vendorPath}/svg2pdf.umd.min.js`),
          ENG.loadScript(`${vendorPath}/pdf-fonts.js`),
        ]))
        .catch(err => {
          preloadPromise = null;
          throw err;
        });
    }
    return preloadPromise;
  }

  /** Enregistre les polices OFL sous-ensemblées dans l'instance jsPDF. */
  function registerVectorFonts(doc) {
    const F = globalThis.BAROMETRE_PDF_FONTS || {};
    const specs = [
      ['Inter-Regular.ttf', 'Inter', 'normal'],
      ['Inter-Bold.ttf', 'Inter', 'bold'],
      ['PlusJakartaSans-Regular.ttf', 'Plus Jakarta Sans', 'normal'],
      ['PlusJakartaSans-Bold.ttf', 'Plus Jakarta Sans', 'bold'],
      ['PlusJakartaSans-ExtraBold.ttf', 'Plus Jakarta Sans ExtraBold', 'normal'],
    ];
    for (const [vfsName, family, style] of specs) {
      if (!F[vfsName]) continue;
      doc.addFileToVFS(vfsName, F[vfsName].data);
      doc.addFont(vfsName, family, style);
    }
  }

  /**
   * Normalise les attributs typographiques et symboles d'un clone DOM SVG
   * pour garantir une résolution 100 % TTF dans svg2pdf.js (aucun repli Helvetica/Times).
   */
  function normalizeSvgTreeForVector(svgEl) {
    const resolved = new WeakMap();
    const nodes = svgEl.querySelectorAll('text, tspan');
    for (const el of nodes) {
      const parentMeta = resolved.get(el.parentElement);
      const rawFam = el.getAttribute('font-family') || parentMeta?.fam || 'Inter';
      const rawW = el.getAttribute('font-weight') || parentMeta?.weight || '400';
      resolved.set(el, { fam: rawFam, weight: rawW });

      const numW = rawW === 'bold' ? 700 : rawW === 'normal' ? 400 : (parseInt(rawW, 10) || 400);
      const isDisplay = /Plus Jakarta Sans/i.test(rawFam);

      if (isDisplay) {
        if (numW >= 800) {
          el.setAttribute('font-family', 'Plus Jakarta Sans ExtraBold');
          el.setAttribute('font-weight', 'normal');
        } else if (numW >= 600) {
          el.setAttribute('font-family', 'Plus Jakarta Sans');
          el.setAttribute('font-weight', 'bold');
        } else {
          el.setAttribute('font-family', 'Plus Jakarta Sans');
          el.setAttribute('font-weight', 'normal');
        }
      } else {
        el.setAttribute('font-family', 'Inter');
        el.setAttribute('font-weight', numW >= 600 ? 'bold' : 'normal');
      }
    }

    // Remplace U+25B8 (▸) par U+25B6 (▶) présent dans Inter et Plus Jakarta Sans
    const walker = document.createTreeWalker(svgEl, NodeFilter.SHOW_TEXT);
    let txtNode;
    while ((txtNode = walker.nextNode())) {
      if (txtNode.nodeValue && txtNode.nodeValue.includes('\u25b8')) {
        txtNode.nodeValue = txtNode.nodeValue.replaceAll('\u25b8', '\u25b6');
      }
    }
  }

  /** Enregistre les @font-face OFL dans le document afin que svg2pdf mesure les largeurs exactes des glyphes TTF. */
  async function attachVectorFontFaces() {
    const F = globalThis.BAROMETRE_PDF_FONTS || {};
    const specs = [
      ['Inter-Regular.ttf', 'Inter', 400],
      ['Inter-Bold.ttf', 'Inter', 700],
      ['PlusJakartaSans-Regular.ttf', 'Plus Jakarta Sans', 400],
      ['PlusJakartaSans-Bold.ttf', 'Plus Jakarta Sans', 700],
      ['PlusJakartaSans-ExtraBold.ttf', 'Plus Jakarta Sans ExtraBold', 400],
    ];
    const cssRules = [];
    for (const [vfsName, family, weight] of specs) {
      if (!F[vfsName]) continue;
      cssRules.push(
        `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;src:url('data:font/ttf;base64,${F[vfsName].data}') format('truetype');}`,
      );
    }
    const styleEl = document.createElement('style');
    styleEl.id = 'barometreVectorFontFaces';
    styleEl.textContent = cssRules.join('\n');
    document.head.appendChild(styleEl);
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      await Promise.all([
        document.fonts.load('400 16px "Inter"'),
        document.fonts.load('700 16px "Inter"'),
        document.fonts.load('400 16px "Plus Jakarta Sans"'),
        document.fonts.load('700 16px "Plus Jakarta Sans"'),
        document.fonts.load('400 22px "Plus Jakarta Sans ExtraBold"'),
      ]).catch(() => {});
      await document.fonts.ready;
    }
    return styleEl;
  }

  /** Recale le surlignage bleu ciel #D8E8FC sur la boîte exacte du dernier <tspan> titre sous @font-face TTF. */
  function snapTitleHighlightRect(svgEl) {
    const hlRect = svgEl.querySelector('rect[fill="#D8E8FC"]');
    if (!hlRect) return;
    const rb = hlRect.getBBox();
    let bestTspan = null;
    let bestDist = 1e9;
    for (const txtEl of svgEl.querySelectorAll('text')) {
      const fs = parseFloat(txtEl.getAttribute('font-size') || '0');
      if (fs < 18) continue;
      const tspans = txtEl.querySelectorAll('tspan');
      if (!tspans.length) continue;
      const tb = txtEl.getBBox();
      const dy = Math.abs(tb.y + tb.height - (rb.y + rb.height));
      if (dy < bestDist) {
        bestDist = dy;
        bestTspan = tspans[tspans.length - 1];
      }
    }
    if (bestTspan) {
      const sb = bestTspan.getBBox();
      if (sb && sb.width > 0) {
        hlRect.setAttribute('x', (sb.x - 2).toFixed(1));
        hlRect.setAttribute('width', (sb.width + 4).toFixed(1));
      }
    }
  }

  /**
   * Assemble toutes les planches SVG en un document PDF A4 100 % vectoriel.
   * API autonome réutilisable depuis une page externe (ex. portail Baromètre).
   */
  async function buildPdfBytes(pages, scope, options = {}) {
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};

    onProgress('Chargement du moteur vectoriel…');
    await preload();

    const JsPDF = globalThis.jspdf?.jsPDF;
    if (!JsPDF) throw new Error('jsPDF non disponible.');

    const fontStyleEl = await attachVectorFontFaces();
    const doc = new JsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4', compress: true });
    registerVectorFonts(doc);
    doc.setProperties({
      title: `Baromètre Urssaf · ${scope.regionLabel} · ${scope.themeLabels.join(' · ')}`,
      subject: `${scope.sectorLabel} · ${scope.indicatorLabels.join(', ')}`,
      creator: 'Baromètre Urssaf · Studio PDF',
    });

    const stageHost = document.createElement('div');
    stageHost.setAttribute('aria-hidden', 'true');
    stageHost.style.cssText = 'position:fixed;left:-20000px;top:0;width:794px;height:1123px;opacity:0;pointer-events:none;overflow:hidden;';
    document.body.appendChild(stageHost);

    try {
      for (let i = 0; i < pages.length; i++) {
        if (i > 0) doc.addPage('a4', 'portrait');
        onProgress(`Rendu vectoriel page ${i + 1} / ${pages.length}…`);
        const svgEl = CORE.parseSvgToElement(namespaceSvgIds(pages[i].svg, `vec_p${i}_`));
        if (!svgEl) throw new Error(`SVG manquant à la page ${i + 1}`);
        stageHost.replaceChildren(svgEl);
        normalizeSvgTreeForVector(svgEl);
        snapTitleHighlightRect(svgEl);
        await doc.svg(svgEl, {
          x: 0,
          y: 0,
          width: 595.28,
          height: 841.89,
          loadExternalStyleSheets: false,
        });
      }
      const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
      return {
        pdfBytes,
        filename: buildExportFilename(scope),
        pageCount: pages.length,
        sizeKb: Math.round(pdfBytes.length / 1024),
      };
    } finally {
      stageHost.remove();
      fontStyleEl.remove();
    }
  }

  globalThis.BarometrePdfExporter = {
    namespaceSvgIds,
    buildExportFilename,
    preload,
    buildPdfBytes,
  };
})();
