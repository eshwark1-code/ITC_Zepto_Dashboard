"""Add or update one campaign mapping in the shared lookup workbook."""

from __future__ import annotations

import argparse
import os
from pathlib import Path

import pandas as pd


LOOKUP_FILE = Path(__file__).with_name("LookUp_ITC_Zepto.xlsx")
REQUIRED_COLUMNS = ["Campaign", "Category", "City", "BCG", "Match Type", "PCA"]


def _text(value: str) -> str:
    return " ".join(value.strip().split())


def update_lookup(campaign: str, category: str, city: str, bcg: str, match_type: str, pca: str) -> str:
    values = {
        "Campaign": _text(campaign),
        "Category": _text(category),
        "City": _text(city),
        "BCG": _text(bcg),
        "Match Type": _text(match_type),
        "PCA": _text(pca),
    }
    if not values["Campaign"]:
        raise ValueError("Campaign is required.")
    if not LOOKUP_FILE.is_file():
        raise FileNotFoundError(f"Lookup workbook not found: {LOOKUP_FILE}")

    frame = pd.read_excel(LOOKUP_FILE)
    for column in REQUIRED_COLUMNS:
        if column not in frame.columns:
            frame[column] = ""

    key = frame["Campaign"].fillna("").astype(str).map(lambda value: _text(value).casefold())
    match = key.eq(values["Campaign"].casefold())
    if match.any():
        frame.loc[match, REQUIRED_COLUMNS] = [values[column] for column in REQUIRED_COLUMNS]
        message = "Updated the existing campaign lookup."
    else:
        frame = pd.concat([frame, pd.DataFrame([values])], ignore_index=True)
        message = "Added the campaign to the lookup."

    frame = frame[REQUIRED_COLUMNS + [column for column in frame.columns if column not in REQUIRED_COLUMNS]]
    temporary = LOOKUP_FILE.with_name(f"{LOOKUP_FILE.stem}.{os.getpid()}.tmp.xlsx")
    try:
        frame.to_excel(temporary, index=False)
        os.replace(temporary, LOOKUP_FILE)
    finally:
        if temporary.exists():
            temporary.unlink()
    return message


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--campaign", required=True)
    parser.add_argument("--category", default="")
    parser.add_argument("--city", default="")
    parser.add_argument("--bcg", default="")
    parser.add_argument("--match-type", default="Exact")
    parser.add_argument("--pca", default="")
    args = parser.parse_args()
    print(update_lookup(args.campaign, args.category, args.city, args.bcg, args.match_type, args.pca), flush=True)


if __name__ == "__main__":
    main()
