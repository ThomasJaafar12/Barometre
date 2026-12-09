      const dpaePointWindows = new WeakMap();

      function normalizeDpaePoints(rawPoints, displayStartDate) {
        const cached = dpaePointWindows.get(rawPoints);
        if (cached && cached.displayStartDate === displayStartDate) return cached.points;
        const history = new Map(rawPoints.map((point) => [point.date, {
          ...point, long: Number.isFinite(point.cdi) && Number.isFinite(point.cddlong) ? point.cdi + point.cddlong : null,
        }]));
        const change = (value, previous) => Number.isFinite(value) && Number.isFinite(previous) && previous !== 0
          ? Math.round((value / previous - 1) * 1000) / 10 : null;
        const points = [...history.values()].filter((point) => point.date >= displayStartDate).map((point) => {
          const year = Number(point.date.slice(0, 4));
          const month = Number(point.date.slice(5, 7));
          const previousYear = history.get(`${year - 1}${point.date.slice(4)}`);
          const previousMonth = history.get(`${month > 1 ? year : year - 1}-${String(month > 1 ? month - 1 : 12).padStart(2, "0")}-01`);
          const result = { ...point };
          ["value", "long", "cdi", "cddlong", "cddcourt"].forEach((key) => {
            result[`${key}_yoy`] = change(point[key], previousYear?.[key]);
            result[`${key}_mom`] = change(point[key], previousMonth?.[key]);
          });
          return result;
        });
        dpaePointWindows.set(rawPoints, { displayStartDate, points });
        return points;
      }

      function selectDpaeMode(key) {
        state.dpaeMode = key;
        renderDpaeModule();
        document.querySelector('#dpaeModeSwitch [aria-pressed="true"]').focus({ preventScroll: true });
      }

      function dpaeCompactNumber(value) {
        if (value >= 1e6) return `${frNumber(value / 1e6, 1)} M`;
        if (value >= 1e3) return `${frNumber(value / 1e3, 0)} k`;
        return frNumber(value, 0);
      }

      function renderDpaeModule() {
        const data = DATA.modules.dpae;
        if (!data) return;
        const scope = state.phase === "national" ? data.national : data.regions[state.selectedRegion];
        const mode = data.modes.find((item) => item.id === state.dpaeMode) || data.modes[0];
        state.dpaeMode = mode.id;
        const points = normalizeDpaePoints(scope?.points || [], data.displayStartDate);
        const latest = points[points.length - 1];

        const dpaePanel = document.querySelector(".dpae-dashboard-panel");
        chronoEnsureRailBadge(dpaePanel);
        chronoSyncScope("dpaeChartSvg", `${state.phase}:${state.selectedRegion}:${mode.id}`);

        const title = `Déclarations préalables à l’embauche : ${scopeLabel()}`;
        document.getElementById("dpaeChartTitle").textContent = title;
        document.getElementById("dpaeScope").textContent = `${scopeLabel()} • ${mode.label}`;
        renderQuarterlyModeSwitch("dpaeModeSwitch", data.modes, mode.id, selectDpaeMode);
        document.getElementById("dpaeCurrentNbLabel").textContent = `Nombre de DPAE · ${mode.label}`;

        const kpiBlocks = dpaePanel?.querySelectorAll(".delai-kpi-block") || [];
        const contractsBlock = document.getElementById("dpaeContractsTable")?.closest(".delai-top-sectors-block");
        const updateDpaeRail = (pt, isHovering) => {
          const active = pt || latest;
          const period = document.getElementById("dpaePeriod");
          chronoSetScrubPeriod(period, active ? monthLabel(active.date) : "Données indisponibles", isHovering);
          if (period) period.dateTime = active?.date || "";
          document.getElementById("dpaeCurrentNb").textContent = frNumber(active?.[mode.key], 0);
          document.getElementById("dpaeCurrentLong").textContent = frNumber(active?.long, 0);
          document.getElementById("dpaeLongShare").textContent = active?.long != null && active.value > 0
            ? `${formatPercent(active.long / active.value * 100)} de l’ensemble des déclarations` : "";
          renderEmploymentTrend("dpaeCurrentNbYoY", active?.[`${mode.key}_yoy`], "standard", employmentSignedPercent, { horizon: "GA" });
          renderEmploymentTrend("dpaeCurrentNbMoM", active?.[`${mode.key}_mom`], "standard", employmentSignedPercent, { horizon: "GM" });
          renderEmploymentTrend("dpaeCurrentLongYoY", active?.long_yoy, "standard", employmentSignedPercent, { horizon: "GA" });
          renderEmploymentTrend("dpaeCurrentLongMoM", active?.long_mom, "standard", employmentSignedPercent, { horizon: "GM" });
          const visiblePts = chronoSlicePoints(points, chronoGetState("dpaeChartSvg").preset, "month");
          chronoRenderRangeGauge(kpiBlocks[0], active?.[mode.key], visiblePts, (p) => p[mode.key], chronoFormatCompactCount);
          chronoRenderRangeGauge(kpiBlocks[1], active?.long, visiblePts, (p) => p.long, chronoFormatCompactCount);
          chronoRenderDpaeShareBar(contractsBlock, active && active.value > 0 ? [
            { label: "CDD −30J", pct: (active.cddcourt / active.value) * 100, color: "#004B9B" },
            { label: "CDD +30J", pct: (active.cddlong / active.value) * 100, color: "#00816D" },
            { label: "CDI", pct: (active.cdi / active.value) * 100, color: "#64748B" },
          ] : null);
          chronoFitRailStats(dpaePanel);
        };
        updateDpaeRail(latest, false);

        document.getElementById("dpaeLegendNb").textContent = mode.label;
        document.getElementById("dpaeContractsMeta").textContent = latest ? monthLabel(latest.date) : "—";
        renderSectorRanking({
          containerId: "dpaeContractsTable", tableClass: "dpae-contract-table", labelHeader: "Contrat", showRank: false,
          polarity: "standard",
          rows: latest ? data.modes.filter((item) => item.id !== "all").map((item) => ({
            key: item.id, valueKey: item.key, label: item.label, value: latest[item.key], yoy: latest[`${item.key}_yoy`],
          })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1)) : [],
          valueLabel: "Nombre", formatValue: (value) => frNumber(value, 0),
          formatLabel: (item) => `${item.key === "cdi" ? "CDI" : item.key === "cddlong" ? "+30J" : "−30J"} · ${item.label}`,
          selectionLabel: (item) => `Afficher les DPAE en ${item.label}`, selectedKey: mode.id,
          emptyMessage: "Aucune donnée par contrat pour ce territoire.",
          onHover: (hoveredRow) => {
            const reg = chronoGhostRegistry.get("dpaeChartSvg");
            if (!reg) return;
            if (!hoveredRow || hoveredRow.key === mode.id) { reg.setGhost(null); return; }
            reg.setGhost(hoveredRow, points, hoveredRow.valueKey);
          },
          onSelect: (key) => selectDpaeMode(key === mode.id ? "all" : key),
        });

        const missing = DATA.regions.filter((region) => !data.coveredRegions.includes(region.code)).map((region) => region.name);
        const coverageText = !scope
          ? `Les données DPAE ne sont pas disponibles pour ${scopeLabel()} dans le fichier fourni.`
          : state.phase === "national" && missing.length ? `Périmètre national : régions disponibles dans le fichier, hors ${missing.join(", ")}.` : "";
        document.getElementById("dpaeCoverageNote").textContent = coverageText;
        drawQuarterlyComparisonChart({
          svgId: "dpaeChartSvg", tooltipId: "dpaeTooltip", points, sharedScale: true,
          periodLabel: monthLabel, periodType: "month",
          polarity: "standard",
          openDataUrl: CHRONO_OPEN_DATA_URLS.dpae,
          sourceText: "Source : Urssaf · Déclarations préalables à l’embauche mensuelles.",
          tableCols: [
            { key: mode.key, label: mode.label, swatch: "solid-blue", primary: true, format: (value) => frNumber(value, 0) },
            { key: `${mode.key}_yoy`, label: "Évol. 1 an", csvLabel: `${mode.label} GA (%)`, trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
            { key: "long", label: "CDI et CDD +30J", swatch: "dashed-green", format: (value) => frNumber(value, 0) },
            { key: "long_yoy", label: "Évol. CDI/+30J 1 an", csvLabel: "CDI et CDD +30J GA (%)", trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
          ],
          onHoverPoint: updateDpaeRail,
          description: `Évolution mensuelle des déclarations préalables à l’embauche — ${mode.label}`,
          scope: scopeLabel(),
          series: [
            { key: mode.key, label: mode.label, shortLabel: mode.label, axisLabel: "Nombre de DPAE", compactAxisLabel: "DPAE", color: "#004B9B", format: (value) => frNumber(value, 0), pillFormat: (value) => frNumber(value, 0), axisFormat: chronoFormatAxisCount, compactFormat: dpaeCompactNumber, yoyKey: `${mode.key}_yoy` },
            { key: "long", label: "CDI et CDD +30J", shortLabel: "CDI & +30J", color: "#006655", format: (value) => frNumber(value, 0), pillFormat: (value) => frNumber(value, 0), axisFormat: chronoFormatAxisCount, yoyKey: "long_yoy" },
          ],
        });
      }
