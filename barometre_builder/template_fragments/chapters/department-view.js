      const departmentSnapshotGeometries = new WeakMap();
      const departmentTreemapLayouts = new WeakMap();

      function departmentSnapshotPalette(polarity = "lower-better") {
        return datavizSemanticStops(polarity);
      }

      function buildDepartmentSnapshot(departments, palette = departmentSnapshotPalette("lower-better")) {
        const normalizedPalette = palette.map((stop) => (typeof stop === "string" ? { hex: stop, ink: "#0F1E36" } : stop));
        const records = Array.from(departments.values()).filter(({ value }) => Number.isFinite(value));
        const values = records.map(({ value }) => value).sort(d3.ascending);
        const distinct = [...new Set(values)];
        const classCount = Math.min(distinct.length, normalizedPalette.length);
        const cuts = d3.range(1, classCount).map((index) => {
          if (distinct.length > 12) return d3.quantileSorted(values, index / classCount);
          const position = Math.round(index * distinct.length / classCount) - 1;
          return (distinct[position] + distinct[position + 1]) / 2;
        });
        const thresholds = [...new Set(cuts)].filter((cut) => cut > values[0]);
        if (!thresholds.length && classCount > 1) thresholds.push(distinct[1]);
        const binStops = thresholds.length
          ? d3.range(thresholds.length + 1).map((index) => normalizedPalette[Math.round(index * (normalizedPalette.length - 1) / thresholds.length)])
          : [normalizedPalette[Math.floor(normalizedPalette.length / 2)]];
        const colors = binStops.map((stop) => stop.hex);
        const scale = d3.scaleThreshold(thresholds, binStops);
        const indexScale = d3.scaleThreshold(thresholds, d3.range(binStops.length));
        const styleFor = ({ value }) => (Number.isFinite(value) ? scale(value) : DATAVIZ_MISSING_STYLE);
        const binFor = ({ value }) => (Number.isFinite(value) ? indexScale(value) : -1);
        const fill = (department) => styleFor(department).hex;
        const mean = d3.mean(values);
        const highest = d3.least(records, (a, b) => b.value - a.value || a.name.localeCompare(b.name, "fr"));
        return { departments, thresholds, binStops, colors, values, mean, highest, styleFor, binFor, fill };
      }

      function renderDepartmentSnapshotLegend(legend, { thresholds, colors, values }, formatValue) {
        function makeKey(color, label) {
          const key = textElement("span", "", "trar-color-key");
          const swatch = textElement("i", "");
          swatch.style.backgroundColor = color;
          swatch.setAttribute("aria-hidden", "true");
          key.append(swatch, document.createTextNode(label));
          return key;
        }
        const items = values.length ? colors.map((color, index) => {
          const lower = thresholds[index - 1];
          const upper = thresholds[index];
          let interval = formatValue(values[0]);
          if (upper !== undefined) interval = `${lower === undefined ? "" : `${formatValue(lower)} à `}< ${formatValue(upper)}`;
          else if (lower !== undefined) interval = `≥ ${formatValue(lower)}`;
          return makeKey(color, interval);
        }) : [];
        legend.replaceChildren(...items);
      }

      function departmentSnapshotGeometry(features) {
        let geometry = departmentSnapshotGeometries.get(features);
        if (geometry) return geometry;
        const collection = { type: "FeatureCollection", features };
        const path = d3.geoPath(d3.geoMercator().fitSize([680, 440], collection));
        const [[x0, y0], [x1, y1]] = path.bounds(collection);
        const pad = 10;
        const viewBox = Number.isFinite(x0)
          ? [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].join(" ")
          : "0 0 680 440";
        const paths = new Map(features.map((feature) => [feature.properties.code, path(feature)]));
        const centroids = new Map(features.map((feature) => [feature.properties.code, path.centroid(feature)]));
        geometry = { viewBox, paths, centroids };
        departmentSnapshotGeometries.set(features, geometry);
        return geometry;
      }

      function renderDepartmentSnapshotMap(svg, features, label, fill) {
        const { viewBox, paths } = departmentSnapshotGeometry(features);
        svg.attr("viewBox", viewBox).attr("aria-label", `Carte départementale · ${label}`);
        let layer = svg.select("g.trar-map-paths");
        if (layer.empty()) layer = svg.append("g").attr("class", "trar-map-paths");
        const marks = layer.selectAll("path").data(features, ({ properties }) => properties.code)
          .join("path").attr("class", "trar-map-department").attr("fill", fill);
        if (layer.datum() !== features) {
          marks.attr("d", ({ properties }) => paths.get(properties.code));
          layer.datum(features);
        }
        return marks;
      }

      function renderDepartmentSnapshotTreemap(svg, features, getDepartment, fill, ink, formatValue) {
        const width = 760;
        const height = 530;
        let layout = departmentTreemapLayouts.get(features);
        if (!layout) {
          const children = d3.groups(features, ({ properties }) => properties.region)
            .map(([code, group]) => ({ code, children: group.map(({ properties }) => ({ code: properties.code })) }));
          const root = d3.hierarchy({ children }).sum((node) => node.children ? 0 : 1)
            .sort((a, b) => b.value - a.value || a.data.code.localeCompare(b.data.code, "fr"));
          d3.treemap().tile(d3.treemapSquarify.ratio(1)).size([width, height])
            .paddingInner((node) => node.depth === 0 ? 4 : 2)
            .paddingLeft(3).paddingRight(3).paddingBottom(3)
            .paddingTop((node) => node.depth === 1 && node.y1 - node.y0 >= 34 ? 16 : 3).round(true)(root);
          layout = root.children || [];
          departmentTreemapLayouts.set(features, layout);
        }
        svg.attr("viewBox", `0 0 ${width} ${height}`);
        const groups = svg.selectAll("g.trar-region-group").data(layout, (node) => node.data.code)
          .join((enter) => {
            const group = enter.append("g").attr("class", "trar-region-group");
            group.append("rect").attr("rx", 4).attr("aria-hidden", "true");
            group.append("text").attr("class", "trar-region-text").attr("aria-hidden", "true");
            return group;
          });
        groups.attr("transform", (node) => `translate(${node.x0},${node.y0})`);
        groups.select("rect").attr("width", (node) => node.x1 - node.x0).attr("height", (node) => node.y1 - node.y0);
        groups.select(".trar-region-text").attr("x", 5).attr("y", 11.5).text((node) => {
          if (node.y1 - node.y0 < 34) return "";
          const name = regionsByCode.get(node.data.code)?.name || node.data.code;
          const maxChars = Math.floor((node.x1 - node.x0 - 10) / 5.8);
          return name.length <= maxChars ? name : maxChars >= 4 ? `${name.slice(0, maxChars - 1)}…` : "";
        });
        const tiles = groups.selectAll("g.trar-department-tile").data((node) => node.children, (node) => node.data.code)
          .join((enter) => {
            const tile = enter.append("g").attr("class", "trar-department-tile");
            tile.append("rect").attr("rx", 3).attr("aria-hidden", "true");
            tile.append("text").attr("class", "trar-tile-code").attr("aria-hidden", "true");
            tile.append("text").attr("class", "trar-tile-rate").attr("aria-hidden", "true");
            return tile;
          });
        tiles.attr("transform", (node) => `translate(${node.x0 - node.parent.x0},${node.y0 - node.parent.y0})`);
        const tileWidth = (node) => node.x1 - node.x0;
        const tileHeight = (node) => node.y1 - node.y0;
        const hasValue = (node) => Number.isFinite(getDepartment(node)?.value);
        const fitTileText = (textNode, baseSize, maxWidth, minSize) => {
          textNode.style.fontSize = `${baseSize}px`;
          const measured = textNode.getComputedTextLength?.() || 0;
          if (measured > maxWidth && maxWidth > 0) {
            textNode.style.fontSize = `${Math.max(minSize, baseSize * (maxWidth / measured)).toFixed(2)}px`;
          }
        };
        tiles.select("rect").attr("width", tileWidth).attr("height", tileHeight).attr("fill", fill);
        tiles.select(".trar-tile-code").attr("x", (node) => tileWidth(node) / 2)
          .attr("y", (node) => tileHeight(node) / 2 - (hasValue(node) ? (tileHeight(node) >= 34 ? 6 : 5) : 0))
          .style("fill", ink)
          .text((node) => tileWidth(node) >= 18 && tileHeight(node) >= 14 ? node.data.code : "")
          .each(function(node) {
            fitTileText(this, tileHeight(node) >= 34 ? 11 : 10, Math.max(10, tileWidth(node) - 4), 7.5);
          });
        tiles.select(".trar-tile-rate").attr("x", (node) => tileWidth(node) / 2)
          .attr("y", (node) => tileHeight(node) / 2 + (tileHeight(node) >= 34 ? 7.5 : 6.5))
          .style("fill", ink)
          .text((node) => hasValue(node) ? formatValue(getDepartment(node).value) : "")
          .each(function(node) {
            if (!hasValue(node)) return;
            fitTileText(this, tileHeight(node) >= 34 ? 9.5 : 8.5, Math.max(10, tileWidth(node) - 5), 6.8);
          });
        return tiles;
      }

      function renderDepartmentSnapshotLabels(svg, features, departments, selected, styleFor, formatValue) {
        const { centroids } = departmentSnapshotGeometry(features);
        const labels = features.flatMap(({ properties: { code } }) => {
          const department = departments.get(code);
          const { value } = department;
          const ink = styleFor(department).ink;
          const [x, y] = centroids.get(code);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
          if (code !== selected || !Number.isFinite(value)) return [{ code, x, y, ink, text: code, className: "trar-map-label" }];
          return [
            { code, x, y: y - 7, ink, text: code, className: "trar-map-label" },
            { code, x, y: y + 9, ink, text: formatValue(value), className: "trar-map-sublabel" },
          ];
        });
        svg.selectAll("g.trar-map-labels").data([null]).join("g").attr("class", "trar-map-labels")
          .attr("aria-hidden", "true").selectAll("text").data(labels, ({ code, className }) => `${code}:${className}`)
          .join("text").attr("class", ({ className }) => className)
          .attr("x", ({ x }) => x).attr("y", ({ y }) => y).style("fill", ({ ink }) => ink).text(({ text }) => text);
      }

      function renderDepartmentSnapshot({
        mapSvg, treemapSvg, legend, features, national, label, selected, departments, palette,
        formatValue, formatLegendValue = formatValue, describe, describeAnalytical = null, onSelect,
        snapshot = buildDepartmentSnapshot(departments, palette),
      }) {
        const { departments: records, highest, values, styleFor } = snapshot;
        let active = records.get(selected)?.hasHistory ? selected
          : highest?.code || Array.from(records.values()).find(({ hasHistory }) => hasHistory)?.code;
        const svg = d3.select(national ? treemapSvg : mapSvg);
        const hatchUrl = ensureNdHatchPattern(svg, svg.attr("id") || (national ? "deptTreemap" : "deptMap"));
        const getDepartment = national
          ? (node) => records.get(node.data.code)
          : ({ properties }) => records.get(properties.code);
        const fillMark = (item) => {
          const dept = getDepartment(item);
          return Number.isFinite(dept.value) ? styleFor(dept).hex : hatchUrl;
        };
        const inkMark = (item) => styleFor(getDepartment(item)).ink;
        dismissVizTooltip(national ? mapSvg : treemapSvg);
        const marks = national
          ? renderDepartmentSnapshotTreemap(svg, features, getDepartment, fillMark, inkMark, formatValue)
          : renderDepartmentSnapshotMap(svg, features, label, fillMark);
        marks.attr("data-code", (item) => getDepartment(item).code)
          .attr("aria-disabled", (item) => getDepartment(item).hasHistory ? null : "true");

        function updateSelection() {
          marks.classed("is-selected", (item) => getDepartment(item).code === active)
            .attr("aria-pressed", (item) => String(getDepartment(item).code === active));
          marks.filter((item) => getDepartment(item).code === active).raise();
          if (!national) renderDepartmentSnapshotLabels(svg, features, records, active, styleFor, formatValue);
        }

        bindVizTooltip(marks, {
          label: (item) => {
            const { place, details } = describe(getDepartment(item));
            return `${place} · ${details}`;
          },
          show: (position, item, element) => {
            if (element) d3.select(element).raise();
            if (describeAnalytical) {
              showAnalyticalTooltip(position, describeAnalytical(getDepartment(item), snapshot));
            } else {
              const { place, details } = describe(getDepartment(item));
              showTooltip(position, place, details, true);
            }
          },
          hide: () => {
            marks.filter((item) => getDepartment(item).code === active).raise();
            if (describeAnalytical) hideAnalyticalTooltip();
            else hideTooltip();
          },
          arrowNavigation: true,
          activate: (item) => {
            const { code, hasHistory } = getDepartment(item);
            if (!hasHistory || active === code) return;
            active = code;
            updateSelection();
            onSelect(code);
          },
        });
        updateSelection();
        renderDepartmentSnapshotLegend(legend, snapshot, formatLegendValue);
        return { selected: active, highest, hasValues: values.length > 0 };
      }
