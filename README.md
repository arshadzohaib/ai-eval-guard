# AI Eval Guard

**Evaluate, compare, and regression-test LLM prompts and models side by side — with automated LLM-as-a-Judge grading, hallucination detection, and exact token/cost telemetry.**

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-059669?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js 22](https://img.shields.io/badge/Node.js-22%20LTS-047857?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Deploy%20on%20Vercel%20%2B%20Render-059669?style=flat-square)](#-free-tier-deployment-neon--upstash--render--vercel)

> **Live Demo:** _[Add your deployed Vercel URL here once deployed]_

---

## Key Features

- **Side-by-Side Prompt & Model Regression Testing:** Compare any two persisted runs (**Version A Baseline** vs. **Version B Candidate**) across accuracy, latency, cost, and hallucinations with automatic regression verdicts (`passed`, `improved`, `regression`, `both_failed`).
- **Zod-Validated LLM-as-a-Judge:** Scores every test case (`0.0–1.0`), evaluates policy adherence against grounding context, flags hallucinations, and returns structured human-readable reasoning with automatic JSON fence stripping and retry fallback.
- **Bounded-Concurrency Eval Engine:** Runs benchmark suites in parallel using `p-limit` + `Promise.allSettled` so single-case timeouts or provider blips never crash an evaluation run.
- **Unified `llmClient` + Token & Cost Telemetry:** Single strictly typed wrapper for **Google Gemini** (`@google/genai`, default `gemini-3.8-flash`) and **Mistral AI** (`@mistralai/mistralai`, default `mistral-small-latest`) with exact latency timing, token counts, and 6-decimal USD cost math.
- **Redis Guardrails:** 24-hour SHA-256 response caching (sub-5ms cache hits that protect free-tier quotas) plus a Redis sorted-set sliding-window rate limiter (`X-RateLimit-Limit` / `X-RateLimit-Remaining`, HTTP `429`).
- **Zero-Setup Seeded Demo:** Automatically runs idempotent PostgreSQL migrations and seeds the 15-case **Customer Support Triage Benchmark** (refund policy traps, expired reset tokens, `#INV-2041` double-billing escalation, UK/EU shipping rules, discount stacking, and hallucination traps) on startup.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Language** | TypeScript (strict mode across backend & frontend) |
| **Runtime & API** | Node.js 22 LTS, Express, Zod validation |
| **Database** | PostgreSQL 16 (`pg` with strictly parameterized SQL queries) |
| **Cache & Rate Limit** | Redis 7 (`ioredis`) |
| **LLM Providers** | `@google/genai` (`gemini-3.8-flash`), `@mistralai/mistralai` (`mistral-small-latest`) |
| **Concurrency** | `p-limit` + `Promise.allSettled` |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, `lucide-react` |
| **Containerization** | Docker & Docker Compose (`node:22-alpine`, `postgres:16-alpine`, `redis:7-alpine`, `nginx:1.27-alpine`) |

---

## Architecture

```mermaid
flowchart LR
    UI["React + Vite Dashboard\n(Tailwind CSS + Recharts)"] -->|REST JSON| API["Express + TypeScript API\n(Zod + Sliding-Window Rate Limit)"]
    API --> Runner["Parallel Eval Runner\n(p-limit + Promise.allSettled)"]
    Runner --> Judge["LLM-as-a-Judge\n(Strict JSON + Zod)"]
    Runner --> Client["Unified llmClient\n(Tokens, Latency, Cost)"]
    Judge --> Client
    Client --> LLMs["Gemini (@google/genai)\nMistral (@mistralai/mistralai)"]
    Client --> Redis["Redis 7 (ioredis)\n24h SHA-256 Cache & Rate Limits"]
    API --> Postgres["PostgreSQL 16 (pg)\nParameterized SQL"]
    Runner --> Postgres
```

For full schema details and phase-by-phase design decisions, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Quickstart (Local Docker)

1. **Clone the repository and configure environment variables:**
   ```bash
   git clone <your-repo-url>
   cd AI-EVAL-GUARD
   cp .env.example .env
   ```
   Open `.env` and add your `GEMINI_API_KEY` (and optionally `MISTRAL_API_KEY`).

2. **Build and start the full stack:**
   ```bash
   docker compose up --build
   ```
   PostgreSQL migrations and the 15-case **Customer Support Triage Benchmark** seed run automatically on backend startup.

3. **Open the app & verify health:**
   - **Dashboard:** http://localhost:5173
   - **API Health Check:** http://localhost:4000/health → `{"status":"ok","postgres":"connected","redis":"connected"}`
   - **Seeded Datasets API:** http://localhost:4000/api/datasets

---
