const CATEGORY_META = {
  sdk: {
    name: 'Platform SDK & Runtime',
    anythingPattern: '@anything/*, @createxyz/*, utilities/runtime-helpers, /_create/*',
    replacementTarget: 'Standard Next.js / React modules + @supabase/supabase-js',
    actionSummary: 'Remove platform helper imports and route internal helpers directly to app modules and Supabase clients.',
  },
  auth: {
    name: 'Authentication & Sessions',
    anythingPattern: 'useUser, useAuth, getAnythingSession, CREATE_AUTH_SECRET, x-create-session',
    replacementTarget: 'Supabase Auth (@supabase/ssr + middleware.ts + Auth UI / OAuth)',
    actionSummary: 'Replace proprietary session hooks and headers with Supabase Auth SSR session cookies and getUser() verification.',
  },
  database: {
    name: 'Database & Query Layer',
    anythingPattern: 'app/api/utils/sql, sql`` helper, ANYTHING_DATABASE_URL, @neondatabase/serverless',
    replacementTarget: 'Supabase Postgres (DATABASE_URL pooler :6543 + DIRECT_URL :5432 + RLS)',
    actionSummary: 'Rebind Postgres connection string to Supabase Transaction Pooler, run SQL/Prisma migrations, and enable Row Level Security.',
  },
  llm: {
    name: 'AI / LLM Proxy Integrations',
    anythingPattern: '/integrations/chat-gpt, /integrations/anthropic*, /integrations/dall-e, @anything/ai',
    replacementTarget: 'Direct OpenAI / Anthropic / Gemini official SDKs in server Route Handlers',
    actionSummary: 'Swap platform proxy URLs for direct official provider API calls backed by server-only API keys.',
  },
  storage: {
    name: 'Blob & Media Storage',
    anythingPattern: 'useUpload, /_create/api/upload, createanything.com/v1/blob, ucarecdn.com',
    replacementTarget: 'Supabase Storage (signed upload URLs + public/private buckets) or Cloudflare R2',
    actionSummary: 'Migrate upload endpoints to Supabase Storage buckets and mirror legacy CDN assets before Jan 4 shutdown.',
  },
};

export const CATEGORY_ORDER = ['sdk', 'auth', 'database', 'llm', 'storage'];

export function scoreAudit(scan) {
  const activeCategoriesSet = new Set(scan.couplings.map((c) => c.category));
  const activeCategories = CATEGORY_ORDER.filter((cat) => activeCategoriesSet.has(cat));
  const coupledFiles = [...new Set(scan.couplings.map((c) => c.file))].sort();
  const businessEnvVars = scan.envVars.filter((v) => v.classification !== 'platform_coupled');

  let frameworkBase = 10;
  if (scan.frameworks.some((f) => f.startsWith('nextjs'))) {
    frameworkBase += 8;
  }
  if (scan.hasMiddleware) {
    frameworkBase += 6;
  }
  if (
    scan.frameworks.includes('expo') &&
    (scan.frameworks.includes('react') || scan.frameworks.some((f) => f.startsWith('nextjs')) || scan.frameworks.includes('vite'))
  ) {
    frameworkBase += 15;
  }

  const breakdown = {
    frameworkBase,
    apiRoutes: 5 * scan.apiRoutes.length,
    dbTables: 6 * scan.tables.length,
    couplingCategories: 9 * activeCategories.length,
    coupledFiles: 4 * coupledFiles.length + Math.min(scan.couplings.length, 20),
    businessEnvVars: businessEnvVars.length,
  };

  const score =
    breakdown.frameworkBase +
    breakdown.apiRoutes +
    breakdown.dbTables +
    breakdown.couplingCategories +
    breakdown.coupledFiles +
    breakdown.businessEnvVars;

  let rating;
  let estimatedHours;
  let recommendedTier;

  if (score < 35) {
    rating = 'Simple';
    estimatedHours = { min: 2, max: 4, label: '2–4h' };
    recommendedTier = {
      name: 'Basic Audit',
      priceUsd: 25,
      label: 'Basic Audit ($25)',
    };
  } else if (score < 75) {
    rating = 'Medium';
    estimatedHours = { min: 6, max: 12, label: '6–12h' };
    recommendedTier = {
      name: 'Standard',
      priceUsd: 95,
      label: 'Standard ($95)',
    };
  } else {
    rating = 'Complex';
    estimatedHours = { min: 14, max: 24, label: '14–24h' };
    recommendedTier = {
      name: 'Full-Stack Pro',
      priceUsd: 245,
      label: 'Full-Stack Pro ($245)',
    };
  }

  const categorySummary = CATEGORY_ORDER.map((category) => {
    const items = scan.couplings.filter((c) => c.category === category);
    const meta = CATEGORY_META[category];
    return {
      category,
      name: meta.name,
      count: items.length,
      files: [...new Set(items.map((i) => i.file))].sort(),
      anythingPattern: meta.anythingPattern,
      replacementTarget: meta.replacementTarget,
      actionSummary: meta.actionSummary,
    };
  });

  return {
    ...scan,
    generatedAt: new Date().toISOString(),
    activeCategories,
    coupledFiles,
    categorySummary,
    complexity: {
      score,
      rating,
      estimatedHours,
      recommendedTier,
      breakdown,
    },
  };
}
