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
            const targetWidth = availableWidth > 0 && availableWidth < 520 ? Math.max(280, Math.round(availableWidth)) : 820;
            if (Math.abs(node.viewBox.baseVal.width - targetWidth) > 1) drawQuarterlyComparisonChart(config);
          });
        });
      });

      function drawQuarterlyComparisonChart(config) {
        const {
          svgId, tooltipId, points: rawPoints, series, description, scope,
          sharedScale = false, periodLabel = quarterLabel, periodType = "quarter",
          polarity = "standard", openDataUrl = "", sourceText = "", extraColumns = [],
          tableCols = null,
          onHoverPoint = null,
        } = config;
        quarterlyChartConfigs.set(svgId, config);

        const svgNode = document.getElementById(svgId);
        const chartShell = svgNode.closest(".employment-chart-shell");
        const mainPanel = svgNode.closest(".employment-main");
        const introEl = mainPanel?.querySelector(".employment-intro");
        const tooltip = tooltipId ? document.getElementById(tooltipId) : null;
        if (tooltip) {
          tooltip.classList.remove("is-visible");
          tooltip.setAttribute("aria-hidden", "true");
        }
        dismissVizTooltip(svgNode);

        svgNode._chronoAnimator?.cancel();
        svgNode._chronoAnimator = null;

        const st = chronoGetState(svgId);
        const allowBase100 = series.length === 2;
        chronoMountToolbar(introEl, svgId, {
          allowBase100,
          onStateChange: () => drawQuarterlyComparisonChart(config),
        });
        chronoEnsureKicker(introEl, scope);

        const points = chronoSlicePoints(rawPoints || [], st.preset, periodType);
        const isBase100 = Boolean(allowBase100 && st.base100);
        const hasV2 = series.length > 1;
        const s1 = series[0];
        const s2 = hasV2 ? series[1] : null;
        const bases = {};
        if (isBase100 && points.length) {
          series.forEach((s) => {
            const firstValid = points.find((p) => Number.isFinite(p[s.key]) && p[s.key] > 0)
              || points.find((p) => Number.isFinite(p[s.key]) && p[s.key] !== 0);
            bases[s.key] = firstValid ? firstValid[s.key] : 1;
          });
        }
        const plotPoints = isBase100
          ? points.map((p) => {
              const copy = { ...p };
              series.forEach((s) => {
                copy[s.key] = Number.isFinite(p[s.key]) ? (p[s.key] / bases[s.key]) * 100 : null;
              });
              return copy;
            })
          : points;

        svgNode.replaceChildren();
        const descNode = svgElement("desc", { id: `${svgId}Desc` });
        descNode.textContent = `${description || ""} · ${scope}. ${series.map((item) => item.label).join(" et ")}.`;
        svgNode.append(descNode);
        svgNode.setAttribute("aria-describedby", `${svgId}Desc`);

        const availableWidth = svgNode.getBoundingClientRect().width || svgNode.clientWidth || 820;
        const compact = availableWidth > 0 && availableWidth < 520;
        const viewBoxWidth = compact ? Math.max(280, Math.round(availableWidth)) : 820;
        const viewBoxHeight = compact ? 342 : 390;
        svgNode.setAttribute("viewBox", `0 0 ${viewBoxWidth} ${viewBoxHeight}`);

        const dualRight = !isBase100 && !sharedScale && hasV2;
        const margin = compact
          ? { top: 28, right: dualRight ? 54 : 16, bottom: 32, left: 54 }
          : { top: 30, right: dualRight ? 74 : 24, bottom: 34, left: 74 };
        const plotW = viewBoxWidth - margin.left - margin.right;
        const plotH = viewBoxHeight - margin.top - margin.bottom;

        const color1 = "#004B9B";
        const color2 = "#006655";
        const resolvedSeries = series.map((item, idx) => ({
          ...item,
          resolvedColor: idx === 0 ? color1 : color2,
          isDashed: idx > 0,
          pillFormat: item.pillFormat || item.compactFormat || item.format,
          axisFormat: item.axisFormat || item.compactFormat || item.format,
          deltaUnit: item.deltaUnit || "%",
          isRight: !isBase100 && !sharedScale && idx === 1,
        }));

        chronoSetFloatingGhostChip(chartShell, null);

        const stripSamples = points.map((r, i) => {
          const p = plotPoints[i];
          const v1Str = isBase100 ? frNumber(p[s1.key], 1) : s1.format(r[s1.key]);
          const y1 = isBase100 && bases[s1.key] > 0 ? chronoCalcPct(p[s1.key], 100) : r[s1.yoyKey];
          const hz = isBase100 ? "vs déb." : "GA";
          const unit = isBase100 ? "%" : (s1.deltaUnit || "%");
          const dec = unit === "pt" ? 2 : 1;
          const sample = {
            dateText: periodLabel(r.date),
            val1: v1Str,
            delta1: chronoFormatDeltaText(y1, { unit, decimals: dec, horizon: hz }),
          };
          if (hasV2 && s2) {
            sample.val2 = isBase100 ? frNumber(p[s2.key], 1) : s2.format(r[s2.key]);
            const y2 = isBase100 && bases[s2.key] > 0 ? chronoCalcPct(p[s2.key], 100) : r[s2.yoyKey];
            sample.delta2 = chronoFormatDeltaText(y2, { unit, decimals: dec, horizon: hz });
          }
          return sample;
        });

        const liveStrip = chronoMountLiveStrip(mainPanel, chartShell, {
          hasV2,
          swatch1: "solid-blue",
          swatch2: "dashed-green",
          full1: s1.label,
          short1: s1.shortLabel || s1.label,
          full2: hasV2 && s2 ? s2.label : "",
          short2: hasV2 && s2 ? (s2.shortLabel || s2.label) : "",
          samples: stripSamples,
        });

        const latestRaw = points[points.length - 1];
        onHoverPoint?.(latestRaw, false);

        const footerCols = tableCols || [
          ...series.map((s, idx) => ({
            key: s.key,
            label: s.label,
            csvLabel: s.csvLabel || s.label,
            swatch: idx === 0 ? "solid-blue" : "dashed-green",
            primary: idx === 0,
            format: s.format,
          })),
          ...extraColumns,
        ];

        const hasData = plotPoints.some((point) => series.some((item) => Number.isFinite(point[item.key])));
        let applyHoverFn = null;

        chronoMountFooter(mainPanel, {
          svgId,
          sourceText,
          openDataUrl,
          rows: points,
          columns: footerCols,
          formatPeriod: periodLabel,
          polarity,
          activeIdx: st.hoverIdx ?? (st.pinnedIdx != null ? Math.min(points.length - 1, st.pinnedIdx) : points.length - 1),
          onSelectIndex: (idx) => {
            if (!hasData || idx < 0 || idx >= points.length) return;
            st.pinnedIdx = idx;
            st.hoverIdx = idx;
            applyHoverFn?.(idx, true);
          },
        });

        const g = svgElement("g", { transform: `translate(${margin.left},${margin.top})` });
        svgNode.append(g);

        if (!hasData) {
          const emptyTxt = svgElement("text", {
            x: plotW / 2, y: plotH / 2, "text-anchor": "middle", fill: "#55647a",
            "font-size": compact ? "13px" : "16px",
          });
          emptyTxt.textContent = compact ? "Données indisponibles" : "Aucune donnée disponible pour ce territoire.";
          g.append(emptyTxt);
          chronoGhostRegistry.delete(svgId);
          chronoPopulateLiveStrip(liveStrip, {
            dateText: "—", val1: "—", val2: "—", hasV2, polarity,
            d1Val: null, d1Hz: isBase100 ? "vs déb." : "GA",
            d2Val: null, d2Hz: isBase100 ? "vs déb." : "GA",
          }, false);
          return;
        }

        const defs = svgElement("defs");
        const gradId = `${svgId}-area`;
        const grad = svgElement("linearGradient", { id: gradId, x1: "0%", x2: "0%", y1: "0%", y2: "100%" });
        grad.append(
          svgElement("stop", { offset: "0%", "stop-color": color1, "stop-opacity": "0.14" }),
          svgElement("stop", { offset: "100%", "stop-color": color1, "stop-opacity": "0" }),
        );
        const clipId = `${svgId}-clip`;
        const clip = svgElement("clipPath", { id: clipId });
        clip.append(svgElement("rect", { x: -6, y: -8, width: plotW + 12, height: plotH + 16 }));
        defs.append(grad, clip);
        svgNode.insertBefore(defs, g);

        const n = plotPoints.length;
        const xPad = 14;
        const xStep = n > 1 ? (plotW - xPad * 2) / (n - 1) : 0;
        const xCoords = plotPoints.map((_, i) => xPad + i * xStep);
        const stepW = Math.max(4, xStep || 12);

        const computeLineScale = (extraGhostVals = null, ghostAxis = null) => {
          if (sharedScale || isBase100) {
            const allV = [
              ...plotPoints.map((p) => p[s1.key]),
              ...(hasV2 && s2 ? plotPoints.map((p) => p[s2.key]) : []),
              ...(extraGhostVals || []),
            ].filter(Number.isFinite);
            const minV = Math.min(...allV);
            const maxV = Math.max(...allV);
            const lo = isBase100 ? Math.max(0, minV - Math.max(4, (maxV - minV) * 0.14)) : 0;
            const hi = isBase100 ? maxV + Math.max(4, (maxV - minV) * 0.14) : maxV + Math.max(maxV * 0.08, (maxV - minV) * 0.12);
            const ticks = chronoNiceTicks(lo, hi, 5);
            const dom = [ticks[0], ticks[ticks.length - 1]];
            return { leftTicks: ticks, leftDomain: dom, rightTicks: [], rightDomain: [...dom] };
          }
          const v1s = [
            ...plotPoints.map((p) => p[s1.key]),
            ...(ghostAxis === "left" && extraGhostVals ? extraGhostVals : []),
          ].filter(Number.isFinite);
          const v2s = [
            ...(s2 ? plotPoints.map((p) => p[s2.key]) : []),
            ...(ghostAxis === "right" && extraGhostVals ? extraGhostVals : []),
          ].filter(Number.isFinite);
          const t1 = chronoNiceTicks(Math.max(0, Math.min(...v1s) * 0.9), Math.max(...v1s) * 1.08, 5);
          const t2 = v2s.length ? chronoNiceTicks(Math.max(0, Math.min(...v2s) * 0.9), Math.max(...v2s) * 1.08, 5) : [0, 1];
          return {
            leftTicks: t1,
            leftDomain: [t1[0], t1[t1.length - 1]],
            rightTicks: t2,
            rightDomain: [t2[0], t2[t2.length - 1]],
          };
        };

        const baseScale = computeLineScale(null, null);
        const gridLayer = svgElement("g");
        const leftAxisLayer = svgElement("g");
        const rightAxisLayer = svgElement("g");
        const seriesLayer = svgElement("g", { "clip-path": `url(#${clipId})` });
        const xAxisLayer = svgElement("g");
        const ghostLayer = svgElement("g", { "pointer-events": "none" });
        const dynamicLayer = svgElement("g", { "pointer-events": "none" });
        const hitArea = svgElement("rect", {
          class: "quarterly-overlay",
          x: 0, y: 0, width: plotW, height: plotH,
          fill: "transparent", "pointer-events": "all",
          tabindex: 0, role: "slider",
          "aria-label": `Explorer les valeurs : ${description || scope}`,
          "aria-valuemin": 1, "aria-valuemax": n,
          style: "cursor: crosshair;",
        });

        const base100Line = isBase100 ? svgElement("line", {
          x1: 0, x2: plotW, y1: 0, y2: 0,
          stroke: "rgba(71,85,105,0.45)", "stroke-width": 1.2, "stroke-dasharray": "4 4",
        }) : null;

        let areaPath = null;
        let line1Path = null;
        let endDot1 = null;
        let line2Path = null;
        let endDot2 = null;

        const view = {
          baseLeftDomain: baseScale.leftDomain,
          baseRightDomain: baseScale.rightDomain,
          baseLeftTicks: baseScale.leftTicks,
          baseRightTicks: baseScale.rightTicks,
          curLeftDomain: [...baseScale.leftDomain],
          curRightDomain: [...baseScale.rightDomain],
          curLeftTicks: baseScale.leftTicks,
          curRightTicks: baseScale.rightTicks,
          leftTickNodes: [],
          rightTickNodes: [],
          activeGhost: null,
          ghostOpacity: 0,
          ghostPathEl: null,
          ghostDotEl: null,
          yLeft: null,
          yRight: null,
          isAlive: () => svgNode.isConnected && svgNode._chronoView === view,
          renderAxisAndGrid(leftDom, rightDom, leftBlend, rightBlend) {
            view.yLeft = (v) => plotH - ((v - leftDom[0]) / Math.max(1e-6, leftDom[1] - leftDom[0])) * plotH;
            view.yRight = (sharedScale || isBase100)
              ? view.yLeft
              : (v) => plotH - ((v - rightDom[0]) / Math.max(1e-6, rightDom[1] - rightDom[0])) * plotH;
            const edgeFade = (gy) => (gy < 0 ? Math.max(0, 1 + gy / 8) : (gy > plotH ? Math.max(0, 1 - (gy - plotH) / 8) : 1));

            const gridEls = [];
            const leftEls = [];
            const leftTickNodes = [];
            chronoMergeTickBlends(leftBlend.fromTicks, leftBlend.toTicks, leftBlend.progress).forEach(({ val: tv, alpha, isTarget }) => {
              const gy = view.yLeft(tv);
              const op = alpha * edgeFade(gy);
              if (op <= 0.01) return;
              gridEls.push(svgElement("line", {
                x1: 0, x2: plotW, y1: gy, y2: gy,
                stroke: "rgba(148,163,184,0.22)",
                "stroke-width": 1,
                "stroke-dasharray": "3 3",
                opacity: op.toFixed(3),
              }));
              const lb = svgElement("text", {
                class: "chrono-axis-text",
                x: -8, y: gy + 4, fill: color1, "text-anchor": "end",
                "font-size": "11px", "font-weight": "500",
                opacity: op.toFixed(3),
              });
              lb.textContent = isBase100 ? frNumber(tv, 0) : resolvedSeries[0].axisFormat(tv);
              leftEls.push(lb);
              if (isTarget) leftTickNodes.push({ gy, node: lb, baseOpacity: op });
            });

            if (base100Line) {
              const bY = view.yLeft(100);
              const bOp = bY >= -2 && bY <= plotH + 2 ? 1 : 0;
              base100Line.setAttribute("y1", bY.toFixed(2));
              base100Line.setAttribute("y2", bY.toFixed(2));
              base100Line.setAttribute("opacity", String(bOp));
              gridEls.push(base100Line);
            }

            gridLayer.replaceChildren(...gridEls);
            leftAxisLayer.replaceChildren(...leftEls);
            view.leftTickNodes = leftTickNodes;

            const rightTickNodes = [];
            if (dualRight) {
              const rightEls = [];
              chronoMergeTickBlends(rightBlend.fromTicks, rightBlend.toTicks, rightBlend.progress).forEach(({ val: tv, alpha, isTarget }) => {
                const gy = view.yRight(tv);
                const op = alpha * edgeFade(gy);
                if (op <= 0.01) return;
                const lb = svgElement("text", {
                  class: "chrono-axis-text",
                  x: plotW + 8, y: gy + 4, fill: color2, "text-anchor": "start",
                  "font-size": "11px", "font-weight": "500",
                  opacity: op.toFixed(3),
                });
                lb.textContent = resolvedSeries[1].axisFormat(tv);
                rightEls.push(lb);
                if (isTarget) rightTickNodes.push({ gy, node: lb, baseOpacity: op });
              });
              rightAxisLayer.replaceChildren(...rightEls);
            }
            view.rightTickNodes = rightTickNodes;
          },
          updateSeriesGeometry(ghostState) {
            const pts1 = plotPoints.map((p, i) => ({ x: xCoords[i], y: Number.isFinite(p[s1.key]) ? view.yLeft(p[s1.key]) : null }));
            const dPath1 = chronoMonotonePath(pts1);
            const valid1 = pts1.filter((p) => Number.isFinite(p.y));
            if (areaPath && valid1.length > 1) {
              areaPath.setAttribute("d", `${dPath1}L${valid1[valid1.length - 1].x.toFixed(2)},${plotH}L${valid1[0].x.toFixed(2)},${plotH}Z`);
            }
            if (line1Path) line1Path.setAttribute("d", dPath1);
            const l1 = valid1[valid1.length - 1];
            if (endDot1 && l1) {
              endDot1.setAttribute("cx", l1.x.toFixed(2));
              endDot1.setAttribute("cy", l1.y.toFixed(2));
            }
            if (hasV2 && s2 && line2Path) {
              const scale2 = (sharedScale || isBase100) ? view.yLeft : view.yRight;
              const pts2 = plotPoints.map((p, i) => ({ x: xCoords[i], y: Number.isFinite(p[s2.key]) ? scale2(p[s2.key]) : null }));
              line2Path.setAttribute("d", chronoMonotonePath(pts2));
              const l2 = [...pts2].reverse().find((p) => Number.isFinite(p.y));
              if (endDot2 && l2) {
                endDot2.setAttribute("cx", l2.x.toFixed(2));
                endDot2.setAttribute("cy", l2.y.toFixed(2));
              }
            }
            if (ghostState && ghostState.opacity > 0.01) {
              const scaleY = ghostState.axis === "right" ? view.yRight : view.yLeft;
              const gPts = plotPoints.map((_, i) => {
                const v = ghostState.vals[i];
                return { x: xCoords[i], y: Number.isFinite(v) ? scaleY(v) : null };
              });
              const dPath = chronoMonotonePath(gPts);
              const lastG = [...gPts].reverse().find((p) => Number.isFinite(p.y));
              if (!view.ghostPathEl || !view.ghostPathEl.isConnected) {
                view.ghostPathEl = svgElement("path", {
                  fill: "none", stroke: "#D97706", "stroke-width": 2.2, "stroke-dasharray": "6 4",
                });
                view.ghostDotEl = svgElement("circle", {
                  r: 4, fill: "#D97706", stroke: "#FFFFFF", "stroke-width": 1.6,
                });
                ghostLayer.replaceChildren(view.ghostPathEl, view.ghostDotEl);
              }
              view.ghostPathEl.setAttribute("d", dPath);
              view.ghostPathEl.setAttribute("opacity", ghostState.opacity.toFixed(3));
              if (lastG) {
                view.ghostDotEl.setAttribute("cx", lastG.x.toFixed(2));
                view.ghostDotEl.setAttribute("cy", lastG.y.toFixed(2));
                view.ghostDotEl.setAttribute("opacity", ghostState.opacity.toFixed(3));
              } else {
                view.ghostDotEl.setAttribute("opacity", "0");
              }
            } else {
              view.ghostPathEl = null;
              view.ghostDotEl = null;
              ghostLayer.replaceChildren();
            }
            if (st.pinnedIdx != null) {
              applyHover(Math.min(n - 1, st.pinnedIdx), true);
            } else if (st.hoverIdx != null && dynamicLayer.childNodes.length) {
              applyHover(st.hoverIdx, true);
            }
          },
        };

        svgNode._chronoView = view;
        const animator = chronoCreateScaleAnimator(view);
        svgNode._chronoAnimator = animator;

        view.renderAxisAndGrid(
          baseScale.leftDomain, baseScale.rightDomain,
          { fromTicks: baseScale.leftTicks, toTicks: baseScale.leftTicks, progress: 1 },
          { fromTicks: baseScale.rightTicks, toTicks: baseScale.rightTicks, progress: 1 },
        );

        const ltTitle = svgElement("text", {
          class: "chrono-axis-text", x: -4, y: -12, fill: color1, "font-size": "10.5px", "font-weight": "600",
        });
        ltTitle.textContent = isBase100 ? "Indice base 100" : (compact && s1.compactAxisLabel ? s1.compactAxisLabel : (s1.axisLabel || s1.label));
        g.append(ltTitle);

        if (dualRight && s2) {
          const rtTitle = svgElement("text", {
            class: "chrono-axis-text", x: plotW + 4, y: -12, "text-anchor": "end", fill: color2, "font-size": "10.5px", "font-weight": "600",
          });
          rtTitle.textContent = compact && s2.compactAxisLabel ? s2.compactAxisLabel : (s2.axisLabel || s2.label);
          g.append(rtTitle);
        }

        if ((sharedScale || !hasV2) && !isBase100) {
          areaPath = svgElement("path", { fill: `url(#${gradId})` });
          seriesLayer.append(areaPath);
        }

        line1Path = svgElement("path", {
          class: "quarterly-series", "data-metric": s1.key,
          fill: "none", stroke: color1, "stroke-width": 2.6, "stroke-linecap": "round",
        });
        seriesLayer.append(line1Path);

        if (hasV2 && s2) {
          line2Path = svgElement("path", {
            class: "quarterly-series", "data-metric": s2.key,
            fill: "none", stroke: color2,
            "stroke-width": (sharedScale || isBase100) ? 2.2 : 2.3,
            "stroke-dasharray": "5 4",
            "stroke-linecap": "round",
          });
          seriesLayer.append(line2Path);
        }

        if (plotPoints.some((p) => Number.isFinite(p[s1.key]))) {
          endDot1 = svgElement("circle", { r: 4, fill: "#FFFFFF", stroke: color1, "stroke-width": 2.2 });
          seriesLayer.append(endDot1);
        }
        if (hasV2 && s2 && plotPoints.some((p) => Number.isFinite(p[s2.key]))) {
          endDot2 = svgElement("circle", {
            r: (sharedScale || isBase100) ? 3.8 : 4,
            fill: "#FFFFFF", stroke: color2,
            "stroke-width": (sharedScale || isBase100) ? 2 : 2.2,
          });
          seriesLayer.append(endDot2);
        }
        seriesLayer.append(ghostLayer);

        xAxisLayer.append(svgElement("line", { x1: 0, x2: plotW, y1: plotH, y2: plotH, stroke: "rgba(71,85,105,0.42)" }));
        const stepY = compact ? (st.preset === "all" && n > 24 ? 3 : 2) : (st.preset === "all" && n > 60 ? 2 : 1);
        const minGap = compact ? 42 : 44;
        const tickIdx = [];
        const seenY = new Set();
        plotPoints.forEach((p, idx) => {
          const yr = Number(p.date.slice(0, 4));
          if (!seenY.has(yr) && (idx === 0 || yr % stepY === 0 || idx === n - 1)) {
            seenY.add(yr);
            if (!tickIdx.length || xCoords[idx] - xCoords[tickIdx[tickIdx.length - 1]] >= minGap) {
              tickIdx.push(idx);
            }
          }
        });
        if (tickIdx.length > 1 && xCoords[n - 1] - xCoords[tickIdx[tickIdx.length - 1]] < (compact ? 58 : 66)) tickIdx.pop();
        if (!tickIdx.includes(n - 1)) tickIdx.push(n - 1);

        tickIdx.forEach((idx, pos) => {
          const tx = xCoords[idx];
          const tickG = svgElement("g", { class: "tick" });
          tickG.__data__ = plotPoints[idx].date;
          tickG.append(svgElement("line", { x1: tx, x2: tx, y1: plotH, y2: plotH + 5, stroke: "rgba(71,85,105,0.42)" }));
          const lb = svgElement("text", {
            class: "chrono-axis-text",
            x: tx, y: plotH + 20, fill: "#475569", "font-size": "11px",
            "text-anchor": pos === tickIdx.length - 1 ? "end" : pos === 0 ? "start" : "middle",
          });
          lb.textContent = idx === n - 1 ? chronoFormatPeriodShort(plotPoints[idx].date, periodType) : plotPoints[idx].date.slice(0, 4);
          tickG.append(lb);
          xAxisLayer.append(tickG);
        });

        g.append(gridLayer, leftAxisLayer, rightAxisLayer, seriesLayer, xAxisLayer, dynamicLayer, hitArea);

        function populateStripAt(idx, isScrubbing) {
          const r = points[idx];
          const p = plotPoints[idx];
          if (!r || !p) return;
          const unit = isBase100 ? "%" : (s1.deltaUnit || "%");
          const dec = unit === "pt" ? 2 : 1;
          const hz = isBase100 ? "vs déb." : "GA";
          const y1 = isBase100 && bases[s1.key] > 0 ? chronoCalcPct(p[s1.key], 100) : r[s1.yoyKey];
          const y2 = hasV2 && s2 ? (isBase100 && bases[s2.key] > 0 ? chronoCalcPct(p[s2.key], 100) : r[s2.yoyKey]) : null;
          chronoPopulateLiveStrip(liveStrip, {
            dateText: periodLabel(r.date),
            isoDate: r.date,
            val1: isBase100 ? frNumber(p[s1.key], 1) : s1.format(r[s1.key]),
            val2: hasV2 && s2 ? (isBase100 ? frNumber(p[s2.key], 1) : s2.format(r[s2.key])) : "",
            hasV2,
            polarity,
            d1Val: y1, d1Unit: unit, d1Dec: dec, d1Hz: hz,
            d2Val: y2, d2Unit: unit, d2Dec: dec, d2Hz: hz,
            liveText: isScrubbing ? `${periodLabel(r.date)}, ${s1.label} : ${s1.format(r[s1.key])}` : "",
          }, isScrubbing);
        }

        function hideHover() {
          populateStripAt(n - 1, false);
          dynamicLayer.replaceChildren();
          view.leftTickNodes.forEach(({ node, baseOpacity }) => { node.style.opacity = String(baseOpacity ?? 1); });
          view.rightTickNodes.forEach(({ node, baseOpacity }) => { node.style.opacity = String(baseOpacity ?? 1); });
          onHoverPoint?.(latestRaw, false);
          chronoSyncValuesActiveRow(mainPanel, svgId, n - 1);
        }

        function applyHover(idx, isHovering) {
          if (!view.isAlive()) return;
          if (!isHovering || idx == null || idx < 0 || idx >= n) {
            hideHover();
            return;
          }
          const pt = plotPoints[idx];
          const raw = points[idx];
          const px = xCoords[idx];
          dynamicLayer.replaceChildren(
            svgElement("rect", { x: px - stepW / 2, y: 0, width: stepW, height: plotH, fill: "rgba(0,75,155,0.065)" }),
            svgElement("line", { x1: px, x2: px, y1: -10, y2: plotH, stroke: "var(--topic-accent)", "stroke-width": 1.4, opacity: 0.85 }),
          );

          const leftTags = [];
          const rightTags = [];
          if (sharedScale || isBase100) {
            const vals = [];
            if (Number.isFinite(pt[s1.key])) {
              const py1 = view.yLeft(pt[s1.key]);
              dynamicLayer.append(svgElement("circle", { cx: px, cy: py1, r: 5.5, fill: color1, stroke: "#FFFFFF", "stroke-width": 2.2 }));
              vals.push({ y: py1, val: pt[s1.key], fmt: isBase100 ? (v) => frNumber(v, 1) : resolvedSeries[0].pillFormat, color: color1 });
            }
            if (hasV2 && s2 && Number.isFinite(pt[s2.key])) {
              const py2 = view.yLeft(pt[s2.key]);
              dynamicLayer.append(svgElement("circle", { cx: px, cy: py2, r: 5, fill: color2, stroke: "#FFFFFF", "stroke-width": 2 }));
              vals.push({ y: py2, val: pt[s2.key], fmt: isBase100 ? (v) => frNumber(v, 1) : resolvedSeries[1].pillFormat, color: color2 });
            }
            vals.sort((a, b) => a.y - b.y);
            if (vals.length === 2 && Math.abs(vals[1].y - vals[0].y) < 23) {
              vals[0].y = Math.max(11, vals[0].y - 11);
              vals[1].y = Math.min(plotH - 11, vals[0].y + 23);
            }
            vals.forEach((v) => leftTags.push({ y: Math.max(11, Math.min(plotH - 11, v.y)), str: v.fmt(v.val), color: v.color }));
          } else {
            if (Number.isFinite(pt[s1.key])) {
              const py1 = view.yLeft(pt[s1.key]);
              dynamicLayer.append(svgElement("circle", { cx: px, cy: py1, r: 5.5, fill: color1, stroke: "#FFFFFF", "stroke-width": 2.2 }));
              leftTags.push({ y: Math.max(11, Math.min(plotH - 11, py1)), str: resolvedSeries[0].pillFormat(pt[s1.key]), color: color1 });
            }
            if (hasV2 && s2 && Number.isFinite(pt[s2.key])) {
              const py2 = view.yRight(pt[s2.key]);
              dynamicLayer.append(svgElement("circle", { cx: px, cy: py2, r: 5.5, fill: color2, stroke: "#FFFFFF", "stroke-width": 2.2 }));
              rightTags.push({ y: Math.max(11, Math.min(plotH - 11, py2)), str: resolvedSeries[1].pillFormat(pt[s2.key]), color: color2 });
            }
          }

          const leftPos = [];
          leftTags.forEach((t) => {
            const tw = Math.max(46, Math.ceil(chronoMeasureTextPx(t.str, "700 10.5px Inter, sans-serif")) + 14);
            leftPos.push(t.y);
            const gTag = svgElement("g", { transform: `translate(${-tw - 6},${t.y - 10.5})` });
            gTag.append(svgElement("rect", { width: tw, height: 21, rx: 4, fill: t.color, stroke: "#FFFFFF", "stroke-width": 1.5 }));
            const tx = svgElement("text", { x: tw - 7, y: 14, fill: "#FFFFFF", "text-anchor": "end", "font-size": "10.5px", "font-weight": "700" });
            tx.textContent = t.str;
            gTag.append(tx);
            dynamicLayer.append(gTag);
          });
          view.leftTickNodes.forEach(({ gy, node, baseOpacity }) => {
            node.style.opacity = leftPos.some((ty) => Math.abs(gy - ty) < 16) ? "0" : String(baseOpacity ?? 1);
          });

          const rightPos = [];
          rightTags.forEach((t) => {
            const tw = Math.max(48, Math.ceil(chronoMeasureTextPx(t.str, "700 10.5px Inter, sans-serif")) + 14);
            rightPos.push(t.y);
            const gTag = svgElement("g", { transform: `translate(${plotW + 6},${t.y - 10.5})` });
            gTag.append(svgElement("rect", { width: tw, height: 21, rx: 4, fill: t.color, stroke: "#FFFFFF", "stroke-width": 1.5 }));
            const tx = svgElement("text", { x: 7, y: 14, fill: "#FFFFFF", "text-anchor": "start", "font-size": "10.5px", "font-weight": "700" });
            tx.textContent = t.str;
            gTag.append(tx);
            dynamicLayer.append(gTag);
          });
          view.rightTickNodes.forEach(({ gy, node, baseOpacity }) => {
            node.style.opacity = rightPos.some((ty) => Math.abs(gy - ty) < 16) ? "0" : String(baseOpacity ?? 1);
          });

          populateStripAt(idx, true);
          onHoverPoint?.(raw, true);
          const liveTxt = `${periodLabel(raw.date)}, ${s1.label} : ${s1.format(raw[s1.key])}`;
          hitArea.setAttribute("aria-valuenow", String(idx + 1));
          hitArea.setAttribute("aria-valuetext", liveTxt);
          chronoSyncValuesActiveRow(mainPanel, svgId, idx);
        }

        applyHoverFn = applyHover;
        view.updateSeriesGeometry(null);

        chronoGhostRegistry.set(svgId, {
          setGhost(row, rawGhostSeries, ghostValueKey) {
            if (!view.isAlive()) return;
            chronoSetFloatingGhostChip(chartShell, row);
            if (!row || !rawGhostSeries) {
              animator.scheduleClear(() => {
                if (!view.isAlive()) return;
                animator.animateTo({
                  leftTicks: view.baseLeftTicks,
                  leftDomain: view.baseLeftDomain,
                  rightTicks: view.baseRightTicks,
                  rightDomain: view.baseRightDomain,
                }, null, 280);
              });
              return;
            }
            if (animator.clearTimer) {
              clearTimeout(animator.clearTimer);
              animator.clearTimer = null;
            }
            const dMap = new Map(rawGhostSeries.map((p) => [p.date, p[ghostValueKey]]));
            const firstBase = isBase100
              ? (plotPoints.map((p) => dMap.get(p.date)).find((v) => Number.isFinite(v) && v > 0) || 1)
              : 1;
            const mappedVals = plotPoints.map((p) => {
              const v = dMap.get(p.date);
              return Number.isFinite(v) ? (isBase100 ? (v / firstBase) * 100 : v) : null;
            });
            const finiteVals = mappedVals.filter(Number.isFinite);
            if (finiteVals.length < 2) return;
            const ghostAxis = (!sharedScale && !isBase100 && config.ghostSeriesIndex === 1) ? "right" : "left";
            const targetScale = computeLineScale(finiteVals, ghostAxis);
            view.activeGhost = { row, vals: mappedVals, axis: ghostAxis };
            animator.animateTo(targetScale, view.activeGhost, 320);
          },
        });

        const indexFromEv = (ev) => {
          const rect = svgNode.getBoundingClientRect();
          const plotX = ((ev.clientX - rect.left) / (rect.width || 1)) * viewBoxWidth - margin.left;
          return Math.max(0, Math.min(n - 1, Math.round((plotX - xPad) / (xStep || 1))));
        };

        hitArea.addEventListener("pointermove", (ev) => {
          const idx = indexFromEv(ev);
          st.hoverIdx = idx;
          applyHover(idx, true);
        });
        hitArea.addEventListener("click", (ev) => {
          const idx = indexFromEv(ev);
          if (st.pinnedIdx === idx) {
            st.pinnedIdx = null;
            st.hoverIdx = idx;
          } else {
            st.pinnedIdx = idx;
            st.hoverIdx = idx;
          }
          applyHover(idx, true);
        });
        hitArea.addEventListener("focus", () => {
          const idx = st.hoverIdx ?? (st.pinnedIdx != null ? Math.min(n - 1, st.pinnedIdx) : n - 1);
          st.hoverIdx = idx;
          applyHover(idx, true);
        });
        hitArea.addEventListener("keydown", (ev) => {
          if (ev.key === "Escape") {
            st.pinnedIdx = null;
            st.hoverIdx = null;
            applyHover(null, false);
            return;
          }
          const cur = st.hoverIdx ?? (n - 1);
          const next = ev.key === "ArrowLeft" ? Math.max(0, cur - 1)
            : ev.key === "ArrowRight" ? Math.min(n - 1, cur + 1)
            : ev.key === "Home" ? 0
            : ev.key === "End" ? n - 1 : null;
          if (next == null) return;
          ev.preventDefault();
          st.hoverIdx = next;
          applyHover(next, true);
        });

        if (chartShell) {
          chartShell._chronoOnLeave = () => {
            if (!view.isAlive()) return;
            if (st.pinnedIdx != null) {
              applyHover(Math.min(n - 1, st.pinnedIdx), true);
            } else {
              st.hoverIdx = null;
              applyHover(null, false);
            }
          };
          if (!chartShell._chronoLeaveBound) {
            chartShell._chronoLeaveBound = true;
            chartShell.addEventListener("pointerleave", () => chartShell._chronoOnLeave?.());
          }
        }

        if (st.pinnedIdx != null) {
          const pi = Math.max(0, Math.min(n - 1, st.pinnedIdx));
          st.hoverIdx = pi;
          applyHover(pi, true);
        } else {
          applyHover(null, false);
        }
      }
