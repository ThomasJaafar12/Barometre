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
        const chartShell = svgNode.closest(".employment-chart-shell");
        const mainPanel = svgNode.closest(".employment-main");
        const introEl = mainPanel?.querySelector(".employment-intro");
        const tooltip = config.tooltipId ? document.getElementById(config.tooltipId) : null;
        if (tooltip) {
          tooltip.classList.remove("is-visible");
          tooltip.setAttribute("aria-hidden", "true");
        }
        dismissVizTooltip(svgNode);

        svgNode._chronoAnimator?.cancel();
        svgNode._chronoAnimator = null;

        const {
          periodLabel = quarterLabel,
          periodType = "quarter",
          polarity = "standard",
          openDataUrl = "",
          sourceText = "",
          scopeText = "",
          onHoverPoint = null,
        } = config;
        const st = chronoGetState(config.chartSvgId);
        chronoMountToolbar(introEl, config.chartSvgId, {
          allowBase100: false,
          onStateChange: () => drawEmploymentChart(config, rawPoints, metric),
        });
        if (scopeText) chronoEnsureKicker(introEl, scopeText);

        const points = chronoSlicePoints(rawPoints || [], st.preset, periodType);
        while (svgNode.lastChild && svgNode.lastChild.nodeName !== "desc") {
          svgNode.removeChild(svgNode.lastChild);
        }

        const availableWidth = config.responsive ? svgNode.clientWidth : 820;
        const compact = availableWidth > 0 && availableWidth < 520;
        const width = compact ? Math.max(280, Math.round(availableWidth)) : 820;
        const height = compact ? 342 : 390;
        const margin = compact
          ? { top: 28, right: 54, bottom: 32, left: 54 }
          : { top: 30, right: 74, bottom: 34, left: 74 };
        const plotW = width - margin.left - margin.right;
        const plotH = height - margin.top - margin.bottom;
        svgNode.setAttribute("viewBox", `0 0 ${width} ${height}`);

        const chartInk = "#004B9B";
        const chartMuted = paletteToken("employment-chart-muted", "#55647a");
        const chartPositive = paletteToken("employment-chart-positive", "#0EA5A8");
        const chartNegative = paletteToken("employment-chart-negative", "#E11D48");
        const yoyBarColor = (val) => (val >= 0 ? chartPositive : chartNegative);
        const hasLevel = (point) => Number.isFinite(point[metric.levelKey]);
        const hasYoY = (point) => Number.isFinite(point[metric.yoyKey]);
        const subKey = metric.subChangeKey || (periodType === "month" ? "monthlyChange" : "qoq");
        const subHz = periodType === "quarter" ? "GT" : "GM";
        const subLabel = periodType === "quarter" ? "Gliss. trimestriel" : "Gliss. mensuel";

        chronoSetFloatingGhostChip(chartShell, null);

        const liveSamples = points.map((p) => ({
          dateText: periodLabel(p.date),
          val1: metric.tooltipLevel(p[metric.levelKey]),
          val2: chronoSigned(p[metric.yoyKey], "%", 1),
          delta1: chronoFormatDeltaText(p[metric.yoyKey], { unit: "%", decimals: 1, horizon: "GA" }),
          delta2: chronoFormatDeltaText(p[subKey], { unit: "%", decimals: 1, horizon: subHz }),
        }));
        const liveStrip = chronoMountLiveStrip(mainPanel, chartShell, {
          hasV2: true,
          swatch1: "solid-blue",
          swatch2: "combo-bars",
          full1: metric.liveLabel || metric.label,
          short1: metric.liveShort || metric.liveLabel || metric.label,
          full2: "Glissement annuel",
          short2: "Gliss. annuel",
          samples: liveSamples,
        });

        const latestValid = [...points].reverse().find(hasLevel) || points[points.length - 1];
        onHoverPoint?.(latestValid, false);

        const chart = svgElement("g", { transform: `translate(${margin.left},${margin.top})` });
        svgNode.append(chart);

        const hasData = points.some(hasLevel);
        let applyHoverFn = null;

        chronoMountFooter(mainPanel, {
          svgId: config.chartSvgId,
          sourceText,
          openDataUrl,
          rows: points,
          polarity,
          activeIdx: st.hoverIdx ?? (st.pinnedIdx != null ? Math.min(points.length - 1, st.pinnedIdx) : points.length - 1),
          columns: [
            { key: metric.levelKey, label: metric.tableLabel || metric.label, csvLabel: metric.csvLabel || metric.tableLabel || metric.label, swatch: "solid-blue", primary: true, format: metric.tableFormat || metric.tooltipLevel },
            { key: metric.yoyKey, label: "Gliss. annuel", csvLabel: "Gliss. annuel (%)", swatch: "combo-bars", trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
            { key: subKey, label: subLabel, csvLabel: `${subLabel} (%)`, trend: true, unit: "%", format: (v) => chronoSigned(v, "%", 1) },
          ],
          formatPeriod: periodLabel,
          onSelectIndex: (idx) => {
            if (!hasData || idx < 0 || idx >= points.length) return;
            st.pinnedIdx = idx;
            st.hoverIdx = idx;
            applyHoverFn?.(idx, true);
          },
        });

        if (!hasData) {
          const emptyTxt = svgElement("text", {
            x: plotW / 2, y: plotH / 2, "text-anchor": "middle", fill: chartMuted, "font-size": "13px",
          });
          emptyTxt.textContent = "Données indisponibles";
          chart.append(emptyTxt);
          chronoGhostRegistry.delete(config.chartSvgId);
          chronoPopulateLiveStrip(liveStrip, {
            dateText: "—",
            val1: "—",
            val2: "—",
            hasV2: true,
            polarity,
            d1Val: null, d1Hz: "GA",
            d2Val: null, d2Hz: subHz,
          }, false);
          return;
        }

        const defs = svgElement("defs");
        const clipId = `${config.chartSvgId}-clip`;
        const clip = svgElement("clipPath", { id: clipId });
        clip.append(svgElement("rect", { x: -6, y: -8, width: plotW + 12, height: plotH + 16 }));
        defs.append(clip);
        svgNode.insertBefore(defs, chart);

        const n = points.length;
        const xPad = 12;
        const xStep = n > 1 ? (plotW - xPad * 2) / (n - 1) : 0;
        const xCoords = points.map((_, i) => xPad + i * xStep);
        const stepW = Math.max(4, xStep || 12);

        const computeComboScale = (extraGhostVals = null) => {
          const yoyVals = points.filter(hasYoY).map((p) => p[metric.yoyKey]);
          const lVals = [...points.filter(hasLevel).map((p) => p[metric.levelKey]), ...(extraGhostVals || [])].filter(Number.isFinite);
          const yMin = Math.min(0, ...(yoyVals.length ? yoyVals : [0]));
          const yMax = Math.max(0, ...(yoyVals.length ? yoyVals : [1]));
          const yPad = Math.max(0.6, (yMax - yMin) * 0.12);
          const leftTicks = chronoNiceTicks(Math.min(0, yMin - yPad), Math.max(0, yMax + yPad), 5);
          const leftDomain = [leftTicks[0], leftTicks[leftTicks.length - 1]];

          const lMin = Math.min(...lVals);
          const lMax = Math.max(...lVals);
          const lPad = Math.max(lMax * 0.02, (lMax - lMin) * 0.08) || 1;
          const loR = lMin >= 0 ? Math.max(0, lMin - lPad) : lMin - lPad;
          const rightTicks = chronoNiceTicks(loR, lMax + lPad, 5);
          const rightDomain = [rightTicks[0], rightTicks[rightTicks.length - 1]];
          return { leftTicks, leftDomain, rightTicks, rightDomain };
        };

        const baseScale = computeComboScale(null);
        const gridLayer = svgElement("g");
        const leftAxisLayer = svgElement("g");
        const rightAxisLayer = svgElement("g");
        const seriesLayer = svgElement("g", { "clip-path": `url(#${clipId})` });
        const xAxisLayer = svgElement("g");
        const ghostLayer = svgElement("g", { "pointer-events": "none" });
        const dynamicLayer = svgElement("g", { "pointer-events": "none" });
        const hitArea = svgElement("rect", {
          class: "employment-point-hit",
          x: 0, y: 0, width: plotW, height: plotH,
          fill: "transparent", "pointer-events": "all",
          tabindex: 0, role: "slider",
          "aria-label": `Explorer les valeurs de ${metric.label}`,
          "aria-valuemin": 1, "aria-valuemax": n,
          style: "cursor: crosshair;",
        });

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
            view.yRight = (v) => plotH - ((v - rightDom[0]) / Math.max(1e-6, rightDom[1] - rightDom[0])) * plotH;
            const edgeFade = (gy) => (gy < 0 ? Math.max(0, 1 + gy / 8) : (gy > plotH ? Math.max(0, 1 - (gy - plotH) / 8) : 1));

            const gridEls = [];
            const leftEls = [];
            const leftTickNodes = [];
            chronoMergeTickBlends(leftBlend.fromTicks, leftBlend.toTicks, leftBlend.progress).forEach(({ val: tv, alpha, isTarget }) => {
              const gy = view.yLeft(tv);
              const op = alpha * edgeFade(gy);
              if (op <= 0.01) return;
              const isZero = tv === 0;
              gridEls.push(svgElement("line", {
                x1: 0, x2: plotW, y1: gy, y2: gy,
                stroke: isZero ? "rgba(71,85,105,0.42)" : "rgba(148,163,184,0.22)",
                "stroke-width": isZero ? 1.3 : 1,
                "stroke-dasharray": isZero ? "none" : "3 3",
                opacity: op.toFixed(3),
              }));
              const lb = svgElement("text", {
                class: "chrono-axis-text",
                x: -8, y: gy + 4, fill: chartMuted, "text-anchor": "end",
                "font-size": "11px", "font-weight": "400",
                opacity: op.toFixed(3),
              });
              lb.textContent = `${frNumber(tv, 0)} %`;
              leftEls.push(lb);
              if (isTarget) leftTickNodes.push({ gy, node: lb, baseOpacity: op });
            });
            gridLayer.replaceChildren(...gridEls);
            leftAxisLayer.replaceChildren(...leftEls);
            view.leftTickNodes = leftTickNodes;

            const rightEls = [];
            const rightTickNodes = [];
            chronoMergeTickBlends(rightBlend.fromTicks, rightBlend.toTicks, rightBlend.progress).forEach(({ val: tv, alpha, isTarget }) => {
              const gy = view.yRight(tv);
              const op = alpha * edgeFade(gy);
              if (op <= 0.01) return;
              const lb = svgElement("text", {
                class: "chrono-axis-text",
                x: plotW + 8, y: gy + 4, fill: chartInk, "text-anchor": "start",
                "font-size": "11px", "font-weight": "500",
                opacity: op.toFixed(3),
              });
              lb.textContent = metric.axisTick(tv);
              rightEls.push(lb);
              if (isTarget) rightTickNodes.push({ gy, node: lb, baseOpacity: op });
            });
            rightAxisLayer.replaceChildren(...rightEls);
            view.rightTickNodes = rightTickNodes;
          },
          updateSeriesGeometry(ghostState) {
            const lPts = points.map((p, i) => ({ x: xCoords[i], y: hasLevel(p) ? view.yRight(p[metric.levelKey]) : null }));
            if (line1Path) line1Path.setAttribute("d", chronoMonotonePath(lPts));
            const lastP = [...lPts].reverse().find((p) => Number.isFinite(p.y));
            if (endDot1 && lastP) {
              endDot1.setAttribute("cx", lastP.x.toFixed(2));
              endDot1.setAttribute("cy", lastP.y.toFixed(2));
            }
            if (ghostState && ghostState.opacity > 0.01) {
              const gPts = points.map((_, i) => {
                const v = ghostState.vals[i];
                return { x: xCoords[i], y: Number.isFinite(v) ? view.yRight(v) : null };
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
          class: "chrono-axis-text", x: -4, y: -12, fill: chartMuted, "font-size": "10.5px", "font-weight": "600",
        });
        ltTitle.textContent = compact ? "Gliss. annuel (%)" : "Glissement annuel (%)";
        const rtTitle = svgElement("text", {
          class: "chrono-axis-text", x: plotW + 4, y: -12, "text-anchor": "end", fill: chartInk, "font-size": "10.5px", "font-weight": "600",
        });
        rtTitle.textContent = compact && metric.compactAxisTitle ? metric.compactAxisTitle : metric.axisTitle;
        chart.append(ltTitle, rtTitle);

        const barW = Math.max(2.5, Math.min(13, (xStep || 12) * 0.68));
        const zeroY = view.yLeft(0);
        points.forEach((p, i) => {
          if (!hasYoY(p)) return;
          const yoyVal = p[metric.yoyKey];
          const by = yoyVal >= 0 ? view.yLeft(yoyVal) : zeroY;
          const bh = Math.max(1, Math.abs(view.yLeft(yoyVal) - zeroY));
          seriesLayer.append(svgElement("rect", {
            class: "employment-yoy-bar",
            x: xCoords[i] - barW / 2, y: by, width: barW, height: bh, rx: 1.5,
            fill: yoyBarColor(yoyVal),
            opacity: 0.85,
          }));
        });

        const line1Path = svgElement("path", {
          class: "employment-level-line",
          fill: "none", stroke: chartInk, "stroke-width": 2.6, "stroke-linecap": "round", "stroke-linejoin": "round",
        });
        seriesLayer.append(line1Path);
        let endDot1 = null;
        if (points.some(hasLevel)) {
          endDot1 = svgElement("circle", {
            r: 4.5, fill: "#FFFFFF", stroke: chartInk, "stroke-width": 2.4,
          });
          seriesLayer.append(endDot1);
        }
        seriesLayer.append(ghostLayer);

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

        chart.append(gridLayer, leftAxisLayer, rightAxisLayer, seriesLayer, xAxisLayer, dynamicLayer, hitArea);

        function hideHover() {
          const restPt = points[n - 1];
          if (restPt) {
            chronoPopulateLiveStrip(liveStrip, {
              dateText: periodLabel(restPt.date),
              isoDate: restPt.date,
              val1: metric.tooltipLevel(restPt[metric.levelKey]),
              val2: chronoSigned(restPt[metric.yoyKey], "%", 1),
              hasV2: true,
              polarity,
              d1Val: restPt[metric.yoyKey], d1Hz: "GA",
              d2Val: restPt[subKey], d2Hz: subHz,
            }, false);
          }
          dynamicLayer.replaceChildren();
          view.leftTickNodes.forEach(({ node, baseOpacity }) => { node.style.opacity = String(baseOpacity ?? 1); });
          view.rightTickNodes.forEach(({ node, baseOpacity }) => { node.style.opacity = String(baseOpacity ?? 1); });
          onHoverPoint?.(latestValid, false);
          chronoSyncValuesActiveRow(mainPanel, config.chartSvgId, n - 1);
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

          const leftPos = [];
          if (hasYoY(pt)) {
            const yoyVal = pt[metric.yoyKey];
            const ly = Math.max(11, Math.min(plotH - 11, view.yLeft(yoyVal)));
            const str = chronoSigned(yoyVal, "%", 1);
            const tw = Math.max(46, Math.ceil(chronoMeasureTextPx(str, "700 10.5px Inter, sans-serif")) + 14);
            leftPos.push(ly);
            const gTag = svgElement("g", { transform: `translate(${-tw - 6},${ly - 10.5})` });
            gTag.append(svgElement("rect", { width: tw, height: 21, rx: 4, fill: yoyBarColor(yoyVal), stroke: "#FFFFFF", "stroke-width": 1.5 }));
            const tx = svgElement("text", { x: tw - 7, y: 14, fill: "#FFFFFF", "text-anchor": "end", "font-size": "10.5px", "font-weight": "700" });
            tx.textContent = str;
            gTag.append(tx);
            dynamicLayer.append(gTag);
          }
          view.leftTickNodes.forEach(({ gy, node, baseOpacity }) => {
            node.style.opacity = leftPos.some((ty) => Math.abs(gy - ty) < 16) ? "0" : String(baseOpacity ?? 1);
          });

          const rightPos = [];
          if (hasLevel(pt)) {
            const ry = view.yRight(pt[metric.levelKey]);
            dynamicLayer.append(svgElement("circle", { cx: px, cy: ry, r: 5.5, fill: chartInk, stroke: "#FFFFFF", "stroke-width": 2.2 }));
            const clampedRy = Math.max(11, Math.min(plotH - 11, ry));
            const str = metric.tooltipLevel(pt[metric.levelKey]);
            const tw = Math.max(48, Math.ceil(chronoMeasureTextPx(str, "700 10.5px Inter, sans-serif")) + 14);
            rightPos.push(clampedRy);
            const gTag = svgElement("g", { transform: `translate(${plotW + 6},${clampedRy - 10.5})` });
            gTag.append(svgElement("rect", { width: tw, height: 21, rx: 4, fill: chartInk, stroke: "#FFFFFF", "stroke-width": 1.5 }));
            const tx = svgElement("text", { x: 7, y: 14, fill: "#FFFFFF", "text-anchor": "start", "font-size": "10.5px", "font-weight": "700" });
            tx.textContent = str;
            gTag.append(tx);
            dynamicLayer.append(gTag);
          }
          view.rightTickNodes.forEach(({ gy, node, baseOpacity }) => {
            node.style.opacity = rightPos.some((ty) => Math.abs(gy - ty) < 16) ? "0" : String(baseOpacity ?? 1);
          });

          const liveTxt = `${periodLabel(pt.date)}, ${metric.liveLabel || metric.label} : ${metric.tooltipLevel(pt[metric.levelKey])}`;
          chronoPopulateLiveStrip(liveStrip, {
            dateText: periodLabel(pt.date),
            isoDate: pt.date,
            val1: metric.tooltipLevel(pt[metric.levelKey]),
            val2: chronoSigned(pt[metric.yoyKey], "%", 1),
            hasV2: true,
            polarity,
            d1Val: pt[metric.yoyKey], d1Hz: "GA",
            d2Val: pt[subKey], d2Hz: subHz,
            liveText: liveTxt,
          }, true);
          onHoverPoint?.(pt, true);
          hitArea.setAttribute("aria-valuenow", String(idx + 1));
          hitArea.setAttribute("aria-valuetext", liveTxt);
          chronoSyncValuesActiveRow(mainPanel, config.chartSvgId, idx);
        }

        applyHoverFn = applyHover;
        view.updateSeriesGeometry(null);

        chronoGhostRegistry.set(config.chartSvgId, {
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
            const dateMap = new Map(rawGhostSeries.map((p) => [p.date, p[ghostValueKey]]));
            const mappedVals = points.map((p) => {
              const v = dateMap.get(p.date);
              return Number.isFinite(v) ? v : null;
            });
            const finiteVals = mappedVals.filter(Number.isFinite);
            if (finiteVals.length < 2) return;
            const targetScale = computeComboScale(finiteVals);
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
