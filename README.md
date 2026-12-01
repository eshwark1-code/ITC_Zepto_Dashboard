# ITC_Zepto_Dashboard
Zepto ITC dashboard and data refresh scripts.

## Codebase graph (Graphify)

This workspace has a local Graphify knowledge graph for exploring code and tracing relationships between functions and files. Keep this section when switching AI agents so the next agent knows the graph and MCP integrations already exist.

- Graphify source and its project-local Python environment: `graphify/`
- Graph data: `graphify-out/graph.json`
- Interactive graph: `graphify-out/graph.html` (large workspaces are shown as an aggregated community view)
- Architecture summary: `graphify-out/GRAPH_REPORT.md`
- Claude Code MCP config: `.mcp.json`
- Codex / ChatGPT desktop MCP config: `.codex/config.toml`

To serve the interactive view over HTTP on this computer, run from the workspace root:

```powershell
.\graphify\.venv\Scripts\python.exe -m http.server --bind 127.0.0.1 8765 --directory graphify-out
```

Then open `http://127.0.0.1:8765/graph.html`. The link works only while the local server is running.

The MCP configs are project-scoped and point to this machine's local Graphify executable and graph. If this workspace is moved to another computer or folder, update those config paths. MCP clients must support local stdio servers; for other agents, point their MCP config at `graphify/.venv/Scripts/graphify-mcp.exe` and `graphify-out/graph.json`.

### Query and refresh

Run these commands from the workspace root in PowerShell:

```powershell
.\graphify\.venv\Scripts\graphify.exe query "How does the login flow work?"
.\graphify\.venv\Scripts\graphify.exe explain "run_download_pipeline"
.\graphify\.venv\Scripts\graphify.exe path "run_download_pipeline" "do_login"
```

After code changes, refresh the code graph and its HTML view:

```powershell
.\graphify\.venv\Scripts\graphify.exe update .
.\graphify\.venv\Scripts\graphify.exe export html
```

The current graph was built code-only for the whole workspace, so it also includes the Graphify source repository. Community names currently use local hub labels; the optional AI naming pass needs a valid OpenAI API key in the local environment. Once configured, rerun:

```powershell
.\graphify\.venv\Scripts\graphify.exe label . --backend=openai
```

### Automatic Git push

The repository includes a Windows scheduled task that checks for changes every 10 minutes. When changes exist, it stages them, creates a timestamped commit, and pushes the current branch to `origin`.

Install or update the task from the workspace root:

```powershell
powershell -ExecutionPolicy Bypass -File .\install-auto-push-task.ps1
```

Remove the task when needed:

```powershell
powershell -ExecutionPolicy Bypass -File .\install-auto-push-task.ps1 -Uninstall
```

### Manual Git push

From the `ITC_Zepto_test_1` project root, copy and run this single PowerShell block whenever you want to push the latest changes manually:

```powershell
$changes = git status --porcelain
if ($changes) {
    git add --all
    git -c user.name="ITC Zepto Auto Sync" -c user.email="itc-zepto-auto-sync@users.noreply.github.com" commit -m "Manual sync $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    git push origin HEAD
} else {
    Write-Host "No changes to push."
}
```

This stages modified, deleted, and new files, creates a timestamped commit, and pushes the current branch to GitHub.

Vercel-specific deployment settings, updates, and feature notes are maintained in [`Vercel/README.md`](./Vercel/README.md).
