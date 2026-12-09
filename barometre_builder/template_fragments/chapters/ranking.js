      const sectorRankingViews = new WeakMap();

      function rankingText(node, value) {
        const text = value == null ? "" : String(value);
        if (node.textContent !== text) node.textContent = text;
      }

      function renderSectorRanking(config) {
        const container = document.getElementById(config.containerId);
        if (!container) return;
        if (!config.rows.length) {
          container.replaceChildren(textElement("div", config.emptyMessage, "delai-empty-table"));
          sectorRankingViews.delete(container);
          return;
        }

        const showRank = config.showRank !== false;
        const interactive = Boolean(config.onSelect);
        const polarity = config.polarity || "standard";
        let view = sectorRankingViews.get(container);
        if (!view || view.showRank !== showRank || view.interactive !== interactive || view.list.parentNode !== container) {
          const list = document.createElement("ul");
          view = { list, showRank, interactive, rows: new Map(), config };
          sectorRankingViews.set(container, view);
          container.replaceChildren(list);
        }
        view.config = config;
        view.list.className = `chrono-ranking-list${showRank ? "" : " is-no-rank"}${config.tableClass ? ` ${config.tableClass}` : ""}`;

        const currentKeys = new Set();
        config.rows.forEach((sector, index) => {
          const key = sector.key;
          currentKeys.add(key);
          let entry = view.rows.get(key);
          if (!entry) {
            const item = document.createElement("li");
            item.className = "chrono-ranking-item";
            const btn = document.createElement(interactive ? "button" : "div");
            btn.className = `chrono-ranking-btn${interactive ? "" : " is-static"}`;
            if (interactive) {
              btn.type = "button";
              btn.addEventListener("click", () => view.config.onSelect(key));
            }
            const rank = textElement("span", "", "chrono-rank-num");
            const main = textElement("span", "", "chrono-rank-main");
            const labelLine = textElement("span", "", "chrono-rank-line");
            const codeBadge = textElement("span", "", "chrono-rank-code");
            const nameText = textElement("span", "", "chrono-rank-name");
            labelLine.append(codeBadge, nameText);
            const subText = textElement("span", "", "chrono-rank-sub");
            subText.hidden = true;
            main.append(labelLine, subText);

            const figures = textElement("span", "", "chrono-rank-figures");
            const value = textElement("span", "", "chrono-rank-val");
            const change = textElement("span", "", "chrono-rank-yoy");
            figures.append(value, change);

            if (showRank) btn.append(rank);
            btn.append(main, figures);
            item.append(btn);

            item.addEventListener("pointerenter", () => view.config.onHover?.(entry.sector));
            item.addEventListener("pointerleave", () => view.config.onHover?.(null));

            entry = { item, btn, rank, codeBadge, nameText, subText, value, change, sector };
            view.rows.set(key, entry);
          }
          entry.sector = sector;
          const { item, btn, rank, codeBadge, nameText, subText, value, change } = entry;
          const isSelected = config.selectedKey != null && key === config.selectedKey;
          btn.classList.toggle("is-active", isSelected);
          rankingText(rank, index + 1);

          const fullLabel = config.formatLabel ? config.formatLabel(sector) : employmentSectorDisplayLabel(sector);
          const split = chronoSplitSectorLabel(fullLabel);
          codeBadge.hidden = !split.code;
          rankingText(codeBadge, split.code);
          rankingText(nameText, split.name || fullLabel);
          const sub = config.subLabel ? config.subLabel(sector) : "";
          subText.hidden = !sub;
          rankingText(subText, sub);

          if (interactive) {
            btn.title = isSelected && config.toggleDefaultHint
              ? "Cliquer à nouveau pour revenir à l’ensemble des secteurs"
              : (sector.label || fullLabel);
            btn.setAttribute("aria-label", config.selectionLabel ? config.selectionLabel(sector) : `Afficher le secteur ${sector.label || fullLabel}`);
            if (config.selectedKey != null) btn.setAttribute("aria-pressed", String(isSelected));
            else btn.removeAttribute("aria-pressed");
          } else if (isSelected) {
            btn.setAttribute("aria-current", "true");
          } else {
            btn.removeAttribute("aria-current");
          }

          rankingText(value, config.formatValue(sector.value));
          if (config.formatSecondary) {
            change.className = "chrono-rank-yoy trend-flat";
            change.dataset.tone = "neutral";
            rankingText(change, config.formatSecondary(sector));
          } else {
            const tone = chronoTone(sector.yoy, polarity);
            change.className = `chrono-rank-yoy ${sector.yoy > 0 ? "trend-up" : sector.yoy < 0 ? "trend-down" : "trend-flat"}`;
            change.dataset.tone = tone;
            rankingText(change, (config.formatChange || employmentSignedPercent)(sector.yoy));
          }
          if (view.list.children[index] !== item) view.list.insertBefore(item, view.list.children[index] || null);
        });
        view.rows.forEach((entry, key) => {
          if (currentKeys.has(key)) return;
          entry.item.remove();
          view.rows.delete(key);
        });
      }
