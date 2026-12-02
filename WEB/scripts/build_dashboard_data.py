import argparse
import hashlib
import json
from pathlib import Path
from typing import Any

import pandas as pd


AD_TYPES = {
    "Dump PLA": "PLA",
    "Dump PCA": "PCA",
    "Dump SD": "SD",
}
MOM_LINK_AD_TYPES = {"SP": "PLA", "SB": "PCA", "SD": "SD"}
DIMENSIONS = ["brand", "adType", "date", "category", "city", "bcg"]
SOURCE_METRICS = {
    "Spend": "spend",
    "Revenue": "revenue",
    "Orders": "orders",
    "Same_skus": "sameSkuOrders",
    "Other_skus": "otherSkuOrders",
    "Clicks": "clicks",
    "Impressions": "impressions",
}


def normalize_dimension(values: pd.Series) -> pd.Series:
    normalized = values.fillna("Unmapped").astype(str).str.strip()
    return normalized.mask(
        normalized.eq("") | normalized.str.casefold().eq("unmapped"),
        "Unmapped",
    )


def default_workbook_path(project_root: Path) -> Path:
    return project_root.parent / "ITC_Zepto_test_1" / "Z_Test_3" / "Merged_PLA_PCA_SD.xlsx"


def default_sd_workbook_path(project_root: Path) -> Path:
    return project_root.parent / "ITC_Zepto_test_1" / "Merged_PLA_PCA_SD.xlsx"


def default_keyword_product_workbook_path(project_root: Path) -> Path:
    return project_root.parent / "ITC_Zepto_test_1" / "Z_Test_3" / "Merged_PK_SP_SB.xlsx"


def default_month_on_month_workbook_path(project_root: Path) -> Path:
    return project_root.parent / "ITC_Zepto_test_1" / "Z_Test_3" / "MOM" / "Merged_PK_SP_SB.xlsx"


def default_campaign_links_path(project_root: Path) -> Path:
    return project_root.parent / "ITC_Zepto_test_1" / "Z_Test_3" / "Campaign_Links.xlsx"


def normalize_campaign_id(value: Any) -> str:
    if pd.isna(value):
        return ""
    campaign_id = str(value).strip()
    if campaign_id.casefold() in {"", "nan", "<na>"}:
        return ""
    if campaign_id.endswith(".0") and campaign_id[:-2].isdigit():
        return campaign_id[:-2]
    return campaign_id


def load_campaign_links(
    path: Path,
) -> tuple[dict[tuple[str, str], str], dict[tuple[str, str], str]]:
    """Load campaign edit URLs keyed by campaign name and campaign ID."""
    if not path.is_file():
        return {}, {}

    links = pd.read_excel(path, sheet_name="Campaign Links")
    required = {"Campaign_name", "Ad Type", "Edit URL"}
    if not required.issubset(links.columns):
        missing = ", ".join(sorted(required - set(links.columns)))
        raise ValueError(f"Campaign links workbook is missing: {missing}")

    name_lookup: dict[tuple[str, str], str] = {}
    id_lookup: dict[tuple[str, str], str] = {}
    for _, row in links.iterrows():
        campaign_name = "" if pd.isna(row["Campaign_name"]) else str(row["Campaign_name"]).strip()
        ad_type = str(row["Ad Type"]).strip().upper()
        edit_url = "" if pd.isna(row["Edit URL"]) else str(row["Edit URL"]).strip()
        campaign_id = normalize_campaign_id(row.get("Campaign_id", ""))
        if ad_type and edit_url and edit_url.casefold() != "nan":
            if campaign_name:
                name_lookup.setdefault((campaign_name.casefold(), ad_type), edit_url)
            if campaign_id:
                id_lookup.setdefault((campaign_id, ad_type), edit_url)
    return name_lookup, id_lookup


def resolve_campaign_url(
    campaign_name: str,
    campaign_id: Any,
    ad_type: str,
    name_lookup: dict[tuple[str, str], str],
    id_lookup: dict[tuple[str, str], str],
) -> str:
    normalized_id = normalize_campaign_id(campaign_id)
    normalized_ad_type = ad_type.strip().upper()
    if normalized_id:
        return id_lookup.get((normalized_id, normalized_ad_type), "")
    return name_lookup.get((campaign_name.strip().casefold(), normalized_ad_type), "")


def build_dashboard_data(
    workbook: Path,
    metrics_output: Path,
    campaigns_output: Path,
    sd_workbook: Path | None = None,
    campaign_links: Path | None = None,
) -> tuple[int, int]:
    frames: list[pd.DataFrame] = []
    campaign_link_by_name, campaign_link_by_id = (
        load_campaign_links(campaign_links) if campaign_links else ({}, {})
    )
    for sheet_name, ad_type in AD_TYPES.items():
        # Use the shared Scrum merge for SD; its MTY totals match the supplied reference.
        source_workbook = sd_workbook if sheet_name == "Dump SD" and sd_workbook else workbook
        frame = pd.read_excel(source_workbook, sheet_name=sheet_name)
        campaign_ids = (
            frame["Campaign_id"].map(normalize_campaign_id)
            if "Campaign_id" in frame.columns else pd.Series("", index=frame.index)
        )
        name = frame["CampaignName"].fillna("").astype(str).str.strip()
        if "Campaign_name" in frame.columns:
            alternate_name = frame["Campaign_name"].fillna("").astype(str).str.strip()
            name = name.mask(name.eq(""), alternate_name)

        frame = pd.DataFrame({
            "brand": normalize_dimension(frame["BrandName"]),
            "adType": ad_type,
            "date": pd.to_datetime(frame["Date"], errors="coerce").dt.strftime("%Y-%m-%d"),
            "campaignName": name.mask(name.eq(""), "Unnamed campaign"),
            "category": normalize_dimension(frame["Category"]),
            "city": normalize_dimension(frame["City"]),
            "bcg": normalize_dimension(frame["BCG"]),
            "dailyBudget": pd.to_numeric(frame["Daily_budget"], errors="coerce").fillna(0),
            **{
                target_column: pd.to_numeric(frame[source_column], errors="coerce").fillna(0)
                for source_column, target_column in SOURCE_METRICS.items()
            },
        })
        frame["campaignUrl"] = [
            resolve_campaign_url(campaign_name, campaign_id, ad_type, campaign_link_by_name, campaign_link_by_id)
            for campaign_name, campaign_id in zip(frame["campaignName"], campaign_ids)
        ]
        if frame["date"].isna().any():
            raise ValueError(f"{sheet_name} contains rows with invalid dates")
        frames.append(frame)

    source_rows = pd.concat(frames, ignore_index=True)
    campaign_groups = ["date", "adType", "campaignName", "brand", "category", "city", "bcg"]
    raw = source_rows.groupby(campaign_groups, sort=True, dropna=False).agg(
        campaigns=("spend", "size"),
        dailyBudget=("dailyBudget", "max"),
        campaignUrl=("campaignUrl", "first"),
        **{column: (column, "sum") for column in SOURCE_METRICS.values()},
    ).reset_index()

    metric_rows = source_rows.groupby(DIMENSIONS, sort=True, dropna=False).agg(
        campaigns=("spend", "size"),
        **{column: (column, "sum") for column in SOURCE_METRICS.values()},
    ).reset_index()

    raw_records: list[dict[str, Any]] = []
    for row in raw.to_dict(orient="records"):
        identity = [row[column] for column in campaign_groups]
        row["id"] = hashlib.sha256(
            json.dumps(identity, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
        raw_records.append(row)

    metrics_output.parent.mkdir(parents=True, exist_ok=True)
    campaigns_output.parent.mkdir(parents=True, exist_ok=True)
    metrics_output.write_text(
        json.dumps(metric_rows.to_dict(orient="records"), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    campaigns_output.write_text(
        json.dumps(raw_records, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return len(metric_rows), len(raw_records)


def build_keyword_product_report(workbook: Path, output_directory: Path) -> tuple[int, int]:
    """Build compact product and keyword report rows for the React dashboard."""
    common = {
        "date": lambda frame: pd.to_datetime(frame["Date"], errors="coerce").dt.strftime("%Y-%m-%d"),
        "brandName": lambda frame: normalize_dimension(frame["BrandName"]),
        "category": lambda frame: normalize_dimension(frame["Category"]),
        "city": lambda frame: normalize_dimension(frame["City"]),
        "bcg": lambda frame: normalize_dimension(frame["BCG"]),
        "atc": lambda frame: pd.to_numeric(frame["Atc"], errors="coerce").fillna(0),
        "impressions": lambda frame: pd.to_numeric(frame["Impressions"], errors="coerce").fillna(0),
        "clicks": lambda frame: pd.to_numeric(frame["Clicks"], errors="coerce").fillna(0),
        "orders": lambda frame: pd.to_numeric(frame["Orders"], errors="coerce").fillna(0),
        "revenue": lambda frame: pd.to_numeric(frame["Revenue"], errors="coerce").fillna(0),
        "spend": lambda frame: pd.to_numeric(frame["Spend"], errors="coerce").fillna(0),
        "sameSkuOrders": lambda frame: pd.to_numeric(frame["Same_skus"], errors="coerce").fillna(0),
        "otherSkuOrders": lambda frame: pd.to_numeric(frame["Other_skus"], errors="coerce").fillna(0),
    }

    def build(sheet_names: list[tuple[str, str]], entity_columns: list[str], output_name: str) -> int:
        prepared_frames = []
        source_entity_columns = {
            "productId": "ProductID",
            "productName": "ProductName",
            "keywordName": "KeywordName",
            "keywordMatchType": "KeywordMatchType",
            "campaignName": "Campaign_name",
        }
        for sheet_name, ad_type in sheet_names:
            frame = pd.read_excel(workbook, sheet_name=sheet_name)
            prepared = pd.DataFrame({column: builder(frame) for column, builder in common.items()})
            prepared["adType"] = ad_type
            for column in entity_columns:
                source_column = source_entity_columns[column]
                if column == "campaignName":
                    source_column = next(
                        (candidate for candidate in ("Campaign_name", "CampaignName", "Campaign name", "Campaign") if candidate in frame.columns),
                        "",
                    )
                    if not source_column:
                        raise ValueError(f"{sheet_name} is missing a campaign name column.")
                prepared[column] = frame[source_column].fillna("Unmapped").astype(str).str.strip().replace("", "Unmapped")
            prepared["campaigns"] = frame["Campaign_id"].astype(str)
            prepared_frames.append(prepared)
        prepared = pd.concat(prepared_frames, ignore_index=True)
        group_columns = ["date", "adType", "brandName", "category", "city", "bcg", *entity_columns]
        grouped = prepared.groupby(group_columns, dropna=False, sort=True).agg(
            campaigns=("campaigns", "nunique"),
            atc=("atc", "sum"),
            impressions=("impressions", "sum"),
            clicks=("clicks", "sum"),
            orders=("orders", "sum"),
            revenue=("revenue", "sum"),
            spend=("spend", "sum"),
            sameSkuOrders=("sameSkuOrders", "sum"),
            otherSkuOrders=("otherSkuOrders", "sum"),
        ).reset_index()
        output_directory.mkdir(parents=True, exist_ok=True)
        output = output_directory / output_name
        output.write_text(grouped.to_json(orient="records", force_ascii=False) + "\n", encoding="utf-8")
        index_output = output_directory / output_name.replace(".json", "-index.json")
        date_counts = grouped.groupby("date", dropna=False).size().to_dict()
        index_output.write_text(json.dumps({"dates": date_counts}, ensure_ascii=False) + "\n", encoding="utf-8")
        return len(grouped)

    product_count = build(
        [("Dump SP Product", "PLA"), ("Dump SB Product", "PCA")],
        ["productId", "productName"],
        "product-report.json",
    )
    keyword_count = build(
        [("Dump SP Keyword", "PLA"), ("Dump SB Keyword", "PCA")],
        ["keywordName", "keywordMatchType", "campaignName"],
        "keyword-report.json",
    )
    return product_count, keyword_count


def build_month_on_month_report(
    workbook: Path,
    output: Path,
    campaign_links: Path | None = None,
) -> int:
    """Build the monthly product, keyword, and campaign rows from the MOM workbook."""
    campaign_link_by_name, campaign_link_by_id = (
        load_campaign_links(campaign_links) if campaign_links else ({}, {})
    )
    sheet_specs = (
        ("Dump SP Product", "SP", "Product", "ProductName"),
        ("Dump SB Product", "SB", "Product", "ProductName"),
        ("Dump SP Keyword", "SP", "Keyword", "KeywordName"),
        ("Dump SB Keyword", "SB", "Keyword", "KeywordName"),
        ("Dump SP Campaign", "SP", "Campaign", None),
        ("Dump SB Campaign", "SB", "Campaign", None),
        ("Dump SD Campaign", "SD", "Campaign", None),
    )
    numeric_columns = {
        "atc": "Atc",
        "impressions": "Impressions",
        "clicks": "Clicks",
        "orders": "Orders",
        "revenue": "Revenue",
        "spend": "Spend",
        "sameSkuOrders": "Same_skus",
        "otherSkuOrders": "Other_skus",
        "dailyBudget": "Daily_budget",
    }
    with pd.ExcelFile(workbook) as excel_file:
        available_sheets = set(excel_file.sheet_names)
    rows = []
    for sheet_name, ad_type, report_type, entity_column in sheet_specs:
        if sheet_name not in available_sheets:
            continue
        frame = pd.read_excel(workbook, sheet_name=sheet_name)
        campaign_column = next(
            (column for column in ("Campaign_name", "CampaignName", "Campaign name", "Campaign") if column in frame.columns),
            None,
        )
        required = {
            "Month", "Start Date", "End Date", "BrandName", "Category", "City", "BCG",
            "Atc", "Impressions", "Clicks", "Orders", "Revenue", "Spend", "Same_skus", "Other_skus",
        }
        if entity_column:
            required.add(entity_column)
        missing = sorted(required - set(frame.columns))
        if missing:
            raise ValueError(f"{sheet_name} is missing required columns: {', '.join(missing)}")
        if campaign_column is None:
            raise ValueError(f"{sheet_name} is missing a campaign name column.")

        start_dates = pd.to_datetime(frame["Start Date"], errors="coerce")
        end_dates = pd.to_datetime(frame["End Date"], errors="coerce")
        if start_dates.isna().any() or end_dates.isna().any():
            raise ValueError(f"{sheet_name} contains invalid month date ranges.")
        month_labels = frame["Month"].fillna("").astype(str).str.strip()
        month_labels = month_labels.mask(month_labels.eq(""), start_dates.dt.strftime("%B %Y"))
        campaign_names = frame[campaign_column].fillna("").astype(str).str.strip()
        campaign_ids = (
            frame["Campaign_id"].map(normalize_campaign_id)
            if "Campaign_id" in frame.columns else pd.Series("", index=frame.index)
        )
        item_names = campaign_names if entity_column is None else frame[entity_column].fillna("").astype(str).str.strip()
        prepared = pd.DataFrame({
            "month": month_labels,
            "monthKey": start_dates.dt.strftime("%Y-%m"),
            "startDate": start_dates.dt.strftime("%Y-%m-%d"),
            "endDate": end_dates.dt.strftime("%Y-%m-%d"),
            "reportType": report_type,
            "adType": ad_type,
            "brandName": normalize_dimension(frame["BrandName"]),
            "category": normalize_dimension(frame["Category"]),
            "city": normalize_dimension(frame["City"]),
            "bcg": normalize_dimension(frame["BCG"]),
            "itemName": item_names,
            "campaignName": campaign_names,
            "campaignType": frame["CampaignType"].fillna("").astype(str).str.strip()
            if "CampaignType" in frame.columns else "",
            "campaignStatus": frame["Status"].fillna("").astype(str).str.strip()
            if "Status" in frame.columns else "",
            "matchType": frame["KeywordMatchType"].fillna("").astype(str).str.strip()
            if "KeywordMatchType" in frame.columns else "",
            "productId": frame["ProductID"].fillna("").astype(str).str.strip()
            if "ProductID" in frame.columns else "",
            "campaignId": campaign_ids,
            **{
                target: pd.to_numeric(
                    frame[source] if source in frame.columns else pd.Series(0, index=frame.index),
                    errors="coerce",
                ).fillna(0)
                for target, source in numeric_columns.items()
            },
        })
        link_ad_type = MOM_LINK_AD_TYPES[ad_type]
        prepared["campaignUrl"] = [
            resolve_campaign_url(campaign_name, campaign_id, link_ad_type, campaign_link_by_name, campaign_link_by_id)
            for campaign_name, campaign_id in zip(campaign_names, campaign_ids)
        ]
        rows.append(prepared)

    if not rows:
        raise ValueError("The month-on-month workbook has no supported Product, Keyword, or Campaign sheets.")
    combined = pd.concat(rows, ignore_index=True)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(combined.to_json(orient="records", force_ascii=False) + "\n", encoding="utf-8")
    return len(combined)


def main() -> None:
    project_root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description="Build the dashboard metrics and campaign-level data from the merged workbook.")
    parser.add_argument("--workbook", type=Path, default=default_workbook_path(project_root))
    parser.add_argument("--sd-workbook", type=Path, default=default_sd_workbook_path(project_root))
    parser.add_argument("--keyword-product-workbook", type=Path, default=default_keyword_product_workbook_path(project_root))
    parser.add_argument("--month-on-month-workbook", type=Path, default=default_month_on_month_workbook_path(project_root))
    parser.add_argument("--campaign-links", type=Path, default=default_campaign_links_path(project_root))
    parser.add_argument("--keyword-product-only", action="store_true", help="Refresh product/keyword report data without rebuilding campaign dashboard data.")
    args = parser.parse_args()
    if not args.workbook.is_file():
        raise FileNotFoundError(f"Merged workbook not found: {args.workbook}")
    if not args.sd_workbook.is_file():
        raise FileNotFoundError(f"Sponsored Display source workbook not found: {args.sd_workbook}")
    if not args.keyword_product_workbook.is_file():
        raise FileNotFoundError(f"Keyword/product workbook not found: {args.keyword_product_workbook}")
    if not args.month_on_month_workbook.is_file():
        raise FileNotFoundError(f"Month-on-month workbook not found: {args.month_on_month_workbook}")

    if not args.keyword_product_only:
        metrics_output = project_root / "public" / "data" / "metrics.json"
        campaigns_output = project_root / "public" / "data" / "campaigns.json"
        metrics_count, campaign_count = build_dashboard_data(
            args.workbook,
            metrics_output,
            campaigns_output,
            args.sd_workbook,
            args.campaign_links,
        )
        print(f"Wrote {metrics_count} metric groups to {metrics_output}")
        print(f"Wrote {campaign_count} campaign groups to {campaigns_output}")
    month_on_month_count = build_month_on_month_report(
        args.month_on_month_workbook,
        project_root / "public" / "data" / "month-on-month.json",
        args.campaign_links,
    )
    print(f"Wrote {month_on_month_count} month-on-month rows")
    product_count, keyword_count = build_keyword_product_report(
        args.keyword_product_workbook,
        project_root / "public" / "data",
    )
    print(f"Wrote {product_count} product report rows")
    print(f"Wrote {keyword_count} keyword report rows")


if __name__ == "__main__":
    main()
