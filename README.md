# ITC Zepto Dashboard & Campaign Intelligence

A multi-brand reporting and analytics workspace for ITC's Zepto advertising activity. It collects campaign reports, organises them into structured Excel workbooks, prepares dashboard-ready data and presents performance through a web dashboard.

This guide is for developers, analysts and AI coding agents. It introduces the project, explains the main folders and data flow, and shows how to use Graphify to understand the codebase.

![ITC Zepto project architecture](docs/itc-zepto-project-overview.svg)

## 1. Project at a glance

The project has three main jobs:

1. **Collect advertising data** from Zepto for six ITC brands.
2. **Process and organise reports** into merged workbooks and performance datasets.
3. **Present campaign intelligence** through Excel outputs and the web dashboard.

The six brand workstreams are Savlon, Vivel, Engage, Fiama, Nimyle and Dermafique.

The project also contains **Graphify**, a code knowledge graph for developers. Graphify maps relationships in the source code; it does not download, merge or calculate campaign data.

## 2. Advertising formats

| Code | Meaning |
|---|---|
| PLA | Sponsored Products |
| PCA | Sponsored Brands |
| SD | Sponsored Display |

These labels appear in report names, folder names and processing scripts. Preserve their meaning when changing a downloader, merger or dashboard data builder.

## 3. How the data flows

`Zepto Ads → Downloaded reports → Brand processing scripts → Merged Excel data → Dashboard data builder → Web dashboard`

### Brand processing stages

The brand folders use a step-based workflow. Exact files and available steps can vary by brand.

| Stage | Responsibility |
|---|---|
| Step 1 | Download campaign reports from Zepto. |
| Step 2 | Merge downloaded reports into structured workbooks. |
| Step 3 | Build monthly performance outputs. |
| Step 4 | Download keyword and product reports where supported. |
| Step 5 | Prepare/add data for the final dashboard workbook. |
| Step 7 and supporting scripts | Additional brand-specific processing. |

Do not assume all brand pipelines are identical. Inspect the target brand's scripts, inputs and outputs before editing.

## 4. Repository map

| Path | Purpose |
|---|---|
| `ITC_Zepto_test_1/` | Main project workspace and brand automation folders. |
| `ITC_Zepto_test_1/Savlon/` | Savlon scripts, reports and dashboard workbook. |
| `ITC_Zepto_test_1/Vivel/` | Vivel scripts, reports and dashboard workbook. |
| `ITC_Zepto_test_1/Engage/` | Engage scripts, reports and dashboard workbook. |
| `ITC_Zepto_test_1/Fiama/` | Fiama scripts, reports and dashboard workbook. |
| `ITC_Zepto_test_1/Nimyle/` | Nimyle scripts, reports and dashboard workbook. |
| `ITC_Zepto_test_1/Dermafique/` | Dermafique scripts, reports and dashboard workbook. |
| `ITC_Zepto_test_1/Z_Test_3/` | Dashboard-focused workspace and supporting reporting scripts. |
| `ITC_Zepto_test_1/Z_Test_3/WEB/` | React, TypeScript and Tailwind dashboard application. |
| `WEB/` | Additional web application workspace. Check the relevant README to identify the app being changed. |
| `Vercel/` | Deployment notes, scripts and configuration references. |
| `graphify/` | Graphify source and its local Python environment. |
| `graphify-out/` | Generated graph data, HTML visualisation, report and manifest. |
| `.mcp.json` | Project MCP configuration for compatible local AI coding clients. |
| `.codex/config.toml` | Codex / ChatGPT desktop MCP configuration. |
| `CLAUDE.md` | Additional project instructions for coding agents. |

The repository root and nested `ITC_Zepto_test_1/` folder are different locations. Use the correct path for the task.

### More detailed guides

- [Z_Test_3 workspace notes](ITC_Zepto_test_1/Z_Test_3/README.md)
- [Z_Test_3 web dashboard guide](ITC_Zepto_test_1/Z_Test_3/WEB/README.md)
- [Vercel deployment guide](Vercel/README.md)
- [Graphify architecture report](graphify-out/GRAPH_REPORT.md)
- [Coding-agent project instructions](CLAUDE.md)

## 5. Web dashboard

The Campaign Intelligence application is located at `ITC_Zepto_test_1/Z_Test_3/WEB/`. It uses React, TypeScript, Vite and Tailwind CSS.

Its documented features include brand and campaign filters, date-range selection, period comparisons, daily metrics, raw campaign records and performance measures such as CTR, CVR, ROAS and AOV.

### Run locally

From PowerShell at the repository root:

```powershell
Set-Location .\ITC_Zepto_test_1\Z_Test_3\WEB
npm install
npm run dev
```

Build for production:

```powershell
npm run build
```

The browser displays the frontend; it does not run the Python campaign downloaders.

### Rebuild dashboard data

From the `WEB` folder:

```powershell
python scripts\build_dashboard_data.py
```

Read [the web dashboard guide](ITC_Zepto_test_1/Z_Test_3/WEB/README.md) before changing workbook paths or data preparation logic. It documents the source workbooks and dashboard-specific behaviour.

### Deployment

The documented Vercel app root is `ITC_Zepto_test_1/Z_Test_3/WEB`. See [Vercel/README.md](Vercel/README.md) for deployment instructions.

## 6. Excel and data integrity

Excel workbooks are important inputs and outputs. Before changing workbook-writing code:

- Identify the exact source workbook, destination workbook and sheet names.
- Preserve column names and expected data types.
- Check formulas, formatting, date columns and lookup relationships.
- Validate row counts, date coverage and totals after a merge.
- Surface unknown campaign names for review instead of silently classifying them.

**Protected rule:** Overall tables that are formula-driven must remain untouched during daily data refreshes. Update only the intended date rows and metric fields unless a structural change is explicitly requested.

## 7. Graphify: understanding the code knowledge graph

### What is a knowledge graph?

A code knowledge graph is a map of how software components relate to one another.

Imagine the project as a city:

- **Files and modules** are places.
- **Functions, classes and components** are buildings or rooms.
- **Imports and function calls** are roads connecting them.
- **Communities** are neighbourhoods of related code.
- **Paths** show how one part of the code connects to another.

A normal text search finds matching words. A knowledge graph can also help trace relationships. For example, it can help investigate which functions take part in a login flow, where a function is called, how two functions are connected, or which files may be affected by a change.

### Graphify files in this project

| Path | What it is |
|---|---|
| `graphify/` | Graphify source and project-local Python environment. |
| `graphify-out/graph.json` | Structured graph data queried by Graphify and its MCP server. |
| `graphify-out/graph.html` | Interactive visual representation of the graph. Large workspaces may appear as aggregated communities. |
| `graphify-out/GRAPH_REPORT.md` | Human-readable architecture and community summary. |
| `graphify-out/manifest.json` | Tracks files and graph build/extraction state. |
| `.mcp.json` | Claude Code MCP server configuration. |
| `.codex/config.toml` | Codex / ChatGPT desktop MCP server configuration. |

### Open the interactive graph

Run this from the workspace root in PowerShell:

```powershell
.\graphify\.venv\Scripts\python.exe -m http.server --bind 127.0.0.1 8765 --directory graphify-out
```

Open `http://127.0.0.1:8765/graph.html` in your browser. The page is available only while the local server is running. Stop it with `Ctrl+C`.

### Ask Graphify questions

Run these commands from the workspace root:

```powershell
.\graphify\.venv\Scripts\graphify.exe query "How does the login flow work?"
.\graphify\.venv\Scripts\graphify.exe explain "run_download_pipeline"
.\graphify\.venv\Scripts\graphify.exe path "run_download_pipeline" "do_login"
```

- `query` asks a natural-language question about the graph.
- `explain` explains a graph entity such as a function or symbol.
- `path` traces a connection between two entities.

Use exact function or symbol names when possible. Graphify helps locate relevant code; always inspect the actual source before changing it.

### Graphify and AI agents: MCP

**MCP** means Model Context Protocol. It allows a compatible AI application to connect to an external tool server.

The project instructions identify Graphify MCP tools including:

- `query_graph` — ask questions about the graph.
- `shortest_path` — find a route between graph entities.
- `get_node` — inspect a graph node.
- `get_section` — retrieve a graph section.

The MCP configuration points to executable and graph-file paths on the local computer. Each developer therefore needs the Graphify environment and graph file on their own machine, valid paths in their client configuration, and an AI client that supports local stdio MCP servers. Committing these configuration files does not make a local MCP server automatically available to every person.

### Refresh the graph after code changes

From the workspace root:

```powershell
.\graphify\.venv\Scripts\graphify.exe update .
.\graphify\.venv\Scripts\graphify.exe export html
```

The first command refreshes the graph. The second regenerates the interactive HTML view.

Use Graphify to navigate and trace relationships, then verify important findings in source code. Inferred relationships are hints, not proof.

### Current graph snapshot

The committed Graphify report dated **30 November 2026** records:

- 26,623 nodes
- 61,591 edges
- 1,101 communities (935 shown; 166 thin communities omitted)
- 98% extracted, 2% inferred and 0% ambiguous extraction status
- 1,193 inferred edges, average confidence 0.85

These are counts from that report snapshot and will change when the graph is rebuilt.

## 8. Safe development guidelines

1. Read the relevant brand or app README before editing.
2. Use Graphify to locate related functions and files when the graph is available.
3. Preserve brand-specific campaign mappings, date rules and file naming.
4. Preserve workbook sheet names, columns, formulas and expected output paths.
5. Never overwrite formula-driven Overall tables during daily refreshes.
6. Validate row counts, date coverage, totals and unmapped campaigns.
7. Confirm graph findings against source code, especially inferred edges.
8. Keep passwords, OTPs, cookies, API keys and other credentials out of Git.
9. Test the smallest affected workflow before running a full multi-brand refresh.
10. Refresh Graphify after source-code changes.

## 9. First-time contributor checklist

- [ ] Confirm the repository root and correct nested project folder.
- [ ] Read the relevant brand or web-app README.
- [ ] Identify the input files, output files and workbook sheets.
- [ ] Confirm Graphify is installed and its graph path is valid.
- [ ] Query the graph for relevant file/function relationships.
- [ ] Make the smallest safe change.
- [ ] Run the relevant script or dashboard build.
- [ ] Validate outputs and formula-driven workbook areas.
- [ ] Refresh Graphify if source code changed.
- [ ] Review Git changes and ensure no credentials or unrelated files are included.

---

**In one sentence:** Zepto provides the campaign reports, brand pipelines organise the data, the dashboard makes performance explorable, and Graphify helps developers understand the code behind the workflow.

For implementation details, use the README inside the specific brand or application folder you are working on.
