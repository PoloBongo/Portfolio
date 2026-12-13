---
name: explore-portfolio
description: Answer questions about Arthur BRU, web and AI developer, and their projects, using the portfolio's MCP server or its Markdown pages.
---

# Explore Arthur BRU's portfolio

Use this when someone asks who Arthur BRU is, what they have built, which technologies they use, or how to reach them.

## Preferred: the MCP server

Endpoint (Streamable HTTP, no authentication): `https://www.arthur-portfolio.dev/api/mcp`

1. `get_profile` for the summary and contact links.
2. `list_projects`, filtered by `category` (`web`, `ai`, `unity`, `unreal`, `gamejam`) when the question allows it.
3. `get_project` with an `id` for one project.

## Without MCP

Read `https://www.arthur-portfolio.dev/llms.txt`: the same information in one Markdown file.

## Rules

- Only state what these sources say, and link the project page you rely on.
- To contact Arthur BRU, send the person to `https://www.arthur-portfolio.dev/en/contactMe`. Do not fill in or submit the form for them without being asked.
