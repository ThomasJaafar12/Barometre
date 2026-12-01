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

      function renderEmploymentTrend(elementId, value, polarity = "standard", formatter = employmentSignedPercent) {
        const element = typeof elementId === "string" ? document.getElementById(elementId) : elementId;
        if (!element) return;
        const stateName = employmentTrendState(value);
        const tone = chronoTone(value, polarity);
        element.classList.remove("is-positive", "is-negative", "is-neutral", "is-unknown");
        element.classList.add(`is-${stateName}`);
        element.dataset.tone = tone;
        const statWrap = element.closest(".employment-dashboard-stat");
        if (statWrap) statWrap.dataset.tone = tone;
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

      const chronoStates = new Map();
      const chronoGhostRegistry = new Map();
      const chronoFooterConfigs = new Map();

      function chronoGetState(svgId) {
        let st = chronoStates.get(svgId);
        if (!st) {
          st = { preset: "all", base100: false, signature: "" };
          chronoStates.set(svgId, st);
        }
        return st;
      }

      function chronoSyncScope(svgId, signature) {
        const st = chronoGetState(svgId);
        if (st.signature !== signature) {
          st.signature = signature;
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

      function chronoTone(value, polarity = "standard") {
        if (!Number.isFinite(value) || Math.abs(value) < 0.005 || polarity === "neutral") return "neutral";
        if (polarity === "inverse") return value > 0 ? "bad" : "good";
        return value > 0 ? "good" : "bad";
      }

      function chronoSigned(value, unit = "%", decimals = 1) {
        if (!Number.isFinite(value)) return "—";
        const sign = value > 0 ? "+" : value < 0 ? "−" : "";
        return `${sign}${frNumber(Math.abs(value), decimals)} ${unit}`;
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
        for (const sep of [" · ", " — "]) {
          const idx = text.indexOf(sep);
          if (idx > 0 && idx <= 12) {
            return { code: text.slice(0, idx).trim(), name: text.slice(idx + sep.length).trim() };
          }
        }
        const match = text.match(/^([A-Z0-9]{1,4}(?:-[A-Z0-9]{1,4})*[a-z]?)\s+(.+)$/);
        if (match) return { code: match[1], name: match[2].trim() };
        return { code: "", name: text };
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
      }

      function chronoSetScrubPeriod(periodEl, dateText, isScrubbing) {
        if (!periodEl) return;
        periodEl.textContent = dateText ? (isScrubbing ? `Inspecté · ${dateText}` : dateText) : "—";
        periodEl.classList.toggle("is-scrubbing", Boolean(isScrubbing));
      }

      function chronoEnsureKicker(introEl, scopeText) {
        if (!introEl) return;
        const headRow = introEl.querySelector(".chrono-head-row");
        const titleEl = (headRow || introEl).querySelector(".viz-title, .employment-title");
        if (!titleEl) return;
        let group = headRow?.querySelector(".chrono-title-group");
        if (headRow && !group) {
          group = textElement("div", "", "chrono-title-group");
          headRow.insertBefore(group, titleEl);
          group.append(titleEl);
        }
        const host = group || introEl;
        let kicker = host.querySelector(".chrono-kicker");
        if (!scopeText) {
          if (kicker) kicker.hidden = true;
          return;
        }
        if (!kicker) {
          kicker = textElement("div", "", "chrono-kicker");
          const dot = textElement("span", "", "chrono-kicker-dot");
          dot.setAttribute("aria-hidden", "true");
          const txt = textElement("span", "", "chrono-kicker-text");
          kicker.append(dot, txt);
          host.prepend(kicker);
        }
        kicker.hidden = false;
        const txtNode = kicker.querySelector(".chrono-kicker-text");
        if (txtNode) txtNode.textContent = scopeText;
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
              toolbar._onStateChange?.();
              return;
            }
            const b100 = event.target.closest('[data-role="base100"]');
            if (b100) {
              st.base100 = !st.base100;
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

      function chronoBuildValuesDrawer(drawer, cfg) {
        drawer.replaceChildren();
        const { rows = [], columns = [], formatPeriod } = cfg;
        const head = textElement("div", "", "chrono-values-drawer-head");
        head.append(textElement("span", `${rows.length} périodes affichées · ordre chronologique inversé`));
        const copyBtn = textElement("button", "Copier CSV", "chrono-csv-copy-btn");
        copyBtn.type = "button";
        copyBtn.addEventListener("click", () => {
          const header = ["Période", ...columns.map((c) => c.label)].join(";");
          const body = [...rows].reverse().map((pt) => [
            formatPeriod(pt.date),
            ...columns.map((c) => (Number.isFinite(pt[c.key]) ? String(pt[c.key]).replace(".", ",") : "")),
          ].join(";"));
          navigator.clipboard?.writeText([header, ...body].join("\n"));
          copyBtn.textContent = "Copié ✓";
          setTimeout(() => { copyBtn.textContent = "Copier CSV"; }, 1400);
        });
        head.append(copyBtn);

        const scroll = textElement("div", "", "chrono-values-scroll");
        const table = document.createElement("table");
        table.className = "chrono-values-table";
        const thead = document.createElement("thead");
        const hRow = document.createElement("tr");
        const pTh = textElement("th", "Période");
        pTh.scope = "col";
        hRow.append(pTh);
        columns.forEach((col) => {
          const th = textElement("th", col.label);
          th.scope = "col";
          hRow.append(th);
        });
        thead.append(hRow);

        const tbody = document.createElement("tbody");
        [...rows].reverse().forEach((pt) => {
          const tr = document.createElement("tr");
          tr.append(textElement("td", formatPeriod(pt.date)));
          columns.forEach((col) => tr.append(textElement("td", col.format(pt[col.key]))));
          tbody.append(tr);
        });
        table.append(thead, tbody);
        scroll.append(table);
        drawer.append(head, scroll);
      }

      function chronoMountFooter(mainPanel, config) {
        if (!mainPanel) return;
        const { svgId, sourceText, openDataUrl, rows = [], columns = [], formatPeriod } = config;
        chronoFooterConfigs.set(svgId, config);

        let bar = mainPanel.querySelector(`.chrono-footer-bar[data-chrono-for="${svgId}"]`);
        let drawer = mainPanel.querySelector(`.chrono-values-drawer[data-chrono-for="${svgId}"]`);
        if (!bar) {
          bar = textElement("div", "", "chrono-footer-bar");
          bar.dataset.chronoFor = svgId;
          const noteWrap = textElement("div", "", "chrono-footer-notes");
          const existingNote = mainPanel.querySelector(":scope > .pcol-data-note:not(.dpae-coverage-note)");
          if (existingNote) noteWrap.append(existingNote);
          else noteWrap.append(textElement("p", sourceText || "", "pcol-data-note"));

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
          drawer.hidden = true;

          mainPanel.append(bar, drawer);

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
        const noteNode = bar.querySelector(".chrono-footer-notes .pcol-data-note");
        if (noteNode && sourceText && !noteNode.id) noteNode.textContent = sourceText;
        if (drawer && !drawer.hidden) {
          chronoBuildValuesDrawer(drawer, { rows, columns, formatPeriod });
        }
      }

