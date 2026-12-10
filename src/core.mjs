export const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '.next',
  'dist',
  'build',
  '.turbo',
  '.vercel',
  'coverage',
  '.expo',
  '.cache',
  '__MACOSX',
]);

export const SCANNABLE_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.mjs',
  '.cjs',
  '.prisma',
  '.sql',
]);

export const ENV_TEMPLATE_BASENAMES = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
]);

const NOISE_ENV_VARS = new Set([
  'NODE_ENV',
  'PORT',
  'HOST',
  'CI',
  'TZ',
  'VERCEL',
  'VERCEL_ENV',
  'VERCEL_URL',
  'VERCEL_REGION',
  'NEXT_RUNTIME',
  'PWD',
  'HOME',
  'PATH',
]);

export const COUPLING_RULES = [
  {
    ruleId: 'sdk-anything-pkg',
    category: 'sdk',
    label: 'Anything / Create.xyz proprietary package import',
    regex: /@anything\/[a-z0-9_-]+|@createxyz\/[a-z0-9_-]+|@create\/[a-z0-9_-]+/i,
    severity: 'high',
    replacement: 'Replace proprietary SDK imports with standard @supabase/supabase-js and Next.js/Web APIs.',
  },
  {
    ruleId: 'sdk-runtime-helpers',
    category: 'sdk',
    label: 'Create.xyz / Anything runtime-helpers module',
    regex: /runtime-helpers(?:\.(?:js|jsx|ts|tsx|mjs))?/i,
    severity: 'high',
    replacement: 'Split utilities/runtime-helpers into Supabase Auth context and Supabase Storage client helpers.',
  },
  {
    ruleId: 'sdk-create-domain',
    category: 'sdk',
    label: 'Platform runtime URL or /_create/ endpoint',
    regex: /https?:\/\/[^\s'"]*(?:createanything\.com|create\.xyz)|\/_create\//i,
    severity: 'high',
    replacement: 'Replace platform-hosted URLs and /_create/* internal endpoints with app-owned API routes or Supabase endpoints.',
  },
  {
    ruleId: 'auth-use-user-hook',
    category: 'auth',
    label: 'Platform useUser / useAuth hook usage',
    regex: /\b(?:useUser|useAuth)\b/,
    severity: 'high',
    replacement: 'Migrate to @supabase/ssr browser/server client auth session hooks (supabase.auth.getUser / onAuthStateChange).',
  },
  {
    ruleId: 'auth-session-helper',
    category: 'auth',
    label: 'Platform session header or auth package',
    regex: /getAnythingSession|@auth\/create|x-create-session|x-create-user|CREATE_AUTH_SECRET|ANYTHING_AUTH/i,
    severity: 'high',
    replacement: 'Verify requests with Supabase Auth middleware (createServerClient + supabase.auth.getUser) instead of platform session headers.',
  },
  {
    ruleId: 'db-utils-sql',
    category: 'database',
    label: 'Platform utils/sql database helper import',
    regex: /(?:app\/api\/utils\/sql|@\/(?:app\/api\/)?utils\/sql|['"].*\/utils\/sql['"])/,
    severity: 'high',
    replacement: 'Point database client to Supabase Postgres DATABASE_URL (Transaction Pooler :6543) using postgres.js, pg, or Prisma.',
  },
  {
    ruleId: 'db-sql-tagged-template',
    category: 'database',
    label: 'Tagged sql`` template query execution',
    regex: /\bsql`[\s\S]*?(?:SELECT|INSERT|UPDATE|DELETE|CREATE|WITH)/i,
    severity: 'medium',
    replacement: 'Verify sql`` helper reads process.env.DATABASE_URL with SSL enabled for Supabase Postgres and respects RLS or server-only execution.',
  },
  {
    ruleId: 'db-platform-env',
    category: 'database',
    label: 'Anything / Create managed database URL or Neon coupling',
    regex: /ANYTHING_DATABASE_URL|CREATE_DATABASE_URL|@neondatabase\/serverless/,
    severity: 'high',
    replacement: 'Replace ANYTHING_DATABASE_URL / Neon serverless driver with Supabase DATABASE_URL & DIRECT_URL.',
  },
  {
    ruleId: 'llm-integrations-proxy',
    category: 'llm',
    label: 'Anything / Create /integrations/* AI proxy endpoint',
    regex: /\/integrations\/(?:chat-gpt|anthropic(?:-claude)?|dall-e|google-gemini|perplexity|[^\s'"]+)/i,
    severity: 'high',
    replacement: 'Replace /integrations/* proxy calls with direct official OpenAI / Anthropic / Gemini SDK calls using server-side API keys.',
  },
  {
    ruleId: 'llm-anything-ai',
    category: 'llm',
    label: 'Anything AI SDK or key reference',
    regex: /@anything\/ai|ANYTHING_AI_KEY/i,
    severity: 'high',
    replacement: 'Migrate to official provider SDKs (openai, @anthropic-ai/sdk) or Vercel AI SDK with OPENAI_API_KEY / ANTHROPIC_API_KEY.',
  },
  {
    ruleId: 'storage-use-upload',
    category: 'storage',
    label: 'Platform useUpload hook or upload proxy endpoint',
    regex: /\buseUpload\b|\/_create\/api\/upload|api\.createanything\.com\/v1\/blob/i,
    severity: 'high',
    replacement: 'Replace useUpload and /_create/api/upload with Supabase Storage signed upload URLs or supabase.storage.from(bucket).upload().',
  },
  {
    ruleId: 'storage-hosted-assets',
    category: 'storage',
    label: 'Platform-hosted media CDN (ucarecdn.com / createusercontent.com)',
    regex: /ucarecdn\.com|createusercontent\.com|@anything\/storage|@createxyz\/storage/i,
    severity: 'medium',
    replacement: 'Mirror existing media assets into a Supabase Storage bucket and update next.config images.remotePatterns.',
  },
];

export function posixBasename(relPath) {
  const idx = relPath.lastIndexOf('/');
  return idx === -1 ? relPath : relPath.slice(idx + 1);
}

export function posixExtname(relPath) {
  const base = posixBasename(relPath);
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot);
}

export function shouldSkipPath(relPath) {
  const clean = String(relPath || '').replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/^\/+/, '');
  if (!clean) return true;
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) return true;
  const base = parts[parts.length - 1];
  if (base === '.DS_Store') return true;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (IGNORED_DIRS.has(parts[i]) || parts[i].startsWith('.tmp-test')) {
      return true;
    }
  }
  return false;
}

export function normalizeVirtualPaths(entries) {
  const cleaned = [];
  for (const entry of entries) {
    const raw = String(entry.relPath || '').replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/^\/+/, '');
    if (!raw || raw.endsWith('/')) continue;
    if (shouldSkipPath(raw)) continue;
    cleaned.push({ relPath: raw, content: entry.content ?? null });
  }

  // Strip a single shared top-level wrapper folder (common in downloaded ZIP exports)
  if (cleaned.length > 0) {
    const firstParts = cleaned[0].relPath.split('/');
    if (firstParts.length > 1) {
      const candidateRoot = firstParts[0];
      const allInsideRoot = cleaned.every((item) => item.relPath.startsWith(`${candidateRoot}/`));
      if (allInsideRoot) {
        const prefixLen = candidateRoot.length + 1;
        for (const item of cleaned) {
          item.relPath = item.relPath.slice(prefixLen);
        }
      }
    }
  }

  cleaned.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return cleaned;
}

export function shouldScanText(relPath) {
  const base = posixBasename(relPath);
  if (ENV_TEMPLATE_BASENAMES.has(base)) return true;
  if (base === 'package.json') return true;
  if (/^next\.config\./.test(base) || /^vite\.config\./.test(base)) return true;
  return SCANNABLE_EXTENSIONS.has(posixExtname(relPath));
}

function parseJsonSafe(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  try {
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}

function toSnakeCase(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

function pluralizeTableName(snakeName) {
  if (snakeName.endsWith('s')) return snakeName;
  if (snakeName.endsWith('y') && !/[aeiou]y$/.test(snakeName)) {
    return `${snakeName.slice(0, -1)}ies`;
  }
  return `${snakeName}s`;
}

function normalizeNextAppRoute(relPath) {
  const withoutSrc = relPath.replace(/^src\//, '');
  const route = withoutSrc
    .replace(/^app/, '')
    .replace(/\/(?:page|route)\.[^/]+$/, '')
    .replace(/\/\([^)]+\)/g, '');
  if (!route) return '/';
  return route.startsWith('/') ? route : `/${route}`;
}

function normalizeNextPagesRoute(relPath) {
  const withoutSrc = relPath.replace(/^src\//, '');
  const route = withoutSrc
    .replace(/^pages/, '')
    .replace(/\.(?:js|jsx|ts|tsx|mjs)$/, '')
    .replace(/\/index$/, '');
  if (!route) return '/';
  return route.startsWith('/') ? route : `/${route}`;
}

function extractPrismaDefault(rest) {
  const idx = rest.indexOf('@default(');
  if (idx === -1) return null;
  let depth = 0;
  const start = idx + '@default('.length;
  for (let i = start; i < rest.length; i += 1) {
    const ch = rest[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      if (depth === 0) {
        return rest.slice(start, i).trim();
      }
      depth -= 1;
    }
  }
  return null;
}

function parsePrismaSchema(content, relPath) {
  const models = [];
  const modelRegex = /model\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{([\s\S]*?)\}/g;
  let match;

  while ((match = modelRegex.exec(content)) !== null) {
    const modelName = match[1];
    const body = match[2];
    let mappedTable = null;
    const fields = [];

    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//')) continue;

      const mapMatch = line.match(/@@map\(["']([^"']+)["']\)/);
      if (mapMatch) {
        mappedTable = mapMatch[1];
        continue;
      }
      if (line.startsWith('@@')) continue;

      const fieldMatch = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z_][A-Za-z0-9_]*)(\[\]|\?)?(.*)$/);
      if (!fieldMatch) continue;

      const [, fieldName, fieldType, modifier = '', rest = ''] = fieldMatch;
      if (modifier === '[]' || /@relation\b/.test(rest)) {
        continue;
      }

      const columnMap = rest.match(/@map\(["']([^"']+)["']\)/);
      const defaultExpr = extractPrismaDefault(rest);

      fields.push({
        name: fieldName,
        columnName: columnMap ? columnMap[1] : toSnakeCase(fieldName),
        type: fieldType,
        isOptional: modifier === '?',
        isId: /@id\b/.test(rest),
        isUnique: /@unique\b/.test(rest),
        isUpdatedAt: /@updatedAt\b/.test(rest),
        defaultExpr,
      });
    }

    const tableName = mappedTable ?? pluralizeTableName(toSnakeCase(modelName));
    models.push({
      source: 'prisma',
      file: relPath,
      modelName,
      tableName,
      fields,
    });
  }

  return models;
}

function parseDrizzleTables(content, relPath) {
  if (!content.includes('drizzle-orm')) return [];
  const tables = [];
  const regex = /(?:pgTable|sqliteTable|mysqlTable)\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    tables.push({
      source: 'drizzle',
      file: relPath,
      modelName: match[1],
      tableName: match[1],
      fields: [],
    });
  }
  return tables;
}

function parseSqlTables(content, relPath) {
  const tables = [];
  const regex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:["`]?public["`]?\.)?["`]?([A-Za-z_][A-Za-z0-9_]*)["`]?\s*\(([\s\S]*?)\)\s*;/gi;
  let match;
  while ((match = regex.exec(content)) !== null) {
    tables.push({
      source: 'sql',
      file: relPath,
      modelName: match[1],
      tableName: match[1],
      rawStatement: match[0].trim(),
      fields: [],
    });
  }
  return tables;
}

function classifyEnvVar(name) {
  if (/^(?:ANYTHING_|CREATE_)/i.test(name)) return 'platform_coupled';
  if (/^(?:NEXT_PUBLIC_|VITE_|EXPO_PUBLIC_)/.test(name)) return 'public_client';
  return 'server_secret';
}

function addEnvReference(envMap, name, relPath) {
  if (!name || NOISE_ENV_VARS.has(name)) return;
  if (!envMap.has(name)) {
    envMap.set(name, {
      name,
      classification: classifyEnvVar(name),
      files: new Set(),
    });
  }
  envMap.get(name).files.add(relPath);
}

function extractEnvReferences(content, relPath, envMap) {
  const base = posixBasename(relPath);
  if (ENV_TEMPLATE_BASENAMES.has(base)) {
    for (const rawLine of content.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx > 0) {
        const key = line.slice(0, eqIdx).trim();
        if (/^[A-Z_][A-Z0-9_]*$/.test(key)) {
          addEnvReference(envMap, key, relPath);
        }
      }
    }
    return;
  }

  const patterns = [
    /process\.env\.([A-Z_][A-Z0-9_]*)/g,
    /process\.env\[['"]([A-Z_][A-Z0-9_]*)['"]\]/g,
    /import\.meta\.env\.([A-Z_][A-Z0-9_]*)/g,
    /\benv\(\s*['"]([A-Z_][A-Z0-9_]*)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    let m;
    while ((m = pattern.exec(content)) !== null) {
      addEnvReference(envMap, m[1], relPath);
    }
  }
}

function detectFrameworks(allRelPaths, deps, filesByPath) {
  const frameworks = new Set();
  const hasNextConfig = allRelPaths.some((p) => /^next\.config\./.test(posixBasename(p)));
  const hasAppRouterFiles = allRelPaths.some((p) =>
    /^(?:src\/)?app\/(?:.*\/)?(?:page|layout|route)\.(?:js|jsx|ts|tsx|mjs)$/.test(p)
  );
  const hasPagesRouterFiles = allRelPaths.some((p) =>
    /^(?:src\/)?pages\/.*\.(?:js|jsx|ts|tsx|mjs)$/.test(p)
  );
  const hasViteConfig = allRelPaths.some((p) => /^vite\.config\./.test(posixBasename(p)));

  if ((deps.next || hasNextConfig) && hasAppRouterFiles) {
    frameworks.add('nextjs-app-router');
  } else if ((deps.next || hasNextConfig) && hasPagesRouterFiles) {
    frameworks.add('nextjs-pages-router');
  } else if (deps.next || hasNextConfig) {
    frameworks.add('nextjs');
  }

  if (deps.vite || hasViteConfig) {
    frameworks.add('vite');
  }
  if (deps['react-router'] || deps['@react-router/dev'] || allRelPaths.some((p) => p.endsWith('react-router.config.ts'))) {
    frameworks.add('react-router');
  }
  if (deps.react || allRelPaths.some((p) => /\.(?:jsx|tsx)$/.test(p))) {
    frameworks.add('react');
  }

  const appJsonEntry = filesByPath.get('app.json');
  const appJson = appJsonEntry ? parseJsonSafe(appJsonEntry.content) : null;
  if (deps.expo || deps['react-native'] || Boolean(appJson?.expo)) {
    frameworks.add('expo');
  }
  if (deps.hono) {
    frameworks.add('hono');
  }

  let primaryFramework = 'unknown';
  if (frameworks.has('nextjs-app-router')) primaryFramework = 'Next.js (App Router)';
  else if (frameworks.has('nextjs-pages-router')) primaryFramework = 'Next.js (Pages Router)';
  else if (frameworks.has('nextjs')) primaryFramework = 'Next.js';
  else if (frameworks.has('expo') && frameworks.has('react')) primaryFramework = 'Expo / React Native';
  else if (frameworks.has('vite') && frameworks.has('react')) primaryFramework = 'Vite + React';
  else if (frameworks.has('react-router')) primaryFramework = 'React Router';
  else if (frameworks.has('vite')) primaryFramework = 'Vite';
  else if (frameworks.has('react')) primaryFramework = 'React';

  return {
    frameworks: [...frameworks].sort(),
    primaryFramework,
  };
}

export function analyzeVirtualProject({
  projectName: initialProjectName = 'anything-export',
  targetDir = 'browser-local',
  files,
}) {
  const normalized = [...files].sort((a, b) => a.relPath.localeCompare(b.relPath));
  const filesByPath = new Map(normalized.map((f) => [f.relPath, f]));
  const allRelPaths = normalized.map((f) => f.relPath);

  const packageJsonPaths = allRelPaths.filter(
    (p) => p === 'package.json' || /^apps\/[^/]+\/package\.json$/.test(p)
  );
  const allDependencies = {};
  const allDevDependencies = {};
  const packageScripts = {};
  let projectName = initialProjectName;

  for (const pkgPath of packageJsonPaths) {
    const pkg = parseJsonSafe(filesByPath.get(pkgPath)?.content);
    if (!pkg) continue;
    if (pkgPath === 'package.json' && typeof pkg.name === 'string' && pkg.name.trim()) {
      projectName = pkg.name.trim();
    }
    Object.assign(allDependencies, pkg.dependencies ?? {});
    Object.assign(allDevDependencies, pkg.devDependencies ?? {});
    if (pkgPath === 'package.json') {
      Object.assign(packageScripts, pkg.scripts ?? {});
    }
  }

  const combinedDeps = { ...allDependencies, ...allDevDependencies };
  const { frameworks, primaryFramework } = detectFrameworks(allRelPaths, combinedDeps, filesByPath);

  const pageRoutesSet = new Set();
  const apiRoutesSet = new Set();
  let hasMiddleware = false;

  for (const relPath of allRelPaths) {
    if (/^(?:src\/)?middleware\.(?:js|ts|mjs)$/.test(relPath)) {
      hasMiddleware = true;
    }
    if (/^(?:src\/)?app\/(?:.*\/)?page\.(?:js|jsx|ts|tsx|mjs)$/.test(relPath)) {
      pageRoutesSet.add(normalizeNextAppRoute(relPath));
    } else if (/^(?:src\/)?app\/api\/(?:.*\/)?route\.(?:js|jsx|ts|tsx|mjs)$/.test(relPath)) {
      apiRoutesSet.add(normalizeNextAppRoute(relPath));
    } else if (/^(?:src\/)?pages\/api\/.*\.(?:js|jsx|ts|tsx|mjs)$/.test(relPath)) {
      apiRoutesSet.add(normalizeNextPagesRoute(relPath));
    } else if (/^(?:src\/)?pages\/(?!api\/|_app\.|_document\.|_error\.).*\.(?:js|jsx|ts|tsx|mjs)$/.test(relPath)) {
      pageRoutesSet.add(normalizeNextPagesRoute(relPath));
    }
  }

  if (pageRoutesSet.size === 0 && allRelPaths.includes('index.html')) {
    pageRoutesSet.add('/');
  }

  const tables = [];
  const couplings = [];
  const envMap = new Map();
  let sourceFileCount = 0;

  for (const file of normalized) {
    const { relPath, content } = file;
    if (SCANNABLE_EXTENSIONS.has(posixExtname(relPath))) {
      sourceFileCount += 1;
    }
    if (!shouldScanText(relPath) || typeof content !== 'string') continue;

    if (relPath.endsWith('.prisma')) {
      tables.push(...parsePrismaSchema(content, relPath));
    } else if (relPath.endsWith('.sql')) {
      tables.push(...parseSqlTables(content, relPath));
    } else if (/\.(?:js|ts|mjs|cjs)$/.test(relPath)) {
      tables.push(...parseDrizzleTables(content, relPath));
      if (content.includes('CREATE TABLE')) {
        tables.push(...parseSqlTables(content, relPath));
      }
    }

    extractEnvReferences(content, relPath, envMap);

    const lines = content.split('\n');
    const seenLineRules = new Set();
    for (let idx = 0; idx < lines.length; idx += 1) {
      const lineText = lines[idx];
      const lineNum = idx + 1;
      for (const rule of COUPLING_RULES) {
        if (rule.regex.test(lineText)) {
          const dedupeKey = `${relPath}:${lineNum}:${rule.ruleId}`;
          if (seenLineRules.has(dedupeKey)) continue;
          seenLineRules.add(dedupeKey);
          couplings.push({
            file: relPath,
            line: lineNum,
            category: rule.category,
            ruleId: rule.ruleId,
            label: rule.label,
            severity: rule.severity,
            snippet: lineText.trim().slice(0, 140),
            replacement: rule.replacement,
          });
        }
      }
    }
  }

  const dedupedTables = [];
  const seenTables = new Map();
  for (const table of tables) {
    const key = table.tableName.toLowerCase();
    const existing = seenTables.get(key);
    if (!existing) {
      seenTables.set(key, table);
      dedupedTables.push(table);
    } else if ((table.fields?.length ?? 0) > (existing.fields?.length ?? 0)) {
      const index = dedupedTables.indexOf(existing);
      dedupedTables[index] = table;
      seenTables.set(key, table);
    }
  }

  const envVars = [...envMap.values()]
    .map((entry) => ({
      name: entry.name,
      classification: entry.classification,
      files: [...entry.files].sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    targetDir,
    projectName,
    totalFiles: normalized.length,
    sourceFileCount,
    frameworks,
    primaryFramework,
    hasMiddleware,
    dependencies: Object.keys(allDependencies).sort(),
    devDependencies: Object.keys(allDevDependencies).sort(),
    scripts: packageScripts,
    pageRoutes: [...pageRoutesSet].sort(),
    apiRoutes: [...apiRoutesSet].sort(),
    tables: dedupedTables,
    couplings,
    envVars,
  };
}
