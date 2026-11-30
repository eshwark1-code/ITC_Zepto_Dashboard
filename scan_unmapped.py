"""Find campaign rows with Unmapped lookup dimensions in the merged report."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd


WORKBOOK = Path(__file__).with_name("Merged_PLA_PCA_SD.xlsx")
LOOKUP_FILE = Path(__file__).with_name("LookUp_ITC_Zepto.xlsx")
SHEETS = {"Dump PLA": "PLA", "Dump PCA": "PCA", "Dump SD": "SD"}
DIMENSIONS = ("Category", "City", "BCG", "BrandName")


def scan_unmapped() -> list[dict[str, object]]:
    grouped: dict[str, dict[str, object]] = {}
    for sheet, ad_type in SHEETS.items():
        frame = pd.read_excel(WORKBOOK, sheet_name=sheet)
        for _, row in frame.iterrows():
            # Some merged sheets contain both columns.  In those sheets the
            # canonical CampaignName column can be blank while Campaign_name
            # still contains the actual campaign, so choose the first
            # non-empty value row by row rather than preferring one column.
            campaign = next(
                (
                    value
                    for value in (
                        row.get("CampaignName", ""),
                        row.get("Campaign_name", ""),
                    )
                    if str(value).strip() and str(value).strip().casefold() not in {"nan", "none"}
                ),
                "",
            )
            campaign = str(campaign).strip()
            if not campaign or campaign.casefold() == "nan":
                continue
            missing = [
                column for column in DIMENSIONS
                if column in frame.columns and str(row.get(column, "")).strip().casefold() in {"", "nan", "unmapped"}
            ]
            if not missing:
                continue
            item = grouped.setdefault(campaign.casefold(), {
                "campaign": campaign,
                "brand": str(row.get("BrandName", "")).strip(),
                "adTypes": set(),
                "unmappedFields": set(),
            })
            item["adTypes"].add(ad_type)
            item["unmappedFields"].update(missing)

    results = []
    for item in grouped.values():
        results.append({
            "campaign": item["campaign"],
            "brand": item["brand"],
            "adTypes": sorted(item["adTypes"]),
            "unmappedFields": sorted(item["unmappedFields"]),
        })
    return sorted(results, key=lambda item: str(item["campaign"]).casefold())


def lookup_options() -> dict[str, list[str]]:
    frame = pd.read_excel(LOOKUP_FILE)
    columns = {
        "category": "Category",
        "city": "City",
        "bcg": "BCG",
        "matchType": "Match Type",
        "pca": "PCA",
    }
    options: dict[str, list[str]] = {}
    for key, column in columns.items():
        if column not in frame.columns:
            options[key] = []
            continue
        values = frame[column].fillna("").astype(str).str.strip()
        options[key] = sorted({value for value in values if value and value.casefold() != "nan"}, key=str.casefold)
    return options


if __name__ == "__main__":
    print(json.dumps({"unmapped": scan_unmapped(), "options": lookup_options()}, ensure_ascii=False), flush=True)
