# anything-migration-kit (`anything-migrate`)

**Zero-dependency CLI toolkit to audit Anything (Create.xyz) exported projects and generate production deployment scaffolds for Vercel / Cloudflare Pages + Supabase.**

**零外部依赖 Node.js 迁移诊断与脚手架工具：30 秒内扫描 Anything (Create.xyz) 导出项目耦合点，量化评估迁移工作量，并自动生成 Vercel / Cloudflare Pages + Supabase 标准部署骨架。**

---

## Why This Exists / 背景痛点

Anything (formerly Create.xyz) announced it is winding down app building and hosting on **January 4**. Exporting your project ZIP only gives you raw source code—most full-stack apps still break locally or on Vercel because they silently rely on five managed platform couplings:

Anything（原 Create.xyz）宣布将于 **1 月 4 日** 停服。直接导出的 ZIP 源码包往往无法直接在 Vercel 或 Cloudflare Pages 上跑通，因为代码中隐含了五类平台托管耦合：

1. **Runtime & Auth Hooks (`utilities/runtime-helpers`, `useUser`, `@anything/sdk`, `x-create-session`)**
2. **Managed Postgres Helper (`app/api/utils/sql`, `ANYTHING_DATABASE_URL`, Neon bindings)**
3. **Built-in AI Proxy Endpoints (`/integrations/chat-gpt/*`, `/integrations/anthropic*`, `/integrations/dall-e`)**
4. **Blob Upload & Media CDN (`useUpload`, `/_create/api/upload`, `api.createanything.com/v1/blob`, `ucarecdn.com`)**
5. **Platform Environment Variables (`ANYTHING_*`, `CREATE_*`) & Missing RLS Policies**

`anything-migrate` scans your exported directory without running `npm install`, pinpoints every line that needs refactoring, estimates effort/pricing tier, and scaffolds a clean target configuration.

---

## Requirements / 运行环境

- **Node.js >= 20.0.0** (pure ESM `.mjs`, zero third-party `npm` dependencies)

---

## 30-Second Quickstart / 30 秒快速上手

### 1. Run Directly Without Heavy Install / 零安装直接运行

```bash
# Clone or download this repository, then run directly via Node:
node ./bin/anything-migrate.mjs --help

# Audit the included sample export (or your own exported Anything folder):
node ./bin/anything-migrate.mjs audit ./examples/sample-anything-app --out ./audit-output

# Machine-readable JSON + Markdown report:
node ./bin/anything-migrate.mjs audit ./examples/sample-anything-app --out ./audit-output --json

# Generate Vercel + Supabase (+ Cloudflare Pages guide) migration scaffold:
node ./bin/anything-migrate.mjs scaffold ./examples/sample-anything-app --out ./migration-scaffold
```

Optional global link / 可选全局安装命令：

```bash
npm link
anything-migrate audit /path/to/your-anything-export --out ./audit-out
anything-migrate scaffold /path/to/your-anything-export --out ./target-scaffold
```

---

## Example Output / 实测输出示例

Running `audit` against [`examples/sample-anything-app`](./examples/sample-anything-app):

```text
[anything-migrate] Audit Complete: clientpulse-ai-export
  Target:          .../examples/sample-anything-app
  Primary Stack:   Next.js (App Router)
  Routes:          2 page(s), 3 API endpoint(s)
  Database:        4 table(s)/model(s)
  Couplings:       41 hit(s) across 12 file(s) [sdk(8), auth(14), database(9), llm(2), storage(8)]
  Env Vars:        7 detected
  Complexity:      Complex (Score: 180)
  Est. Effort:     14–24h
  Suggested Tier:  Full-Stack Pro ($499)
  Report Written:  .../MIGRATION_AUDIT_REPORT.md
```

Running `scaffold` generates:

```text
migration-scaffold/
├── vercel.json                       # Next.js / Vite routing, security headers & function timeout
├── .env.example                      # Supabase URL/Keys, Pooler (:6543) + Direct (:5432), business & LLM keys
├── 24H_CUTOVER_CHECKLIST.md          # T-24h DNS TTL -> DB import -> Preview smoke -> Cutover + Cloudflare Pages guide
├── supabase/
│   └── migrations/
│       └── 0001_init.sql             # PostgreSQL DDL parsed from Prisma/SQL + RLS baseline + Storage bucket
└── templates/
    └── health-check.ts               # Drop-in /api/health endpoint checking env vars + Supabase Auth/REST health
```

---

## Anything -> Vercel / Cloudflare Pages + Supabase Replacement Table / 耦合替换对照表

| Coupling Layer / 耦合层 | Anything / Create.xyz Pattern | Target Replacement / 目标替换方案 |
| :--- | :--- | :--- |
| **Frontend Hosting & SSR** | Anything Managed Hosting | **Vercel** (`vercel.json` + Next.js App Router) or **Cloudflare Pages** (`@opennextjs/cloudflare` / `nodejs_compat`) |
| **Auth & Sessions** | `useUser()`, `getAnythingSession()`, `CREATE_AUTH_SECRET`, `x-create-session` | **Supabase Auth** (`@supabase/ssr` `createServerClient` + Next.js `middleware.ts`) |
| **Database & SQL** | `app/api/utils/sql`, `ANYTHING_DATABASE_URL`, `@neondatabase/serverless` | **Supabase Postgres**: `DATABASE_URL` (Pooler `:6543?pgbouncer=true`) + `DIRECT_URL` (`:5432`) + **RLS** |
| **AI / LLM Calls** | `/integrations/chat-gpt/*`, `/integrations/anthropic*`, `/integrations/dall-e` | Official **`openai`** / **`@anthropic-ai/sdk`** / **`@google/genai`** server route handlers |
| **File Uploads & CDN** | `useUpload()`, `/_create/api/upload`, `api.createanything.com/v1/blob`, `ucarecdn.com` | **Supabase Storage** (`createSignedUploadUrl` / public & private buckets) or **Cloudflare R2** |

---

## Complexity Tiers / 复杂度评级与标准交付档位

| Rating | Score Range | Est. Effort | Suggested Delivery Scope |
| :--- | :--- | :--- | :--- |
| **Simple** | `< 35` | `2–4h` | Basic (`$149`): Static/Vite/Light Next.js deploy, DNS + SSL + `/api/health` |
| **Medium** | `35–74` | `6–12h` | Standard (`$299`): Next.js + Supabase DB/Auth migration + up to 5 coupled routes |
| **Complex** | `>= 75` | `14–24h` | Full-Stack Pro (`$499`): Auth + Postgres/RLS + Storage assets + `/integrations/*` AI refactor + 24h cutover |

---

## Testing / 运行测试

```bash
npm test
```

## License

MIT
