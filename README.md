# ITC Zepto Dashboard & Campaign Intelligence

A multi-brand reporting and analytics workspace for ITC's Zepto advertising activity. It collects campaign reports, organises them into structured Excel workbooks, prepares dashboard-ready data, and presents campaign performance through a web dashboard.

---

## 📋 Quick Start (for new users)

Want to see the dashboard running on your machine? Follow these steps:

### 1. Prerequisites

Make sure you have the following installed:

| Tool | Version | Why you need it |
|------|---------|-----------------|
| **Node.js** | 18 or newer | Runs the web dashboard (React/Vite) |
| **npm** | Comes with Node.js | Installs dashboard dependencies |
| **Python** | 3.10 or newer | Runs dashboard data scripts and brand processing |
| **PowerShell** | Built into Windows | Runs commands in this guide |

Check your versions:

```powershell
node --version
npm --version
python --version
```

### 2. Run the web dashboard locally

```powershell
# Go to the web dashboard folder
Set-Location C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\WEB

# Install dependencies (first time only)
npm install

# Start the development server
npm run dev
```

The dashboard will open in your browser at `http://localhost:5173` (or another port shown in the terminal).

### 3. Rebuild dashboard data (if needed)

If you've updated Excel workbooks and need to regenerate dashboard data:

```powershell
Set-Location C:\Users\ek02\OneDrive - dentsu\Desktop\ITC_Zepto_test_1\ITC_Zepto_test_1\Z_Test_3\WEB
python scripts\build_dashboard_data.py
```

---

## 📖 Table of Contents

| Section | What it covers |
|---------|---------------|
| [Project at a glance](#-project-at-a-glance) | What this project does and which brands it supports |
| [Advertising formats](#-advertising-formats) | PLA, PCA, SD codes and what they mean |
| [How the data flows](#-how-the-data-flows) | End-to-end pipeline from Zepto ads to dashboard |
| [Repository map](#-repository-map) | Folder structure and where each brand lives |
| [Web dashboard](#-web-dashboard) | Running, building, and deploying the React dashboard |
| [Excel and data integrity](#-excel-and-data-integrity) | Rules for working with Excel workbooks |
| [Graphify knowledge graph](#-graphify-knowledge-graph) | Exploring code relationships with Graphify |
| [Safe development guidelines](#-safe-development-guidelines) | Best practices when editing code |
| [First-time contributor checklist](#-first-time-contributor-checklist) | Checklist before making your first change |

## 💻 Web dashboard

The Campaign Intelligence application lives at `ITC_Zepto_test_1/Z_Test_3/WEB/`. It is built with **React, TypeScript, Vite, and Tailwind CSS**.

### Features

- Brand and campaign filters with date-range selection
- Period comparisons with CTR, CVR, ROAS, and AOV metrics
- Daily metrics and raw campaign records
- Light mode / Dark mode (saved in browser storage)
- Campaign performance widgets with detail pages
- Resizable widgets with saved layouts
- Excel export with conditional color scales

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

> The browser displays the frontend; it does **not** run the Python campaign downloaders.

### Rebuild dashboard data

From the `WEB` folder:

```powershell
python scripts\build_dashboard_data.py
```

Read [the web dashboard guide](ITC_Zepto_test_1/Z_Test_3/WEB/README.md) before changing workbook paths or data preparation logic.

### Deployment

The documented Vercel app root is `ITC_Zepto_test_1/Z_Test_3/WEB`. See [Vercel/README.md](Vercel/README.md) for deployment instructions.

## 📊 Excel and data integrity

Excel workbooks are important inputs and outputs. Before changing workbook-writing code:

- Identify the exact **source workbook**, **destination workbook**, and **sheet names**.
- Preserve column names and expected data types.
- Check formulas, formatting, date columns, and lookup relationships.
- Validate row counts, date coverage, and totals after a merge.
- Surface unknown campaign names for review instead of silently classifying them.

### ⚠️ Protected rule

Overall tables that are formula-driven must remain untouched during daily data refreshes. Update only the intended date rows and metric fields unless a structural change is explicitly requested.

## 🧠 Graphify knowledge graph

### What is Graphify?

Graphify is a code knowledge graph — a map of how software components relate to one another. Think of the project as a city:

- **Files and modules** = places
- **Functions, classes, components** = buildings or rooms
- **Imports and function calls** = roads connecting them
- **Communities** = neighbourhoods of related code
- **Paths** = connections between parts of the code

Graphify helps trace relationships (e.g., which functions take part in a login flow, where a function is called, which files may be affected by a change).

### Graphify files in this project

| Path | What it is |
|---|---|
| `graphify/` | Graphify source and local Python environment |
| `graphify-out/graph.json` | Structured graph data queried by Graphify and its MCP server |
| `graphify-out/graph.html` | Interactive visual representation of the graph |
| `graphify-out/GRAPH_REPORT.md` | Human-readable architecture and community summary |
| `graphify-out/manifest.json` | Tracks files and graph build/extraction state |
| `.mcp.json` | Claude Code MCP server configuration |
| `.codex/config.toml` | Codex / ChatGPT desktop MCP configuration |

### Open the interactive graph

Run this from the workspace root in PowerShell:

```powershell
.\graphify\.venv\Scripts\python.exe -m http.server --bind 127.0.0.1 8765 --directory graphify-out
```

Open `http://127.0.0.1:8765/graph.html` in your browser. Stop the server with `Ctrl+C`.

### Ask Graphify questions

Run these commands from the workspace root:

```powershell
.\graphify\.venv\Scripts\graphify.exe query "How does the login flow work?"
.\graphify\.venv\Scripts\graphify.exe explain "run_download_pipeline"
.\graphify\.venv\Scripts\graphify.exe path "run_download_pipeline" "do_login"
```

- **`query`** — asks a natural-language question about the graph
- **`explain`** — explains a graph entity such as a function or symbol
- **`path`** — traces a connection between two entities

Use exact function or symbol names when possible. Always verify Graphify findings against the actual source code before making changes.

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
