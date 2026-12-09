<p align="center">
  <img src="./public/banner.png" alt="DocuPulse Banner" width="760" />
</p>

# DocuPulse — Async Document Ingestion, BullMQ Pipeline & Tenant-Isolated Search

An asynchronous document processing and search engine built with **NestJS, MongoDB Atlas, BullMQ (Upstash Redis), Server-Sent Events (SSE), TypeScript, and Docker**. DocuPulse accepts `.pdf`, `.md`, and `.txt` uploads, enqueues prioritized background jobs in BullMQ with exponential backoff, splits text into overlapping chunks, streams live job progress via SSE, and powers tenant-isolated full-text search with MongoDB `$text` relevance scoring.

- **Live Interactive API Docs (Swagger):** https://docupulse-be.onrender.com/docs
- **Live Health Check (MongoDB + Redis):** https://docupulse-be.onrender.com/health

*(Hosted on Render's free tier — the first request after inactivity may take ~30–50 seconds to cold-start.)*

---

## Architecture

```mermaid
flowchart LR
  Client[Tenant Client] -->|POST /upload + x-tenant-id| API[NestJS Upload API]
  API -->|1. Save status: queued| Mongo[(MongoDB Atlas)]
  API -->|2. Enqueue Priority Job| BullMQ[(BullMQ + Upstash Redis)]
  BullMQ -->|Process PDF/MD/TXT| Worker[DocumentsProcessor]
  Worker -->|Overlapping Chunks| Mongo
  Worker -.->|EventEmitter Progress| SSE[GET /:id/progress SSE Stream]
  Client -->|GET /api/search?q=...| Search[MongoDB $text + tenantId]
```

---

## Core Engineering Highlights

- **Asynchronous BullMQ Pipeline:** Decouples heavy `pdf-parse` extraction and chunking from HTTP requests (`201` immediate response) with job priorities (`1–10`), exponential backoff retries (3 attempts), and stalled-job recovery tuned for serverless Redis.
- **Overlapping Text Chunker:** Normalizes whitespace and splits documents into `500`-character chunks with `80`-character overlap so context is never lost across chunk boundaries.
- **Real-Time SSE Progress Streaming:** `@Sse(':id/progress')` streams live ingestion stages (`15% → 50% → 80% → 100%` or `failed`) over standard HTTP using RxJS and `EventEmitter2`—no WebSocket boilerplate required.
- **Strict Multi-Tenant Search Isolation:** MongoDB `$text` index on `(content, filename)` combined with compound `{ tenantId, documentId, chunkIndex }` indexing ranks matches by `textScore` while isolating every tenant's data.
- **Tested & Containerized:** Jest unit tests for chunker boundaries, Supertest E2E suite, GitHub Actions CI, and multi-stage Alpine `Dockerfile`.

---

## API Endpoints

| Method | Path | Header / Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Live MongoDB Atlas and Upstash Redis health check |
| `POST` | `/api/documents/upload` | `x-tenant-id` | Upload `.pdf`, `.md`, or `.txt` (optional `priority`, `simulateFail`) |
| `GET` | `/api/documents` | `x-tenant-id` | List tenant documents (filter by `?status=`) |
| `GET` | `/api/documents/:id` | `x-tenant-id` | Get document status, progress, and chunk count |
| `GET` | `/api/documents/:id/progress` | `x-tenant-id` or `?tenantId=` | Stream live BullMQ progress via Server-Sent Events (SSE) |
| `POST` | `/api/documents/:id/retry` | `x-tenant-id` | Re-queue a failed BullMQ ingestion job |
| `GET` | `/api/documents/queue/stats` | Public | Inspect live BullMQ `waiting`, `active`, `completed`, `failed` counts |
| `GET` | `/api/search?q=...` | `x-tenant-id` | Tenant-isolated full-text search with `relevanceScore` and snippets |

---

## How to Test Live (Zero Setup via Swagger UI)

Open **https://docupulse-be.onrender.com/docs** and run this 2-minute walkthrough:

### 1. Upload & Chunk a Document (`tenant_alpha`)
1. Click **Authorize** (top right) → enter `tenant_alpha` → click **Authorize**.
2. Open **`POST /api/documents/upload`** → attach any `.md`, `.txt`, or `.pdf` file → click **Execute**.
3. Copy the returned **`documentId`**, then call **`GET /api/documents/{id}`** — within ~1–2 seconds, `status` transitions to `"completed"`, `progress: 100`, and `chunkCount > 0`.

### 2. Stream Progress via SSE (Browser Tab)
Open `https://docupulse-be.onrender.com/api/documents/<DOCUMENT_ID>/progress?tenantId=tenant_alpha` directly in a browser tab to watch live `data: {...}` SSE events.

### 3. Verify Search & Strict Tenant Isolation
1. With `tenant_alpha` authorized, call **`GET /api/search`** with `q` matching a word in your uploaded file → returns ranked chunks with `relevanceScore` and highlighted `snippet`.
2. Switch **Authorize** to `tenant_beta` and run the exact same search → returns `totalMatches: 0` (proving zero cross-tenant leakage).

### 4. Test BullMQ Retries & Manual Replay
Call **`POST /api/documents/upload`** with query param `simulateFail=true`, wait ~10 seconds for the 3 exponential retries to exhaust, confirm `status: "failed"` in **`GET /api/documents`**, and inspect **`GET /api/documents/queue/stats`**.

---

## Local Setup & Tests

```bash
git clone https://github.com/Harshil185/docupulse-be.git
cd docupulse-be
npm install
cp .env.example .env
# Add MongoDB Atlas MONGO_URI and Upstash REDIS_URL in .env

npm test
npm run test:e2e
npm run start:dev
```

### Run with Docker
```bash
docker build -t docupulse-be .
docker run -p 4004:4004 --env-file .env docupulse-be
```
