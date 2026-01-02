# IntelliServAI

IntelliServAI is a multi-tenant AI gateway where vendors sell prepaid subscription plans to tenants. Tenants create agents (chat/voice) that consumers can call. The platform handles authentication, rate limiting, queuing, and usage/billing analytics.

## Tech Stack

- Client: React + Vite + TypeScript + MUI (DataGrid)
- Server: Node.js + Express + TypeScript (ESM)
- Data: Postgres via Prisma
- Queue/limits: Redis + worker process + per-key rate limits
- Local dev: Docker Compose

## Configuration (.env.example)

The repo root contains `.env.example`. For local changes, copy it to `.env` (do not commit `.env`). Docker Compose reads environment variables from the root env file.

Key values:

- `SERVER_PORT`, `CLIENT_PORT`, `POSTGRES_PORT` — published ports for local dev
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` — database credentials
- `DATABASE_URL` — Prisma connection string (used by the server)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` — JWT auth
- `VITE_API_BASE_URL` — client API base URL (defaults to `http://localhost:8080` for local Docker)
- `REDIS_HOST`, `REDIS_PORT` — worker queue + rate limit storage
- `MOCK_MCP_VENDOR_BASE_URL` — worker uses this to call the mock “vendor infer” endpoint (Compose sets it to `http://server:8080`)
- `S3_*` — optional; enables audio upload + playback URL presigning

## Quickstart (Docker)

From repo root:

- Start everything: `docker compose up --build`
- Client: http://localhost:5173
- Server: http://localhost:8080
- Postgres (host): `localhost:55432`

Panels:

- Home: http://localhost:5173/
- Admin: http://localhost:5173/admin
- Tenant: http://localhost:5173/tenant
- Vendor: http://localhost:5173/vendor
- Consumer: http://localhost:5173/consumer

Health:

- `GET /health`

## Seeded Data (V2 demo)

On server container start, Prisma migrations run and seed inserts (idempotent). You can re-run seed manually:

- Local (from `server/`): `npm run db:seed`
- Docker: `docker compose exec server npm run db:seed`

Seeded demo credentials/keys (from `server/prisma/seed.ts`):

- Admin login (JWT): `admin@example.com` / `TempPassword123!`
- Vendor login (JWT): `vendorA@example.com` / `TempPassword123!`
- Vendor API key (rate limit key): `vendor_key_vendorA_123`
- Tenant login (JWT): `tenant1@example.com` / `TempPassword123!`
- Demo tenant↔vendor subscription API key (also used for consumer context + rate limiting): `tenant_sub_key_tenant1_vendorA_123`
- Demo consumer API key: `consumer_key_demo_123`
- Demo agent name: `V2 Demo Chatbot` (the `agentId` is printed in server logs at seed time under `[seed] V2 demo keys:`)

## API (V2)

Auth:

- Admin/Vendor/Tenant use `Authorization: Bearer <accessToken>`
- Consumer endpoints use:
  - `x-consumer-api-key: <consumerApiKey>`
  - `x-tenant-api-key: <tenantSubscriptionApiKey>`

### Auth (`/v2/auth`)

- `POST /v2/auth/login` (unified login)
  - Body: `{ "email": "...", "password": "..." }`
  - Response: `{ "role": "ADMIN" | "VENDOR" | "TENANT", "accessToken": "...", "refreshToken": "..." }`

- `POST /v2/auth/admin/login`
- `POST /v2/auth/vendor/login`
- `POST /v2/auth/tenant/login`
  - Body: `{ "email": "...", "password": "..." }`
  - Response: `{ "accessToken": "...", "refreshToken": "..." }`

- `POST /v2/auth/admin/refresh`
- `POST /v2/auth/vendor/refresh`
- `POST /v2/auth/tenant/refresh`
  - Body: `{ "refreshToken": "..." }`
  - Response: `{ "accessToken": "...", "refreshToken": "..." }`

- `POST /v2/auth/logout`
  - Body: `{ "refreshToken": "..." }`
  - Response: `{ "ok": true }`

- `POST /v2/auth/change-password`
  - Auth: Bearer token
  - Body: `{ "newPassword": "...", "confirmPassword": "..." }`

- `POST /v2/auth/password-reset/request`
  - Body: `{ "email": "..." }`

- `POST /v2/auth/password-reset/confirm`
  - Body: `{ "token": "...", "newPassword": "...", "confirmPassword": "..." }`

### Admin (`/v2/admin`)

All endpoints require `Authorization: Bearer <adminAccessToken>`.

- `GET /v2/admin/overview`
- `GET /v2/admin/tenants`
- `GET /v2/admin/vendors`
- `GET /v2/admin/consumers`
- `GET /v2/admin/agents`
- `GET /v2/admin/subscriptions`
- `GET /v2/admin/vendor-plans`
- `GET /v2/admin/usage`

- `POST /v2/admin/vendors`
  - Body: `{ "name": "Vendor Name", "email": "vendor@example.com", "password": "TempPassword123!", "apiKey": "vendor_key_...", "totalTokens": 1000000 }`

- `DELETE /v2/admin/vendors/:vendorId`

- `POST /v2/admin/tenants`
  - Body: `{ "name": "Tenant Name", "email": "tenant@example.com", "password": "TempPassword123!", "accountType": "ORGANIZATION" | "INDIVIDUAL", "organizationName": "...", "organizationAddress": "..." }`

- `DELETE /v2/admin/tenants/:tenantId`

- `POST /v2/admin/vendor-plans`
  - Body: `{ "vendorId": "...", "validityAmount": 1, "validityUnit": "MONTH", "tokens": 100000, "cost": 99, "costUnit": "USD" }`

- `POST /v2/admin/subscriptions`
  - Body: `{ "tenantId": "...", "vendorId": "...", "planId": "..." }`

- `POST /v2/admin/agents`
  - Body: `{ "tenantId": "...", "name": "Agent Name", "agentType": "CHATBOT" | "VOICEBOT" | "CHAT_VOICE_BOT", "systemPrompt": "...", "subscriptionApiKeys": ["tenant_sub_key_..."] }`

- `DELETE /v2/admin/agents/:agentId`

- `POST /v2/admin/consumers`
  - Body: `{ "tenantId": "...", "name": "Consumer Name", "email": "consumer@example.com", "tokensGranted": 10000 }`

- `DELETE /v2/admin/consumers/:consumerId`

- `GET /v2/admin/mock-emails`

- `GET /v2/admin/rate-limits/defaults`
- `POST /v2/admin/rate-limits/defaults` — `{ "userType": "VENDOR"|"TENANT"|"CONSUMER", "maxRequestsLimitPerSecond": 1000 }`
- `PUT /v2/admin/rate-limits/defaults/:userType` — `{ "maxRequestsLimitPerSecond": 1000 }`
- `DELETE /v2/admin/rate-limits/defaults/:userType`

### Tenant (`/v2/tenant`)

All endpoints require `Authorization: Bearer <tenantAccessToken>`.

- `GET /v2/tenant/overview`
- `GET /v2/tenant/subscriptions` (lists tenant’s active vendor subscriptions)
- `GET /v2/tenant/agents`
- `POST /v2/tenant/agents`
  - Body: `{ "name": "Agent Name", "agentType": "CHATBOT" | "VOICEBOT" | "CHAT_VOICE_BOT", "systemPrompt": "...", "subscriptionApiKeys": ["tenant_sub_key_..."] }`
  - Note: `subscriptionApiKeys` is optional; if omitted the server uses the tenant’s earliest active subscription.

- `DELETE /v2/tenant/agents/:agentId`

- `POST /v2/tenant/consumers`
  - Body: `{ "name": "Consumer Name", "email": "consumer@example.com", "tokensGranted": 10000 }`

- `DELETE /v2/tenant/consumers/:consumerId`

- `GET /v2/tenant/billing/options`
- `GET /v2/tenant/billing?from=<iso>&to=<iso>&vendorIds=<csv>&agentIds=<csv>&consumerIds=<csv>`
- `GET /v2/tenant/usage?from=<iso>&to=<iso>&vendorIds=<csv>&agentIds=<csv>&consumerIds=<csv>&limit=<n>&cursor=<cursor>`

Legacy (requires `x-tenant-api-key`):

- `GET /v2/tenant/subscription` (fetch a single subscription selected by `x-tenant-api-key`)

### Vendor (`/v2/vendor`)

All endpoints require `Authorization: Bearer <vendorAccessToken>`.

- `GET /v2/vendor/me`
- `PATCH /v2/vendor/me`
  - Body: `{ "totalTokens": 1000000 }`

- `GET /v2/vendor/plans`
- `POST /v2/vendor/plans`
  - Body: `{ "validityAmount": 1, "validityUnit": "MONTH", "tokens": 100000, "cost": 99, "costUnit": "USD" }`

- `PATCH /v2/vendor/plans/:planId`
  - Body: `{ "validityAmount": 1, "validityUnit": "MONTH", "tokens": 100000, "cost": 99, "costUnit": "USD", "status": "ACTIVE" | "DISABLED" }`

- `GET /v2/vendor/tenants`
- `GET /v2/vendor/subscriptions`
- `POST /v2/vendor/subscriptions`
  - Body: `{ "tenantId": "...", "planId": "..." }`

- `GET /v2/vendor/usage`

### Consumer (`/v2/consumer`)

Headers required:

- `x-consumer-api-key: <consumerApiKey>`
- `x-tenant-api-key: <tenantSubscriptionApiKey>`

Endpoints:

- `GET /v2/consumer/agents`
- `POST /v2/consumer/requests`
  - Body: `{ "agentId": "...", "prompt": "...", "dataType": "TEXT" | "AUDIO", "audioS3Key": "..." }`
  - Note: `audioS3Key` is required if `dataType` is `AUDIO`.

- `GET /v2/consumer/requests/:requestId`
- `GET /v2/consumer/usage?from=<iso>&to=<iso>&agentIds=<csv>&limit=<n>&cursor=<cursor>`

## Mock Vendor Endpoints

- `POST /mock/vendors/vendorA/chat`
- `POST /mock/vendors/vendorB/chat`
- `POST /mock/mcp/vendors/:provider/infer` (where `:provider` is `vendorA` or `vendorB`)

Note: V2 work-in-progress adds Redis + a worker for async processing.
