# anything-migration-kit (`anything-migrate`)

**Zero-dependency CLI & local browser auditor for Anything (Create.xyz) exports — diagnose broken platform couplings in 30 seconds and scaffold production deployments for Vercel / Cloudflare Pages + Supabase.**

**零外部依赖迁移诊断与脚手架工具：支持浏览器免安装拖拽 `.zip` 在线体检或纯 Node.js CLI 30 秒扫描 Anything (Create.xyz) 导出项目，生成 Vercel / Cloudflare Pages + Supabase 标准部署骨架。**

---

> **No Node.js? Drag & Drop Your `.zip` in the Browser (100% Local):**  
> 👉 **[https://tomphere.github.io/anything-migration-kit/](https://tomphere.github.io/anything-migration-kit/)** — Your code never leaves your device.  
> **不想装 Node.js？点这里直接浏览器拖拽 `.zip` 在线体检（纯本地运行、代码不上传服务器）**：**[https://tomphere.github.io/anything-migration-kit/](https://tomphere.github.io/anything-migration-kit/)**
>
> **Need a Turnkey 24h Migration Before the Dec 11 Editor Freeze / Jan 4 Shutdown?**  
> 👉 **[24h Migration Audit ($25) & Full-Stack Rescue on Fiverr (@blueoceanstarx)](https://www.fiverr.com/blueoceanstarx)**

---

## Why This Exists / 背景痛点

Anything (formerly Create.xyz) is freezing its app editor on **December 11** and shutting down hosting on **January 4**. Exporting your project ZIP only gives you raw source code—most full-stack apps still break locally or on Vercel because they silently rely on five managed platform couplings:

Anything（原 Create.xyz）将于 **12 月 11 日冻结编辑器**、**1 月 4 日全面停服托管**。直接导出的 ZIP 源码包往往无法直接在 Vercel 或 Cloudflare Pages 上跑通，因为代码中隐含了五类平台托管耦合：

1. **Runtime & Auth Hooks (`utilities/runtime-helpers`, `useUser`, `@anything/sdk`, `x-create-session`)**
2. **Managed Postgres Helper (`app/api/utils/sql`, `ANYTHING_DATABASE_URL`, Neon bindings)**
3. **Built-in AI Proxy Endpoints (`/integrations/chat-gpt/*`, `/integrations/anthropic*`, `/integrations/dall-e`)**
4. **Blob Upload & Media CDN (`useUpload`, `/_create/api/upload`, `api.createanything.com/v1/blob`, `ucarecdn.com`)**
5. **Platform Environment Variables (`ANYTHING_*`, `CREATE_*`) & Missing RLS Policies**

`anything-migrate` scans your exported directory (or `.zip` in the browser) without running `npm install`, pinpoints every line that needs refactoring, estimates effort/package tier, and scaffolds a clean target configuration.

---

## Option A: Browser Auditor (Zero Install) / 浏览器免装直接体检

1. Open **[https://tomphere.github.io/anything-migration-kit/](https://tomphere.github.io/anything-migration-kit/)**
2. Drag & drop your exported `.zip` (or select your unzipped project folder, or click **Load Sample Anything Export**)
3. Download `MIGRATION_AUDIT_REPORT.md` directly from your browser

---

## Option B: Node.js CLI Quickstart / 命令行 30 秒上手

- **Requirement:** **Node.js >= 20.0.0** (pure ESM `.mjs`, zero third-party `npm` dependencies)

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
  Suggested Tier:  Full-Stack Pro ($245)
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

## Complexity Tiers & Turnkey Migration Options / 复杂度评级与标准交付档位

Want us to run the audit and execute the full migration into your own accounts before Jan 4? View packages on **[Fiverr (@blueoceanstarx)](https://www.fiverr.com/blueoceanstarx)**:

| Rating | Score Range | Est. Effort | Turnkey Delivery Scope |
| :--- | :--- | :--- | :--- |
| **Simple** | `< 35` | `2–4h` | **Basic Audit (`$25`, 1 day)**: Full code & DB audit report, coupling list, SQL/env checklist & migration roadmap |
| **Medium** | `35–74` | `6–12h` | **Standard (`$95`, 2 days)**: Clean Vercel/Cloudflare deploy, Supabase Postgres schema/data import, Auth wiring & `/api/health` |
| **Complex** | `>= 75` | `14–24h` | **Full-Stack Pro (`$245`, 3 days)**: Full Auth + Postgres/RLS + Storage/CDN mirror + `/integrations/*` AI SDK refactor + 24h DNS cutover |

---

## Testing / 运行测试

```bash
npm test
```

## License

MIT
