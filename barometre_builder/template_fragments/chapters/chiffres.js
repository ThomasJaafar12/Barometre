      const chiffresPayrollChart = {
        chartSvgId: "chiffresPayrollChartSvg",
        tooltipId: "chiffresPayrollTooltip",
        periodLabel: monthLabel,
        periodType: "month",
        polarity: "standard",
        periodName: null,
        tickInterval: 12,
        responsive: true,
        openDataUrl: CHRONO_OPEN_DATA_URLS.chiffresPayroll,
        sourceText: "Source : Urssaf · Masse salariale mensuelle brute.",
      };
      const chiffresPayrollMetric = {
        levelKey: "value",
        yoyKey: "yearlyChange",
        subChangeKey: "monthlyChange",
        label: "Masse salariale brute",
        liveLabel: "Masse salariale",
        liveShort: "Masse sal.",
        tableLabel: "Masse salariale brute",
        csvLabel: "Masse salariale brute (€)",
        tooltipLevel: formatCurrency,
        tableFormat: formatCurrency,
      };
      let displayedChiffresScope;
      let chiffresPayrollObserver;

      function drawChiffresPayroll(points, onHoverPoint = null, scopeText = "") {
        const billions = d3.max(points, ({ value }) => value) >= 1e9;
        drawEmploymentChart({
          ...chiffresPayrollChart,
          scopeText,
          onHoverPoint,
        }, points, {
          ...chiffresPayrollMetric,
          axisTitle: billions ? "Niveau (Md€)" : "Niveau (M€)",
          compactAxisTitle: billions ? "Niveau (Md€)" : "Niveau (M€)",
          axisTick: (value) => billions ? `${frNumber(value / 1e9, 1)} Md€` : `${frNumber(value / 1e6, 1)} M€`,
        });
      }

      function renderChiffresPayrollRanking(scopes, date, selectedCode) {
        const { points: nationalPoints } = scopes.national.payrollEarly;
        const national = date ? nationalPoints.findLast((point) => point.date === date)
          : nationalPoints.findLast(({ value }) => Number.isFinite(value));
        const rankingDate = date || national?.date;
        const total = national?.value;
        const hasTotal = Number.isFinite(total) && total > 0;
        const rows = [];
        if (rankingDate) {
          for (const { code, name } of DATA.regions) {
            const point = scopes[code]?.payrollEarly.points.findLast(({ date }) => date === rankingDate);
            if (!Number.isFinite(point?.value)) continue;
            rows.push({ key: code, label: name, value: point.value, share: hasTotal ? point.value / total * 100 : null });
          }
          rows.sort((left, right) => right.value - left.value || left.label.localeCompare(right.label, "fr"));
        }

        const ranking = document.getElementById("chiffresPayrollRanking");
        ranking.hidden = !rows.length;
        if (ranking.hidden) return;
        const period = document.getElementById("chiffresPayrollRankingPeriod");
        period.textContent = monthLabel(rankingDate);
        period.dateTime = rankingDate;
        renderSectorRanking({
          containerId: "chiffresPayrollRankingTable", rows, selectedKey: selectedCode,
          labelHeader: "Région", valueLabel: "Masse", changeLabel: "Part nationale",
          formatLabel: ({ label }) => label, formatValue: formatCurrency,
          formatSecondary: ({ share }) => formatPercent(share, 2),
          selectionLabel: ({ label }) => `Afficher la région ${label}`,
          onSelect: (key) => {
            if (key !== selectedCode) transitionToRegion(key, true);
          },
          onHover: (hoveredRow) => {
            const reg = chronoGhostRegistry.get(chiffresPayrollChart.chartSvgId);
            if (!reg) return;
            if (!hoveredRow || hoveredRow.key === selectedCode) { reg.setGhost(null); return; }
            const pts = scopes[hoveredRow.key]?.payrollEarly?.points || [];
            reg.setGhost(hoveredRow, pts, "value");
          },
        });
        const table = document.getElementById("chiffresPayrollRankingTable");
        const activeRow = table.querySelector(".is-active");
        if (activeRow) {
          requestAnimationFrame(() => {
            const top = activeRow.offsetTop - table.clientHeight / 2 + activeRow.offsetHeight / 2;
            table.scrollTop = Math.max(0, top);
          });
        }
      }

      function renderChiffresPayroll({ points }, scopes, code) {
        const latest = points.findLast(({ value }) => Number.isFinite(value));
        const territory = scopeLabel();
        const panel = document.getElementById("chiffresPayrollCurrentLevel")?.closest(".employment-dashboard-panel");
        chronoEnsureRailBadge(panel);
        chronoSyncScope(chiffresPayrollChart.chartSvgId, `${code}:payrollEarly`);

        document.getElementById("chiffresPayrollTitle").textContent = `Masse salariale mensuelle du secteur privé · ${territory}`;
        document.getElementById("chiffresPayrollScope").textContent = territory;
        const statsWrap = panel?.querySelector(".employment-dashboard-stats");
        const updatePayrollRail = (pt, isHovering) => {
          const active = pt || latest;
          const period = document.getElementById("chiffresPayrollPeriod");
          chronoSetScrubPeriod(period, active ? monthLabel(active.date) : "Données indisponibles", isHovering);
          if (period) {
            if (active) period.dateTime = active.date;
            else period.removeAttribute("datetime");
          }
          document.getElementById("chiffresPayrollCurrentLevel").textContent = formatCurrency(active?.value);
          renderEmploymentTrend("chiffresPayrollCurrentYoY", active?.yearlyChange, "standard", employmentSignedPercent, { horizon: "GA" });
          renderEmploymentTrend("chiffresPayrollCurrentMoM", active?.monthlyChange, "standard", employmentSignedPercent, { horizon: "GM" });
          const visiblePts = chronoSlicePoints(points, chronoGetState(chiffresPayrollChart.chartSvgId).preset, "month");
          chronoRenderRangeGauge(panel, active?.value, visiblePts, (p) => p.value, formatCurrency, statsWrap);
          chronoFitRailStats(panel);
        };
        updatePayrollRail(latest, false);

        renderChiffresPayrollRanking(scopes, latest?.date, code);
        drawChiffresPayroll(points, updatePayrollRail, territory);
        if (!chiffresPayrollObserver) {
          chiffresPayrollObserver = new ResizeObserver(([{ target }]) => {
            const width = target.clientWidth;
            const viewBoxWidth = width > 0 && width < 520 ? Math.max(280, Math.round(width)) : 820;
            if (width && displayedChiffresScope && viewBoxWidth !== target.viewBox.baseVal.width) {
              drawChiffresPayroll(displayedChiffresScope.payrollEarly.points, updatePayrollRail, scopeLabel());
            }
          });
          chiffresPayrollObserver.observe(document.getElementById(chiffresPayrollChart.chartSvgId));
        }
      }

      function renderChiffresModule() {
        const { scopes, arrears } = DATA.modules.chiffres;
        const code = state.phase === "national" ? "national" : state.selectedRegion;
        const scope = scopes[code];
        if (displayedChiffresScope === scope) return;
        renderChiffresPayroll(scope.payrollEarly, scopes, code);
        renderTrarModule(arrears);
        renderChiffresDpae(scope.dpae);
        displayedChiffresScope = scope;
      }
