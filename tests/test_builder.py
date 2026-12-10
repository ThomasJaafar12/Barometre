from __future__ import annotations

import tempfile
from pathlib import Path
import unittest
from unittest import mock

from barometre_builder import geometry, modules, utils
from barometre_builder.config import (
    EXPERIENCE_REGION_CODES,
    PAYROLL_WINDOW_MONTHS,
    RAR_WINDOW_MONTHS,
    SECTOR_DISPLAY_START_DATE,
)
from barometre_builder.page import build_payloads, render_html
from barometre_builder.topics import TOPICS, project_details_payloads
from barometre_builder.utils import gzip_base64_json, load_csv


class CsvLoadingTests(unittest.TestCase):
    def test_headers_are_normalized_once_and_values_are_cleaned(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.csv"
            path.write_text(
                "\ufeff Code ; Label ;Optional\n 11 ; Île-de-France ;\n24; Centre ; value ; ignored\n",
                encoding="utf-8",
            )

            rows = load_csv(path)

        self.assertEqual(
            rows,
            [
                {"Code": "11", "Label": "Île-de-France", "Optional": ""},
                {"Code": "24", "Label": "Centre", "Optional": "value"},
            ],
        )


class DepartmentHistoryTests(unittest.TestCase):
    def test_compact_series_keeps_missing_quarters_and_published_totals(self) -> None:
        rows = [
            {"date": "2025-12-31", "department": "1", "sector": "Services", "count": "13", "payroll": "9"},
            {"date": "2025-09-30", "department": "01", "sector": "Services", "count": "", "payroll": ""},
            {"date": "2025-06-30", "department": "01", "sector": "Services", "count": "10", "payroll": "8,5"},
            {"date": "2025-09-30", "department": "01", "sector": "_calage_", "count": "0", "payroll": "10"},
        ]
        history = modules.build_department_history(
            rows,
            date_column="date",
            department_column="department",
            sector_column="sector",
            sector_ids={"Services": "services"},
            aggregate_key="population-entiere",
            metric_columns={"count": "count", "payroll": "payroll"},
        )

        self.assertEqual(history, {
            "dates": ["2025-06-30", "2025-09-30", "2025-12-31"],
            "departments": {
                "01": {
                    "population-entiere": {"count": [10, -10, 13], "payroll": [[8.5], [10], -1]},
                    "services": {"count": [10, None, 3], "payroll": [[8.5], None, [9]]},
                },
            },
        })


class VideoManifestTests(unittest.TestCase):
    def test_optimized_territories_take_precedence_and_other_media_fall_back(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            media = root / "Assets/Mp4"
            files = (
                "placeholder.mp4", "ile-de-france.mp4", "regions/placeholder.mp4",
                "clips_regions_revision/region_bretagne.mp4", "clips_regions_revision/france_entiere.mp4",
                "clips_regions_revision/anciennes_poitou_charentes.mp4", "clips_regions_revision/SOURCES_ET_LICENCES.md",
                "regions/region_bretagne.mp4", "regions/region_bretagne.webp", "regions/bretagne.mp4",
                "regions/france_entiere.mp4",
                "regions/anciennes_alsace.optimization.mp4",
            )
            for file in files:
                path = media / file
                path.parent.mkdir(parents=True, exist_ok=True)
                path.touch()
            (media / "clips_regions_revision/SOURCES_ET_LICENCES.md").write_text(
                "### region_bretagne.mp4\n- Légende : Ploumanac’h (22)\n"
                "### region_ile_de_france.mp4\n- Légende : Tour Eiffel · Paris (75)\n",
                encoding="utf-8",
            )
            regions = {"11": {"slug": "ile-de-france"}, "53": {"slug": "bretagne"}, "06": {"slug": "mayotte"}}
            with mock.patch.object(modules, "MP4_DIR", media), mock.patch.object(utils, "ROOT", root):
                videos = modules.build_video_manifest(regions)

        self.assertEqual(videos, {
            "placeholder": "Assets/Mp4/regions/france_entiere.mp4",
            "national": "Assets/Mp4/regions/france_entiere.mp4",
            "byRegion": {
                "11": "Assets/Mp4/ile-de-france.mp4",
                "53": "Assets/Mp4/regions/region_bretagne.mp4",
                "06": "Assets/Mp4/regions/france_entiere.mp4",
            },
            "byHistorical": {"poitou-charentes": "Assets/Mp4/clips_regions_revision/anciennes_poitou_charentes.mp4"},
            "posters": {"Assets/Mp4/regions/region_bretagne.mp4": "Assets/Mp4/regions/region_bretagne.webp"},
            "locations": {"Assets/Mp4/regions/region_bretagne.mp4": "Ploumanac’h (22)"},
            "credits": "Assets/Mp4/clips_regions_revision/SOURCES_ET_LICENCES.md",
        })

    def test_legacy_placeholder_serves_as_national_clip_when_needed(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            media = root / "Assets/Mp4"
            media.mkdir(parents=True)
            (media / "placeholder.mp4").touch()
            with mock.patch.object(modules, "MP4_DIR", media), mock.patch.object(utils, "ROOT", root):
                videos = modules.build_video_manifest({"11": {"slug": "ile-de-france"}})

        self.assertEqual(videos["national"], "Assets/Mp4/placeholder.mp4")
        self.assertEqual(videos["placeholder"], videos["national"])
        self.assertEqual(videos["byRegion"]["11"], videos["national"])


class GeographyCacheTests(unittest.TestCase):
    def test_simplification_preserves_polygon_winding(self) -> None:
        # A tiny Morbihan island whose three-point simplification used to reverse
        # from clockwise to counter-clockwise, making D3 render the globe.
        ring = [
            [-2.88802, 47.56318],
            [-2.88641, 47.56413],
            [-2.88586, 47.56530],
            [-2.88403, 47.56508],
            [-2.88638, 47.56335],
            [-2.88802, 47.56318],
        ]

        simplified = geometry.simplify_and_quantize_ring(ring, 0.002, 4)

        self.assertLess(geometry.signed_ring_area(ring), 0)
        self.assertLess(geometry.signed_ring_area(simplified), 0)

    def test_fingerprint_changes_when_a_source_changes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            regions = root / "regions.json"
            departments = root / "departments.json"
            regions.write_text('{"version":1}', encoding="utf-8")
            departments.write_text('{"version":1}', encoding="utf-8")
            with (
                mock.patch.object(geometry, "REGION_GEOJSON_PATH", regions),
                mock.patch.object(geometry, "DEPARTMENT_GEOJSON_CACHE", departments),
            ):
                initial = geometry.geography_fingerprint()
                departments.write_text('{"version":2}', encoding="utf-8")
                changed = geometry.geography_fingerprint()

        self.assertNotEqual(initial, changed)

    def test_cache_round_trip_and_invalid_fingerprint(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            cache_path = Path(directory) / "geographies.json"
            regions = {"type": "FeatureCollection", "features": []}
            departments = {"type": "FeatureCollection", "features": []}
            meta = {"11": {"name": "Île-de-France"}}
            geometry.write_geography_cache(cache_path, "valid", regions, departments, meta)

            cached = geometry.load_geography_cache(cache_path, "valid")
            invalid = geometry.load_geography_cache(cache_path, "stale")
            cache_path.write_text('{"fingerprint":"valid"}', encoding="utf-8")
            incomplete = geometry.load_geography_cache(cache_path, "valid")

        self.assertEqual(cached, (regions, departments, meta))
        self.assertIsNone(invalid)
        self.assertIsNone(incomplete)


class GeneratedPayloadTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.boot, cls.deferred = build_payloads()

    def test_payload_contract(self) -> None:
        self.assertEqual(set(self.deferred["modules"]), {
            "sector", "payroll", "auto", "rar", "delai", "pcol", "dpae", "trar",
            "payrollEarly", "dpaeMonthly", "trar90",
        })
        self.assertEqual(
            [region["code"] for region in self.boot["regions"]],
            EXPERIENCE_REGION_CODES,
        )
        self.assertIn("regions", self.boot["geography"])
        self.assertIn("departments", self.deferred["geography"])

    def test_delai_module_contract(self) -> None:
        delai = self.deferred["modules"]["delai"]
        self.assertIn("sectors", delai)
        self.assertIn("modes", delai)
        self.assertIn("regions", delai)
        self.assertIn("national", delai)
        self.assertEqual(len(delai["modes"]), 3)
        self.assertTrue(len(delai["sectors"]) >= 18)
        self.assertIn("topSectors", delai["national"])


    def test_every_current_region_has_valid_d3_department_rings(self) -> None:
        features_by_region = {code: [] for code in EXPERIENCE_REGION_CODES}
        for feature in self.deferred["geography"]["departments"]["features"]:
            features_by_region[feature["properties"]["region"]].append(feature)

            geometry_type = feature["geometry"]["type"]
            coordinates = feature["geometry"]["coordinates"]
            polygons = coordinates if geometry_type == "MultiPolygon" else [coordinates]
            for polygon in polygons:
                for ring_index, ring in enumerate(polygon):
                    self.assertEqual(ring[0], ring[-1])
                    self.assertGreaterEqual(len(set(map(tuple, ring[:-1]))), 3)
                    area = geometry.signed_ring_area(ring)
                    if ring_index == 0:
                        self.assertLess(area, 0, feature["properties"])
                    else:
                        self.assertGreater(area, 0, feature["properties"])

        for region_code, features in features_by_region.items():
            self.assertTrue(features, f"No department geometry for current region {region_code}")

    def test_histories_match_the_rendered_windows(self) -> None:
        sector = self.deferred["modules"]["sector"]["regional"]
        scopes = [sector["national"], *sector["regions"].values()]
        for scope in scopes:
            for series in scope["series"].values():
                self.assertTrue(
                    all(point["date"] >= SECTOR_DISPLAY_START_DATE for point in series["points"])
                )

        payroll = self.deferred["modules"]["payroll"]
        for scope in [payroll["national"], *payroll["regions"].values()]:
            self.assertLessEqual(len(scope["points"]), PAYROLL_WINDOW_MONTHS)

        rar = self.deferred["modules"]["rar"]
        for scope in rar["regions"].values():
            self.assertLessEqual(len(scope["points"]), RAR_WINDOW_MONTHS)

    def test_auto_sector_selector_has_an_aggregate_and_no_technical_option(self) -> None:
        auto = self.deferred["modules"]["auto"]
        sector_labels = [sector["label"] for sector in auto["sectors"]]

        self.assertEqual(auto["defaultSector"], "population-entiere")
        self.assertEqual(auto["sectors"][0], {"key": "population-entiere", "label": "Population entière"})
        self.assertNotIn("_calage_", sector_labels)
        self.assertEqual(len(auto["sectors"]), 37)

        aggregate_total = sum(
            department["values"]["population-entiere"]["economically_active"]
            for department in auto["departments"]
        )
        self.assertEqual(aggregate_total, self.boot["nationalHero"]["auto"]["value"])

    def test_generated_html_is_complete_and_within_budget(self) -> None:
        html = render_html(self.boot, self.deferred)
        for placeholder in (
            "__BOOT_JSON__",
            "__DEFERRED_B64__",
            "__LOGO_PATH__",
            "__CHAPTER_SECTIONS_HTML__",
            "__CHAPTER_RENDER_FUNCTION__",
            "__CHAPTER_MODULES_SCRIPT__",
        ):
            self.assertNotIn(placeholder, html)
        self.assertLessEqual(len(html.encode("utf-8")), 4_000_000)
        for topic in TOPICS:
            with self.subTest(topic=topic):
                _, published = project_details_payloads(self.boot, self.deferred, topic=topic)
                self.assertLessEqual(len(gzip_base64_json(published)), 3_000_000)

    def test_employment_charts_follow_the_video_without_a_chapter_header(self) -> None:
        html = render_html(self.boot, self.deferred)

        self.assertEqual(html.count('<header class="topic-header"'), 1)
        self.assertLess(html.index('<header class="topic-header"'), html.index('id="stageVideo"'))
        self.assertLess(html.index('id="stageVideo"'), html.index('id="employmentEffectifsChartSvg"'))
        self.assertNotIn("section-head", html)
        self.assertNotIn("hydrateChapterSections", html)

    def test_topic_header_renders_variant_4_dock_and_uncropped_geo_value(self) -> None:
        html = render_html(self.boot, self.deferred)

        self.assertIn('<div class="topic-header-dock" role="group" aria-label="Navigation et périmètre">', html)
        self.assertIn('class="topic-header-dock-link" href="index.html"', html)
        self.assertIn('<a data-report-link class="topic-header-dock-link', html)
        self.assertIn('href="barometre_rapport.html"', html)
        self.assertIn("Générer un PDF", html)
        self.assertIn('<footer class="detail-bref-footer">', html)
        self.assertIn('<nav class="bref-topic-nav" aria-label="Rubriques">', html)
        self.assertIn("Voir en bref", html)
        self.assertIn("line-height: 1.35;", html)

    def test_independent_workers_map_is_last_in_employment_chapter(self) -> None:
        html = render_html(self.boot, self.deferred)

        employment_map = html.index("Carte départementale des effectifs privés et de la masse salariale")
        independent_map = html.index("Carte départementale des travailleurs indépendants")
        employment_section_end = html.index("</section>", independent_map)

        self.assertGreater(independent_map, employment_map)
        self.assertLess(independent_map, employment_section_end)
        self.assertNotIn('id="module-auto"', html)
        self.assertNotIn('key: "auto", id: "module-auto"', html)

    def test_employment_combo_charts_use_flat_bars_without_curve_glow(self) -> None:
        html = render_html(self.boot, self.deferred)

        self.assertIn('"employment-chart-positive":"#0EA5A8"', html)
        self.assertIn('"employment-chart-negative":"#E11D48"', html)
        self.assertIn('background: var(--employment-chart-positive, #0EA5A8);', html)
        self.assertIn('background: var(--employment-chart-negative, #E11D48);', html)
        self.assertIn('const chartPositive = paletteToken("employment-chart-positive", "#0EA5A8");', html)
        self.assertIn('const chartNegative = paletteToken("employment-chart-negative", "#E11D48");', html)
        self.assertIn('? chartPositive : chartNegative);', html)
        self.assertIn(
            ".employment-swatch {\n"
            "      display: inline-block;\n"
            "      width: 16px;\n"
            "      height: 16px;\n"
            "      border-radius: 0;",
            html,
        )
        self.assertNotIn("employment-chart-positive-a", html)
        self.assertNotIn("employment-chart-positive-b", html)
        self.assertNotIn("employment-chart-negative-a", html)
        self.assertNotIn("employment-chart-negative-b", html)
        self.assertNotIn("line-glow", html)
        self.assertNotIn('.attr("stroke-width", 10)', html)
        self.assertNotIn('.attr("rx", 6)', html)

    def test_employment_level_axes_keep_enough_decimal_precision(self) -> None:
        html = render_html(self.boot, self.deferred)

        self.assertIn("const axisDecimals = isHeadcount ? 2 : 1;", html)
        self.assertIn("minimumFractionDigits: digits,", html)
        self.assertIn("maximumFractionDigits: digits,", html)


if __name__ == "__main__":
    unittest.main()
