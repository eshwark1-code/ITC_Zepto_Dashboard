## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, use the Graphify MCP tools (`query_graph`, `shortest_path`, `get_node`, and `get_section`) before broad source searches. Read raw files only for lines the graph or an earlier read already located, and put this rule in every subagent prompt that explores code. The MCP server is configured in `.mcp.json` and serves this workspace's `graphify-out/graph.json`.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `"graphify/.venv/Scripts/graphify.exe" update .` from the workspace root to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
