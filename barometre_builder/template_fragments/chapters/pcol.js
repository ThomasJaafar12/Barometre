      const pcolPointWindows = new WeakMap();
      const pcolRankingRows = new WeakMap();

      const PCOL_SECTOR_GROUPS = [
        { key: "industry", label: "Industrie & agriculture", codes: ["AZ", "C1", "C2", "C3", "C4", "C5", "DE"] },
        { key: "trade", label: "Construction & commerce", codes: ["FZ", "GZ", "HZ", "IZ"] },
        { key: "business", label: "Services", codes: ["JZ", "KZ", "LZ", "MN", "OQ", "RU"] },
        { key: "collective", label: "Autres", codes: ["Inconnu"] },
      ];

      function normalizePcolPoints(rawPoints, displayStartDate) {
        const cached = pcolPointWindows.get(rawPoints);
        if (cached && cached.displayStartDate === displayStartDate) return cached.points;
        const history = new Map(rawPoints.map((point) => [point[0], point]));
        const change = (value, previous) => previous ? Math.round((value / previous - 1) * 1000) / 10 : null;
        const points = rawPoints.filter((point) => point[0] >= displayStartDate).map(([date, nb, jobs]) => {
          const year = Number(date.slice(0, 4));
          const month = Number(date.slice(5, 7));
          const previousYear = history.get(`${year - 1}${date.slice(4)}`);
          const previousQuarter = history.get(`${month > 3 ? year : year - 1}-${String(month > 3 ? month - 3 : 10).padStart(2, "0")}-01`);
          return {
            date, nb, jobs,
            nb_yoy: change(nb, previousYear?.[1]), jobs_yoy: change(jobs, previousYear?.[2]),
            nb_qoq: change(nb, previousQuarter?.[1]), jobs_qoq: change(jobs, previousQuarter?.[2]),
          };
        });
        pcolPointWindows.set(rawPoints, { displayStartDate, points });
        return points;
      }

      function renderPcolTopSectors(rows, scope, displayStartDate) {
        let rankingRows = pcolRankingRows.get(rows);
        if (!rankingRows) {
          rankingRows = rows.map((sector) => ({ ...sector, value: sector.nb, yoy: sector.nb_yoy }));
          pcolRankingRows.set(rows, rankingRows);
        }
        renderSectorRanking({
          containerId: "pcolTopSectorsTable",
          tableClass: "pcol-top-table",
          rows: rankingRows,
          selectedKey: state.pcolSectorKey,
          polarity: "inverse",
          toggleDefaultHint: true,
          valueLabel: "Nombre",
          formatValue: (value) => frNumber(value, 0),
          emptyMessage: "Aucune procédure sectorielle sur ce trimestre.",
          onHover: (hoveredRow) => {
            const reg = chronoGhostRegistry.get("pcolChartSvg");
            if (!reg) return;
            if (!hoveredRow || hoveredRow.key === state.pcolSectorKey) { reg.setGhost(null); return; }
            const pts = normalizePcolPoints(scope?.modes[state.pcolMode]?.[hoveredRow.key] || [], displayStartDate);
            reg.setGhost(hoveredRow, pts, "nb");
          },
          onSelect: (key) => {
            state.pcolSectorKey = key === state.pcolSectorKey ? "population-entiere" : key;
            renderPcolModule();
            document.getElementById("pcolSectorPicker").querySelector(".employment-sector-trigger").focus({ preventScroll: true });
          },
        });
      }

      function renderPcolModule() {
        const data = DATA.modules.pcol;
        const scope = state.phase === "national" ? data?.national : data?.regions[state.selectedRegion];
        if (!data) return;
        if (!data.sectors.some((sector) => sector.key === state.pcolSectorKey)) state.pcolSectorKey = "population-entiere";
        if (!data.modes.some((mode) => mode.id === state.pcolMode)) state.pcolMode = "all";
        const sector = data.sectors.find((item) => item.key === state.pcolSectorKey);
        const mode = data.modes.find((item) => item.id === state.pcolMode);
        const points = normalizePcolPoints(scope?.modes[state.pcolMode]?.[state.pcolSectorKey] || [], data.displayStartDate);
        const latest = points[points.length - 1];

        const pcolPanel = document.querySelector(".pcol-dashboard-panel");
        chronoEnsureRailBadge(pcolPanel);
        chronoSyncScope("pcolChartSvg", `${state.phase}:${state.selectedRegion}:${state.pcolMode}:${state.pcolSectorKey}`);

        document.getElementById("pcolChartTitle").textContent = `Procédures collectives : ${scopeLabel()}`;
        document.getElementById("pcolScope").textContent = `${scopeLabel()} • ${sector.label}`;
        renderEmploymentSectorPicker("pcolSectorPicker", data.sectors, "pcolSectorKey", renderPcolModule, PCOL_SECTOR_GROUPS);
        renderQuarterlyModeSwitch("pcolModeSwitch", data.modes, state.pcolMode, (key) => {
          state.pcolMode = key;
          renderPcolModule();
        });

        const kpiBlocks = pcolPanel?.querySelectorAll(".delai-kpi-block") || [];
        const updatePcolRail = (pt, isHovering) => {
          const active = pt || latest;
          const period = document.getElementById("pcolPeriod");
          chronoSetScrubPeriod(period, active ? quarterLabel(active.date) : "Données indisponibles", isHovering);
          if (period) period.dateTime = active?.date || "";
          document.getElementById("pcolCurrentNb").textContent = active ? frNumber(active.nb, 0) : "—";
          document.getElementById("pcolCurrentJobs").textContent = active ? frNumber(active.jobs, 0) : "—";
          renderEmploymentTrend("pcolCurrentNbYoY", active?.nb_yoy, "inverse", employmentSignedPercent, { horizon: "GA" });
          renderEmploymentTrend("pcolCurrentNbQoQ", active?.nb_qoq, "inverse", employmentSignedPercent, { horizon: "GT" });
          renderEmploymentTrend("pcolCurrentJobsYoY", active?.jobs_yoy, "inverse", employmentSignedPercent, { horizon: "GA" });
          renderEmploymentTrend("pcolCurrentJobsQoQ", active?.jobs_qoq, "inverse", employmentSignedPercent, { horizon: "GT" });
          const visiblePts = chronoSlicePoints(points, chronoGetState("pcolChartSvg").preset, "quarter");
          chronoRenderRangeGauge(kpiBlocks[0], active?.nb, visiblePts, (p) => p.nb, (v) => frNumber(v, 0));
          chronoRenderRangeGauge(kpiBlocks[1], active?.jobs, visiblePts, (p) => p.jobs, (v) => frNumber(v, 0));
          chronoFitRailStats(pcolPanel);
        };
        updatePcolRail(latest, false);

        document.getElementById("pcolTopSectorsMeta").textContent = latest ? quarterLabel(latest.date) : "—";
        renderPcolTopSectors(scope?.topSectors[state.pcolMode] || [], scope, data.displayStartDate);
        const noteText = "Entreprises employeuses · données brutes, non corrigées des variations saisonnières.";
        document.getElementById("pcolDataNote").textContent = noteText;
        drawQuarterlyComparisonChart({
          svgId: "pcolChartSvg", tooltipId: "pcolTooltip", points,
          periodType: "quarter",
          polarity: "inverse",
          openDataUrl: CHRONO_OPEN_DATA_URLS.pcol,
          sourceText: noteText,
          tableCols: [
            { key: "nb", label: "Nombre de procédures", swatch: "solid-blue", primary: true, format: (value) => frNumber(value, 0) },
            { key: "nb_yoy", label: "Évol. proc. 1 an", csvLabel: "Évol. proc. 1 an (%)", trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
            { key: "jobs", label: "Emplois menacés ou détruits", swatch: "dashed-green", format: (value) => frNumber(value, 0) },
            { key: "jobs_yoy", label: "Évol. emplois 1 an", csvLabel: "Évol. emplois 1 an (%)", trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
          ],
          onHoverPoint: updatePcolRail,
          description: `Évolution trimestrielle des procédures collectives et des emplois menacés ou détruits — ${mode.label}`,
          scope: `${scopeLabel()} • ${sector.label}`,
          series: [
            { key: "nb", label: "Procédures collectives", shortLabel: "Procédures coll.", axisLabel: "Nb de procédures", compactAxisLabel: "Procédures", color: "#004B9B", format: (value) => frNumber(value, 0), pillFormat: (value) => frNumber(value, 0), axisFormat: chronoFormatAxisCount, yoyKey: "nb_yoy" },
            { key: "jobs", label: "Emplois menacés", shortLabel: "Emplois men.", axisLabel: "Emplois menacés", compactAxisLabel: "Emplois", color: "#006655", format: (value) => frNumber(value, 0), pillFormat: chronoFormatCompactCount, axisFormat: chronoFormatAxisCount, yoyKey: "jobs_yoy" },
          ],
        });
      }
