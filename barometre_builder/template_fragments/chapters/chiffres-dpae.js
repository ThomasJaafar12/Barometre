      const CHIFFRES_DPAE_MODES = [
        { id: "value", label: "CDI et CDD longs" },
        { id: "cdi", label: "CDI" },
        { id: "cddlong", label: "CDD de plus d’un mois" },
      ];
      let chiffresDpaeMode = "value";

      function renderChiffresDpae(series) {
        const scope = scopeLabel();
        const histories = {
          value: series?.points || [],
          cdi: series?.contracts?.cdi?.points || [],
          cddlong: series?.contracts?.cddlong?.points || [],
        };
        const latestByMode = Object.fromEntries(CHIFFRES_DPAE_MODES.map(({ id }) => [id,
          histories[id].findLast((point) => Number.isFinite(point.value)),
        ]));
        const byDate = Object.fromEntries(CHIFFRES_DPAE_MODES.map(({ id }) => [id,
          new Map(histories[id].map((point) => [point.date, point])),
        ]));
        const modes = CHIFFRES_DPAE_MODES.filter(({ id }) => latestByMode[id]);
        const contractModes = modes.filter(({ id }) => id !== "value");
        const totalMode = CHIFFRES_DPAE_MODES[0];
        const contractLabel = (mode) => mode.id === "value" ? "CDI et CDD de plus d’un mois" : mode.label;
        const formatLevel = (value) => frNumber(value, 0);
        document.getElementById("chiffresDpaeTitle").textContent = `Déclarations préalables à l’embauche · ${scope}`;
        document.getElementById("chiffresDpaeScope").textContent = scope;
        document.getElementById("chiffresDpaeControls").hidden = modes.length < 2;
        document.getElementById("chiffresDpaeContracts").hidden = !contractModes.length;

        const dpaePanel = document.getElementById("chiffresDpaeCurrentLevel")?.closest(".dpae-dashboard-panel");
        chronoEnsureRailBadge(dpaePanel);

        function selectMode(key) {
          chiffresDpaeMode = key;
          renderMode(modes.find(({ id }) => id === key));
        }

        function renderMode(mode) {
          const latest = latestByMode[mode.id];
          chronoSyncScope("chiffresDpaeChartSvg", `${scope}:${mode.id}`);
          renderQuarterlyModeSwitch("chiffresDpaeModeSwitch", modes, mode.id, selectMode);
          const contractsPeriod = document.getElementById("chiffresDpaeContractsPeriod");
          if (contractsPeriod) {
            contractsPeriod.textContent = monthLabel(latest?.date);
            if (latest?.date) contractsPeriod.dateTime = latest.date;
          }
          document.getElementById("chiffresDpaeCurrentLabel").textContent = `Nombre de DPAE · ${contractLabel(mode)}`;

          const visibleModes = [mode];
          if (mode.id !== "value" && latestByMode.value) visibleModes.push(totalMode);
          const dates = [...new Set(visibleModes.flatMap(({ id }) => Array.from(byDate[id].keys())))].sort();
          const points = dates.map((date) => {
            const point = { date };
            for (const { id } of visibleModes) {
              const observation = byDate[id].get(date);
              point[id] = observation?.value;
              point[`${id}_yoy`] = observation?.yearlyChange;
              point[`${id}_mom`] = observation?.monthlyChange;
            }
            return point;
          });

          const kpiBlock = dpaePanel?.querySelector(".delai-kpi-block");
          const contractsBlock = document.getElementById("chiffresDpaeContracts");
          const updateChiffresDpaeRail = (pt, isHovering) => {
            const usePt = Boolean(pt && Number.isFinite(pt[mode.id]));
            const period = document.getElementById("chiffresDpaePeriod");
            const activeDate = usePt ? pt.date : latest?.date;
            const val = usePt ? pt[mode.id] : latest?.value;
            const yoy = usePt ? pt[`${mode.id}_yoy`] : latest?.yearlyChange;
            const mom = usePt ? pt[`${mode.id}_mom`] : latest?.monthlyChange;
            chronoSetScrubPeriod(period, activeDate ? monthLabel(activeDate) : "—", isHovering);
            if (period) {
              if (activeDate) period.dateTime = activeDate;
              else period.removeAttribute("datetime");
            }
            document.getElementById("chiffresDpaeCurrentLevel").textContent = formatLevel(val);
            renderEmploymentTrend("chiffresDpaeCurrentYoY", yoy, "standard", employmentSignedPercent, { horizon: "GA" });
            renderEmploymentTrend("chiffresDpaeCurrentMoM", mom, "standard", employmentSignedPercent, { horizon: "GM" });
            const visiblePts = chronoSlicePoints(points, chronoGetState("chiffresDpaeChartSvg").preset, "month");
            chronoRenderRangeGauge(kpiBlock, val, visiblePts, (p) => p[mode.id], chronoFormatCompactCount);

            const totalVal = activeDate ? byDate.value.get(activeDate)?.value : null;
            const cdiVal = activeDate ? byDate.cdi.get(activeDate)?.value : null;
            const cddVal = activeDate ? byDate.cddlong.get(activeDate)?.value : null;
            chronoRenderDpaeShareBar(contractsBlock, totalVal > 0 && cdiVal != null && cddVal != null ? [
              { label: "CDI", pct: (cdiVal / totalVal) * 100, color: "#004B9B" },
              { label: "CDD +30J", pct: (cddVal / totalVal) * 100, color: "#00816D" },
            ] : null);
            chronoFitRailStats(dpaePanel);
          };
          updateChiffresDpaeRail(null, false);

          renderSectorRanking({
            containerId: "chiffresDpaeContractsTable", tableClass: "dpae-contract-table", labelHeader: "Contrat", showRank: false,
            polarity: "standard",
            rows: contractModes.map(({ id, label }) => {
              const point = byDate[id].get(latest?.date);
              return { key: id, label, value: point?.value, yoy: point?.yearlyChange };
            }),
            valueLabel: "Nombre", formatValue: formatLevel,
            formatLabel: ({ key, label }) => `${key === "cdi" ? "CDI" : "+30J"} · ${label}`,
            selectionLabel: ({ label }) => `Afficher les DPAE en ${label}`, selectedKey: mode.id,
            emptyMessage: "Aucune donnée disponible par contrat.",
            onHover: (hoveredRow) => {
              const reg = chronoGhostRegistry.get("chiffresDpaeChartSvg");
              if (!reg) return;
              if (!hoveredRow || hoveredRow.key === mode.id) { reg.setGhost(null); return; }
              reg.setGhost(hoveredRow, histories[hoveredRow.key] || [], "value");
            },
            onSelect: (key) => selectMode(key === mode.id ? "value" : key),
          });

          const shortContractLabel = (item) => item.id === "value" ? "CDI & +30J" : (item.id === "cddlong" ? "CDD +30J" : "CDI");
          const chartSeries = visibleModes.map((item, index) => ({
            key: item.id, label: contractLabel(item), shortLabel: shortContractLabel(item), yoyKey: `${item.id}_yoy`,
            axisLabel: "Nombre de DPAE", compactAxisLabel: "DPAE",
            color: index ? "#006655" : "#004B9B", format: formatLevel,
            pillFormat: chronoFormatCompactCount,
            axisFormat: chronoFormatAxisCount,
            compactFormat: (value) => value >= 1e3 ? `${frNumber(value / 1e3, 0)} k` : formatLevel(value),
          }));
          const tableCols = visibleModes.flatMap((item, index) => [
            {
              key: item.id,
              label: contractLabel(item),
              swatch: index === 0 ? "solid-blue" : "dashed-green",
              primary: index === 0,
              format: formatLevel,
            },
            {
              key: `${item.id}_yoy`,
              label: index === 0 ? "Évol. 1 an" : `Évol. ${shortContractLabel(item)} 1 an`,
              csvLabel: `${contractLabel(item)} GA (%)`,
              trend: true,
              unit: "%",
              format: (v) => chronoSigned(v, "%", 1),
            },
          ]);
          document.getElementById("chiffresDpaeLegend").replaceChildren(...(latest ? chartSeries : []).map(({ color, label }, idx) => {
            const chip = textElement("span", "", "legend-chip");
            const line = textElement("i", "", `legend-line${idx ? " is-dashed" : ""}`);
            line.style.color = color;
            line.setAttribute("aria-hidden", "true");
            chip.append(line, document.createTextNode(label));
            return chip;
          }));
          drawQuarterlyComparisonChart({
            svgId: "chiffresDpaeChartSvg", tooltipId: "chiffresDpaeTooltip", points, scope, sharedScale: true,
            periodLabel: monthLabel, periodType: "month",
            polarity: "standard",
            openDataUrl: CHRONO_OPEN_DATA_URLS.chiffresDpae,
            sourceText: "Source : Urssaf · DPAE mensuelles. Les déclarations mesurent des intentions d’embauche.",
            tableCols,
            onHoverPoint: updateChiffresDpaeRail,
            description: latest ? "Évolution mensuelle des déclarations préalables à l’embauche"
              : "Déclarations préalables à l’embauche · données indisponibles",
            series: chartSeries,
          });
        }

        renderMode(modes.find(({ id }) => id === chiffresDpaeMode) || modes[0] || totalMode);
      }
