# ITC Zepto Campaign Intelligence

A React, TypeScript, and Tailwind dashboard for the merged Zepto campaign reports.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Develop for Vercel

This app includes [`vercel.json`](./vercel.json) for Vite builds and single-page-app routing. From this `WEB` folder, install the Vercel CLI once and run the Vercel development environment:

```powershell
npm install --global vercel
vercel login
vercel link
vercel dev
```

To create a production deployment manually:

```powershell
vercel --prod
```

The Vercel project root should be set to `WEB` in the Vercel project settings. If this repository is connected to GitHub, pushing to the configured production branch will deploy automatically.

The dashboard uses the Seashell (`#FFF4EB`), Wheat (`#F6E0B6`), Powder Blue (`#A6BCC9`), French Blue (`#3E4F8E`), and Midnight Violet (`#3D1534`) palette. Use **Light mode** / **Dark mode** in the header to switch appearance; the preference is saved in browser storage. The selected dashboard and comparison date ranges are also saved in this browser and restored on your next visit. The hero layout takes inspiration from [21st.dev's Hero 195](https://21st.dev/?preview=%2F%40shadcnblockscom%2Fcomponents%2Fhero-195-1), adapted for this dashboard and palette.

The dashboard builds PLA and PCA data from `ITC_Zepto_test_1\Z_Test_3\Merged_PLA_PCA_SD.xlsx` and Sponsored Display data from the adjacent `ITC_Zepto_test_1\Merged_PLA_PCA_SD.xlsx`; the latter is the source that matches the supplied MTY Scrum reference. Both workbooks are monitored for changes and regenerate the dashboard data automatically. To rebuild manually, run `python scripts\build_dashboard_data.py` from the `WEB` folder. Use **Match MTY reference** to apply the supplied reference scope: Engage, Fiama, Nimyle, and Savlon; no category, city, or BCG restriction; all ad formats; and the latest month through its latest available date. This excludes Dermafique and unmapped rows from that reference view. Ad-format mapping is PLA = Sponsored Products, PCA = Sponsored Brands, and SD = Sponsored Display.

Hover over or click a campaign filter to open its multi-select slicer; select multiple values, use **Select all** or **Clear**, and use **Escape** or click outside to close a pinned slicer. Slicer options update from the active date range and other selections, hiding values that would return no data. Filters apply to the overview, detail breakdowns, raw campaign records, and the previous-day follow-up list. The homepage period comparison includes CTR (clicks ÷ impressions), CVR (orders ÷ clicks), ROAS (revenue ÷ spend), and AOV (revenue ÷ orders), calculated from each period's totals. Click any column heading in the detail breakdown or raw dashboard table to sort low-to-high; click it again to sort high-to-low. The daily metrics table summary defaults to the latest non-empty date in the selected period; click a row to view another day's metrics. The table conditionally colors metric values, including Spends, from green for lower values to red for higher values; the same color scale is included in its Excel export. The raw dashboard table shows source campaign names and daily budgets. The **Previous-day campaigns to edit** section shows campaigns below their daily budget on the latest available report date and sorts by remaining budget, highest to lowest. Tick **Mark edited** to save a confirmation for that campaign and date in this browser; the mark remains when filters change and after reload. The campaign performance widget summarizes spend, revenue, impressions, clicks, Same SKU orders, Other SKU orders, and total orders for the active filters. Click unused space in a widget to open its detail page. Each desktop widget can be resized independently with its corner handle; its size is saved in browser storage. Widgets scroll internally when their content needs more room. Use **Reset layout** to restore the defaults. Brand selector buttons remain text-only and can also add/remove multiple brands.
In the Scrum daily metrics widget, choose **Dashboard date range** from the Month menu to display the range selected at the top of the dashboard; the Year and Month controls remain available for other date views.

Dashboard preferences are saved to `%LOCALAPPDATA%\Dentsu\Zepto\dashboard-preferences.json` by the local dashboard server. This file keeps campaign filters, date ranges, comparison metric visibility and focus, Scrum settings, theme, widget sizes, and open/minimized/closed widget states across browser or computer restarts. The **Activity log** button shows the latest 500 preference changes stored in the same file. The Power insights widget opens at a taller 900 px height to show its complete dashboard without an internal scrollbar; it can be resized up to 1,200 px.

The hero's **Download reports** and **Merge workbooks** buttons open the matching VS Code tasks. VS Code must be installed with the `WEB` workspace open; if the browser blocks the VS Code link, use **Tasks: Run Task** from the Command Palette. The browser does not execute Python; the local Vite server runs the data generator when it detects a changed workbook.

The shadcn-compatible UI component location is `src/components/ui`, available through the `@/components/ui` alias. Global Tailwind styles are in `src/index.css`.

## Standard date-range calendar

Use `src/components/ui/c-calendar-16.tsx` (`Pattern`) for every dashboard date-range picker, including future date-range controls. It provides Today, Yesterday, Last 7 days, Last 30 days, Month to date, Last month, Year to date, and Last year shortcuts, plus a range calendar. It is shared by the main and comparison-period selectors and respects the dashboard's available date bounds. The supporting shadcn-compatible `Button`, `Card`, and DayPicker components live in `src/components/ui` and `src/components/ui/c-calendar-16-utils`.

Do not use `src/components/ui/calendar.tsx` for new date-range pickers; it is the previous calendar implementation. Keep the current `c-calendar-16` design unless the user explicitly requests a newer calendar UI version.

## Design reference

Use [Apple Design Resources](https://developer.apple.com/design/resources/) as a continuing reference for interface hierarchy, system typography, control clarity, accessible focus, and restrained motion. Adapt those principles to this responsive web dashboard; keep the selected Seashell/Wheat/blue/violet palette rather than importing Apple platform UI assets or making the web page imitate a native OS screen. The source page offers platform-specific UI kits, templates, fonts, and SF Symbols.

## Run campaign tasks

Launch `Start Dashboard.bat` from the `Z_Test_3` folder. The dashboard server runs in the background without a persistent terminal window; its output is saved in `%TEMP%` if needed. In the Campaign terminal, use **Run download** or **Run merge**; output and any manual OTP prompt appear on the page. A top-level completion notification appears after either task succeeds; the merge notification confirms the updated report is ready. The manual retry task does not show this notification.

Before downloading, keep login details in `%LOCALAPPDATA%\Dentsu\Zepto\login_details.py`. The downloader reads this local file; do not put credentials in the workspace or a OneDrive-synced folder. The dashboard does not request or transmit the account password.
