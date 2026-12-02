import json
import tempfile
import unittest
from pathlib import Path

import pandas as pd

from scripts.build_dashboard_data import build_month_on_month_report


class BuildMonthOnMonthCampaignLinksTests(unittest.TestCase):
    def test_campaign_links_prefer_ids_and_fall_back_to_exact_names(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            directory = Path(temporary_directory)
            links_path = directory / "Campaign_Links.xlsx"
            workbook_path = directory / "Merged_PK_SP_SB.xlsx"
            output_path = directory / "month-on-month.json"

            pd.DataFrame(
                [
                    {
                        "Campaign_id": 101,
                        "Campaign_name": "Linked campaign",
                        "Ad Type": "PLA",
                        "Edit URL": "https://brands.zepto.co.in/ads/campaign-management/edit/101",
                    },
                    {
                        "Campaign_id": 202,
                        "Campaign_name": "Fallback campaign",
                        "Ad Type": "PLA",
                        "Edit URL": "https://brands.zepto.co.in/ads/campaign-management/edit/202",
                    },
                ],
            ).to_excel(links_path, sheet_name="Campaign Links", index=False)
            pd.DataFrame(
                [
                    {
                        "Month": "January 2026",
                        "Start Date": "2026-01-01",
                        "End Date": "2026-01-31",
                        "BrandName": "Engage",
                        "Category": "Personal Care",
                        "City": "Mumbai",
                        "BCG": "Core",
                        "Campaign": "Renamed campaign",
                        "Campaign_id": 101,
                        "Atc": 1,
                        "Impressions": 10,
                        "Clicks": 2,
                        "Orders": 1,
                        "Revenue": 20,
                        "Spend": 5,
                        "Same_skus": 1,
                        "Other_skus": 0,
                    },
                    {
                        "Month": "January 2026",
                        "Start Date": "2026-01-01",
                        "End Date": "2026-01-31",
                        "BrandName": "Engage",
                        "Category": "Personal Care",
                        "City": "Mumbai",
                        "BCG": "Core",
                        "Campaign": "Fallback campaign",
                        "Campaign_id": None,
                        "Atc": 1,
                        "Impressions": 10,
                        "Clicks": 2,
                        "Orders": 1,
                        "Revenue": 20,
                        "Spend": 5,
                        "Same_skus": 1,
                        "Other_skus": 0,
                    },
                    {
                        "Month": "January 2026",
                        "Start Date": "2026-01-01",
                        "End Date": "2026-01-31",
                        "BrandName": "Engage",
                        "Category": "Personal Care",
                        "City": "Mumbai",
                        "BCG": "Core",
                        "Campaign": "Linked campaign",
                        "Campaign_id": 999,
                        "Atc": 1,
                        "Impressions": 10,
                        "Clicks": 2,
                        "Orders": 1,
                        "Revenue": 20,
                        "Spend": 5,
                        "Same_skus": 1,
                        "Other_skus": 0,
                    },
                ],
            ).to_excel(workbook_path, sheet_name="Dump SP Campaign", index=False)

            build_month_on_month_report(workbook_path, output_path, links_path)
            rows = json.loads(output_path.read_text(encoding="utf-8"))

        links_by_name = {row["campaignName"]: row["campaignUrl"] for row in rows}
        self.assertEqual(
            links_by_name["Renamed campaign"],
            "https://brands.zepto.co.in/ads/campaign-management/edit/101",
        )
        self.assertEqual(
            links_by_name["Fallback campaign"],
            "https://brands.zepto.co.in/ads/campaign-management/edit/202",
        )
        self.assertEqual(links_by_name["Linked campaign"], "")


if __name__ == "__main__":
    unittest.main()
