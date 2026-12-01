      function employmentTickIndices(length, step = length > 36 ? 2 : 1) {
        const indices = [];
        for (let index = 0; index < length; index += step) {
          indices.push(index);
        }
        if (indices[indices.length - 1] !== length - 1) {
          if (length - 1 - indices.at(-1) < step / 2) indices.pop();
          indices.push(length - 1);
        }
        return indices;
      }

      function employmentYearTicks(dates, xScale, compact) {
        const ticks = [];
        const seen = new Set();
        const stepYears = compact ? 3 : 2;
        dates.forEach((d, idx) => {
          const yr = Number(d.slice(0, 4));
          if (!seen.has(yr) && (idx === 0 || yr % stepYears === 0 || idx === dates.length - 1)) {
            seen.add(yr);
            ticks.push(d);
          }
        });
        const lastDate = dates[dates.length - 1];
        if (ticks.length > 1 && xScale(lastDate) - xScale(ticks[ticks.length - 1]) < 68) {
          ticks.pop();
        }
        if (!ticks.includes(lastDate)) ticks.push(lastDate);
        return ticks;
      }

      function drawEmploymentChart(config, rawPoints, metric) {
        const svgNode = document.getElementById(config.chartSvgId);
        const svg = d3.select(svgNode);
        const chartShell = svgNode.closest(".employment-chart-shell");
        const mainPanel = svgNode.closest(".employment-main");
        const introEl = mainPanel?.querySelector(".employment-intro");
        const legendRow = mainPanel?.querySelector(".legend-row");
        const tooltip = config.tooltipId ? document.getElementById(config.tooltipId) : null;
        if (tooltip) {
          tooltip.classList.remove("is-visible");
          tooltip.setAttribute("aria-hidden", "true");
        }
        dismissVizTooltip(svgNode);

        const { periodLabel = quarterLabel, periodType = "quarter", polarity = "standard", openDataUrl = "", sourceText = "", scopeText = "", onHoverPoint = null } = config;
        const st = chronoGetState(config.chartSvgId);
        chronoMountToolbar(introEl, config.chartSvgId, {
          allowBase100: false,
          onStateChange: () => drawEmploymentChart(config, rawPoints, metric),
        });
        if (scopeText) chronoEnsureKicker(introEl, scopeText);

        const points = chronoSlicePoints(rawPoints || [], st.preset, periodType);
        svg.selectAll(":scope > :not(desc)").remove();

        const availableWidth = config.responsive ? svgNode.clientWidth : 820;
        const compact = availableWidth > 0 && availableWidth < 600;
        const width = compact ? Math.max(260, availableWidth) : 820;
        const height = compact ? 342 : 390;
        const margin = { top: compact ? 44 : 52, right: compact ? 62 : 84, bottom: 34, left: compact ? 54 : 70 };
        const innerWidth = width - margin.left - margin.right;
        const innerHeight = height - margin.top - margin.bottom;
        const root = svg.attr("viewBox", `0 0 ${width} ${height}`);

        const chartInk = "#004B9B";
        const chartMuted = paletteToken("employment-chart-muted", "#55647a");
        const chartGrid = paletteToken("employment-chart-grid", "rgba(148,163,184,0.22)");
        const chartGridStrong = paletteToken("employment-chart-grid-strong", "rgba(71,85,105,0.42)");
        const chartPositive = paletteToken("employment-chart-positive", "#0EA5A8");
        const chartNegative = paletteToken("employment-chart-negative", "#E11D48");
        const hasLevel = (point) => Number.isFinite(point[metric.levelKey]);
        const hasYoY = (point) => Number.isFinite(point[metric.yoyKey]);

        const cursorPill = chronoEnsureCursorPill(chartShell);
        chronoHideCursorPill(cursorPill);
        chronoSetGhostChip(legendRow, null);

        const latestValid = [...points].reverse().find(hasLevel) || points[points.length - 1];
        onHoverPoint?.(latestValid, false);

        chronoMountFooter(mainPanel, {
          svgId: config.chartSvgId,
          sourceText,
          openDataUrl,
          rows: points,
          columns: [
            { key: metric.levelKey, label: metric.label, format: metric.tooltipLevel },
            { key: metric.yoyKey, label: "Glissement annuel", format: (v) => chronoSigned(v, "%", 1) },
          ],
          formatPeriod: periodLabel,
        });

        const chart = root.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
        if (!points.some(hasLevel)) {
          chart.append("text").attr("x", innerWidth / 2).attr("y", innerHeight / 2).attr("text-anchor", "middle")
            .attr("fill", chartMuted).text("Données indisponibles");
          chronoGhostRegistry.delete(config.chartSvgId);
          return;
        }

        const yoyValues = points.filter(hasYoY).map((point) => point[metric.yoyKey]);
        const levelValues = points.filter(hasLevel).map((point) => point[metric.levelKey]);
        let yoyMin = d3.min(yoyValues) ?? -1;
        let yoyMax = d3.max(yoyValues) ?? 1;
        const yoyPad = Math.max(0.6, (yoyMax - yoyMin) * 0.12);
        yoyMin = Math.min(0, yoyMin - yoyPad);
        yoyMax = Math.max(0, yoyMax + yoyPad);
        let levelMin = d3.min(levelValues) ?? 0;
        let levelMax = d3.max(levelValues) ?? 1;
        const levelPad = Math.max(levelMax * 0.02, (levelMax - levelMin) * 0.08) || 1;
        levelMin -= levelPad;
        levelMax += levelPad;

        const dates = points.map((point) => point.date);
        const xScale = d3.scalePoint().domain(dates).range([0, innerWidth]).padding(0.22);
        const x = (point) => xScale(point.date);
        const yYoY = d3.scaleLinear().domain([yoyMin, yoyMax]).nice().range([innerHeight, 0]);
        const yLevel = d3.scaleLinear().domain([levelMin, levelMax]).nice().range([innerHeight, 0]);
        const barStep = xScale.step();
        const barWidth = Math.max(3, Math.min(13, barStep * 0.68));

        chart.append("g")
          .selectAll("line")
          .data(yYoY.ticks(compact ? 4 : 5))
          .join("line")
          .attr("x1", 0).attr("x2", innerWidth)
          .attr("y1", (value) => yYoY(value)).attr("y2", (value) => yYoY(value))
          .attr("stroke", (value) => value === 0 ? chartGridStrong : chartGrid)
          .attr("stroke-width", (value) => value === 0 ? 1.3 : 1)
          .attr("stroke-dasharray", (value) => value === 0 ? null : "3 3");

        const leftAxis = chart.append("g")
          .call(d3.axisLeft(yYoY).ticks(compact ? 4 : 5).tickSize(0).tickPadding(8).tickFormat((value) => `${frNumber(value, 0)} %`));
        leftAxis.select(".domain").remove();
        leftAxis.selectAll("text").attr("fill", chartMuted).style("font-family", "IBM Plex Mono, monospace").style("font-size", "11px");

        const rightAxis = chart.append("g")
          .attr("transform", `translate(${innerWidth},0)`)
          .call(d3.axisRight(yLevel).ticks(compact ? 4 : 5).tickSize(0).tickPadding(8).tickFormat((value) => metric.axisTick(value)));
        rightAxis.select(".domain").remove();
        rightAxis.selectAll("text").attr("fill", chartInk).style("font-family", "IBM Plex Mono, monospace").style("font-size", "11px").style("font-weight", "500");

        chart.append("text").attr("x", -4).attr("y", -12).attr("fill", chartMuted)
          .style("font-family", "IBM Plex Mono, monospace").style("font-size", "10.5px").style("font-weight", "600")
          .text(compact ? "Gliss. annuel" : "Glissement annuel (%)");

        chart.append("text").attr("x", innerWidth + 4).attr("y", -12).attr("text-anchor", "end").attr("fill", chartInk)
          .style("font-family", "IBM Plex Mono, monospace").style("font-size", "10.5px").style("font-weight", "600")
          .text(compact && metric.compactAxisTitle ? metric.compactAxisTitle : metric.axisTitle);

        const zeroY = yYoY(0);
        chart.append("g")
          .selectAll("rect")
          .data(points.filter(hasYoY))
          .join("rect")
          .attr("class", "employment-yoy-bar")
          .attr("x", (point) => x(point) - barWidth / 2)
          .attr("y", (point) => point[metric.yoyKey] >= 0 ? yYoY(point[metric.yoyKey]) : zeroY)
          .attr("width", barWidth)
          .attr("height", (point) => Math.max(1, Math.abs(yYoY(point[metric.yoyKey]) - zeroY)))
          .attr("rx", 1.5)
          .attr("fill", (point) => point[metric.yoyKey] >= 0 ? chartPositive : chartNegative)
          .attr("opacity", 0.85);

        const line = d3.line().defined(hasLevel).x(x).y((point) => yLevel(point[metric.levelKey])).curve(d3.curveMonotoneX);
        chart.append("path").datum(points).attr("class", "employment-level-line")
          .attr("d", line).attr("fill", "none").attr("stroke", chartInk)
          .attr("stroke-width", 2.8).attr("stroke-linecap", "round").attr("stroke-linejoin", "round");

        if (latestValid && hasLevel(latestValid)) {
          chart.append("circle").attr("cx", x(latestValid)).attr("cy", yLevel(latestValid[metric.levelKey]))
            .attr("r", 4.5).attr("fill", "#FFFFFF").attr("stroke", chartInk).attr("stroke-width", 2.4);
        }

        // Ghost Sector / Region Overlay
        const ghostLayer = chart.append("g").style("pointer-events", "none");
        chronoGhostRegistry.set(config.chartSvgId, {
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
            const gPad = Math.max(gMax * 0.02, (gMax - gMin) * 0.1) || 1;
            const yGhost = d3.scaleLinear().domain([gMin - gPad, gMax + gPad]).nice().range([innerHeight, 0]);
            const gLine = d3.line().defined((p) => Number.isFinite(p.val)).x((p) => xScale(p.date)).y((p) => yGhost(p.val)).curve(d3.curveMonotoneX);
            ghostLayer.append("path").datum(ghostPts).attr("d", gLine).attr("fill", "none")
              .attr("stroke", "#D97706").attr("stroke-width", 2.1).attr("stroke-dasharray", "6 4").attr("opacity", 0.9);
            const lastG = [...ghostPts].reverse().find((p) => Number.isFinite(p.val));
            if (lastG) {
              const lx = xScale(lastG.date);
              const ly = Math.max(12, Math.min(innerHeight - 12, yGhost(lastG.val)));
              ghostLayer.append("circle").attr("cx", lx).attr("cy", ly).attr("r", 4).attr("fill", "#D97706").attr("stroke", "#FFFFFF").attr("stroke-width", 1.5);
              const parts = chronoSplitSectorLabel(row.label || row.name);
              const txt = `${parts.code || parts.name} : ${metric.tooltipLevel(lastG.val)}`;
              const tw = txt.length * 6.3 + 12;
              const bg = ghostLayer.append("g").attr("transform", `translate(${Math.max(4, lx - tw - 8)}, ${ly - 10})`);
              bg.append("rect").attr("width", tw).attr("height", 20).attr("rx", 4).attr("fill", "#D97706");
              bg.append("text").attr("x", 6).attr("y", 13.5).attr("fill", "#FFFFFF").style("font-size", "10px").style("font-weight", "700").text(txt);
            }
          },
        });

        const tickDates = employmentYearTicks(dates, xScale, compact);
        const xAxis = chart.append("g").attr("transform", `translate(0,${innerHeight})`)
          .call(d3.axisBottom(xScale).tickValues(tickDates).tickSize(5).tickPadding(8)
            .tickFormat((d) => d === dates[dates.length - 1] ? periodLabel(d) : d.slice(0, 4)));
        xAxis.select(".domain").attr("stroke", chartGridStrong);
        xAxis.selectAll("line").attr("stroke", chartGridStrong);
        xAxis.selectAll("text").attr("fill", chartMuted).style("font-family", "IBM Plex Mono, monospace").style("font-size", "11px")
          .attr("text-anchor", (_, i) => i === tickDates.length - 1 ? "end" : i === 0 ? "start" : "middle");

        // Hover & Delta Bridge Layers
        const hoverBand = chart.append("rect").attr("y", 0).attr("height", innerHeight).attr("width", Math.max(8, barStep))
          .attr("fill", "rgba(0,75,155,0.065)").style("opacity", 0).style("pointer-events", "none");
        const crosshair = chart.append("line").attr("y1", 0).attr("y2", innerHeight).attr("stroke", chartMuted)
          .attr("stroke-width", 1.1).attr("stroke-dasharray", "3 3").style("opacity", 0).style("pointer-events", "none");
        const levelMarker = chart.append("circle").attr("r", 5.5).attr("fill", chartInk)
          .attr("stroke", "#FFFFFF").attr("stroke-width", 2.2).style("opacity", 0).style("pointer-events", "none");

        const axisTagGroup = chart.append("g").style("pointer-events", "none").style("opacity", 0);
        const leftTag = axisTagGroup.append("g");
        const leftTagRect = leftTag.append("rect").attr("height", 21).attr("rx", 4).attr("stroke", "#FFFFFF").attr("stroke-width", 1.5);
        const leftTagText = leftTag.append("text").attr("y", 14).attr("fill", "#FFFFFF").style("font-size", "10.5px").style("font-weight", "700");
        const rightTag = axisTagGroup.append("g");
        const rightTagRect = rightTag.append("rect").attr("height", 21).attr("rx", 4).attr("fill", chartInk).attr("stroke", "#FFFFFF").attr("stroke-width", 1.5);
        const rightTagText = rightTag.append("text").attr("y", 14).attr("fill", "#FFFFFF").style("font-size", "10.5px").style("font-weight", "700");

        let activeIdx = points.length - 1;
        const showAt = (index, isHovering) => {
          activeIdx = index;
          const pt = points[index];
          const px = x(pt);
          crosshair.attr("x1", px).attr("x2", px).style("opacity", isHovering ? 0.85 : 0);
          hoverBand.attr("x", px - Math.max(8, barStep) / 2).style("opacity", isHovering ? 1 : 0);

          if (isHovering && hasLevel(pt)) {
            levelMarker.attr("cx", px).attr("cy", yLevel(pt[metric.levelKey])).style("opacity", 1);
          } else {
            levelMarker.style("opacity", 0);
          }

          if (isHovering) {
            axisTagGroup.style("opacity", 1);
            if (hasYoY(pt)) {
              const yoyVal = pt[metric.yoyKey];
              const ly = Math.max(11, Math.min(innerHeight - 11, yYoY(yoyVal)));
              const lStr = chronoSigned(yoyVal, "%", 1);
              const lw = Math.max(46, lStr.length * 6.8 + 14);
              leftTag.style("opacity", 1).attr("transform", `translate(${-lw - 6},${ly - 10.5})`);
              leftTagRect.attr("width", lw).attr("fill", yoyVal >= 0 ? chartPositive : chartNegative);
              leftTagText.attr("x", lw - 7).attr("text-anchor", "end").text(lStr);
            } else {
              leftTag.style("opacity", 0);
            }
            if (hasLevel(pt)) {
              const ry = Math.max(11, Math.min(innerHeight - 11, yLevel(pt[metric.levelKey])));
              const rStr = metric.tooltipLevel(pt[metric.levelKey]);
              const rw = Math.max(48, rStr.length * 6.8 + 14);
              rightTag.style("opacity", 1).attr("transform", `translate(${innerWidth + 6},${ry - 10.5})`);
              rightTagRect.attr("width", rw);
              rightTagText.attr("x", 7).attr("text-anchor", "start").text(rStr);
            } else {
              rightTag.style("opacity", 0);
            }

            const yoyVal = pt[metric.yoyKey];
            const deltaPart = Number.isFinite(yoyVal) ? `${chronoSigned(yoyVal, "%", 1)} /an` : "";
            chronoShowCursorPill(
              cursorPill, svgNode, chartShell, width, margin.left, px,
              periodLabel(pt.date), metric.tooltipLevel(pt[metric.levelKey]), deltaPart, chronoTone(yoyVal, polarity),
            );
          } else {
            axisTagGroup.style("opacity", 0);
            chronoHideCursorPill(cursorPill);
          }

          onHoverPoint?.(pt, isHovering);
        };

        const hitArea = chart.append("rect").attr("class", "employment-point-hit")
          .attr("x", 0).attr("y", 0).attr("width", innerWidth).attr("height", innerHeight)
          .attr("fill", "transparent").attr("pointer-events", "all")
          .attr("tabindex", 0).attr("role", "slider")
          .attr("aria-label", `Explorer les valeurs de ${metric.label}`)
          .attr("aria-valuemin", 1).attr("aria-valuemax", points.length)
          .style("cursor", "crosshair");

        const indexFromPointer = (event) => {
          const [mouseX] = d3.pointer(event, chart.node());
          return Math.max(0, Math.min(points.length - 1, Math.round((mouseX - xScale(dates[0])) / (barStep || 1))));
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
