      const delaiPointWindows = new WeakMap();
      const delaiPickerContexts = new WeakMap();
      const delaiRankingContexts = new WeakMap();

      function getDelaiScopeData() {
        if (!DATA.modules.delai) return null;
        return state.phase === "national"
          ? DATA.modules.delai.national
          : (DATA.modules.delai.regions && DATA.modules.delai.regions[state.selectedRegion]);
      }

      function normalizeDelaiPoint(raw) {
        if (!raw) return null;
        if (Array.isArray(raw)) {
          return {
            date: raw[0],
            nb: raw[1],
            mt: raw[2],
            duree: raw[3],
            nb_yoy: raw[4],
            mt_yoy: raw[5],
            nb_qoq: raw[6],
            mt_qoq: raw[7],
          };
        }
        return raw;
      }

      function formatDelaiCurrency(value) {
        if (value == null) return "—";
        const num = Number(value);
        if (num >= 1e6) {
          return `${frNumber(num / 1e6, 2)} M€`;
        }
        if (num >= 1e3) {
          return `${frNumber(num / 1e3, 1)} k€`;
        }
        return `${frNumber(num, 0)} €`;
      }

      function formatDelaiQuarter(dateStr) {
        if (!dateStr) return "—";
        const parts = dateStr.split("-");
        const year = parts[0];
        const month = parseInt(parts[1], 10);
        const quarter = Math.ceil(month / 3);
        return `T${quarter} ${year}`;
      }

      function setDelaiSectorPickerOpen(control, isOpen) {
        const trigger = control.querySelector(".employment-sector-trigger");
        const menu = control.querySelector(".employment-sector-menu");
        control.classList.toggle("is-open", isOpen);
        trigger.setAttribute("aria-expanded", String(isOpen));
        if (isOpen) {
          requestAnimationFrame(() => {
            const activeOption = menu.querySelector(".employment-sector-option.is-active") || menu.querySelector(".employment-sector-option");
            activeOption?.focus();
          });
        }
      }

      function renderDelaiSectorPicker(sectors, currentSectorKey, onSelect) {
        const picker = document.getElementById("delaiSectorPicker");
        if (!picker) return;
        const trigger = picker.querySelector(".employment-sector-trigger");
        const triggerValue = document.getElementById("delaiSectorTriggerValue");
        const menu = document.getElementById("delaiSectorMenu");
        let context = delaiPickerContexts.get(picker);
        if (!context) {
          context = { sectors: null, optionKeys: new WeakMap(), onSelect };
          delaiPickerContexts.set(picker, context);
          trigger.onclick = (event) => {
            event.stopPropagation();
            const isOpen = picker.classList.contains("is-open");
            closeEmploymentSectorPickers();
            setDelaiSectorPickerOpen(picker, !isOpen);
          };
          menu.addEventListener("click", (event) => {
            const option = event.target.closest(".employment-sector-option");
            if (!option || !context.optionKeys.has(option)) return;
            setDelaiSectorPickerOpen(picker, false);
            context.onSelect(context.optionKeys.get(option));
          });
        }
        context.onSelect = onSelect;

        const selectedOption = sectors.find((s) => s.id === currentSectorKey) || sectors[0];
        if (triggerValue) {
          triggerValue.textContent = selectedOption ? selectedOption.label : "Ensemble des secteurs";
        }

        if (context.sectors !== sectors) {
          context.sectors = sectors;
          context.optionKeys = new WeakMap();
          menu.replaceChildren();
          sectors.forEach((sec) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `employment-sector-option${sec.id === currentSectorKey ? " is-active" : ""}`;
            btn.setAttribute("role", "option");
            btn.setAttribute("aria-selected", String(sec.id === currentSectorKey));
            btn.append(textElement("span", sec.label), textElement("span", "", "employment-sector-option-dot"));
            context.optionKeys.set(btn, sec.id);
            menu.appendChild(btn);
          });
        }
        menu.querySelectorAll(".employment-sector-option").forEach((option) => {
          const isSelected = context.optionKeys.get(option) === currentSectorKey;
          option.classList.toggle("is-active", isSelected);
          option.setAttribute("aria-selected", String(isSelected));
        });
      }

      function updateDelaiTrendElement(elementId, value) {
        const el = document.getElementById(elementId);
        if (!el) return;
        renderEmploymentTrend(el, value, "inverse");
      }

      function renderDelaiTopSectorsTable(topSectors, onSectorClick, onSectorHover) {
        const rows = (topSectors || []).map((sector) => ({
          ...sector,
          key: sector.id,
          value: sector.mt,
          yoy: sector.mt_yoy,
        }));
        renderSectorRanking({
          containerId: "delaiTopSectorsTable",
          tableClass: "delai-top-table-reworked",
          rows,
          selectedKey: state.delaiSectorKey,
          polarity: "inverse",
          toggleDefaultHint: true,
          valueLabel: "Montant",
          formatLabel: (row) => row.label,
          formatValue: formatDelaiCurrency,
          subLabel: (row) => `${frNumber(row.nb, 0)} accords`,
          emptyMessage: "Aucune donnée sectorielle disponible.",
          onHover: onSectorHover,
          onSelect: (key) => onSectorClick?.(key),
        });
      }

      function renderDelaiModule() {
        const delaiData = DATA.modules.delai;
        const scope = getDelaiScopeData();
        const mainPanel = document.querySelector(".delai-main");
        if (!delaiData || !scope || !scope.modes) {
          if (mainPanel) {
            renderEmptyState(mainPanel, "Données indisponibles", "Le module des accords de délais n'a pu être chargé.");
          }
          return;
        }

        if (!state.delaiSectorKey) state.delaiSectorKey = "ensemble";
        if (!state.delaiMode) state.delaiMode = "all";

        const currentMode = state.delaiMode;
        const currentSectorKey = state.delaiSectorKey;
        const sectors = delaiData.sectors || [];
        const modes = delaiData.modes || [];

        const chartTitle = document.getElementById("delaiChartTitle");
        if (chartTitle) {
          const regName = state.phase === "national" ? "France entière" : (regionsByCode.get(state.selectedRegion)?.name || "");
          chartTitle.textContent = `Accords de délais de paiement des indépendants : ${regName}`;
        }

        const scopeElem = document.getElementById("delaiScope");
        const periodElem = document.getElementById("delaiPeriod");
        const activeSector = sectors.find((s) => s.id === currentSectorKey);
        const sectorLabel = activeSector ? activeSector.label : "Ensemble des secteurs";
        if (scopeElem) {
          scopeElem.textContent = `${scopeLabel()} • ${sectorLabel}`;
        }
        if (periodElem) {
          periodElem.textContent = formatDelaiQuarter(delaiData.latestDate);
        }

        renderDelaiSectorPicker(sectors, currentSectorKey, (newSector) => {
          state.delaiSectorKey = newSector;
          renderDelaiModule();
        });

        renderQuarterlyModeSwitch("delaiModeSwitch", modes, currentMode, (newMode) => {
          state.delaiMode = newMode;
          renderDelaiModule();
        });

        const modeData = scope.modes[currentMode] || scope.modes["all"] || {};
        const rawPoints = modeData[currentSectorKey] || modeData["ensemble"] || [];
        let points = delaiPointWindows.get(rawPoints);
        if (!points) {
          points = rawPoints.map(normalizeDelaiPoint);
          delaiPointWindows.set(rawPoints, points);
        }

        const delaiPanel = document.querySelector(".delai-dashboard-panel");
        chronoEnsureRailBadge(delaiPanel);
        chronoSyncScope("delaiChartSvg", `${state.phase}:${state.selectedRegion}:${currentMode}:${currentSectorKey}`);

        const latestPoint = points.length ? points[points.length - 1] : null;
        const currentNbEl = document.getElementById("delaiCurrentNb");
        const currentMtEl = document.getElementById("delaiCurrentMt");
        const kpiBlocks = delaiPanel?.querySelectorAll(".delai-kpi-block") || [];
        const updateDelaiRail = (pt, isHovering) => {
          const active = pt || latestPoint;
          chronoSetScrubPeriod(periodElem, active ? formatDelaiQuarter(active.date) : formatDelaiQuarter(delaiData.latestDate), isHovering);
          if (active) {
            if (currentNbEl) currentNbEl.textContent = frNumber(active.nb, 0);
            if (currentMtEl) currentMtEl.textContent = formatDelaiCurrency(active.mt);
            updateDelaiTrendElement("delaiCurrentNbYoY", active.nb_yoy);
            updateDelaiTrendElement("delaiCurrentNbQoQ", active.nb_qoq);
            updateDelaiTrendElement("delaiCurrentMtYoY", active.mt_yoy);
            updateDelaiTrendElement("delaiCurrentMtQoQ", active.mt_qoq);
          } else {
            if (currentNbEl) currentNbEl.textContent = "—";
            if (currentMtEl) currentMtEl.textContent = "—";
            updateDelaiTrendElement("delaiCurrentNbYoY", null);
            updateDelaiTrendElement("delaiCurrentNbQoQ", null);
            updateDelaiTrendElement("delaiCurrentMtYoY", null);
            updateDelaiTrendElement("delaiCurrentMtQoQ", null);
          }
          if (kpiBlocks[1]) {
            let dureeEl = kpiBlocks[1].querySelector(".chrono-delai-duree");
            if (!dureeEl) {
              dureeEl = textElement("div", "", "rail-subnote chrono-delai-duree");
              kpiBlocks[1].querySelector(".employment-dashboard-level")?.append(dureeEl);
            }
            const hasDur = active?.duree != null;
            dureeEl.textContent = hasDur ? `Durée moyenne : ${frNumber(active.duree, 1)} mois` : "";
            dureeEl.hidden = !hasDur;
          }
          const visiblePts = chronoSlicePoints(points, chronoGetState("delaiChartSvg").preset, "quarter");
          chronoRenderRangeGauge(kpiBlocks[0], active?.nb, visiblePts, (p) => p.nb, (v) => frNumber(v, 0));
          chronoRenderRangeGauge(kpiBlocks[1], active?.mt, visiblePts, (p) => p.mt, formatDelaiCurrency);
          chronoFitRailStats(delaiPanel);
        };
        updateDelaiRail(latestPoint, false);

        const topSectorsMeta = document.getElementById("delaiTopSectorsMeta");
        if (topSectorsMeta && latestPoint) topSectorsMeta.textContent = formatDelaiQuarter(latestPoint.date);
        const topSectors = (scope.topSectors && scope.topSectors[currentMode]) || [];
        renderDelaiTopSectorsTable(
          topSectors,
          (secId) => {
            state.delaiSectorKey = secId === state.delaiSectorKey ? "ensemble" : secId;
            renderDelaiModule();
          },
          (hoveredRow) => {
            const reg = chronoGhostRegistry.get("delaiChartSvg");
            if (!reg) return;
            if (!hoveredRow || hoveredRow.key === state.delaiSectorKey) { reg.setGhost(null); return; }
            const rawGhost = modeData[hoveredRow.key] || [];
            let ghostPts = delaiPointWindows.get(rawGhost);
            if (!ghostPts) {
              ghostPts = rawGhost.map(normalizeDelaiPoint);
              delaiPointWindows.set(rawGhost, ghostPts);
            }
            reg.setGhost(hoveredRow, ghostPts, "mt");
          },
        );

        drawQuarterlyComparisonChart({
          svgId: "delaiChartSvg", tooltipId: "delaiTooltip", points,
          periodType: "quarter",
          polarity: "inverse",
          ghostSeriesIndex: 1,
          openDataUrl: CHRONO_OPEN_DATA_URLS.delai,
          sourceText: "Source : Urssaf · Travailleurs indépendants, accords proactifs et sur demande.",
          tableCols: [
            { key: "nb", label: "Nombre d’accords", swatch: "solid-blue", primary: true, format: (value) => frNumber(value, 0) },
            { key: "nb_yoy", label: "Évol. nb 1 an", csvLabel: "Évol. nb 1 an (%)", trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
            { key: "mt", label: "Montant accordé", csvLabel: "Montant accordé (€)", swatch: "dashed-green", format: formatDelaiCurrency },
            { key: "mt_yoy", label: "Évol. montant 1 an", csvLabel: "Évol. montant 1 an (%)", trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
            { key: "duree", label: "Durée moy.", csvLabel: "Durée moyenne (mois)", format: (v) => (v != null ? `${frNumber(v, 1)} mois` : "—") },
          ],
          onHoverPoint: updateDelaiRail,
          description: "Évolution trimestrielle des accords de délais de paiement des travailleurs indépendants",
          scope: sectorLabel,
          series: [
            { key: "nb", label: "Nombre d’accords", shortLabel: "Nb d’accords", axisLabel: "Nb d’accords", compactAxisLabel: "Accords", color: "#004B9B", format: (value) => frNumber(value, 0), pillFormat: (value) => frNumber(value, 0), axisFormat: chronoFormatAxisCount, yoyKey: "nb_yoy" },
            { key: "mt", label: "Montant accordé", shortLabel: "Montant", axisLabel: "Montant accordé", compactAxisLabel: "Montant", color: "#006655", format: formatDelaiCurrency, pillFormat: formatDelaiCurrency, axisFormat: chronoFormatAxisMillions, yoyKey: "mt_yoy" },
          ],
        });
      }
