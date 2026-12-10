import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CLI_PATH = path.join(ROOT_DIR, 'bin', 'anything-migrate.mjs');
const SAMPLE_APP_DIR = path.join(ROOT_DIR, 'examples', 'sample-anything-app');

function runCliProc(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
  });
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('CLI --help and --version return exit code 0 with usage info', () => {
  const helpRes = runCliProc(['--help']);
  assert.equal(helpRes.status, 0);
  assert.match(helpRes.stdout, /anything-migrate audit <target-dir>/);
  assert.match(helpRes.stdout, /anything-migrate scaffold <target-dir> --out <output-dir>/);
  assert.match(helpRes.stdout, /--json/);

  const verRes = runCliProc(['--version']);
  assert.equal(verRes.status, 0);
  assert.match(verRes.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('CLI handles invalid commands, missing args, and bad paths cleanly', () => {
  const missingCmd = runCliProc([]);
  assert.equal(missingCmd.status, 1);
  assert.match(missingCmd.stderr, /Missing subcommand/);

  const unknownCmd = runCliProc(['deploy', SAMPLE_APP_DIR]);
  assert.equal(unknownCmd.status, 1);
  assert.match(unknownCmd.stderr, /Unknown command/);

  const missingDir = runCliProc(['audit', path.join(ROOT_DIR, 'does-not-exist-xyz')]);
  assert.equal(missingDir.status, 1);
  assert.match(missingDir.stderr, /Target directory not found/);

  const fileAsTarget = runCliProc(['audit', path.join(ROOT_DIR, 'package.json')]);
  assert.equal(fileAsTarget.status, 1);
  assert.match(fileAsTarget.stderr, /not a directory/);

  const missingOut = runCliProc(['scaffold', SAMPLE_APP_DIR]);
  assert.equal(missingOut.status, 1);
  assert.match(missingOut.stderr, /requires --out/);
});

test('audit on sample-anything-app detects stack, routes, tables, all 5 coupling categories, env vars, and Complex tier', () => {
  const outDir = makeTempDir('amk-audit-');
  try {
    const humanRes = runCliProc(['audit', SAMPLE_APP_DIR, '--out', outDir]);
    assert.equal(humanRes.status, 0, humanRes.stderr);
    assert.match(humanRes.stdout, /Next\.js \(App Router\)/);
    assert.match(humanRes.stdout, /Complex/);
    assert.match(humanRes.stdout, /\$245/);

    const jsonRes = runCliProc(['audit', SAMPLE_APP_DIR, '--out', outDir, '--json']);
    assert.equal(jsonRes.status, 0, jsonRes.stderr);

    const parsed = JSON.parse(jsonRes.stdout);
    assert.equal(parsed.projectName, 'clientpulse-ai-export');
    assert.ok(parsed.frameworks.includes('nextjs-app-router'));
    assert.deepEqual(parsed.pageRoutes, ['/', '/dashboard']);
    assert.deepEqual(parsed.apiRoutes, ['/api/ai-summary', '/api/projects', '/api/upload']);

    const tableNames = parsed.tables.map((t) => t.tableName).sort();
    assert.deepEqual(tableNames, ['activity_logs', 'projects', 'upload_assets', 'users']);

    assert.deepEqual(parsed.activeCategories, ['sdk', 'auth', 'database', 'llm', 'storage']);

    const envNames = parsed.envVars.map((e) => e.name);
    for (const expectedVar of [
      'ANYTHING_DATABASE_URL',
      'ANYTHING_PROJECT_ID',
      'CREATE_AUTH_SECRET',
      'NEXT_PUBLIC_APP_URL',
      'RESEND_API_KEY',
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
    ]) {
      assert.ok(envNames.includes(expectedVar), `Missing env var ${expectedVar}`);
    }

    assert.equal(parsed.complexity.rating, 'Complex');
    assert.equal(parsed.complexity.recommendedTier.priceUsd, 245);
    assert.equal(parsed.complexity.estimatedHours.label, '14–24h');

    const reportPath = path.join(outDir, 'MIGRATION_AUDIT_REPORT.md');
    const jsonFilePath = path.join(outDir, 'audit.json');
    assert.ok(fs.existsSync(reportPath));
    assert.ok(fs.existsSync(jsonFilePath));

    const reportMd = fs.readFileSync(reportPath, 'utf8');
    assert.match(reportMd, /逐文件改造清单/);
    assert.match(reportMd, /替代映射表/);
    assert.match(reportMd, /src\/app\/api\/ai-summary\/route\.ts/);
    assert.match(reportMd, /\/integrations\/chat-gpt\/conversationgpt4/);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('complexity scorer calibrates Simple ($25) and Medium ($95) fixtures accurately', () => {
  const simpleDir = makeTempDir('amk-simple-');
  const simpleOut = makeTempDir('amk-simple-out-');
  const medDir = makeTempDir('amk-med-');
  const medOut = makeTempDir('amk-med-out-');

  try {
    // Minimal Vite + React app -> Simple ($149)
    fs.writeFileSync(
      path.join(simpleDir, 'package.json'),
      JSON.stringify({
        name: 'simple-landing',
        dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
        devDependencies: { vite: '^6.0.0' },
      })
    );
    fs.writeFileSync(path.join(simpleDir, 'index.html'), '<div id="root"></div>');
    fs.mkdirSync(path.join(simpleDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(simpleDir, 'src', 'App.tsx'),
      'export function App() { return <h1>Hello</h1>; }\n'
    );

    const simpleRes = runCliProc(['audit', simpleDir, '--out', simpleOut, '--json']);
    assert.equal(simpleRes.status, 0, simpleRes.stderr);
    const simpleAudit = JSON.parse(simpleRes.stdout);
    assert.equal(simpleAudit.primaryFramework, 'Vite + React');
    assert.equal(simpleAudit.complexity.rating, 'Simple');
    assert.equal(simpleAudit.complexity.recommendedTier.priceUsd, 25);

    // Moderate Next.js app with Auth + DB table + 1 API route -> Medium ($299)
    fs.writeFileSync(
      path.join(medDir, 'package.json'),
      JSON.stringify({
        name: 'medium-app',
        dependencies: { next: '15.0.0', react: '^19.0.0' },
      })
    );
    fs.mkdirSync(path.join(medDir, 'src', 'app', 'api', 'items'), { recursive: true });
    fs.mkdirSync(path.join(medDir, 'prisma'), { recursive: true });
    fs.writeFileSync(
      path.join(medDir, 'prisma', 'schema.prisma'),
      'model Item {\n  id String @id @default(cuid())\n  title String\n}\n'
    );
    fs.writeFileSync(
      path.join(medDir, 'src', 'app', 'page.tsx'),
      "import { useUser } from '@/utilities/runtime-helpers';\nexport default function Home() { const { data } = useUser(); return <div />; }\n"
    );
    fs.writeFileSync(
      path.join(medDir, 'src', 'app', 'api', 'items', 'route.ts'),
      "export async function GET() { const db = process.env.ANYTHING_DATABASE_URL; return Response.json({ ok: Boolean(db) }); }\n"
    );

    const medRes = runCliProc(['audit', medDir, '--out', medOut, '--json']);
    assert.equal(medRes.status, 0, medRes.stderr);
    const medAudit = JSON.parse(medRes.stdout);
    assert.equal(medAudit.complexity.rating, 'Medium');
    assert.equal(medAudit.complexity.recommendedTier.priceUsd, 95);
  } finally {
    fs.rmSync(simpleDir, { recursive: true, force: true });
    fs.rmSync(simpleOut, { recursive: true, force: true });
    fs.rmSync(medDir, { recursive: true, force: true });
    fs.rmSync(medOut, { recursive: true, force: true });
  }
});

test('scaffold generates complete Vercel + Supabase + Cloudflare Pages deployment files', () => {
  const scaffoldDir = makeTempDir('amk-scaffold-');
  const viteDir = makeTempDir('amk-vite-src-');
  const viteScaffoldDir = makeTempDir('amk-vite-out-');

  try {
    const res = runCliProc(['scaffold', SAMPLE_APP_DIR, '--out', scaffoldDir]);
    assert.equal(res.status, 0, res.stderr);

    const vercelPath = path.join(scaffoldDir, 'vercel.json');
    const sqlPath = path.join(scaffoldDir, 'supabase', 'migrations', '0001_init.sql');
    const envPath = path.join(scaffoldDir, '.env.example');
    const healthPath = path.join(scaffoldDir, 'templates', 'health-check.ts');
    const checklistPath = path.join(scaffoldDir, '24H_CUTOVER_CHECKLIST.md');

    for (const filePath of [vercelPath, sqlPath, envPath, healthPath, checklistPath]) {
      assert.ok(fs.existsSync(filePath), `Expected file missing: ${filePath}`);
      assert.ok(fs.readFileSync(filePath, 'utf8').trim().length > 0, `Empty file: ${filePath}`);
    }

    const vercelCfg = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
    assert.equal(vercelCfg.framework, 'nextjs');
    assert.ok(Array.isArray(vercelCfg.headers) && vercelCfg.headers.length >= 2);
    assert.ok(vercelCfg.functions['src/app/api/**/*.ts']);

    const sql = fs.readFileSync(sqlPath, 'utf8');
    assert.match(sql, /CREATE EXTENSION IF NOT EXISTS pgcrypto;/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\."users"/);
    assert.match(sql, /DEFAULT gen_random_uuid\(\)::text/);
    assert.match(sql, /DEFAULT NOW\(\)/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS activity_logs/);
    assert.match(sql, /ALTER TABLE public\."users" ENABLE ROW LEVEL SECURITY;/);
    assert.match(sql, /INSERT INTO storage\.buckets/);

    const envExample = fs.readFileSync(envPath, 'utf8');
    assert.match(envExample, /NEXT_PUBLIC_SUPABASE_URL=/);
    assert.match(envExample, /NEXT_PUBLIC_SUPABASE_ANON_KEY=/);
    assert.match(envExample, /SUPABASE_SERVICE_ROLE_KEY=/);
    assert.match(envExample, /DATABASE_URL=.*:6543/);
    assert.match(envExample, /DIRECT_URL=.*:5432/);
    assert.match(envExample, /OPENAI_API_KEY=/);
    assert.match(envExample, /ANTHROPIC_API_KEY=/);
    assert.match(envExample, /STRIPE_SECRET_KEY=/);
    assert.match(envExample, /LEGACY_RETIRE_ANYTHING_DATABASE_URL/);

    const healthTs = fs.readFileSync(healthPath, 'utf8');
    assert.match(healthTs, /export async function GET\(\): Promise<Response>/);
    assert.match(healthTs, /\/auth\/v1\/health/);
    assert.match(healthTs, /STRIPE_SECRET_KEY/);

    const checklist = fs.readFileSync(checklistPath, 'utf8');
    assert.match(checklist, /TTL to 60s/);
    assert.match(checklist, /Cloudflare Pages/);
    assert.match(checklist, /nodejs_compat/);
    assert.match(checklist, /Instant Rollback/);

    // Verify Vite fallback scaffold generates Vite vercel.json and starter SQL table
    fs.writeFileSync(
      path.join(viteDir, 'package.json'),
      JSON.stringify({ name: 'vite-only', dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^6.0.0' } })
    );
    fs.writeFileSync(path.join(viteDir, 'index.html'), '<div id="root"></div>');
    const viteRes = runCliProc(['scaffold', viteDir, '--out', viteScaffoldDir]);
    assert.equal(viteRes.status, 0, viteRes.stderr);

    const viteVercel = JSON.parse(fs.readFileSync(path.join(viteScaffoldDir, 'vercel.json'), 'utf8'));
    assert.equal(viteVercel.framework, 'vite');
    assert.equal(viteVercel.outputDirectory, 'dist');
    const viteSql = fs.readFileSync(path.join(viteScaffoldDir, 'supabase', 'migrations', '0001_init.sql'), 'utf8');
    assert.match(viteSql, /CREATE TABLE IF NOT EXISTS public\."app_profiles"/);
  } finally {
    fs.rmSync(scaffoldDir, { recursive: true, force: true });
    fs.rmSync(viteDir, { recursive: true, force: true });
    fs.rmSync(viteScaffoldDir, { recursive: true, force: true });
  }
});

function buildTestZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const item of entries) {
    const nameBuf = Buffer.from(item.name, 'utf8');
    const rawBuf = Buffer.from(item.content, 'utf8');
    const method = item.deflate ? 8 : 0;
    const payload = item.deflate ? zlib.deflateRawSync(rawBuf) : rawBuf;

    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0);
    loc.writeUInt16LE(20, 4);
    loc.writeUInt16LE(method, 8);
    loc.writeUInt32LE(payload.length, 18);
    loc.writeUInt32LE(rawBuf.length, 22);
    loc.writeUInt16LE(nameBuf.length, 26);
    localParts.push(loc, nameBuf, payload);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(method, 10);
    cen.writeUInt32LE(payload.length, 20);
    cen.writeUInt32LE(rawBuf.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    centralParts.push(cen, nameBuf);

    offset += loc.length + nameBuf.length + payload.length;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

test('browser ZIP reader unpacks Deflate archives, strips wrapper folder & __MACOSX, and audits cleanly', async () => {
  const { readZipArchive } = await import('../web/zip-reader.mjs');
  const { analyzeVirtualProject } = await import('../src/core.mjs');
  const { scoreAudit } = await import('../src/scorer.mjs');

  const zipBuf = buildTestZip([
    { name: '__MACOSX/._package.json', content: 'junk', deflate: false },
    {
      name: 'my-export/package.json',
      content: JSON.stringify({ name: 'zipped-demo', dependencies: { next: '15.0.0', react: '^19.0.0' } }),
      deflate: true,
    },
    {
      name: 'my-export/src/app/page.tsx',
      content: "import { useUser } from '@/utilities/runtime-helpers';\nexport default function Home() { return <div />; }\n",
      deflate: true,
    },
    {
      name: 'my-export/src/app/api/chat/route.ts',
      content: "export async function POST() { return fetch('/integrations/chat-gpt/conversationgpt4'); }\n",
      deflate: false,
    },
    {
      name: 'my-export/public/logo.png',
      content: 'binary-placeholder',
      deflate: false,
    },
  ]);

  const files = await readZipArchive(zipBuf);
  const relPaths = files.map((f) => f.relPath);
  assert.ok(relPaths.includes('package.json'), 'Expected single top-level wrapper folder to be stripped');
  assert.ok(!relPaths.some((p) => p.includes('__MACOSX')), 'Expected __MACOSX noise to be filtered out');

  const scan = analyzeVirtualProject({ projectName: 'zipped-demo', files });
  const audit = scoreAudit(scan);
  assert.equal(audit.primaryFramework, 'Next.js (App Router)');
  assert.deepEqual(audit.apiRoutes, ['/api/chat']);
  assert.ok(audit.activeCategories.includes('sdk'));
  assert.ok(audit.activeCategories.includes('auth'));
  assert.ok(audit.activeCategories.includes('llm'));
});

test('browser sample-data matches sample-anything-app audit parity and _site Pages bundle imports cleanly', async () => {
  const { SAMPLE_PROJECT_FILES, SAMPLE_PROJECT_NAME } = await import('../web/sample-data.mjs');
  const { analyzeVirtualProject } = await import('../src/core.mjs');
  const { scoreAudit } = await import('../src/scorer.mjs');
  const { renderAuditMarkdown } = await import('../src/report.mjs');

  const scan = analyzeVirtualProject({
    projectName: SAMPLE_PROJECT_NAME,
    targetDir: `${SAMPLE_PROJECT_NAME} (browser-local)`,
    files: SAMPLE_PROJECT_FILES,
  });
  const audit = scoreAudit(scan);

  assert.deepEqual(audit.pageRoutes, ['/', '/dashboard']);
  assert.deepEqual(audit.apiRoutes, ['/api/ai-summary', '/api/projects', '/api/upload']);
  assert.deepEqual(
    audit.tables.map((t) => t.tableName).sort(),
    ['activity_logs', 'projects', 'upload_assets', 'users']
  );
  assert.deepEqual(audit.activeCategories, ['sdk', 'auth', 'database', 'llm', 'storage']);
  assert.equal(audit.complexity.rating, 'Complex');
  assert.equal(audit.complexity.recommendedTier.priceUsd, 245);
  const md = renderAuditMarkdown(audit);
  assert.match(md, /Full-Stack Pro \(\$245\)/);

  // Verify Pages workflow relative import rewrite compiles cleanly
  const siteDir = makeTempDir('amk-site-');
  try {
    fs.mkdirSync(path.join(siteDir, 'src'), { recursive: true });
    for (const f of ['index.html', 'styles.css', 'app.mjs', 'zip-reader.mjs', 'sample-data.mjs']) {
      fs.copyFileSync(path.join(ROOT_DIR, 'web', f), path.join(siteDir, f));
    }
    for (const f of ['core.mjs', 'scorer.mjs', 'report.mjs']) {
      fs.copyFileSync(path.join(ROOT_DIR, 'src', f), path.join(siteDir, 'src', f));
    }
    for (const f of ['app.mjs', 'zip-reader.mjs']) {
      const p = path.join(siteDir, f);
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replaceAll("'../src/", "'./src/"), 'utf8');
    }
    const zipReaderSite = await import(path.join(siteDir, 'zip-reader.mjs'));
    assert.equal(typeof zipReaderSite.readZipArchive, 'function');
  } finally {
    fs.rmSync(siteDir, { recursive: true, force: true });
  }
});
