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

      function drawChronoDepartmentChart(config) {
        const {
          svgNode,
          tooltipNode,
          points: rawPoints,
          metric,
          scope,
          formatValue,
          formatChange,
          formatPeriod,
          changeLabel,
          quarterly = false,
          benchmarkPoints = null,
          benchmarkLabel = "",
          benchmarkShortLabel = "",
          viewBoxWidth = 820,
          compactHeight = 376,
          polarity = "inverse",
          openDataUrl = "",
          sourceText = "",
          liveLabel = "",
          liveShort = "",
          onHoverPoint = null,
        } = config;
        const svgId = svgNode.id;
        const chartShell = svgNode.closest(".employment-chart-shell");
        const mainPanel = svgNode.closest(".employment-main");
        const introEl = mainPanel?.querySelector(".employment-intro");

        if (tooltipNode) {
          tooltipNode.classList.remove("is-visible");
          tooltipNode.setAttribute("aria-hidden", "true");
        }
        dismissVizTooltip(svgNode);
        svgNode._chronoAnimator?.cancel();
        svgNode._chronoAnimator = null;

        const st = chronoGetState(svgId);
        if (introEl) {
          chronoMountToolbar(introEl, svgId, {
            allowBase100: false,
            onStateChange: () => {
              const view = departmentChartViews.get(svgNode);
              if (view) drawDepartmentChart(view);
            },
          });
          chronoEnsureKicker(introEl, scope);
        }

        const sliced = chronoSlicePoints(rawPoints || [], st.preset, quarterly ? "quarter" : "month");
        let end = sliced.length;
        while (end > 0 && !Number.isFinite(sliced[end - 1]?.[metric.key])) end -= 1;
        const points = sliced.slice(0, end);

        svgNode.replaceChildren();
        const availableWidth = svgNode.getBoundingClientRect().width || svgNode.clientWidth || viewBoxWidth;
        const compact = availableWidth > 0 && availableWidth < 520;
        const width = compact ? Math.max(280, Math.round(availableWidth)) : viewBoxWidth;
        const height = compact ? 342 : compactHeight;
        const margin = compact
          ? { top: 28, right: 16, bottom: 32, left: 54 }
          : { top: 30, right: 24, bottom: 34, left: 74 };
        const plotW = width - margin.left - margin.right;
        const plotH = height - margin.top - margin.bottom;
        svgNode.setAttribute("viewBox", `0 0 ${width} ${height}`);

        chronoSetFloatingGhostChip(chartShell, null);

        const benchMap = benchmarkPoints?.length
          ? new Map(benchmarkPoints.map((p) => [p.date, p]))
          : null;
        const hasV2 = Boolean(benchMap && points.some((p) => Number.isFinite(benchMap.get(p.date)?.[metric.key])));
        const primaryColor = "#004B9B";
        const refColor = "#475569";
        const v1Full = liveLabel || metric.label || metric.shortLabel;
        const v1Short = liveShort || metric.shortLabel || v1Full;
        const v2Full = hasV2 ? `Réf. · ${benchmarkLabel}` : "";
        const v2Short = hasV2 ? (benchmarkShortLabel || `Réf. ${benchmarkLabel}`) : "";

        const stripSamples = points.map((p) => {
          const bp = benchMap?.get(p.date);
          const v2 = hasV2 ? bp?.[metric.key] : null;
          const yoy2 = hasV2 ? bp?.[`${metric.key}_yoy`] : null;
          return {
            dateText: formatPeriod(p.date),
            val1: formatValue(p[metric.key]),
            delta1: chronoFormatDeltaText(p[`${metric.key}_yoy`], { unit: "pt", decimals: 2, horizon: "GA" }),
            val2: hasV2 ? formatValue(v2) : "",
            delta2: hasV2 ? chronoFormatDeltaText(yoy2, { unit: "pt", decimals: 2, horizon: "GA" }) : "",
          };
        });

        const liveStrip = chronoMountLiveStrip(mainPanel, chartShell, {
          hasV2,
          swatch1: "solid-blue",
          swatch2: "dashed-muted",
          full1: v1Full,
          short1: v1Short,
          full2: v2Full,
          short2: v2Short,
          samples: stripSamples,
        });

        const valid = points.filter((p) => Number.isFinite(p[metric.key]));
        const latestValid = valid[valid.length - 1] || points[points.length - 1];
        onHoverPoint?.(latestValid, false);

        const drawerRows = points.map((p) => ({
          date: p.date,
          v1: p[metric.key],
          yoy1: p[`${metric.key}_yoy`],
          mom1: p[`${metric.key}_mom`],
          v2: benchMap?.get(p.date)?.[metric.key] ?? null,
        }));
        const drawerCols = [
          { key: "v1", label: v1Full, csvLabel: `${v1Full} (%)`, swatch: "solid-blue", primary: true, format: formatValue },
          { key: "yoy1", label: changeLabel || "Écart annuel", csvLabel: "Écart annuel (pt)", trend: true, unit: "pt", format: formatChange },
          { key: "mom1", label: "Écart mensuel", csvLabel: "Écart mensuel (pt)", trend: true, unit: "pt", format: formatChange },
        ];
        if (hasV2) {
          drawerCols.push({ key: "v2", label: `Réf. (${benchmarkLabel})`, csvLabel: `Réf. ${benchmarkLabel} (%)`, swatch: "dashed-muted", format: formatValue });
        }

        let applyHoverFn = null;
        chronoMountFooter(mainPanel, {
          svgId,
          sourceText,
          openDataUrl,
          rows: drawerRows,
          columns: drawerCols,
          formatPeriod,
          polarity,
          activeIdx: st.hoverIdx ?? (st.pinnedIdx != null ? Math.min(points.length - 1, st.pinnedIdx) : points.length - 1),
          onSelectIndex: (idx) => {
            if (!valid.length || idx < 0 || idx >= points.length) return;
            st.pinnedIdx = idx;
            st.hoverIdx = idx;
            applyHoverFn?.(idx, true);
          },
        });

        const g = svgElement("g", { transform: `translate(${margin.left},${margin.top})` });
        svgNode.append(g);

        if (!valid.length) {
          const emptyTxt = svgElement("text", {
            x: plotW / 2, y: plotH / 2, "text-anchor": "middle", fill: "#55647A",
            "font-size": compact ? "12px" : "13px",
          });
          emptyTxt.textContent = "Données indisponibles pour ce territoire.";
          g.append(emptyTxt);
          chronoGhostRegistry.delete(svgId);
          chronoPopulateLiveStrip(liveStrip, {
            dateText: "—", val1: "—", val2: "—", hasV2, polarity,
            d1Val: null, d1Unit: "pt", d1Dec: 2, d1Hz: "GA",
            d2Val: null, d2Unit: "pt", d2Dec: 2, d2Hz: "GA",
          }, false);
          return;
        }

        const defs = svgElement("defs");
        const gradId = `${svgId}-area`;
        const grad = svgElement("linearGradient", { id: gradId, x1: "0%", x2: "0%", y1: "0%", y2: "100%" });
        grad.append(
          svgElement("stop", { offset: "0%", "stop-color": primaryColor, "stop-opacity": "0.14" }),
          svgElement("stop", { offset: "100%", "stop-color": primaryColor, "stop-opacity": "0" }),
        );
        const clipId = `${svgId}-clip`;
        const clip = svgElement("clipPath", { id: clipId });
        clip.append(svgElement("rect", { x: -6, y: -8, width: plotW + 12, height: plotH + 16 }));
        defs.append(grad, clip);
        svgNode.insertBefore(defs, g);

        const n = points.length;
        const xPad = 14;
        const xStep = n > 1 ? (plotW - xPad * 2) / (n - 1) : 0;
        const xCoords = points.map((_, i) => xPad + i * xStep);
        const stepW = Math.max(4, xStep || 12);
        const periodType = quarterly ? "quarter" : "month";

        const computeTrarScale = (extraGhostVals = null) => {
          const allV = [
            ...points.map((p) => p[metric.key]),
            ...(hasV2 ? points.map((p) => benchMap.get(p.date)?.[metric.key]) : []),
            ...(extraGhostVals || []),
          ].filter(Number.isFinite);
          const minV = Math.min(...allV);
          const maxV = Math.max(...allV);
          const lo = Math.max(0, minV - Math.max(0.15, (maxV - minV) * 0.14));
          const hi = maxV + Math.max(0.15, (maxV - minV) * 0.12);
          const ticks = chronoNiceTicks(lo, hi, 5);
          const dom = [ticks[0], ticks[ticks.length - 1]];
          return { leftTicks: ticks, leftDomain: dom, rightTicks: [], rightDomain: [...dom] };
        };

        const baseScale = computeTrarScale(null);
        const gridLayer = svgElement("g");
        const leftAxisLayer = svgElement("g");
        const seriesLayer = svgElement("g", { "clip-path": `url(#${clipId})` });
        const xAxisLayer = svgElement("g");
        const ghostLayer = svgElement("g", { "pointer-events": "none" });
        const dynamicLayer = svgElement("g", { "pointer-events": "none" });
        const hitArea = svgElement("rect", {
          class: "quarterly-overlay",
          x: 0, y: 0, width: plotW, height: plotH,
          fill: "transparent", "pointer-events": "all",
          tabindex: 0, role: "slider",
          "aria-label": `Explorer les valeurs : ${scope}`,
          "aria-valuemin": 1, "aria-valuemax": n,
          style: "cursor: crosshair;",
        });

        const areaPath = svgElement("path", { fill: `url(#${gradId})` });
        const line1Path = svgElement("path", {
          class: "quarterly-series", "data-metric": metric.key,
          fill: "none", stroke: primaryColor, "stroke-width": 2.6, "stroke-linecap": "round",
        });
        seriesLayer.append(areaPath, line1Path);

        let line2Path = null;
        let endDot2 = null;
        if (hasV2) {
          line2Path = svgElement("path", {
            class: "trar-reference-series",
            fill: "none", stroke: refColor, "stroke-width": 2.2, "stroke-dasharray": "5 4", "stroke-linecap": "round",
          });
          endDot2 = svgElement("circle", { r: 3.8, fill: "#FFFFFF", stroke: refColor, "stroke-width": 2 });
          seriesLayer.append(line2Path, endDot2);
        }
        const endDot1 = svgElement("circle", { r: 4, fill: "#FFFFFF", stroke: primaryColor, "stroke-width": 2.2 });
        seriesLayer.append(endDot1, ghostLayer);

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
          activeGhost: null,
          ghostOpacity: 0,
          ghostPathEl: null,
          ghostDotEl: null,
          yLeft: null,
          isAlive: () => svgNode.isConnected && svgNode._chronoView === view,
          renderAxisAndGrid(leftDom, _rightDom, leftBlend) {
            view.yLeft = (v) => plotH - ((v - leftDom[0]) / Math.max(1e-6, leftDom[1] - leftDom[0])) * plotH;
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
                stroke: "rgba(148,163,184,0.22)", "stroke-width": 1, "stroke-dasharray": "3 3",
                opacity: op.toFixed(3),
              }));
              const lb = svgElement("text", {
                class: "chrono-axis-text",
                x: -8, y: gy + 4, fill: primaryColor, "text-anchor": "end",
                "font-size": "11px", "font-weight": "500",
                opacity: op.toFixed(3),
              });
              lb.textContent = `${frNumber(tv, 1)} %`;
              leftEls.push(lb);
              if (isTarget) leftTickNodes.push({ gy, node: lb, baseOpacity: op });
            });
            gridLayer.replaceChildren(...gridEls);
            leftAxisLayer.replaceChildren(...leftEls);
            view.leftTickNodes = leftTickNodes;
          },
          updateSeriesGeometry(ghostState) {
            const pts1 = points.map((p, i) => ({ x: xCoords[i], y: Number.isFinite(p[metric.key]) ? view.yLeft(p[metric.key]) : null }));
            const dPath1 = chronoMonotonePath(pts1);
            const valid1 = pts1.filter((p) => Number.isFinite(p.y));
            if (valid1.length > 1) {
              areaPath.setAttribute("d", `${dPath1}L${valid1[valid1.length - 1].x.toFixed(2)},${plotH}L${valid1[0].x.toFixed(2)},${plotH}Z`);
            } else {
              areaPath.setAttribute("d", "");
            }
            line1Path.setAttribute("d", dPath1);
            const l1 = valid1[valid1.length - 1];
            if (l1) {
              endDot1.setAttribute("cx", l1.x.toFixed(2));
              endDot1.setAttribute("cy", l1.y.toFixed(2));
            }
            if (hasV2 && line2Path) {
              const pts2 = points.map((p, i) => {
                const v2 = benchMap.get(p.date)?.[metric.key];
                return { x: xCoords[i], y: Number.isFinite(v2) ? view.yLeft(v2) : null };
              });
              line2Path.setAttribute("d", chronoMonotonePath(pts2));
              const l2 = [...pts2].reverse().find((p) => Number.isFinite(p.y));
              if (endDot2 && l2) {
                endDot2.setAttribute("cx", l2.x.toFixed(2));
                endDot2.setAttribute("cy", l2.y.toFixed(2));
              }
            }
            if (ghostState && ghostState.opacity > 0.01) {
              const gPts = points.map((_, i) => {
                const v = ghostState.vals[i];
                return { x: xCoords[i], y: Number.isFinite(v) ? view.yLeft(v) : null };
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
          class: "chrono-axis-text", x: -4, y: -12, fill: primaryColor, "font-size": "10.5px", "font-weight": "600",
        });
        ltTitle.textContent = "Taux (%)";
        g.append(ltTitle);

        xAxisLayer.append(svgElement("line", { x1: 0, x2: plotW, y1: plotH, y2: plotH, stroke: "rgba(71,85,105,0.42)" }));
        const stepY = compact ? (st.preset === "all" && n > 24 ? 3 : 2) : (st.preset === "all" && n > 60 ? 2 : 1);
        const minGap = compact ? 42 : 44;
        const tickIdx = [];
        const seenY = new Set();
        points.forEach((p, idx) => {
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
          tickG.__data__ = points[idx].date;
          tickG.append(svgElement("line", { x1: tx, x2: tx, y1: plotH, y2: plotH + 5, stroke: "rgba(71,85,105,0.42)" }));
          const lb = svgElement("text", {
            class: "chrono-axis-text",
            x: tx, y: plotH + 20, fill: "#475569", "font-size": "11px",
            "text-anchor": pos === tickIdx.length - 1 ? "end" : pos === 0 ? "start" : "middle",
          });
          lb.textContent = idx === n - 1 ? chronoFormatPeriodShort(points[idx].date, periodType) : points[idx].date.slice(0, 4);
          tickG.append(lb);
          xAxisLayer.append(tickG);
        });

        g.append(gridLayer, leftAxisLayer, seriesLayer, xAxisLayer, dynamicLayer, hitArea);

        function populateStripAt(idx, isScrubbing) {
          const r = points[idx];
          if (!r) return;
          const bp = benchMap?.get(r.date);
          const v2 = hasV2 ? bp?.[metric.key] : null;
          const yoy2 = hasV2 ? bp?.[`${metric.key}_yoy`] : null;
          chronoPopulateLiveStrip(liveStrip, {
            dateText: formatPeriod(r.date),
            isoDate: r.date,
            val1: formatValue(r[metric.key]),
            val2: hasV2 ? formatValue(v2) : "",
            hasV2,
            polarity,
            d1Val: r[`${metric.key}_yoy`], d1Unit: "pt", d1Dec: 2, d1Hz: "GA",
            d2Val: yoy2, d2Unit: "pt", d2Dec: 2, d2Hz: "GA",
            liveText: isScrubbing ? `${formatPeriod(r.date)}, ${v1Full} : ${formatValue(r[metric.key])}` : "",
          }, isScrubbing);
        }

        function hideHover() {
          populateStripAt(n - 1, false);
          dynamicLayer.replaceChildren();
          view.leftTickNodes.forEach(({ node, baseOpacity }) => { node.style.opacity = String(baseOpacity ?? 1); });
          onHoverPoint?.(latestValid, false);
          chronoSyncValuesActiveRow(mainPanel, svgId, n - 1);
        }

        function applyHover(idx, isHovering) {
          if (!view.isAlive()) return;
          if (!isHovering || idx == null || idx < 0 || idx >= n) {
            hideHover();
            return;
          }
          const pt = points[idx];
          const px = xCoords[idx];
          dynamicLayer.replaceChildren(
            svgElement("rect", { x: px - stepW / 2, y: 0, width: stepW, height: plotH, fill: "rgba(0,75,155,0.065)" }),
            svgElement("line", { x1: px, x2: px, y1: -10, y2: plotH, stroke: "var(--topic-accent)", "stroke-width": 1.4, opacity: 0.85 }),
          );

          const vals = [];
          const v1 = pt[metric.key];
          if (Number.isFinite(v1)) {
            const py1 = view.yLeft(v1);
            dynamicLayer.append(svgElement("circle", { cx: px, cy: py1, r: 5.5, fill: primaryColor, stroke: "#FFFFFF", "stroke-width": 2.2 }));
            vals.push({ y: py1, val: v1, color: primaryColor });
          }
          const v2 = hasV2 ? benchMap.get(pt.date)?.[metric.key] : null;
          if (hasV2 && Number.isFinite(v2)) {
            const py2 = view.yLeft(v2);
            dynamicLayer.append(svgElement("circle", { cx: px, cy: py2, r: 5, fill: refColor, stroke: "#FFFFFF", "stroke-width": 2 }));
            vals.push({ y: py2, val: v2, color: refColor });
          }
          vals.sort((a, b) => a.y - b.y);
          if (vals.length === 2 && Math.abs(vals[1].y - vals[0].y) < 23) {
            vals[0].y = Math.max(11, vals[0].y - 11);
            vals[1].y = Math.min(plotH - 11, vals[0].y + 23);
          }

          const leftPos = [];
          vals.forEach((v) => {
            const ty = Math.max(11, Math.min(plotH - 11, v.y));
            const str = formatValue(v.val);
            const tw = Math.max(46, Math.ceil(chronoMeasureTextPx(str, "700 10.5px Inter, sans-serif")) + 14);
            leftPos.push(ty);
            const gTag = svgElement("g", { transform: `translate(${-tw - 6},${ty - 10.5})` });
            gTag.append(svgElement("rect", { width: tw, height: 21, rx: 4, fill: v.color, stroke: "#FFFFFF", "stroke-width": 1.5 }));
            const tx = svgElement("text", { x: tw - 7, y: 14, fill: "#FFFFFF", "text-anchor": "end", "font-size": "10.5px", "font-weight": "700" });
            tx.textContent = str;
            gTag.append(tx);
            dynamicLayer.append(gTag);
          });
          view.leftTickNodes.forEach(({ gy, node, baseOpacity }) => {
            node.style.opacity = leftPos.some((ty) => Math.abs(gy - ty) < 16) ? "0" : String(baseOpacity ?? 1);
          });

          populateStripAt(idx, true);
          onHoverPoint?.(pt, true);
          const liveTxt = `${formatPeriod(pt.date)}, ${v1Full} : ${formatValue(v1)}`;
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
            const mappedVals = points.map((p) => {
              const v = dMap.get(p.date);
              return Number.isFinite(v) ? v : null;
            });
            const finiteVals = mappedVals.filter(Number.isFinite);
            if (finiteVals.length < 2) return;
            const targetScale = computeTrarScale(finiteVals);
            view.activeGhost = { row, vals: mappedVals };
            animator.animateTo(targetScale, view.activeGhost, 320);
          },
        });

        const indexFromEv = (ev) => {
          const rect = svgNode.getBoundingClientRect();
          const plotX = ((ev.clientX - rect.left) / (rect.width || 1)) * width - margin.left;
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

      function drawDepartmentChart(config) {
        if (config.chrono) {
          drawChronoDepartmentChart(config);
          return;
        }
        const {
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
        } = config;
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
          const desiredWidth = view.chrono
            ? (width > 0 && width < 520 ? Math.max(280, Math.round(width)) : view.viewBoxWidth)
            : (width < 460 ? Math.max(260, width) : view.viewBoxWidth);
          if (width && target.viewBox.baseVal.width !== desiredWidth) drawDepartmentChart(view);
        });
      });
