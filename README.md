# Multi-Tenant Agent Gateway (v1-only)

This repo is a Docker-first monorepo:

- **Server**: Express + TypeScript + Prisma/Postgres + BullMQ/Redis worker
- **Client**: React + TypeScript (UI is still being rewritten to match v1)

## Product Model (Current)

- **No vendor logins** and **no subscription plans**.
- **Admin** manages:
  - Vendors (e.g., OpenAI, Anthropic)
  - Global MCP servers (registry entries based on a manifest URL)
  - Tenants (API-key based)
- **Tenant** manages:
  - Access keys (stored as **AWS Secrets Manager ARNs**; raw keys are never stored)
  - Tenant MCP servers (optional custom entries by manifest URL)
  - Agents (choose an access key + choose MCP servers)
- **Consumer** invokes an agent via an async API; a worker processes the job and the transaction can be polled.

## Quickstart (Docker)

From repo root:

- Start everything: `docker compose up --build`
- Client: http://localhost:5173
- Server: http://localhost:8080
- Health: `GET http://localhost:8080/health`

## Auth Headers

- **Admin**: `x-admin-api-key: <ADMIN_API_KEY>`
- **Tenant**: `x-api-key: <tenant_api_key>`
- **Consumer**: `x-consumer-api-key: <consumer_api_key>`

## Seeded Data

On server container start, Prisma migrations run and seed inserts (idempotent). You can also re-run seed manually:

- Local (from `server/`): `npm run db:seed`
- Docker: `docker compose exec server npm run db:seed`

The seed prints a small v1 demo payload in logs:

- `tenantApiKey`: `tenant_key_demo_123`
- `consumerApiKey`: `consumer_key_demo_123`
- plus `vendorId`, `accessKeyId`, `agentId`, and a global `mcpServerId`

## API Overview

### Admin (requires `x-admin-api-key`)

- `POST /admin/tenants` body: `{ "name": "Acme" }` → `{ tenantId, apiKey }`
- `GET /admin/vendors`
- `POST /admin/vendors` body: `{ "name": "OpenAI", "slug": "openai" }`
- `DELETE /admin/vendors/:vendorId`
- `GET /admin/mcp-servers` (global registry entries)
- `POST /admin/mcp-servers` body: `{ "manifestUrl": "https://.../mcp-server.json", "baseUrl": "https://..."? }`
- `DELETE /admin/mcp-servers/:serverId`
- `POST /admin/mcp-servers/validate` body: `{ "manifestUrl": "https://.../mcp-server.json" }`

### Tenant API (requires `x-api-key`)

- Access keys:
  - `GET /v1/access-keys`
  - `POST /v1/access-keys` body: `{ "vendorId": "...", "name": "...", "secretArn": "arn:aws:secretsmanager:..." }`
- MCP servers (global + tenant custom):
  - `GET /v1/mcp-servers`
  - `POST /v1/mcp-servers` body: `{ "manifestUrl": "https://.../mcp-server.json", "baseUrl": "https://..."? }`
- Agents:
  - `GET /v1/agents`
  - `POST /v1/agents` body: `{ "name": "...", "systemPrompt": "...", "accessKeyId": "...", "mcpServerIds": ["..."] }`
  - `PUT /v1/agents/:agentId` body: `{ "name"?, "systemPrompt"?, "accessKeyId"?, "mcpServerIds"? }`
- Tenant consumers:
  - `GET /v1/consumers`
  - `POST /v1/consumers` body: `{ "name": "..." }` → returns consumer with generated `apiKey`

### Consumer Invoke (requires `x-consumer-api-key`)

- `POST /v1/consumer/invoke` body: `{ "agentId": "...", "prompt": "..." }` → `202 { requestId, status }`
- `GET /v1/consumer/invoke/:requestId` → `{ status, responseText?, errorCode?, errorMessage? }`

## Sample cURL

Note (Windows/PowerShell): if `npm` is blocked by execution policy, use `cmd /c "..."`.

- List agents (tenant):
  - `curl -H "x-api-key: tenant_key_demo_123" http://localhost:8080/v1/agents`

- Invoke agent (consumer):
  - `curl -X POST http://localhost:8080/v1/consumer/invoke -H "x-consumer-api-key: consumer_key_demo_123" -H "content-type: application/json" -d "{\"agentId\":\"<agentId>\",\"prompt\":\"hello\"}"`

- Poll request:
  - `curl -H "x-consumer-api-key: consumer_key_demo_123" http://localhost:8080/v1/consumer/invoke/<requestId>`

## Code Structure

```text
/  (repo root) — Docker-first monorepo: React client + Node/Express API + Postgres + Redis.
  client/ — React + TypeScript app (UI is in flux).
  server/
    prisma/schema.prisma — v1-only database schema (vendors, tenants, MCP servers, access keys, agents, consumers, transactions).
    prisma/seed.ts — v1-only idempotent seed.
    src/routes/index.ts — Route mounting (health, /admin, /v1/*).
    src/worker.ts — BullMQ worker that processes consumer invoke jobs.
```
