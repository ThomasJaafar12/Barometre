      function renderQuarterlyModeSwitch(containerId, modes, currentMode, onSelect) {
        const container = document.getElementById(containerId);
        if (!container) return;
        renderButtonOptions(container, modes.map((mode) => ({ key: mode.id, label: mode.label })), currentMode, onSelect,
          { ariaPressed: true, skipActive: true });
      }

      const quarterlyChartConfigs = new Map();
      let quarterlyResizeFrame = null;
      window.addEventListener("resize", () => {
        if (quarterlyResizeFrame != null) return;
        quarterlyResizeFrame = requestAnimationFrame(() => {
          quarterlyResizeFrame = null;
          quarterlyChartConfigs.forEach((config) => {
            const node = document.getElementById(config.svgId);
            if (!node) return;
            const availableWidth = node.getBoundingClientRect().width;
            const targetWidth = availableWidth < 600 ? Math.max(280, availableWidth) : 820;
            if (Math.abs(node.viewBox.baseVal.width - targetWidth) > 1) drawQuarterlyComparisonChart(config);
          });
        });
      });

      function quarterlyYearTicks(dates, xScale, compact) {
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

      function drawQuarterlyComparisonChart(config) {
        const {
          svgId, tooltipId, points: rawPoints, series, description, scope,
          sharedScale = false, periodLabel = quarterLabel, periodType = "quarter",
          polarity = "standard", openDataUrl = "", sourceText = "", extraColumns = [],
          onHoverPoint = null,
        } = config;
        quarterlyChartConfigs.set(svgId, config);

        const svgNode = document.getElementById(svgId);
        const svg = d3.select(svgNode);
        const chartShell = svgNode.closest(".employment-chart-shell");
        const mainPanel = svgNode.closest(".employment-main");
        const introEl = mainPanel?.querySelector(".employment-intro");
        const legendRow = mainPanel?.querySelector(".legend-row");
        const tooltip = tooltipId ? document.getElementById(tooltipId) : null;
        if (tooltip) {
          tooltip.classList.remove("is-visible");
          tooltip.setAttribute("aria-hidden", "true");
        }

        const st = chronoGetState(svgId);
        const allowBase100 = series.length === 2;
        chronoMountToolbar(introEl, svgId, {
          allowBase100,
          onStateChange: () => drawQuarterlyComparisonChart(config),
        });
        chronoEnsureKicker(introEl, scope);

        const points = chronoSlicePoints(rawPoints || [], st.preset, periodType);
        const isBase100 = Boolean(allowBase100 && st.base100);
        const plotPoints = isBase100
          ? (() => {
              const bases = {};
              series.forEach((s) => {
                const firstValid = points.find((p) => Number.isFinite(p[s.key]) && p[s.key] !== 0);
                bases[s.key] = firstValid ? firstValid[s.key] : 1;
              });
              return points.map((p) => {
                const copy = { ...p };
                series.forEach((s) => {
                  copy[s.key] = Number.isFinite(p[s.key]) ? (p[s.key] / bases[s.key]) * 100 : null;
                });
                return copy;
              });
            })()
          : points;

        svg.selectAll("*").remove();
        svg.append("desc").attr("id", `${svgId}Desc`).text(`${description || ""} · ${scope}. ${series.map((item) => item.label).join(" et ")}.`);
        svg.attr("aria-describedby", `${svgId}Desc`);

        const availableWidth = svgNode.getBoundingClientRect().width;
        const compact = availableWidth > 0 && availableWidth < 600;
        const viewBoxWidth = compact ? Math.max(280, availableWidth) : 820;
        const viewBoxHeight = compact ? 342 : 390;
        svg.attr("viewBox", `0 0 ${viewBoxWidth} ${viewBoxHeight}`);

        const hasRightAxis = !isBase100 && !sharedScale && series.length > 1;
        const margin = {
          top: compact ? 44 : 52,
          right: hasRightAxis ? (compact ? 62 : 84) : 24,
          bottom: 34,
          left: compact ? 54 : 72,
        };
        const width = viewBoxWidth - margin.left - margin.right;
        const height = viewBoxHeight - margin.top - margin.bottom;
        const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
        const muted = "#55647a";
        const gridColor = "rgba(148,163,184,0.22)";
        const gridZero = "rgba(71,85,105,0.42)";

        const cursorPill = chronoEnsureCursorPill(chartShell);
        chronoHideCursorPill(cursorPill);
        chronoSetGhostChip(legendRow, null);

        const latestRaw = points[points.length - 1];
        onHoverPoint?.(latestRaw, false);

        const footerCols = [
          ...series.map((s) => ({ key: s.key, label: s.label, format: s.format })),
          ...extraColumns,
        ];
        chronoMountFooter(mainPanel, {
          svgId,
          sourceText,
          openDataUrl,
          rows: points,
          columns: footerCols,
          formatPeriod: periodLabel,
        });

        if (!plotPoints.some((point) => series.some((item) => Number.isFinite(point[item.key])))) {
          g.append("text").attr("x", width / 2).attr("y", height / 2).attr("text-anchor", "middle")
            .attr("fill", muted).style("font-size", compact ? "13px" : "16px")
            .text(compact ? "Données indisponibles" : "Aucune donnée disponible pour ce territoire.");
          chronoGhostRegistry.delete(svgId);
          return;
        }

        const dates = plotPoints.map((point) => point.date);
        const x = d3.scalePoint().domain(dates).range([0, width]).padding(0.22);

        const yScales = [];
        if (isBase100) {
          const vals = series.flatMap((s) => plotPoints.map((p) => p[s.key])).filter(Number.isFinite);
          const minV = d3.min(vals) ?? 80;
          const maxV = d3.max(vals) ?? 120;
          const pad = Math.max(4, (maxV - minV) * 0.12);
          const shared = d3.scaleLinear().domain([Math.max(0, minV - pad), maxV + pad]).nice().range([height, 0]);
          series.forEach(() => yScales.push(shared));
        } else {
          const seriesExtent = (items) => {
            const maximum = d3.max(items, (item) => d3.max(plotPoints, (point) => point[item.key]));
            if (!config.scaleDomain) return [0, Math.max(10, maximum || 0) * 1.12];
            const minimum = d3.min(items, (item) => d3.min(plotPoints, (point) => point[item.key]));
            return config.scaleDomain(minimum, maximum);
          };
          const sharedDomain = sharedScale ? seriesExtent(series) : null;
          series.forEach((item) => yScales.push(
            d3.scaleLinear().domain(sharedDomain || seriesExtent([item])).nice().range([height, 0]),
          ));
        }

        g.append("g").call(d3.axisLeft(yScales[0]).ticks(compact ? 4 : 5).tickSize(-width).tickFormat(""))
          .call((axis) => {
            axis.select(".domain").remove();
            axis.selectAll("line").attr("stroke", gridColor).attr("stroke-dasharray", "3 3");
          });

        if (isBase100) {
          const y100 = yScales[0](100);
          g.append("line").attr("x1", 0).attr("x2", width).attr("y1", y100).attr("y2", y100)
            .attr("stroke", gridZero).attr("stroke-width", 1.2).attr("stroke-dasharray", "4 4");
        }

        const seriesColors = ["#004B9B", "#00816D"];
        const defs = svg.append("defs");
        const markers = [];
        const resolvedSeries = series.map((item, idx) => ({
          ...item,
          resolvedColor: seriesColors[idx % seriesColors.length],
          isDashed: idx > 0,
          pillFormat: item.pillFormat || item.compactFormat || item.format,
          axisFormat: item.axisFormat || item.compactFormat || item.format,
          deltaUnit: item.deltaUnit || "%",
          isRight: !isBase100 && !sharedScale && idx === 1,
        }));

        resolvedSeries.forEach((item, index) => {
          const y = yScales[index];
          const defined = (point) => Number.isFinite(point[item.key]);
          if (!isBase100 && index === 0 && (resolvedSeries.length === 1 || sharedScale)) {
            const gradientId = `${svgId}-area-${index}`;
            const gradient = defs.append("linearGradient").attr("id", gradientId)
              .attr("x1", "0%").attr("x2", "0%").attr("y1", "0%").attr("y2", "100%");
            gradient.append("stop").attr("offset", "0%").attr("stop-color", item.resolvedColor).attr("stop-opacity", 0.14);
            gradient.append("stop").attr("offset", "100%").attr("stop-color", item.resolvedColor).attr("stop-opacity", 0);
            const area = d3.area().defined(defined).x((point) => x(point.date)).y0(height).y1((point) => y(point[item.key])).curve(d3.curveMonotoneX);
            g.append("path").attr("d", area(plotPoints)).attr("fill", `url(#${gradientId})`);
          }
          const line = d3.line().defined(defined).x((point) => x(point.date)).y((point) => y(point[item.key])).curve(d3.curveMonotoneX);
          g.append("path").attr("class", "quarterly-series").attr("data-metric", item.key)
            .attr("d", line(plotPoints)).attr("fill", "none").attr("stroke", item.resolvedColor)
            .attr("stroke-dasharray", item.isDashed ? "5 4" : null)
            .attr("stroke-width", index === 0 ? (compact ? 2.2 : 2.6) : (compact ? 1.8 : 2.1))
            .attr("stroke-linecap", "round");

          const lastValid = [...plotPoints].reverse().find(defined);
          if (lastValid) {
            g.append("circle").attr("cx", x(lastValid.date)).attr("cy", y(lastValid[item.key]))
              .attr("r", compact ? 3.2 : 4).attr("fill", "#FFFFFF").attr("stroke", item.resolvedColor).attr("stroke-width", 2.2);
          }

          if (index === 0 || item.isRight) {
            const axis = g.append("g").attr("transform", `translate(${item.isRight ? width : 0},0)`)
              .call((item.isRight ? d3.axisRight(y) : d3.axisLeft(y)).ticks(compact ? 4 : 5).tickSize(0).tickPadding(8)
                .tickFormat(isBase100 ? (v) => frNumber(v, 0) : item.axisFormat));
            axis.select(".domain").remove();
            axis.selectAll("text").attr("fill", item.resolvedColor)
              .style("font-family", "IBM Plex Mono, monospace").style("font-size", "11px").style("font-weight", "500");
            g.append("text").attr("x", item.isRight ? width + 4 : -4).attr("y", -12)
              .attr("fill", item.resolvedColor).attr("text-anchor", item.isRight ? "end" : "start")
              .style("font-family", "IBM Plex Mono, monospace").style("font-size", "10.5px").style("font-weight", "600")
              .text(isBase100 ? `Base 100 (${periodLabel(plotPoints[0].date)})` : (compact ? item.compactAxisLabel : item.axisLabel));
          }
          markers.push(g.append("circle").attr("r", 5.5).attr("fill", item.resolvedColor)
            .attr("stroke", "#FFFFFF").attr("stroke-width", 2.2).style("opacity", 0).style("pointer-events", "none"));
        });

        // Ghost Sector Overlay Layer
        const ghostLayer = g.append("g").style("pointer-events", "none");
        chronoGhostRegistry.set(svgId, {
          setGhost(row, rawGhostSeries, ghostValueKey) {
            ghostLayer.selectAll("*").remove();
            chronoSetGhostChip(legendRow, row);
            if (!row || !rawGhostSeries) return;
            const dateMap = new Map(rawGhostSeries.map((p) => [p.date, p[ghostValueKey]]));
            const ghostPts = plotPoints.map((p) => ({ date: p.date, val: dateMap.get(p.date) ?? null }));
            const vals = ghostPts.map((p) => p.val).filter(Number.isFinite);
            if (!vals.length) return;

            const baseIdx = config.ghostSeriesIndex ?? 0;
            const baseScale = yScales[baseIdx];
            const baseMax = baseScale.domain()[1];
            const gMin = d3.min(vals);
            const gMax = d3.max(vals);
            let yGhost = baseScale;
            if (isBase100) {
              const firstV = ghostPts.find((p) => Number.isFinite(p.val) && p.val !== 0)?.val || 1;
              ghostPts.forEach((p) => { if (Number.isFinite(p.val)) p.val = (p.val / firstV) * 100; });
            } else if (gMax > baseMax * 1.15 || gMax < baseMax * 0.2) {
              yGhost = d3.scaleLinear().domain([Math.max(0, gMin * 0.85), gMax * 1.12]).nice().range([height, 0]);
            }

            const gLine = d3.line().defined((p) => Number.isFinite(p.val)).x((p) => x(p.date)).y((p) => yGhost(p.val)).curve(d3.curveMonotoneX);
            ghostLayer.append("path").datum(ghostPts).attr("d", gLine).attr("fill", "none")
              .attr("stroke", "#D97706").attr("stroke-width", 2.1).attr("stroke-dasharray", "6 4").attr("opacity", 0.9);

            const lastG = [...ghostPts].reverse().find((p) => Number.isFinite(p.val));
            if (lastG) {
              const lx = x(lastG.date);
              const ly = Math.max(12, Math.min(height - 12, yGhost(lastG.val)));
              ghostLayer.append("circle").attr("cx", lx).attr("cy", ly).attr("r", 4).attr("fill", "#D97706").attr("stroke", "#FFFFFF").attr("stroke-width", 1.5);
              const parts = chronoSplitSectorLabel(row.label || row.name);
              const fmtFn = resolvedSeries[baseIdx].pillFormat;
              const txt = `${parts.code || parts.name} : ${isBase100 ? frNumber(lastG.val, 1) : fmtFn(lastG.val)}`;
              const tw = txt.length * 6.3 + 12;
              const bg = ghostLayer.append("g").attr("transform", `translate(${Math.max(4, lx - tw - 8)}, ${ly - 10})`);
              bg.append("rect").attr("width", tw).attr("height", 20).attr("rx", 4).attr("fill", "#D97706");
              bg.append("text").attr("x", 6).attr("y", 13.5).attr("fill", "#FFFFFF").style("font-size", "10px").style("font-weight", "700").text(txt);
            }
          },
        });

        const tickDates = quarterlyYearTicks(dates, x, compact);
        const xAxis = g.append("g").attr("transform", `translate(0,${height})`)
          .call(d3.axisBottom(x).tickValues(tickDates).tickSize(5).tickPadding(8)
            .tickFormat((d) => d === dates[dates.length - 1] ? periodLabel(d) : d.slice(0, 4)));
        xAxis.select(".domain").attr("stroke", gridZero);
        xAxis.selectAll("line").attr("stroke", gridZero);
        xAxis.selectAll("text").attr("fill", muted)
          .style("font-family", "IBM Plex Mono, monospace").style("font-size", "11px")
          .attr("text-anchor", (_, i) => i === tickDates.length - 1 ? "end" : i === 0 ? "start" : "middle");

        // Hover & Anchor Bridge Layers
        const hoverBand = g.append("rect").attr("y", 0).attr("height", height).attr("width", Math.max(8, x.step()))
          .attr("fill", "rgba(0,75,155,0.065)").style("opacity", 0).style("pointer-events", "none");
        const crosshair = g.append("line").attr("y1", 0).attr("y2", height)
          .attr("stroke", muted).attr("stroke-width", 1.1).attr("stroke-dasharray", "3 3").style("opacity", 0).style("pointer-events", "none");

        const axisTagGroup = g.append("g").style("pointer-events", "none").style("opacity", 0);
        const axisTags = resolvedSeries.map((item) => {
          const tag = axisTagGroup.append("g");
          const rect = tag.append("rect").attr("height", 21).attr("rx", 4).attr("fill", item.resolvedColor).attr("stroke", "#FFFFFF").attr("stroke-width", 1.5);
          const text = tag.append("text").attr("y", 14).attr("fill", "#FFFFFF").style("font-size", "10.5px").style("font-weight", "700");
          return { tag, rect, text, item };
        });

        let activeIdx = plotPoints.length - 1;
        const showAt = (index, isHovering) => {
          activeIdx = index;
          const pt = plotPoints[index];
          const rawPt = points[index];
          const posX = x(pt.date);

          crosshair.attr("x1", posX).attr("x2", posX).style("opacity", isHovering ? 0.85 : 0);
          hoverBand.attr("x", posX - Math.max(8, x.step()) / 2).style("opacity", isHovering ? 1 : 0);

          resolvedSeries.forEach((item, i) => {
            const val = pt[item.key];
            if (isHovering && Number.isFinite(val)) {
              markers[i].attr("cx", posX).attr("cy", yScales[i](val)).style("opacity", 1);
            } else {
              markers[i].style("opacity", 0);
            }
          });

          if (isHovering) {
            axisTagGroup.style("opacity", 1);
            const leftPositions = [];
            axisTags.forEach(({ tag, rect, text, item }, i) => {
              const v = pt[item.key];
              if (!Number.isFinite(v)) { tag.style("opacity", 0); return; }
              tag.style("opacity", 1);
              let py = Math.max(11, Math.min(height - 11, yScales[i](v)));
              const labelStr = isBase100 ? frNumber(v, 1) : item.pillFormat(v);
              text.text(labelStr);
              const tw = Math.max(42, labelStr.length * 6.8 + 14);
              rect.attr("width", tw);
              if (item.isRight) {
                tag.attr("transform", `translate(${width + 6},${py - 10.5})`);
                text.attr("x", 7).attr("text-anchor", "start");
              } else {
                for (const prevY of leftPositions) {
                  if (Math.abs(py - prevY) < 23) py = py >= prevY ? Math.min(height - 11, prevY + 23) : Math.max(11, prevY - 23);
                }
                leftPositions.push(py);
                tag.attr("transform", `translate(${-tw - 6},${py - 10.5})`);
                text.attr("x", tw - 7).attr("text-anchor", "end");
              }
            });

            const mainS = resolvedSeries[0];
            const yoyVal = rawPt[mainS.yoyKey];
            const valPart = isBase100 ? `Ind. ${frNumber(pt[mainS.key], 1)}` : mainS.format(rawPt[mainS.key]);
            const deltaPart = Number.isFinite(yoyVal) ? `${chronoSigned(yoyVal, mainS.deltaUnit, 1)} /an` : "";
            chronoShowCursorPill(
              cursorPill, svgNode, chartShell, viewBoxWidth, margin.left, posX,
              periodLabel(rawPt.date), valPart, deltaPart, chronoTone(yoyVal, polarity),
            );
          } else {
            axisTagGroup.style("opacity", 0);
            chronoHideCursorPill(cursorPill);
          }

          onHoverPoint?.(rawPt, isHovering);
        };

        const hitArea = g.append("rect").attr("class", "quarterly-overlay").attr("width", width).attr("height", height)
          .attr("fill", "transparent").attr("pointer-events", "all")
          .attr("tabindex", 0).attr("role", "slider")
          .attr("aria-label", `Explorer les valeurs : ${description || scope}`)
          .attr("aria-valuemin", 1).attr("aria-valuemax", plotPoints.length)
          .style("cursor", "crosshair");

        const indexFromPointer = (event) => {
          const [mouseX] = d3.pointer(event, g.node());
          return Math.max(0, Math.min(plotPoints.length - 1, Math.round((mouseX - x(dates[0])) / (x.step() || 1))));
        };

        hitArea
          .on("pointermove", (event) => showAt(indexFromPointer(event), true))
          .on("pointerleave", () => showAt(plotPoints.length - 1, false))
          .on("keydown", (event) => {
            if (event.key === "Escape") {
              showAt(plotPoints.length - 1, false);
              return;
            }
            const next = event.key === "ArrowLeft" ? Math.max(0, activeIdx - 1)
              : event.key === "ArrowRight" ? Math.min(plotPoints.length - 1, activeIdx + 1)
              : event.key === "Home" ? 0
              : event.key === "End" ? plotPoints.length - 1 : null;
            if (next == null) return;
            event.preventDefault();
            showAt(next, true);
          });
      }
