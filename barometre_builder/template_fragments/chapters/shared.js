      const employmentPickerContexts = new WeakMap();
      const DATAVIZ_MISSING_STYLE = { hex: "#E2E8F0", ink: "#475569" };

      function datavizSemanticStops(polarity = "lower-better") {
        // Institutionnel Contraste: Best (Green) -> Worst (Red), with WCAG AA/AAA ink pairs.
        const bestToWorst = [
          { hex: paletteToken("employment-treemap-positive", "#0B7A67"), ink: "#FFFFFF" },
          { hex: paletteToken("employment-treemap-positive-light", "#5CCBA7"), ink: "#0F1E36" },
          { hex: paletteToken("employment-treemap-neutral", "#F6D98B"), ink: "#0F1E36" },
          { hex: paletteToken("employment-treemap-negative-light", "#F38E72"), ink: "#0F1E36" },
          { hex: paletteToken("employment-treemap-negative", "#C81E45"), ink: "#FFFFFF" },
        ];
        return polarity === "lower-better" ? bestToWorst : bestToWorst.slice().reverse();
      }

      function treemapPalette() {
        const [green, lightGreen, neutral, lightRed, red] = datavizSemanticStops("lower-better");
        return {
          negative: [lightRed.hex, red.hex],
          positive: [lightGreen.hex, green.hex],
          neutral: neutral.hex,
        };
      }

      function treemapVariationScaleInfo() {
        const stops = datavizSemanticStops("higher-better");
        const thresholds = [-2.0, -0.5, 0.5, 2.0];
        const labels = ["< −2,0 %", "−2,0 à < −0,5 %", "−0,5 à +0,5 %", "+0,5 à < +2,0 %", "≥ +2,0 %"];
        const scale = d3.scaleThreshold(thresholds, stops);
        const indexScale = d3.scaleThreshold(thresholds, d3.range(stops.length));
        return {
          stops,
          labels,
          styleFor: (value) => (Number.isFinite(value) ? scale(value) : DATAVIZ_MISSING_STYLE),
          binFor: (value) => (Number.isFinite(value) ? indexScale(value) : -1),
        };
      }

      function treemapVariationColorScale() {
        const { styleFor } = treemapVariationScaleInfo();
        return (value) => styleFor(value).hex;
      }

      function treemapVariationLegend() {
        const { stops, labels } = treemapVariationScaleInfo();
        return stops.map((stop, index) => {
          const key = textElement("span", "", "trar-color-key");
          const swatch = textElement("i", "");
          swatch.style.backgroundColor = stop.hex;
          swatch.setAttribute("aria-hidden", "true");
          key.append(swatch, document.createTextNode(labels[index]));
          return key;
        });
      }

      function ensureNdHatchPattern(svg, idPrefix = "viz") {
        const patternId = `${String(idPrefix).replace(/[^a-zA-Z0-9_-]/g, "")}NdHatch`;
        let defs = svg.select("defs.viz-hatch-defs");
        if (defs.empty()) {
          defs = svg.insert("defs", ":first-child").attr("class", "viz-hatch-defs");
        }
        if (defs.select(`#${patternId}`).empty()) {
          const pattern = defs.append("pattern")
            .attr("id", patternId)
            .attr("width", 7)
            .attr("height", 7)
            .attr("patternUnits", "userSpaceOnUse")
            .attr("patternTransform", "rotate(45)");
          pattern.append("rect").attr("width", 7).attr("height", 7).attr("fill", DATAVIZ_MISSING_STYLE.hex);
          pattern.append("line")
            .attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 7)
            .attr("stroke", "#94A3B8").attr("stroke-width", 2);
        }
        return `url(#${patternId})`;
      }

      function evaluateAnalyticalSentiment({ value, change, polarity = "higher-better", binIndex = -1 }) {
        if (!Number.isFinite(value)) return { sentiment: "missing", arrow: "" };
        if (Number.isFinite(change)) {
          if (polarity === "lower-better") {
            if (change < -0.02) return { sentiment: "favorable", arrow: "↘" };
            if (change > 0.02) return { sentiment: "unfavorable", arrow: "↗" };
            return { sentiment: "neutral", arrow: "→" };
          }
          if (change > 0.05) return { sentiment: "favorable", arrow: "↗" };
          if (change < -0.05) return { sentiment: "unfavorable", arrow: "↘" };
          return { sentiment: "neutral", arrow: "→" };
        }
        if (binIndex < 0) return { sentiment: "neutral", arrow: "" };
        if (polarity === "lower-better") {
          if (binIndex <= 1) return { sentiment: "favorable", arrow: "" };
          if (binIndex >= 3) return { sentiment: "unfavorable", arrow: "" };
          return { sentiment: "neutral", arrow: "" };
        }
        if (binIndex >= 3) return { sentiment: "favorable", arrow: "" };
        if (binIndex <= 1) return { sentiment: "unfavorable", arrow: "" };
        return { sentiment: "neutral", arrow: "" };
      }

      function buildAnalyticalTooltipContent(container, payload) {
        const {
          overline, title, metricLabel, valueText, deltaText,
          hasValue, sentiment, stops, binIndex, contextLabel, contextValue,
        } = payload;
        const nodes = [];
        if (overline) nodes.push(textElement("div", overline, "viz-tt-overline"));
        nodes.push(textElement("div", title, "viz-tt-title"));

        const grid = document.createElement("div");
        grid.className = "viz-tt-grid";
        const kpi = document.createElement("div");
        if (metricLabel) kpi.append(textElement("span", metricLabel, "viz-tt-kpi-label"));
        kpi.append(textElement("div", valueText, `viz-tt-kpi-val${hasValue ? "" : " is-missing-txt"}`));
        grid.append(kpi);
        if (deltaText) {
          grid.append(textElement("span", deltaText, `viz-tt-delta is-${sentiment || "neutral"}`));
        }
        nodes.push(grid);

        if (contextLabel && contextValue) {
          const sub = document.createElement("div");
          sub.className = "viz-tt-sub";
          sub.append(textElement("span", contextLabel), textElement("strong", contextValue));
          nodes.push(sub);
        }

        if (hasValue && Array.isArray(stops) && stops.length) {
          const gauge = document.createElement("div");
          gauge.className = "viz-tt-gauge";
          gauge.setAttribute("aria-hidden", "true");
          stops.forEach((stop, index) => {
            const seg = document.createElement("div");
            seg.className = `viz-tt-gauge-seg${index === binIndex ? " is-active" : ""}`;
            seg.style.backgroundColor = stop.hex || stop;
            gauge.append(seg);
          });
          nodes.push(gauge);
        }

        container.replaceChildren(...nodes);
      }

      let analyticalTooltipEl = null;
      function getAnalyticalTooltipEl() {
        if (analyticalTooltipEl) return analyticalTooltipEl;
        const el = document.createElement("div");
        el.id = "vizAnalyticalTooltip";
        el.className = "viz-analytical-tooltip";
        el.setAttribute("role", "status");
        el.setAttribute("aria-hidden", "true");
        document.body.append(el);
        analyticalTooltipEl = el;
        return el;
      }

      function showAnalyticalTooltip(position, payload) {
        const el = getAnalyticalTooltipEl();
        buildAnalyticalTooltipContent(el, payload);
        el.classList.add("is-visible");
        el.setAttribute("aria-hidden", "false");
        const gap = 14;
        const width = el.offsetWidth || 260;
        const height = el.offsetHeight || 120;
        const clientX = position?.clientX ?? 0;
        const clientY = position?.clientY ?? 0;
        let left = clientX + gap;
        let top = clientY - height - gap;
        if (left + width > window.innerWidth - 12) left = clientX - width - gap;
        if (top < 12) top = clientY + gap;
        el.style.left = `${Math.max(12, Math.min(left, window.innerWidth - width - 12))}px`;
        el.style.top = `${Math.max(12, Math.min(top, window.innerHeight - height - 12))}px`;
      }

      function hideAnalyticalTooltip() {
        if (!analyticalTooltipEl) return;
        analyticalTooltipEl.classList.remove("is-visible");
        analyticalTooltipEl.setAttribute("aria-hidden", "true");
      }

      const vizTooltipMarks = new WeakMap();
      const vizTooltipViews = new WeakMap();
      let activeVizTooltip = null;
      let vizTooltipFrame = null;

      function dismissVizTooltip(svg = null) {
        if (!activeVizTooltip || (svg && activeVizTooltip.view.svg !== svg)) return;
        const { element, view } = activeVizTooltip;
        activeVizTooltip = null;
        if (vizTooltipFrame != null) cancelAnimationFrame(vizTooltipFrame);
        vizTooltipFrame = null;
        element.classList.remove("is-viz-tooltip-active");
        view.options.hide?.();
      }

      function paintVizTooltip() {
        vizTooltipFrame = null;
        if (!activeVizTooltip) return;
        const { element, view, position } = activeVizTooltip;
        if (!element.isConnected || view.options.enabled?.() === false) {
          dismissVizTooltip();
          return;
        }
        const bounds = position ? null : element.getBoundingClientRect();
        view.options.show(position || { clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 }, element.__data__, element);
      }

      function openVizTooltip(element, mode, position = null) {
        const view = vizTooltipMarks.get(element);
        if (view.options.enabled?.() === false) return;
        if (activeVizTooltip?.element !== element) dismissVizTooltip();
        if (vizTooltipFrame != null) cancelAnimationFrame(vizTooltipFrame);
        element.classList.add("is-viz-tooltip-active");
        activeVizTooltip = { element, view, mode, position };
        paintVizTooltip();
      }

      function markVizTabStop(view, element) {
        if (view.options.arrowNavigation && view.current !== element) {
          view.current?.setAttribute("tabindex", "-1");
          element.setAttribute("tabindex", "0");
          view.current = element;
        }
      }

      function activateVizMark(element, position = null) {
        const view = vizTooltipMarks.get(element);
        if (view.options.enabled?.() === false) return;
        markVizTabStop(view, element);
        openVizTooltip(element, "activation", position);
        if (element.getAttribute("aria-disabled") !== "true") view.options.activate?.(element.__data__, element);
      }

      function onVizMarkKeyDown(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const view = vizTooltipMarks.get(this);
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (!event.repeat) activateVizMark(this);
          return;
        }
        if (!view.options.arrowNavigation) return;
        const index = view.elements.indexOf(this);
        const offsets = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
        const lastIndex = view.elements.length - 1;
        const next = event.key === "Home" ? 0 : event.key === "End" ? lastIndex : index + offsets[event.key];
        if (Number.isNaN(next)) return;
        event.preventDefault();
        view.elements[Math.max(0, Math.min(next, lastIndex))].focus({ preventScroll: true });
      }

      function bindVizTooltip(selection, options) {
        const elements = selection.nodes();
        if (!elements.length) return;
        const svg = elements[0].ownerSVGElement;
        let view = vizTooltipViews.get(svg);
        if (!view) {
          view = { svg };
          vizTooltipViews.set(svg, view);
        }
        const newMarks = selection.filter(function() { return !vizTooltipMarks.has(this); });
        view.options = options;
        view.elements = elements;
        if (!elements.includes(view.current)) view.current = elements[0];
        selection.each(function() { vizTooltipMarks.set(this, view); })
          .attr("tabindex", function() { return !options.arrowNavigation || this === view.current ? 0 : -1; })
          .attr("role", options.activate ? "button" : "img")
          .attr("aria-label", options.label);
        newMarks
          .on("pointerenter.vizTooltip", function(event) {
            if (event.pointerType !== "touch") openVizTooltip(this, "hover", event);
          })
          .on("pointermove.vizTooltip", function(event) {
            if (activeVizTooltip?.element !== this || activeVizTooltip.mode !== "hover") return;
            activeVizTooltip.position = event;
            if (vizTooltipFrame == null) vizTooltipFrame = requestAnimationFrame(paintVizTooltip);
          })
          .on("pointerleave.vizTooltip", function() {
            if (activeVizTooltip?.element === this && activeVizTooltip.mode === "hover") dismissVizTooltip();
          })
          .on("focus.vizTooltip", function() {
            markVizTabStop(vizTooltipMarks.get(this), this);
            openVizTooltip(this, "focus");
          })
          .on("blur.vizTooltip", function() {
            if (activeVizTooltip?.element === this) dismissVizTooltip();
          })
          .on("click.vizTooltip", function(event) {
            activateVizMark(this, event.detail ? event : null);
          })
          .on("keydown.vizTooltip", onVizMarkKeyDown);
        if (activeVizTooltip?.view === view) {
          if (elements.includes(activeVizTooltip.element)) {
            if (vizTooltipFrame == null) paintVizTooltip();
          } else dismissVizTooltip();
        }
      }

      document.addEventListener("pointerdown", (event) => {
        if (activeVizTooltip && !activeVizTooltip.element.contains(event.target)) dismissVizTooltip();
      }, true);
      document.addEventListener("keydown", (event) => {
        if (activeVizTooltip && event.key === "Escape") dismissVizTooltip();
      });

      function employmentSectorCode(option) {
        return option.label.trim().split(/\s+/, 1)[0];
      }

      function employmentSectorDisplayLabel(option) {
        if (option.key === "population-entiere") return option.label;
        const code = employmentSectorCode(option);
        const description = option.label
          .slice(code.length)
          .trim()
          .replace(/^[-–—:]\s*/, "");
        return description ? `${code} — ${description}` : option.label;
      }

      function setEmploymentSectorPickerOpen(control, isOpen, focusPosition = "active") {
        const trigger = control.querySelector(".employment-sector-trigger");
        const menu = control.querySelector(".employment-sector-menu");
        control.closest(".employment-main, .trar-panel-head")?.classList.toggle("has-open-sector-picker", isOpen);
        control.classList.toggle("is-open", isOpen);
        trigger.setAttribute("aria-expanded", String(isOpen));
        if (!isOpen) return;
        requestAnimationFrame(() => {
          const options = [...menu.querySelectorAll(".employment-sector-option")];
          const target = focusPosition === "last"
            ? options[options.length - 1]
            : options.find((option) => option.getAttribute("aria-selected") === "true") || options[0];
          target?.focus();
        });
      }

      function closeEmploymentSectorPickers(except = null) {
        document.querySelectorAll(".employment-sector-picker.is-open").forEach((control) => {
          if (control !== except) setEmploymentSectorPickerOpen(control, false);
        });
      }

      function renderEmploymentSectorPicker(controlId, sectorOptions, stateKey, onRender, groups) {
        const control = document.getElementById(controlId);
        const trigger = control.querySelector(".employment-sector-trigger");
        const triggerValue = control.querySelector(".employment-sector-trigger-value");
        const menu = control.querySelector(".employment-sector-menu");
        const selectedOption = sectorOptions.find((option) => option.key === state[stateKey]) || sectorOptions[0];
        const aggregateOption = sectorOptions.find((option) => option.key === "population-entiere");
        const previousContext = employmentPickerContexts.get(control);
        employmentPickerContexts.set(control, { sectorOptions, groups, stateKey, onRender });

        const selectedDisplayLabel = employmentSectorDisplayLabel(selectedOption);
        triggerValue.textContent = selectedDisplayLabel;
        trigger.setAttribute("aria-label", `Choisir le secteur, actuellement ${selectedDisplayLabel}`);
        menu.id = `${controlId}Menu`;
        trigger.setAttribute("aria-controls", menu.id);
        if (!previousContext || previousContext.sectorOptions !== sectorOptions || previousContext.groups !== groups) {
          menu.replaceChildren();

          const createOptionButton = (option, extraClass = "") => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = `employment-sector-option${extraClass ? ` ${extraClass}` : ""}${option.key === state[stateKey] ? " is-active" : ""}`;
            button.dataset.sectorKey = option.key;
            button.setAttribute("role", "option");
            button.setAttribute("aria-selected", String(option.key === state[stateKey]));
            const label = document.createElement("span");
            label.textContent = employmentSectorDisplayLabel(option);
            const dot = document.createElement("span");
            dot.className = "employment-sector-active-dot";
            dot.setAttribute("aria-hidden", "true");
            button.append(label, dot);
            return button;
          };

          const header = document.createElement("div");
          header.className = "employment-sector-menu-header";
          const title = document.createElement("span");
          title.className = "employment-sector-menu-title";
          title.textContent = "Sélection du secteur d’activité";
          header.appendChild(title);
          if (aggregateOption) header.appendChild(createOptionButton(aggregateOption, "employment-sector-all-option"));
          menu.appendChild(header);

          const grid = document.createElement("div");
          grid.className = "employment-sector-grid";
          menu.appendChild(grid);
          groups.forEach((group) => {
            const options = sectorOptions
              .filter((option) => group.codes.includes(employmentSectorCode(option)))
              .sort((left, right) => group.codes.indexOf(employmentSectorCode(left)) - group.codes.indexOf(employmentSectorCode(right)));
            if (!options.length) return;
            const column = document.createElement("section");
            column.className = `employment-sector-column employment-sector-column--${group.key}`;
            column.setAttribute("role", "group");
            const groupTitleId = `${controlId}-${group.key}-title`;
            column.setAttribute("aria-labelledby", groupTitleId);

            const columnHeader = document.createElement("div");
            columnHeader.className = "employment-sector-column-header";
            const badge = document.createElement("span");
            badge.className = "employment-sector-badge";
            badge.id = groupTitleId;
            badge.textContent = group.label;
            const count = document.createElement("span");
            count.className = "employment-sector-count";
            count.textContent = String(options.length);
            columnHeader.append(badge, count);

            const list = document.createElement("ul");
            list.className = "employment-sector-list";
            options.forEach((option) => {
              const item = document.createElement("li");
              item.appendChild(createOptionButton(option));
              list.appendChild(item);
            });
            column.append(columnHeader, list);
            grid.appendChild(column);
          });

        }
        menu.querySelectorAll(".employment-sector-option").forEach((option) => {
          const isSelected = option.dataset.sectorKey === state[stateKey];
          option.classList.toggle("is-active", isSelected);
          option.setAttribute("aria-selected", String(isSelected));
        });

        if (!control.dataset.bound) {
          trigger.addEventListener("click", () => {
            const shouldOpen = !control.classList.contains("is-open");
            closeEmploymentSectorPickers(control);
            setEmploymentSectorPickerOpen(control, shouldOpen);
          });
          trigger.addEventListener("keydown", (event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            closeEmploymentSectorPickers(control);
            setEmploymentSectorPickerOpen(control, true, event.key === "ArrowUp" ? "last" : "active");
          });
          menu.addEventListener("click", (event) => {
            const option = event.target.closest(".employment-sector-option");
            if (!option) return;
            const context = employmentPickerContexts.get(control);
            state[context.stateKey] = option.dataset.sectorKey;
            setEmploymentSectorPickerOpen(control, false);
            context.onRender();
            requestAnimationFrame(() => control.querySelector(".employment-sector-trigger")?.focus());
          });
          menu.addEventListener("keydown", (event) => {
            const options = [...menu.querySelectorAll(".employment-sector-option")];
            const currentIndex = options.indexOf(document.activeElement);
            let nextIndex = null;
            if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = Math.min(currentIndex + 1, options.length - 1);
            if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = Math.max(currentIndex - 1, 0);
            if (event.key === "Home") nextIndex = 0;
            if (event.key === "End") nextIndex = options.length - 1;
            if (nextIndex != null) {
              event.preventDefault();
              options[nextIndex]?.focus();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setEmploymentSectorPickerOpen(control, false);
              trigger.focus();
            }
          });
          document.addEventListener("click", (event) => {
            if (!control.contains(event.target)) setEmploymentSectorPickerOpen(control, false);
          });
          control.dataset.bound = "true";
        }
      }

      function employmentTrendState(value) {
        if (value == null || Number.isNaN(value)) return "unknown";
        if (value > 0.05) return "positive";
        if (value < -0.05) return "negative";
        return "neutral";
      }

      function employmentSignedPercent(value) {
        if (value == null || Number.isNaN(value)) return "—";
        return `${value > 0 ? "+" : ""}${formatPercent(value)}`;
      }

      function renderEmploymentTrend(elementId, value, polarity = "standard", formatter = employmentSignedPercent, options = {}) {
        const element = typeof elementId === "string" ? document.getElementById(elementId) : elementId;
        if (!element) return;
        const unit = options.unit || "%";
        const threshold = unit === "pt" ? 0.005 : 0.05;
        const isFlat = !Number.isFinite(value) || Math.abs(value) < threshold;
        const stateName = !Number.isFinite(value) ? "unknown" : isFlat ? "neutral" : value > 0 ? "positive" : "negative";
        const tone = chronoTone(value, polarity, unit);
        element.classList.remove("is-positive", "is-negative", "is-neutral", "is-unknown");
        element.classList.add(`is-${stateName}`);
        element.dataset.tone = tone;
        const statWrap = element.closest(".employment-dashboard-stat");
        if (statWrap) {
          statWrap.dataset.tone = tone;
          let arrowEl = statWrap.querySelector(".employment-dashboard-stat-arrow");
          if (!arrowEl) {
            arrowEl = textElement("span", "", "employment-dashboard-stat-arrow");
            arrowEl.setAttribute("aria-hidden", "true");
            statWrap.prepend(arrowEl);
          }
          arrowEl.textContent = isFlat ? "•" : (value > 0 ? "▲" : "▼");

          const labelEl = statWrap.querySelector(".employment-dashboard-stat-label");
          const labelTxt = (labelEl?.textContent || "").toLowerCase();
          const hz = options.horizon || (labelTxt.includes("mensuel") ? "GM" : labelTxt.includes("trimestriel") ? "GT" : "GA");
          let hzEl = statWrap.querySelector(".employment-dashboard-stat-hz");
          if (!hzEl) {
            hzEl = textElement("abbr", hz, "employment-dashboard-stat-hz");
            statWrap.append(hzEl);
          }
          hzEl.textContent = hz;
          hzEl.title = CHRONO_HORIZON_META[hz] || hz;
        }
        const text = formatter(value);
        const span = element.querySelector("span");
        if (span) span.textContent = text;
        element.setAttribute("aria-label", text);
      }

      const CHRONO_OPEN_DATA_URLS = {
        chiffresPayroll: "https://open.urssaf.fr/explore/?q=masse+salariale+secteur+prive",
        chiffresDpae: "https://open.urssaf.fr/explore/?q=DPAE+declarations+prealables+embauche",
        pcol: "https://open.urssaf.fr/explore/?q=procedures+collectives",
        dpae: "https://open.urssaf.fr/explore/?q=DPAE+declarations+prealables+embauche",
        delai: "https://open.urssaf.fr/explore/?q=delais+de+paiement+travailleurs+independants",
        trar: "https://open.urssaf.fr/explore/?q=taux+de+reste+a+recouvrer",
        effectifs: "https://open.urssaf.fr/explore/dataset/effectifs-salaries-et-masse-salariale-du-secteur-prive-par-region-x-na38/information/",
        masse: "https://open.urssaf.fr/explore/dataset/effectifs-salaries-et-masse-salariale-du-secteur-prive-par-region-x-na38/information/",
      };

      const CHRONO_TOPIC_META = {
        chiffres: { num: "01", label: "Les chiffres du mois" },
        entreprises: { num: "02", label: "Santé des entreprises" },
        emploi: { num: "03", label: "Conjoncture de l’emploi" },
      };

      const CHRONO_MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
      const CHRONO_HORIZON_META = {
        GA: "Glissement annuel (sur 1 an)",
        GM: "Glissement mensuel (sur 1 mois)",
        GT: "Glissement trimestriel (sur 1 trimestre)",
        "vs déb.": "Évolution depuis le début de la période (base 100)",
      };

      const chronoStates = new Map();
      const chronoGhostRegistry = new Map();
      const chronoFooterConfigs = new Map();
      const chronoLiveStripViews = new WeakMap();
      const chronoObservedStrips = new WeakSet();
      const chronoObservedRails = new WeakSet();
      let chronoMeasureCtx = null;
      let chronoGlobalEscapeBound = false;

      function chronoMeasureTextPx(text, font) {
        if (!chronoMeasureCtx) {
          const canvas = document.createElement("canvas");
          chronoMeasureCtx = canvas.getContext("2d");
        }
        if (!chronoMeasureCtx) return String(text || "").length * 7.5;
        chronoMeasureCtx.font = font;
        return chronoMeasureCtx.measureText(String(text || "")).width;
      }

      function chronoGetState(svgId) {
        let st = chronoStates.get(svgId);
        if (!st) {
          st = { preset: "all", base100: false, pinnedIdx: null, hoverIdx: null, signature: "" };
          chronoStates.set(svgId, st);
        }
        return st;
      }

      function chronoSyncScope(svgId, signature) {
        const st = chronoGetState(svgId);
        if (st.signature !== signature) {
          st.signature = signature;
          st.pinnedIdx = null;
          st.hoverIdx = null;
        }
        return st;
      }

      function chronoSlicePoints(points, preset, periodType = "quarter") {
        if (!Array.isArray(points) || !points.length || preset === "all") return points || [];
        if (preset === "post2021") {
          const idx = points.findIndex((p) => p.date >= "2021-01-01");
          return idx > 0 ? points.slice(idx) : points;
        }
        if (preset === "3y") {
          const count = periodType === "month" ? 36 : 12;
          return points.slice(Math.max(0, points.length - count));
        }
        return points;
      }

      function chronoFormatPeriodShort(iso, periodType = "quarter") {
        if (!iso) return "—";
        const [y, m] = iso.split("-").map(Number);
        if (periodType === "quarter") return `T${Math.ceil((m || 1) / 3)} ${y}`;
        return `${CHRONO_MONTHS_SHORT[(m || 1) - 1]} ${y}`;
      }

      function chronoHorizonLabel(hz) {
        if (hz === "GA") return "Gliss. annuel";
        if (hz === "GM") return "Gliss. mensuel";
        if (hz === "GT") return "Gliss. trimestriel";
        return hz || "";
      }

      function chronoTone(value, polarity = "standard", unit = "%") {
        const threshold = unit === "pt" ? 0.005 : 0.05;
        if (!Number.isFinite(value) || Math.abs(value) < threshold || polarity === "neutral") return "neutral";
        if (polarity === "inverse") return value > 0 ? "bad" : "good";
        return value > 0 ? "good" : "bad";
      }

      function chronoTrendTone(value, polarity = "standard", unit = "%") {
        const threshold = unit === "pt" ? 0.005 : 0.05;
        if (!Number.isFinite(value) || Math.abs(value) < threshold || polarity === "neutral") return "stable";
        if (polarity === "inverse") return value > 0 ? "unfavorable" : "favorable";
        return value > 0 ? "favorable" : "unfavorable";
      }

      function chronoSigned(value, unit = "%", decimals = 1) {
        if (!Number.isFinite(value)) return "—";
        const sign = value > 0 ? "+" : value < 0 ? "−" : "";
        return `${sign}${frNumber(Math.abs(value), decimals)} ${unit}`;
      }

      function chronoCalcPct(cur, prev) {
        if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null;
        return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
      }

      function chronoFormatDeltaText(val, { unit = "%", decimals = 1, horizon = "GA" } = {}) {
        if (!Number.isFinite(val)) return `• — ${horizon}`;
        const threshold = unit === "pt" ? 0.005 : 0.05;
        const isFlat = Math.abs(val) < threshold;
        const arrow = isFlat ? "•" : (val > 0 ? "▲" : "▼");
        return `${arrow} ${chronoSigned(val, unit, decimals)} ${horizon}`;
      }

      function chronoFormatCompactCount(value) {
        if (!Number.isFinite(value)) return "—";
        if (Math.abs(value) >= 1e6) return `${frNumber(value / 1e6, 2)} M`;
        if (Math.abs(value) >= 1e3) return `${frNumber(value / 1e3, 1)} k`;
        return frNumber(value, 0);
      }

      function chronoFormatAxisCount(value) {
        if (!Number.isFinite(value)) return "";
        if (Math.abs(value) >= 1e6) return `${frNumber(value / 1e6, 1)} M`;
        if (Math.abs(value) >= 1e4) return `${frNumber(value / 1e3, 0)} k`;
        return frNumber(value, 0);
      }

      function chronoFormatAxisMillions(value) {
        if (!Number.isFinite(value)) return "";
        if (value === 0) return "0 €";
        if (Math.abs(value) >= 1e9) return `${frNumber(value / 1e9, 1)} Md€`;
        if (Math.abs(value) >= 1e6) return `${frNumber(value / 1e6, 0)} M€`;
        return `${frNumber(value / 1e3, 0)} k€`;
      }

      function chronoSplitSectorLabel(rawLabel) {
        const text = String(rawLabel || "").trim();
        if (!text) return { code: "", name: "" };
        if (/^(ensemble|tous\s+secteurs|population\s+enti)/i.test(text)) {
          return { code: "", name: text };
        }
        for (const sep of [" · ", " — ", " - "]) {
          const idx = text.indexOf(sep);
          if (idx > 0 && idx <= 12) {
            return { code: text.slice(0, idx).trim(), name: text.slice(idx + sep.length).trim() };
          }
        }
        const match = text.match(/^([A-Z0-9]{1,4}(?:-[A-Z0-9]{1,4})*[a-z]?)\s+(.+)$/);
        if (match) return { code: match[1], name: match[2].trim() };
        return { code: "", name: text };
      }

      function chronoNiceTicks(minV, maxV, count = 5) {
        if (!Number.isFinite(minV) || !Number.isFinite(maxV) || maxV <= minV) return [0, 1];
        const range = maxV - minV;
        const rough = range / Math.max(1, count - 1);
        const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
        const norm = rough / pow10;
        const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
        const step = mult * pow10;
        const niceMin = Math.floor(minV / step) * step;
        const niceMax = Math.ceil(maxV / step) * step;
        const ticks = [];
        for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
          ticks.push(Math.round(v * 1e6) / 1e6);
        }
        return ticks;
      }

      function chronoMergeTickBlends(fromTicks, toTicks, progress) {
        const map = new Map();
        (fromTicks || []).forEach((v) => {
          const key = Math.round(v * 1e6);
          map.set(key, { val: v, inFrom: true, inTo: false });
        });
        (toTicks || []).forEach((v) => {
          const key = Math.round(v * 1e6);
          const prev = map.get(key);
          if (prev) prev.inTo = true;
          else map.set(key, { val: v, inFrom: false, inTo: true });
        });
        const out = [];
        map.forEach(({ val, inFrom, inTo }) => {
          const alpha = inFrom && inTo ? 1 : (inTo ? progress : 1 - progress);
          if (alpha > 0.01) out.push({ val, alpha, isTarget: inTo });
        });
        return out.sort((a, b) => a.val - b.val);
      }

      function chronoMonotonePath(pts) {
        const valid = (pts || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
        const n = valid.length;
        if (n === 0) return "";
        if (n === 1) return `M${valid[0].x.toFixed(2)},${valid[0].y.toFixed(2)}`;
        if (n === 2) return `M${valid[0].x.toFixed(2)},${valid[0].y.toFixed(2)}L${valid[1].x.toFixed(2)},${valid[1].y.toFixed(2)}`;
        const h = new Array(n - 1);
        const s = new Array(n - 1);
        for (let i = 0; i < n - 1; i += 1) {
          h[i] = valid[i + 1].x - valid[i].x;
          s[i] = h[i] !== 0 ? (valid[i + 1].y - valid[i].y) / h[i] : 0;
        }
        const t = new Array(n).fill(0);
        for (let i = 1; i < n - 1; i += 1) {
          if (s[i - 1] * s[i] > 0) {
            const w1 = 2 * h[i] + h[i - 1];
            const w2 = h[i] + 2 * h[i - 1];
            t[i] = (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]);
          }
        }
        t[0] = ((2 * h[0] + h[1]) * s[0] - h[0] * s[1]) / (h[0] + h[1] || 1);
        if (t[0] * s[0] <= 0) t[0] = 0;
        else if (Math.abs(t[0]) > 3 * Math.abs(s[0])) t[0] = 3 * s[0];
        const k = n - 2;
        t[n - 1] = ((2 * h[k] + h[k - 1]) * s[k] - h[k] * s[k - 1]) / (h[k] + h[k - 1] || 1);
        if (t[n - 1] * s[k] <= 0) t[n - 1] = 0;
        else if (Math.abs(t[n - 1]) > 3 * Math.abs(s[k])) t[n - 1] = 3 * s[k];
        let d = `M${valid[0].x.toFixed(2)},${valid[0].y.toFixed(2)}`;
        for (let i = 0; i < n - 1; i += 1) {
          const dx = h[i] / 3;
          d += `C${(valid[i].x + dx).toFixed(2)},${(valid[i].y + t[i] * dx).toFixed(2)},${(valid[i + 1].x - dx).toFixed(2)},${(valid[i + 1].y - t[i + 1] * dx).toFixed(2)},${valid[i + 1].x.toFixed(2)},${valid[i + 1].y.toFixed(2)}`;
        }
        return d;
      }

      function chronoFitRailStats(panel) {
        if (!panel) return;
        panel.querySelectorAll(".employment-dashboard-stats").forEach((row) => {
          row.classList.remove("is-compact-hz");
          if (row.scrollWidth > row.clientWidth + 1) {
            row.classList.add("is-compact-hz");
          }
        });
      }

      function chronoObserveRail(panel) {
        if (!panel || chronoObservedRails.has(panel)) return;
        chronoObservedRails.add(panel);
        new ResizeObserver(() => chronoFitRailStats(panel)).observe(panel);
      }

      function chronoEnsureRailBadge(panelEl) {
        if (!panelEl) return;
        const topic = document.body.dataset.topic || "entreprises";
        const meta = CHRONO_TOPIC_META[topic] || CHRONO_TOPIC_META.entreprises;
        const context = panelEl.querySelector(".employment-dashboard-context");
        let badge = panelEl.querySelector(".chrono-rail-topic-row");
        if (!badge) {
          badge = textElement("div", "", "chrono-rail-topic-row");
          const num = textElement("span", meta.num, "chrono-rail-topic-num");
          const lbl = textElement("span", meta.label, "chrono-rail-topic-label");
          badge.append(num, lbl);
        }
        if (context && badge.parentNode !== context) {
          context.prepend(badge);
        } else if (!context && badge.parentNode !== panelEl) {
          panelEl.prepend(badge);
        }
        chronoObserveRail(panelEl);
      }

      function chronoSetScrubPeriod(periodEl, dateText, isScrubbing) {
        if (!periodEl) return;
        periodEl.textContent = dateText ? (isScrubbing ? `Inspecté · ${dateText}` : dateText) : "—";
        periodEl.classList.toggle("is-scrubbing", Boolean(isScrubbing));
      }

      function chronoEnsureKicker(introEl, scopeText) {
        if (!introEl) return;
        const kicker = introEl.querySelector(".chrono-kicker");
        if (kicker) kicker.hidden = true;
      }

      function chronoMountToolbar(introEl, svgId, { allowBase100 = false, onStateChange } = {}) {
        if (!introEl) return null;
        const st = chronoGetState(svgId);
        let toolbar = introEl.querySelector(`.chrono-toolbar[data-chrono-for="${svgId}"]`);
        if (!toolbar) {
          toolbar = textElement("div", "", "chrono-toolbar");
          toolbar.dataset.chronoFor = svgId;
          const presets = textElement("div", "", "chrono-presets");
          presets.setAttribute("role", "group");
          presets.setAttribute("aria-label", "Période affichée");
          [
            { id: "all", label: "Tout" },
            { id: "post2021", label: "Post-Covid 2021+" },
            { id: "3y", label: "3 ans" },
          ].forEach((p) => {
            const btn = textElement("button", p.label, "chrono-btn");
            btn.type = "button";
            btn.dataset.preset = p.id;
            presets.append(btn);
          });
          toolbar.append(presets);

          const b100Btn = textElement("button", "Base 100", "chrono-chip-toggle");
          b100Btn.type = "button";
          b100Btn.dataset.role = "base100";
          toolbar.append(b100Btn);

          const titleEl = introEl.querySelector(".viz-title, .employment-title");
          if (titleEl) {
            let headRow = introEl.querySelector(".chrono-head-row");
            if (!headRow) {
              headRow = textElement("div", "", "chrono-head-row");
              introEl.insertBefore(headRow, titleEl);
              const group = textElement("div", "", "chrono-title-group");
              group.append(titleEl);
              headRow.append(group);
            }
            headRow.append(toolbar);
          } else {
            introEl.append(toolbar);
          }

          toolbar.addEventListener("click", (event) => {
            const presetBtn = event.target.closest("[data-preset]");
            if (presetBtn) {
              st.preset = presetBtn.dataset.preset;
              st.pinnedIdx = null;
              st.hoverIdx = null;
              toolbar._onStateChange?.();
              return;
            }
            const b100 = event.target.closest('[data-role="base100"]');
            if (b100) {
              st.base100 = !st.base100;
              st.pinnedIdx = null;
              st.hoverIdx = null;
              toolbar._onStateChange?.();
            }
          });
        }
        toolbar._onStateChange = onStateChange;
        toolbar.querySelectorAll("[data-preset]").forEach((btn) => {
          const active = btn.dataset.preset === st.preset;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });
        const b100Btn = toolbar.querySelector('[data-role="base100"]');
        if (b100Btn) {
          b100Btn.hidden = !allowBase100;
          b100Btn.setAttribute("aria-pressed", String(Boolean(st.base100)));
        }
        return toolbar;
      }

      function chronoFillSwatch(svgNode, kind, compact = false) {
        if (!svgNode) return;
        svgNode.replaceChildren();
        if (kind === "solid-blue") {
          svgNode.append(svgElement("line", compact
            ? { x1: 1, y1: 5, x2: 15, y2: 5, stroke: "#004B9B", "stroke-width": 2.4, "stroke-linecap": "round" }
            : { x1: 2, y1: 6, x2: 22, y2: 6, stroke: "#004B9B", "stroke-width": 2.6, "stroke-linecap": "round" }));
        } else if (kind === "dashed-green") {
          svgNode.append(svgElement("line", compact
            ? { x1: 1, y1: 5, x2: 15, y2: 5, stroke: "#006655", "stroke-width": 2.2, "stroke-dasharray": "3.5 2.5", "stroke-linecap": "round" }
            : { x1: 2, y1: 6, x2: 22, y2: 6, stroke: "#006655", "stroke-width": 2.4, "stroke-dasharray": "5 4", "stroke-linecap": "round" }));
        } else if (kind === "dashed-muted") {
          svgNode.append(svgElement("line", compact
            ? { x1: 1, y1: 5, x2: 15, y2: 5, stroke: "#475569", "stroke-width": 2.1, "stroke-dasharray": "3.5 2.5", "stroke-linecap": "round" }
            : { x1: 2, y1: 6, x2: 22, y2: 6, stroke: "#475569", "stroke-width": 2.2, "stroke-dasharray": "5 4", "stroke-linecap": "round" }));
        } else if (kind === "combo-bars") {
          if (compact) {
            svgNode.append(
              svgElement("rect", { x: 1, y: 2, width: 3.5, height: 5, rx: 0.8, fill: "#0EA5A8" }),
              svgElement("rect", { x: 6, y: 1, width: 3.5, height: 6, rx: 0.8, fill: "#0EA5A8" }),
              svgElement("rect", { x: 11, y: 6, width: 3.5, height: 3, rx: 0.8, fill: "#E11D48" }),
            );
          } else {
            svgNode.append(
              svgElement("line", { x1: 2, y1: 7, x2: 22, y2: 7, stroke: "#94A3B8", "stroke-width": 1 }),
              svgElement("rect", { x: 3, y: 2, width: 4, height: 5, rx: 1, fill: "#0EA5A8" }),
              svgElement("rect", { x: 9, y: 1, width: 4, height: 6, rx: 1, fill: "#0EA5A8" }),
              svgElement("rect", { x: 15, y: 7, width: 4, height: 4, rx: 1, fill: "#E11D48" }),
            );
          }
        }
      }

      function chronoUpdateTrendBadge(el, val, { unit = "%", decimals = 1, polarity = "standard", horizon = "GA" } = {}) {
        if (!el) return;
        const hTitle = CHRONO_HORIZON_META[horizon] || horizon;
        const arrowEl = textElement("span", "", "chrono-var-arrow");
        arrowEl.setAttribute("aria-hidden", "true");
        const numEl = textElement("span", "", "chrono-var-num");
        const hzEl = textElement("abbr", horizon, "chrono-var-horizon");
        hzEl.title = hTitle;

        if (!Number.isFinite(val)) {
          el.dataset.trend = "stable";
          el.dataset.dir = "flat";
          numEl.textContent = "—";
          el.replaceChildren(arrowEl, numEl, document.createTextNode(" "), hzEl);
          return;
        }
        const threshold = unit === "pt" ? 0.005 : 0.05;
        const isFlat = Math.abs(val) < threshold;
        el.dataset.trend = isFlat ? "stable" : chronoTrendTone(val, polarity, unit);
        el.dataset.dir = isFlat ? "flat" : (val > 0 ? "up" : "down");
        numEl.textContent = chronoSigned(val, unit, decimals);
        el.replaceChildren(arrowEl, numEl, document.createTextNode(" "), hzEl);
      }

      function chronoFitLiveStrip(strip) {
        const view = chronoLiveStripViews.get(strip);
        if (!view || !view.meta) return;
        const { n1, n2, meta } = view;
        const hasV2 = Boolean(meta.hasV2);
        const needsFit = () =>
          strip.scrollWidth > strip.clientWidth + 1 ||
          n1.scrollWidth > n1.clientWidth + 1 ||
          (hasV2 && n2.scrollWidth > n2.clientWidth + 1);

        strip.classList.remove("is-compact", "is-wrapped");
        n1.textContent = meta.full1 || "";
        n1.title = meta.full1 || "";
        n2.textContent = meta.full2 || "";
        n2.title = meta.full2 || "";

        if (needsFit()) {
          strip.classList.add("is-compact");
          n1.textContent = meta.short1 || meta.full1 || "";
          n2.textContent = meta.short2 || meta.full2 || "";
        }
        if (needsFit()) {
          strip.classList.add("is-wrapped");
        }
      }

      function chronoMeasureLiveStripSlots(strip, samples) {
        if (!strip) return;
        const fDate = '800 13px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
        const fVal = '800 13.5px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
        const fDelta = '800 13px "Inter", system-ui, sans-serif';
        let maxDateW = 72;
        let maxVal1W = 42;
        let maxVal2W = 42;
        let maxDelta1W = 54;
        let maxDelta2W = 54;
        (samples || []).forEach((s) => {
          if (s.dateText) maxDateW = Math.max(maxDateW, chronoMeasureTextPx(s.dateText, fDate));
          if (s.val1) maxVal1W = Math.max(maxVal1W, chronoMeasureTextPx(s.val1, fVal));
          if (s.val2) maxVal2W = Math.max(maxVal2W, chronoMeasureTextPx(s.val2, fVal));
          if (s.delta1) maxDelta1W = Math.max(maxDelta1W, chronoMeasureTextPx(s.delta1, fDelta));
          if (s.delta2) maxDelta2W = Math.max(maxDelta2W, chronoMeasureTextPx(s.delta2, fDelta));
        });
        strip.style.setProperty("--slot-date", `${Math.ceil(maxDateW) + 4}px`);
        strip.style.setProperty("--slot-val1", `${Math.ceil(maxVal1W) + 4}px`);
        strip.style.setProperty("--slot-val2", `${Math.ceil(maxVal2W) + 4}px`);
        strip.style.setProperty("--slot-delta1", `${Math.ceil(maxDelta1W) + 6}px`);
        strip.style.setProperty("--slot-delta2", `${Math.ceil(maxDelta2W) + 6}px`);
      }

      function chronoMountLiveStrip(mainPanel, chartShell, meta) {
        if (!mainPanel || !chartShell) return null;
        mainPanel.classList.add("has-chrono-live-strip");
        let strip = mainPanel.querySelector(".chrono-live-strip");
        let liveRegion = mainPanel.querySelector(".chrono-sr-live");
        if (!strip) {
          strip = textElement("div", "", "chrono-live-strip is-rest-latest");
          const dateCell = textElement("div", "", "chrono-strip-date-cell");
          const dateEl = textElement("time", "", "chrono-strip-date is-rest-muted");
          dateCell.append(dateEl);

          const makeCell = (extraClass = "") => {
            const cell = textElement("div", "", `chrono-strip-cell${extraClass ? ` ${extraClass}` : ""}`);
            const line1 = textElement("div", "", "chrono-strip-line1");
            const sw = svgElement("svg", { class: "chrono-marker-svg", viewBox: "0 0 24 12", "aria-hidden": "true" });
            const lbl = textElement("span", "", "chrono-strip-lbl");
            line1.append(sw, lbl);

            const line2 = textElement("div", "", "chrono-strip-line2");
            const val = textElement("strong", "", "chrono-strip-val");
            const slot = textElement("span", "", "chrono-strip-delta-slot");
            const delta = textElement("span", "", "chrono-var-trend");
            slot.append(delta);
            line2.append(val, slot);
            cell.append(line1, line2);
            return { cell, sw, lbl, val, delta };
          };

          const c1 = makeCell();
          const c2 = makeCell("is-sec");
          strip.append(dateCell, c1.cell, c2.cell);
          mainPanel.insertBefore(strip, chartShell);

          liveRegion = textElement("div", "", "chrono-sr-live sr-only");
          liveRegion.setAttribute("role", "status");
          liveRegion.setAttribute("aria-live", "polite");
          liveRegion.setAttribute("aria-atomic", "true");
          mainPanel.insertBefore(liveRegion, chartShell);

          chronoLiveStripViews.set(strip, {
            dateEl,
            cell1: c1.cell, sw1: c1.sw, n1: c1.lbl, val1: c1.val, delta1: c1.delta,
            cell2: c2.cell, sw2: c2.sw, n2: c2.lbl, val2: c2.val, delta2: c2.delta,
            liveRegion,
            meta: null,
          });

          if (!chronoObservedStrips.has(strip)) {
            chronoObservedStrips.add(strip);
            new ResizeObserver(() => chronoFitLiveStrip(strip)).observe(strip);
            onFontsReady(() => {
              const v = chronoLiveStripViews.get(strip);
              if (v?.samples) chronoMeasureLiveStripSlots(strip, v.samples);
              chronoFitLiveStrip(strip);
            });
          }
        }

        const view = chronoLiveStripViews.get(strip);
        view.meta = meta;
        view.samples = meta.samples || null;
        chronoFillSwatch(view.sw1, meta.swatch1 || "solid-blue");
        chronoFillSwatch(view.sw2, meta.swatch2 || "dashed-green");
        view.cell2.hidden = !meta.hasV2;
        if (meta.samples) chronoMeasureLiveStripSlots(strip, meta.samples);
        chronoFitLiveStrip(strip);
        return strip;
      }

      function chronoPopulateLiveStrip(strip, data, isScrubbing) {
        const view = chronoLiveStripViews.get(strip);
        if (!view || !data) return;
        view.dateEl.textContent = data.dateText || "—";
        if (data.isoDate) view.dateEl.setAttribute("datetime", data.isoDate);
        else view.dateEl.removeAttribute("datetime");
        view.dateEl.classList.toggle("is-rest-muted", !isScrubbing);
        strip.classList.toggle("is-scrubbing", Boolean(isScrubbing));

        view.val1.textContent = data.val1 ?? "—";
        chronoUpdateTrendBadge(view.delta1, data.d1Val, {
          unit: data.d1Unit || "%",
          decimals: data.d1Dec ?? 1,
          polarity: data.polarity || "standard",
          horizon: data.d1Hz || "GA",
        });

        view.cell2.hidden = !data.hasV2;
        if (data.hasV2) {
          view.val2.textContent = data.val2 ?? "—";
          chronoUpdateTrendBadge(view.delta2, data.d2Val, {
            unit: data.d2Unit || "%",
            decimals: data.d2Dec ?? 1,
            polarity: data.polarity || "standard",
            horizon: data.d2Hz || "GA",
          });
        }
        if (isScrubbing && view.liveRegion && data.liveText) {
          view.liveRegion.textContent = data.liveText;
        }
      }

      function chronoMountGhostChip(chartShell) {
        if (!chartShell) return null;
        let chip = chartShell.querySelector(".chrono-ghost-chip");
        if (!chip) {
          chip = textElement("span", "", "chrono-ghost-chip");
          chip.setAttribute("aria-hidden", "true");
          chartShell.prepend(chip);
        }
        return chip;
      }

      function chronoSetFloatingGhostChip(chartShell, row) {
        const chip = chronoMountGhostChip(chartShell);
        if (!chip) return;
        if (!row) {
          chip.classList.remove("is-visible");
          chip.setAttribute("aria-hidden", "true");
          return;
        }
        const parts = chronoSplitSectorLabel(row.label || row.name);
        const code = row.code || parts.code;
        const name = parts.name || row.label || row.name;
        chip.textContent = `Aperçu : ${code ? `${code} · ` : ""}${name}`;
        chip.setAttribute("aria-hidden", "false");
        chip.classList.add("is-visible");
      }

      function chronoCreateScaleAnimator(view) {
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const controller = {
          animRafId: null,
          clearTimer: null,
          cancel() {
            if (this.clearTimer) {
              clearTimeout(this.clearTimer);
              this.clearTimer = null;
            }
            if (this.animRafId) {
              cancelAnimationFrame(this.animRafId);
              this.animRafId = null;
            }
          },
          animateTo(targetScale, ghostTarget, durationMs) {
            if (this.animRafId) {
              cancelAnimationFrame(this.animRafId);
              this.animRafId = null;
            }
            const dur = reduced ? 0 : Math.max(0, durationMs || 0);
            const startL = [...view.curLeftDomain];
            const startR = [...view.curRightDomain];
            const targetL = [...targetScale.leftDomain];
            const targetR = [...targetScale.rightDomain];
            const fromLTicks = view.curLeftTicks || view.baseLeftTicks;
            const fromRTicks = view.curRightTicks || view.baseRightTicks;
            const startGhostAlpha = view.ghostOpacity || 0;
            const endGhostAlpha = ghostTarget ? 0.92 : 0;
            const ghostDisplay = ghostTarget || view.activeGhost;

            const finish = () => {
              view.curLeftDomain = targetL;
              view.curRightDomain = targetR;
              view.curLeftTicks = targetScale.leftTicks;
              view.curRightTicks = targetScale.rightTicks;
              view.ghostOpacity = endGhostAlpha;
              this.animRafId = null;
              view.renderAxisAndGrid(
                targetL, targetR,
                { fromTicks: targetScale.leftTicks, toTicks: targetScale.leftTicks, progress: 1 },
                { fromTicks: targetScale.rightTicks, toTicks: targetScale.rightTicks, progress: 1 },
              );
              view.updateSeriesGeometry(ghostTarget ? { ...ghostTarget, opacity: endGhostAlpha } : null);
              if (!ghostTarget) view.activeGhost = null;
            };

            if (dur === 0) {
              finish();
              return;
            }
            const lerp = (a, b, t) => a + (b - a) * t;
            const t0 = performance.now();
            const step = (now) => {
              if (!view.isAlive()) return;
              const rawT = Math.min(1, (now - t0) / dur);
              const ease = 1 - Math.pow(1 - rawT, 3);
              const curL = [lerp(startL[0], targetL[0], ease), lerp(startL[1], targetL[1], ease)];
              const curR = [lerp(startR[0], targetR[0], ease), lerp(startR[1], targetR[1], ease)];
              const gAlpha = lerp(startGhostAlpha, endGhostAlpha, ease);
              view.curLeftDomain = curL;
              view.curRightDomain = curR;
              view.ghostOpacity = gAlpha;
              view.renderAxisAndGrid(
                curL, curR,
                { fromTicks: fromLTicks, toTicks: targetScale.leftTicks, progress: ease },
                { fromTicks: fromRTicks, toTicks: targetScale.rightTicks, progress: ease },
              );
              view.updateSeriesGeometry(ghostDisplay && gAlpha > 0.01 ? { ...ghostDisplay, opacity: gAlpha } : null);
              if (rawT < 1) {
                this.animRafId = requestAnimationFrame(step);
              } else {
                finish();
              }
            };
            this.animRafId = requestAnimationFrame(step);
          },
          scheduleClear(resetFn) {
            if (this.clearTimer) clearTimeout(this.clearTimer);
            this.clearTimer = setTimeout(() => {
              this.clearTimer = null;
              resetFn();
            }, 45);
          },
        };
        return controller;
      }

      function chronoEnsureCursorPill(chartShell) {
        if (!chartShell) return null;
        let pill = chartShell.querySelector(".chrono-cursor-pill");
        if (!pill) {
          pill = textElement("div", "", "chrono-cursor-pill");
          pill.setAttribute("aria-hidden", "true");
          pill.append(
            textElement("span", "", "chrono-cursor-period"),
            textElement("span", "", "chrono-cursor-val"),
            textElement("span", "", "chrono-cursor-delta"),
          );
          chartShell.append(pill);
        }
        return pill;
      }

      function chronoHideCursorPill(pill) {
        if (!pill) return;
        pill.classList.remove("is-visible");
      }

      function chronoShowCursorPill(pill, svgNode, chartShell, viewBoxW, marginLeft, px, periodText, valueText, deltaText, tone) {
        if (!pill || !svgNode || !chartShell) return;
        const pNode = pill.querySelector(".chrono-cursor-period");
        const vNode = pill.querySelector(".chrono-cursor-val");
        const dNode = pill.querySelector(".chrono-cursor-delta");
        pNode.textContent = `${periodText} :`;
        vNode.textContent = valueText;
        if (deltaText) {
          dNode.textContent = `(${deltaText})`;
          dNode.dataset.tone = tone || "neutral";
          dNode.hidden = false;
        } else {
          dNode.textContent = "";
          dNode.hidden = true;
        }
        pill.classList.add("is-visible");
        const svgRect = svgNode.getBoundingClientRect();
        const shellRect = chartShell.getBoundingClientRect();
        const scale = svgRect.width / viewBoxW || 1;
        const screenX = (svgRect.left - shellRect.left) + (marginLeft + px) * scale;
        const pillW = pill.offsetWidth || 180;
        const clampedLeft = Math.max(8, Math.min(chartShell.clientWidth - pillW - 8, screenX - pillW / 2));
        pill.style.left = `${clampedLeft}px`;
      }

      function chronoEnsureGhostChip(legendEl) {
        if (!legendEl) return null;
        let chip = legendEl.querySelector(".chrono-ghost-chip");
        if (!chip) {
          chip = textElement("span", "", "chrono-ghost-chip");
          chip.hidden = true;
          legendEl.append(chip);
        }
        return chip;
      }

      function chronoSetGhostChip(legendEl, row) {
        const chip = chronoEnsureGhostChip(legendEl);
        if (!chip) return;
        if (!row) {
          chip.hidden = true;
          chip.textContent = "";
          return;
        }
        const parts = chronoSplitSectorLabel(row.label || row.name);
        chip.textContent = `Aperçu : ${parts.code ? `${parts.code} · ` : ""}${parts.name || row.label}`;
        chip.hidden = false;
      }

      function chronoRenderRangeGauge(container, value, points, valueGetter, formatFn, insertAfterEl = null) {
        if (!container) return;
        let gauge = container.querySelector(".chrono-range-gauge");
        const values = (points || []).map(valueGetter).filter((v) => Number.isFinite(v));
        if (!Number.isFinite(value) || values.length < 2) {
          if (gauge) gauge.hidden = true;
          return;
        }
        if (!gauge) {
          gauge = textElement("div", "", "chrono-range-gauge");
          const track = textElement("div", "", "chrono-range-track");
          track.append(textElement("div", "", "chrono-range-fill"));
          const labels = textElement("div", "", "chrono-range-labels");
          labels.append(textElement("span", "", "chrono-range-min"), textElement("span", "", "chrono-range-max"));
          gauge.append(track, labels);
        }
        if (insertAfterEl && insertAfterEl.parentNode === container) {
          if (gauge.previousElementSibling !== insertAfterEl) {
            container.insertBefore(gauge, insertAfterEl.nextSibling);
          }
        } else if (gauge.parentNode !== container) {
          container.append(gauge);
        }
        gauge.hidden = false;
        const minV = Math.min(...values);
        const maxV = Math.max(...values);
        const pct = maxV > minV ? Math.max(0, Math.min(100, ((value - minV) / (maxV - minV)) * 100)) : 50;
        gauge.querySelector(".chrono-range-fill").style.width = `${pct.toFixed(1)}%`;
        gauge.querySelector(".chrono-range-min").textContent = `Min ${formatFn(minV)}`;
        gauge.querySelector(".chrono-range-max").textContent = `Max ${formatFn(maxV)}`;
      }

      function chronoRenderDpaeShareBar(rankingBlock, segments) {
        if (!rankingBlock) return;
        let box = rankingBlock.querySelector(".chrono-contract-share");
        if (!segments || !segments.length) {
          if (box) box.hidden = true;
          return;
        }
        if (!box) {
          box = textElement("div", "", "chrono-contract-share");
          box.append(
            textElement("div", "Poids des types de contrats", "chrono-contract-share-title"),
            textElement("div", "", "chrono-contract-share-bar"),
            textElement("div", "", "chrono-contract-share-legend"),
          );
          rankingBlock.prepend(box);
        }
        box.hidden = false;
        const bar = box.querySelector(".chrono-contract-share-bar");
        const legend = box.querySelector(".chrono-contract-share-legend");
        bar.replaceChildren();
        legend.replaceChildren();
        segments.forEach((seg) => {
          const segEl = textElement("div", "", "chrono-contract-share-seg");
          segEl.style.width = `${seg.pct.toFixed(1)}%`;
          segEl.style.background = seg.color;
          bar.append(segEl);
          const item = textElement("span", `${seg.label} ${frNumber(seg.pct, 0)} %`);
          item.style.color = seg.color;
          legend.append(item);
        });
      }

      function chronoEscapeHtml(str) {
        return String(str ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }

      async function chronoWriteClipboard(text, html = null) {
        if (html && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
          try {
            await navigator.clipboard.write([
              new ClipboardItem({
                "text/plain": new Blob([text], { type: "text/plain" }),
                "text/html": new Blob([html], { type: "text/html" }),
              }),
            ]);
            return true;
          } catch (_) {}
        }
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(text);
            return true;
          } catch (_) {}
        }
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
        document.body.append(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand("copy"); } catch (_) {}
        ta.remove();
        return ok;
      }

      function chronoCloseValuesDrawer(drawer, { restoreFocus = false } = {}) {
        if (!drawer || drawer.hidden) return;
        const svgId = drawer.dataset.chronoFor;
        const mainPanel = drawer.closest(".employment-main");
        const toggleBtn = mainPanel?.querySelector(`.chrono-footer-bar[data-chrono-for="${svgId}"] .chrono-action-btn[aria-expanded]`);
        drawer.hidden = true;
        toggleBtn?.setAttribute("aria-expanded", "false");
        if (restoreFocus) toggleBtn?.focus({ preventScroll: true });
      }

      function chronoSyncValuesActiveRow(mainPanel, svgId, activeIdx) {
        if (!mainPanel) return;
        const drawer = mainPanel.querySelector(`.chrono-values-drawer[data-chrono-for="${svgId}"]`);
        if (!drawer || drawer.hidden) return;
        drawer.querySelectorAll("tbody tr[data-idx]").forEach((tr) => {
          tr.classList.toggle("is-active", Number(tr.dataset.idx) === activeIdx);
        });
      }

      function chronoBuildValuesDrawer(drawer, cfg) {
        drawer.replaceChildren();
        const { svgId, rows = [], columns = [], formatPeriod, polarity = "standard", activeIdx = null, onSelectIndex } = cfg;
        const rev = rows.map((pt, idx) => ({ pt, idx })).reverse();
        const resolvedActive = activeIdx != null ? Math.min(rows.length - 1, Math.max(0, activeIdx)) : rows.length - 1;

        const head = textElement("div", "", "chrono-values-drawer-head");
        const headInfo = textElement("div", "", "chrono-values-head-info");
        headInfo.append(textElement("span", "Valeurs du graphique", "chrono-values-title"));

        const tools = textElement("div", "", "chrono-values-tools");
        const excelBtn = textElement("button", "", "chrono-excel-copy-btn");
        excelBtn.type = "button";
        excelBtn.title = "Copier un tableau prêt à coller dans Microsoft Excel";
        const excelIcon = svgElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
        excelIcon.append(
          svgElement("rect", { x: 3, y: 3, width: 18, height: 18, rx: 2 }),
          svgElement("path", { d: "M3 9h18M3 15h18M9 3v18" }),
        );
        const excelLabel = textElement("span", "Copier pour Excel");
        excelBtn.append(excelIcon, excelLabel);

        const csvBtn = textElement("button", "", "chrono-csv-copy-btn");
        csvBtn.type = "button";
        csvBtn.title = "Copier au format CSV (séparateur point-virgule)";
        const csvIcon = svgElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
        csvIcon.append(
          svgElement("rect", { x: 9, y: 9, width: 13, height: 13, rx: 2 }),
          svgElement("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" }),
        );
        const csvLabel = textElement("span", "Copier CSV");
        csvBtn.append(csvIcon, csvLabel);

        const closeBtn = textElement("button", "×", "chrono-values-close-btn");
        closeBtn.type = "button";
        closeBtn.setAttribute("aria-label", "Fermer le tableau des valeurs");
        closeBtn.title = "Fermer (Échap)";
        closeBtn.addEventListener("click", () => chronoCloseValuesDrawer(drawer, { restoreFocus: true }));

        const rawNum = (v) => (Number.isFinite(v) ? String(v).replace(".", ",") : "");
        const headers = ["Période", ...columns.map((c) => c.csvLabel || c.label)];

        excelBtn.addEventListener("click", async () => {
          const tsvRows = [
            headers.join("\t"),
            ...rev.map(({ pt }) => [formatPeriod(pt.date), ...columns.map((c) => rawNum(pt[c.key]))].join("\t")),
          ];
          const htmlTable =
            `<table><thead><tr>${headers.map((h) => `<th>${chronoEscapeHtml(h)}</th>`).join("")}</tr></thead>` +
            `<tbody>${rev.map(({ pt }) => `<tr><td>${chronoEscapeHtml(formatPeriod(pt.date))}</td>${columns.map((c) => `<td>${chronoEscapeHtml(rawNum(pt[c.key]))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
          await chronoWriteClipboard(tsvRows.join("\r\n"), htmlTable);
          excelLabel.textContent = "Copié pour Excel ✓";
          clearTimeout(excelBtn._resetTimer);
          excelBtn._resetTimer = setTimeout(() => { excelLabel.textContent = "Copier pour Excel"; }, 1600);
        });

        csvBtn.addEventListener("click", async () => {
          const csvRows = [
            headers.join(";"),
            ...rev.map(({ pt }) => [formatPeriod(pt.date), ...columns.map((c) => rawNum(pt[c.key]))].join(";")),
          ];
          await chronoWriteClipboard(csvRows.join("\n"));
          csvLabel.textContent = "Copié CSV ✓";
          clearTimeout(csvBtn._resetTimer);
          csvBtn._resetTimer = setTimeout(() => { csvLabel.textContent = "Copier CSV"; }, 1600);
        });

        tools.append(excelBtn, csvBtn, closeBtn);
        head.append(headInfo, tools);

        const scroll = textElement("div", "", "chrono-values-scroll");
        const table = document.createElement("table");
        table.className = "chrono-values-table";
        const thead = document.createElement("thead");
        const hRow = document.createElement("tr");
        const pTh = textElement("th", "Période");
        pTh.scope = "col";
        hRow.append(pTh);
        columns.forEach((col) => {
          const th = document.createElement("th");
          th.scope = "col";
          const inner = textElement("span", "", "values-th-inner");
          if (col.swatch) {
            const swWrap = textElement("span", "", "values-th-swatch");
            swWrap.setAttribute("aria-hidden", "true");
            const swSvg = svgElement("svg", { viewBox: "0 0 16 10" });
            chronoFillSwatch(swSvg, col.swatch, true);
            swWrap.append(swSvg);
            inner.append(swWrap);
          }
          inner.append(textElement("span", col.label));
          th.append(inner);
          hRow.append(th);
        });
        thead.append(hRow);

        const tbody = document.createElement("tbody");
        rev.forEach(({ pt, idx }) => {
          const tr = document.createElement("tr");
          tr.dataset.idx = String(idx);
          if (idx === resolvedActive) tr.classList.add("is-active");
          tr.append(textElement("td", formatPeriod(pt.date)));
          columns.forEach((col) => {
            const val = pt[col.key];
            const td = document.createElement("td");
            if (col.primary) td.classList.add("is-primary-val");
            if (col.trend) {
              const span = textElement("span", "", "values-trend");
              const arrow = textElement("span", "", "values-trend-arrow");
              arrow.setAttribute("aria-hidden", "true");
              if (!Number.isFinite(val)) {
                span.dataset.trend = "stable";
                span.dataset.dir = "flat";
                span.append(arrow, textElement("span", "—"));
              } else {
                const threshold = col.unit === "pt" ? 0.005 : 0.05;
                const isFlat = Math.abs(val) < threshold;
                span.dataset.trend = isFlat ? "stable" : chronoTrendTone(val, col.polarity || polarity, col.unit || "%");
                span.dataset.dir = isFlat ? "flat" : (val > 0 ? "up" : "down");
                span.append(arrow, textElement("span", col.format(val)));
              }
              td.append(span);
            } else {
              td.textContent = col.format(val);
            }
            tr.append(td);
          });
          tbody.append(tr);
        });

        tbody.addEventListener("click", (ev) => {
          const tr = ev.target.closest("tr[data-idx]");
          if (!tr) return;
          const idx = Number(tr.dataset.idx);
          if (!Number.isInteger(idx)) return;
          const latestCfg = chronoFooterConfigs.get(svgId);
          latestCfg?.onSelectIndex?.(idx);
          tbody.querySelectorAll("tr").forEach((r) => r.classList.toggle("is-active", Number(r.dataset.idx) === idx));
        });

        table.append(thead, tbody);
        scroll.append(table);
        drawer.append(head, scroll);
      }

      function chronoMountFooter(mainPanel, config) {
        if (!mainPanel) return;
        const { svgId, sourceText, openDataUrl } = config;
        chronoFooterConfigs.set(svgId, config);

        if (!chronoGlobalEscapeBound) {
          chronoGlobalEscapeBound = true;
          document.addEventListener("keydown", (event) => {
            if (event.key !== "Escape") return;
            document.querySelectorAll(".chrono-values-drawer:not([hidden])").forEach((openDrawer) => {
              chronoCloseValuesDrawer(openDrawer, { restoreFocus: true });
            });
          });
        }

        const chartShell = mainPanel.querySelector(".employment-chart-shell");
        let bar = mainPanel.querySelector(`.chrono-footer-bar[data-chrono-for="${svgId}"]`);
        let drawer = (chartShell || mainPanel).querySelector(`.chrono-values-drawer[data-chrono-for="${svgId}"]`);
        if (!bar) {
          bar = textElement("div", "", "chrono-footer-bar");
          bar.dataset.chronoFor = svgId;
          const noteWrap = textElement("div", "", "chrono-footer-notes");
          const existingNotes = [...mainPanel.querySelectorAll(":scope > .pcol-data-note")];
          const isCoverageNote = (n) => /coverage/i.test(n.id || "");
          const hasSourceNote = existingNotes.some((n) => !isCoverageNote(n));
          if (!hasSourceNote) {
            noteWrap.append(textElement("p", sourceText || "", "pcol-data-note"));
          }
          existingNotes.forEach((note) => noteWrap.append(note));

          const actions = textElement("div", "", "chrono-actions");
          const valuesBtn = textElement("button", "", "chrono-action-btn");
          valuesBtn.type = "button";
          valuesBtn.setAttribute("aria-expanded", "false");
          const chevron = svgElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", class: "chrono-chevron-icon" });
          chevron.append(svgElement("path", { d: "m6 9 6 6 6-6" }));
          valuesBtn.append(textElement("span", "Consulter les valeurs du graphique"), chevron);

          const openLink = textElement("a", "", "chrono-action-btn chrono-action-btn--opendata");
          openLink.target = "_blank";
          openLink.rel = "noopener noreferrer";
          const dbIcon = svgElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
          dbIcon.append(
            svgElement("ellipse", { cx: 12, cy: 5, rx: 8, ry: 3 }),
            svgElement("path", { d: "M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5" }),
            svgElement("path", { d: "M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" }),
          );
          const extIcon = svgElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
          extIcon.append(svgElement("path", { d: "M7 17 17 7M9 7h8v8" }));
          openLink.append(dbIcon, textElement("span", "Données Open Data"), extIcon);

          actions.append(valuesBtn, openLink);
          bar.append(noteWrap, actions);

          drawer = textElement("div", "", "chrono-values-drawer");
          drawer.dataset.chronoFor = svgId;
          drawer.setAttribute("role", "region");
          drawer.setAttribute("aria-label", "Valeurs du graphique");
          drawer.hidden = true;

          (chartShell || mainPanel).append(drawer);
          mainPanel.append(bar);

          valuesBtn.addEventListener("click", () => {
            const nextOpen = drawer.hidden;
            drawer.hidden = !nextOpen;
            valuesBtn.setAttribute("aria-expanded", String(nextOpen));
            if (nextOpen) {
              const latestCfg = chronoFooterConfigs.get(svgId);
              if (latestCfg) chronoBuildValuesDrawer(drawer, latestCfg);
            }
          });
        }

        const openLink = bar.querySelector(".chrono-action-btn--opendata");
        if (openLink && openDataUrl) openLink.href = openDataUrl;
        const noteNode = [...bar.querySelectorAll(".chrono-footer-notes .pcol-data-note")].find((n) => !/coverage/i.test(n.id || ""));
        if (noteNode && sourceText) noteNode.textContent = sourceText;
        if (drawer && !drawer.hidden) {
          chronoBuildValuesDrawer(drawer, config);
        }
      }

