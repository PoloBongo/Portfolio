# MCP server of Arthur BRU's portfolio

Read-only Model Context Protocol server: profile and projects of Arthur BRU, web and AI developer.

- Endpoint: `https://www.arthur-portfolio.dev/api/mcp`
- Transport: Streamable HTTP, stateless, JSON responses (POST only)
- Authentication: none

## Tools

| Tool | Arguments | Returns |
|---|---|---|
| `get_profile` | none | summary and contact links |
| `list_projects` | `category` (optional): `web`, `ai`, `unity`, `unreal`, `gamejam` | id, title, category, description, URL |
| `get_project` | `id` (required) | one project, with technical details when available |

## Add it to a client

```
claude mcp add --transport http arthur-portfolio https://www.arthur-portfolio.dev/api/mcp
```
