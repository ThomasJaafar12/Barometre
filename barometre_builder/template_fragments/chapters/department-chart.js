      function renderDepartmentChartLegend(id, title, color, reference = null) {
        const makeChip = (label, color, dashed) => {
          const chip = textElement("span", "", "legend-chip");
          const sample = textElement("i", "", "trar-line-sample");
          sample.style.borderColor = color;
          sample.style.borderTopStyle = dashed ? "dashed" : "solid";
          sample.setAttribute("aria-hidden", "true");
          chip.append(sample, document.createTextNode(label));
          return chip;
        };
        const legend = document.getElementById(id);
        legend.replaceChildren(makeChip(title, color, false));
        if (reference) legend.append(makeChip(reference, "#64748B", true));
      }

      function departmentChartTickDates(dates, xScale, compact, quarterly) {
        if (!dates.length) return [];
        const ticks = [];
        const seen = new Set();
        const stepYears = compact ? 3 : 2;
        if (dates.length > (quarterly ? 14 : 30)) {
          dates.forEach((d, idx) => {
            const yr = Number(d.slice(0, 4));
            if (!seen.has(yr) && (idx === 0 || yr % stepYears === 0 || idx === dates.length - 1)) {
              seen.add(yr);
              ticks.push(d);
            }
          });
        } else {
          const step = Math.max(1, Math.ceil(dates.length / (compact ? 3 : 5)));
          for (let i = 0; i < dates.length; i += step) ticks.push(dates[i]);
        }
        const lastDate = dates[dates.length - 1];
        if (ticks.length > 1 && xScale(lastDate) - xScale(ticks[ticks.length - 1]) < 68) {
          ticks.pop();
        }
        if (!ticks.includes(lastDate)) ticks.push(lastDate);
        return ticks;
      }

      function drawDepartmentChart({
        svgNode,
        tooltipNode,
        points: rawPoints,
        metric,
        scope,
        formatValue,
        formatChange,
        formatPeriod,
        axisLabel,
        changeLabel,
        quarterly = false,
        benchmarkPoints = null,
        benchmarkLabel = "",
        viewBoxWidth = 820,
        compactHeight = 376,
        chrono = false,
        polarity = "inverse",
        openDataUrl = "",
        sourceText = "",
        onHoverPoint = null,
      }) {
        const svgId = svgNode.id;
        const svg = d3.select(svgNode);
        const chartShell = svgNode.closest(".employment-chart-shell");
        const mainPanel = svgNode.closest(".employment-main");
        const introEl = mainPanel?.querySelector(".employment-intro");
        const legendRow = mainPanel?.querySelector(".legend-row");

        svg.selectAll("g, defs").remove();
        if (tooltipNode) {
          tooltipNode.classList.remove("is-visible");
          tooltipNode.setAttribute("aria-hidden", "true");
        }

        const st = chrono ? chronoGetState(svgId) : null;
        if (chrono && introEl) {
          chronoMountToolbar(introEl, svgId, {
            allowBase100: false,
            onStateChange: () => {
              const view = departmentChartViews.get(svgNode);
              if (view) drawDepartmentChart(view);
            },
          });
          chronoEnsureKicker(introEl, scope);
        }

        const points = chrono
          ? chronoSlicePoints(rawPoints || [], st.preset, quarterly ? "quarter" : "month")
          : (rawPoints || []);

        const compact = svgNode.clientWidth > 0 && svgNode.clientWidth < 460;
        const width = compact ? Math.max(260, svgNode.clientWidth) : viewBoxWidth;
        const height = compact ? 312 : compactHeight;
        const margin = compact ? { top: 44, right: 20, bottom: 32, left: 56 }
          : { top: 52, right: 26, bottom: 34, left: 68 };
        const innerW = width - margin.left - margin.right;
        const innerH = height - margin.top - margin.bottom;
        svg.attr("viewBox", `0 0 ${width} ${height}`);

        const cursorPill = chronoEnsureCursorPill(chartShell);
        chronoHideCursorPill(cursorPill);
        if (chrono) chronoSetGhostChip(legendRow, null);

        const valid = points.filter((p) => Number.isFinite(p[metric.key]));
        const latestValid = valid[valid.length - 1] || points[points.length - 1];
        onHoverPoint?.(latestValid, false);

        if (chrono && mainPanel) {
          chronoMountFooter(mainPanel, {
            svgId,
            sourceText,
            openDataUrl,
            rows: valid,
            columns: [
              { key: metric.key, label: metric.shortLabel || metric.label, format: formatValue },
              { key: `${metric.key}_yoy`, label: changeLabel, format: formatChange },
            ],
            formatPeriod,
          });
        }

        const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
        if (!valid.length) {
          g.append("text").attr("x", innerW / 2).attr("y", innerH / 2).attr("text-anchor", "middle")
            .attr("fill", "#64748B").style("font-size", compact ? "12px" : "16px").text("Données indisponibles");
          if (chrono) chronoGhostRegistry.delete(svgId);
          return;
        }

        const dates = points.map((p) => p.date);
        const x = d3.scalePoint().domain(dates).range([0, innerW]).padding(0.2);

        const allVals = valid.map((p) => p[metric.key]);
        if (benchmarkPoints?.length) {
          benchmarkPoints.forEach((p) => {
            if (Number.isFinite(p[metric.key])) allVals.push(p[metric.key]);
          });
        }
        const minV = Math.min(0, d3.min(allVals) ?? 0);
        const maxV = d3.max(allVals) ?? 1;
        const pad = (maxV - minV) * 0.12 || 0.1;
        const y = d3.scaleLinear().domain([minV < 0 ? minV - pad : 0, maxV + pad]).nice().range([innerH, 0]);

        // Grid
        g.append("g")
          .call(d3.axisLeft(y).ticks(compact ? 4 : 5).tickSize(-innerW).tickFormat(""))
          .call((ax) => {
            ax.select(".domain").remove();
            ax.selectAll("line").attr("stroke", "rgba(148,163,184,0.22)").attr("stroke-dasharray", "3 3");
          });

        // Area whisper under main curve
        const defs = svg.append("defs");
        const gradId = `${svgId}-area`;
        const grad = defs.append("linearGradient").attr("id", gradId).attr("x1", "0%").attr("x2", "0%").attr("y1", "0%").attr("y2", "100%");
        grad.append("stop").attr("offset", "0%").attr("stop-color", metric.color).attr("stop-opacity", 0.14);
        grad.append("stop").attr("offset", "100%").attr("stop-color", metric.color).attr("stop-opacity", 0);
        const area = d3.area()
          .defined((p) => Number.isFinite(p[metric.key]))
          .x((p) => x(p.date))
          .y0(innerH)
          .y1((p) => y(p[metric.key]))
          .curve(d3.curveMonotoneX);
        g.append("path").datum(points).attr("d", area).attr("fill", `url(#${gradId})`);

        // Benchmark curve
        let benchByDate = null;
        if (benchmarkPoints?.length) {
          benchByDate = new Map(benchmarkPoints.map((p) => [p.date, p[metric.key]]));
          const benchLine = d3.line()
            .defined((p) => Number.isFinite(benchByDate.get(p.date)))
            .x((p) => x(p.date))
            .y((p) => y(benchByDate.get(p.date)))
            .curve(d3.curveMonotoneX);
          g.append("path")
            .attr("class", "trar-reference-series")
            .attr("d", benchLine(points))
            .attr("fill", "none")
            .attr("stroke", "#64748B")
            .attr("stroke-width", 2)
            .attr("stroke-dasharray", "5 4")
            .attr("opacity", 0.78);
        }

        // Main line
        const line = d3.line()
          .defined((p) => Number.isFinite(p[metric.key]))
          .x((p) => x(p.date))
          .y((p) => y(p[metric.key]))
          .curve(d3.curveMonotoneX);
        g.append("path")
          .attr("class", "quarterly-series").attr("data-metric", metric.key)
          .attr("d", line(points))
          .attr("fill", "none")
          .attr("stroke", metric.color)
          .attr("stroke-width", 2.6)
          .attr("stroke-linecap", "round");

        if (latestValid && Number.isFinite(latestValid[metric.key])) {
          g.append("circle")
            .attr("cx", x(latestValid.date))
            .attr("cy", y(latestValid[metric.key]))
            .attr("r", 4.2)
            .attr("fill", "#FFFFFF")
            .attr("stroke", metric.color)
            .attr("stroke-width", 2.2);
        }

        // Ghost Sector Overlay (TRAR main chart)
        const ghostLayer = g.append("g").style("pointer-events", "none");
        if (chrono) {
          chronoGhostRegistry.set(svgId, {
            setGhost(row, rawGhostSeries, ghostValueKey) {
              ghostLayer.selectAll("*").remove();
              chronoSetGhostChip(legendRow, row);
              if (!row || !rawGhostSeries) return;
              const dateMap = new Map(rawGhostSeries.map((p) => [p.date, p[ghostValueKey]]));
              const ghostPts = points.map((p) => ({ date: p.date, val: dateMap.get(p.date) ?? null }));
              const vals = ghostPts.map((p) => p.val).filter(Number.isFinite);
              if (!vals.length) return;
              const gMin = d3.min(vals);
              const gMax = d3.max(vals);
              const yGhost = gMax > y.domain()[1] * 1.15 || gMax < y.domain()[1] * 0.2
                ? d3.scaleLinear().domain([Math.max(0, gMin * 0.85), gMax * 1.12]).nice().range([innerH, 0])
                : y;
              const gLine = d3.line().defined((p) => Number.isFinite(p.val)).x((p) => x(p.date)).y((p) => yGhost(p.val)).curve(d3.curveMonotoneX);
              ghostLayer.append("path").datum(ghostPts).attr("d", gLine).attr("fill", "none")
                .attr("stroke", "#D97706").attr("stroke-width", 2.1).attr("stroke-dasharray", "6 4").attr("opacity", 0.9);
              const lastG = [...ghostPts].reverse().find((p) => Number.isFinite(p.val));
              if (lastG) {
                const lx = x(lastG.date);
                const ly = Math.max(12, Math.min(innerH - 12, yGhost(lastG.val)));
                ghostLayer.append("circle").attr("cx", lx).attr("cy", ly).attr("r", 4).attr("fill", "#D97706").attr("stroke", "#FFFFFF").attr("stroke-width", 1.5);
                const parts = chronoSplitSectorLabel(row.label || row.name);
                const txt = `${parts.code || parts.name} : ${formatValue(lastG.val)}`;
                const tw = txt.length * 6.3 + 12;
                const bg = ghostLayer.append("g").attr("transform", `translate(${Math.max(4, lx - tw - 8)}, ${ly - 10})`);
                bg.append("rect").attr("width", tw).attr("height", 20).attr("rx", 4).attr("fill", "#D97706");
                bg.append("text").attr("x", 6).attr("y", 13.5).attr("fill", "#FFFFFF").style("font-size", "10px").style("font-weight", "700").text(txt);
              }
            },
          });
        }

        // Axes
        const yAxis = g.append("g").call(d3.axisLeft(y).ticks(compact ? 4 : 5).tickSize(0).tickPadding(8).tickFormat(formatValue));
        yAxis.select(".domain").remove();
        yAxis.selectAll("text").attr("fill", metric.color).style("font-family", "IBM Plex Mono, monospace").style("font-size", "11px").style("font-weight", "500");
        g.append("text").attr("x", -4).attr("y", -12).attr("fill", metric.color)
          .attr("text-anchor", "start").style("font-family", "IBM Plex Mono, monospace").style("font-size", "10.5px").style("font-weight", "600")
          .text(axisLabel);

        const tickDates = departmentChartTickDates(dates, x, compact, quarterly);
        const xAxis = g.append("g").attr("transform", `translate(0,${innerH})`)
          .call(d3.axisBottom(x).tickValues(tickDates).tickSize(5).tickPadding(8)
            .tickFormat((d) => (d === dates[dates.length - 1] || dates.length <= 30) ? formatPeriod(d) : d.slice(0, 4)));
        xAxis.select(".domain").attr("stroke", "rgba(71,85,105,0.42)");
        xAxis.selectAll("line").attr("stroke", "rgba(71,85,105,0.42)");
        xAxis.selectAll("text").attr("fill", "#55647a").style("font-family", "IBM Plex Mono, monospace").style("font-size", "11px")
          .attr("text-anchor", (_, i) => i === tickDates.length - 1 ? "end" : i === 0 ? "start" : "middle");

        // Hover + Axis Pill + Light Cursor Pill + Delta Bridge
        const hoverBand = g.append("rect").attr("y", 0).attr("height", innerH).attr("width", Math.max(8, x.step()))
          .attr("fill", "rgba(0,75,155,0.065)").style("opacity", 0).style("pointer-events", "none");
        const crosshair = g.append("line").attr("y1", 0).attr("y2", innerH)
          .attr("stroke", "#55647a").attr("stroke-width", 1.1).attr("stroke-dasharray", "3 3").style("opacity", 0).style("pointer-events", "none");
        const marker = g.append("circle").attr("r", 5.5).attr("fill", metric.color)
          .attr("stroke", "#FFFFFF").attr("stroke-width", 2.2).style("opacity", 0).style("pointer-events", "none");

        const axisTagGroup = g.append("g").style("pointer-events", "none").style("opacity", 0);
        const axisTagRect = axisTagGroup.append("rect").attr("height", 21).attr("rx", 4).attr("fill", metric.color).attr("stroke", "#FFFFFF").attr("stroke-width", 1.5);
        const axisTagText = axisTagGroup.append("text").attr("y", 14).attr("fill", "#FFFFFF").style("font-size", "10.5px").style("font-weight", "700");

        let activeIdx = points.length - 1;
        const showAt = (idx, isHovering) => {
          activeIdx = idx;
          const pt = points[idx];
          const px = x(pt.date);
          const val = pt[metric.key];
          const yoy = pt[`${metric.key}_yoy`];

          crosshair.attr("x1", px).attr("x2", px).style("opacity", isHovering ? 0.85 : 0);
          hoverBand.attr("x", px - Math.max(8, x.step()) / 2).style("opacity", isHovering ? 1 : 0);

          if (isHovering && Number.isFinite(val)) {
            marker.attr("cx", px).attr("cy", y(val)).style("opacity", 1);
            const py = Math.max(11, Math.min(innerH - 11, y(val)));
            const lStr = formatValue(val);
            const lw = Math.max(44, lStr.length * 6.8 + 14);
            axisTagGroup.style("opacity", 1).attr("transform", `translate(${-lw - 6},${py - 10.5})`);
            axisTagRect.attr("width", lw);
            axisTagText.attr("x", lw - 7).attr("text-anchor", "end").text(lStr);

            const deltaPart = Number.isFinite(yoy) ? `${formatChange(yoy)} /an` : "";
            chronoShowCursorPill(
              cursorPill, svgNode, chartShell, width, margin.left, px,
              formatPeriod(pt.date), lStr, deltaPart, chronoTone(yoy, polarity),
            );
          } else {
            marker.style("opacity", 0);
            axisTagGroup.style("opacity", 0);
            chronoHideCursorPill(cursorPill);
          }

          onHoverPoint?.(pt, isHovering);
        };

        const hitArea = g.append("rect").attr("class", "quarterly-overlay").attr("width", innerW).attr("height", innerH)
          .attr("fill", "transparent").attr("pointer-events", "all")
          .attr("tabindex", 0).attr("role", "slider")
          .attr("aria-label", `Explorer les valeurs : ${scope}`)
          .attr("aria-valuemin", 1).attr("aria-valuemax", points.length)
          .style("cursor", "crosshair");

        const indexFromPointer = (event) => {
          const [mx] = d3.pointer(event, g.node());
          return Math.max(0, Math.min(points.length - 1, Math.round((mx - x(dates[0])) / (x.step() || 1))));
        };

        hitArea
          .on("pointermove", (event) => showAt(indexFromPointer(event), true))
          .on("pointerleave", () => showAt(points.length - 1, false))
          .on("keydown", (event) => {
            if (event.key === "Escape") {
              showAt(points.length - 1, false);
              return;
            }
            const next = event.key === "ArrowLeft" ? Math.max(0, activeIdx - 1)
              : event.key === "ArrowRight" ? Math.min(points.length - 1, activeIdx + 1)
              : event.key === "Home" ? 0
              : event.key === "End" ? points.length - 1 : null;
            if (next == null) return;
            event.preventDefault();
            showAt(next, true);
          });
      }

      const departmentChartViews = new Map();

      function renderDepartmentChart(svgId, tooltipId, config) {
        const svgNode = document.getElementById(svgId);
        const firstRender = !departmentChartViews.has(svgNode);
        const view = { ...config, svgNode, tooltipNode: document.getElementById(tooltipId) };
        departmentChartViews.set(svgNode, view);
        drawDepartmentChart(view);
        if (firstRender) departmentChartObserver.observe(svgNode);
      }

      const departmentChartObserver = new ResizeObserver((entries) => {
        if (state.phase === "landing") return;
        entries.forEach(({ target }) => {
          const view = departmentChartViews.get(target);
          const width = target.clientWidth;
          const desiredWidth = width < 460 ? Math.max(260, width) : view.viewBoxWidth;
          if (width && target.viewBox.baseVal.width !== desiredWidth) drawDepartmentChart(view);
        });
      });
