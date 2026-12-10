export const SAMPLE_PROJECT_NAME = 'clientpulse-ai-export';

export const SAMPLE_PROJECT_FILES = [
  {
    relPath: '.env.example',
    content: `# Simulated Anything / Create.xyz Export Environment Template
ANYTHING_PROJECT_ID="proj_anything_demo_001"
ANYTHING_DATABASE_URL="postgresql://user:pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=require"
CREATE_AUTH_SECRET="replace_with_legacy_create_secret"
STRIPE_SECRET_KEY="sk_test_replace_me"
STRIPE_WEBHOOK_SECRET="whsec_replace_me"
RESEND_API_KEY="re_replace_me"
NEXT_PUBLIC_APP_URL="https://clientpulse.createanything.com"
`,
  },
  {
    relPath: 'db/seed.sql',
    content: `-- Additional raw SQL table exported alongside Prisma schema
CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  project_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`,
  },
  {
    relPath: 'next.config.mjs',
    content: `/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'ucarecdn.com' },
      { protocol: 'https', hostname: 'createusercontent.com' },
    ],
  },
};

export default nextConfig;
`,
  },
  {
    relPath: 'package.json',
    content: `{
  "name": "clientpulse-ai-export",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "@anything/sdk": "^0.4.2",
    "@neondatabase/serverless": "^0.10.4",
    "@prisma/client": "^6.2.0",
    "lucide-react": "^0.475.0",
    "next": "15.1.6",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "@types/react": "^19.0.0",
    "prisma": "^6.2.0",
    "typescript": "^5.7.2"
  }
}
`,
  },
  {
    relPath: 'prisma/schema.prisma',
    content: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("ANYTHING_DATABASE_URL")
}

model User {
  id        String    @id @default(cuid())
  email     String    @unique
  name      String?
  avatarUrl String?
  createdAt DateTime  @default(now())
  projects  Project[]
}

model Project {
  id          String        @id @default(cuid())
  userId      String
  name        String
  status      String        @default("active")
  summaryText String?
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt
  owner       User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  assets      UploadAsset[]
}

model UploadAsset {
  id        String   @id @default(cuid())
  projectId String
  fileName  String
  cdnUrl    String
  mimeType  String
  sizeBytes Int
  createdAt DateTime @default(now())
  project   Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
}
`,
  },
  {
    relPath: 'src/app/api/ai-summary/route.ts',
    content: `import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const { notes, recipientEmail } = await request.json();

  const gptRes = await fetch('/integrations/chat-gpt/conversationgpt4', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: \`Summarize client notes: \${notes}\` }],
    }),
  });

  const claudeRes = await fetch('/integrations/anthropic-claude/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: \`Extract action items: \${notes}\` }],
    }),
  });

  const gptData = gptRes.ok ? await gptRes.json() : null;
  const claudeData = claudeRes.ok ? await claudeRes.json() : null;

  return NextResponse.json({
    summary: gptData?.choices?.[0]?.message?.content ?? 'Summary pending',
    actions: claudeData?.content ?? [],
    notifiedViaResend: Boolean(process.env.RESEND_API_KEY && recipientEmail),
  });
}
`,
  },
  {
    relPath: 'src/app/api/projects/route.ts',
    content: `import { NextRequest, NextResponse } from 'next/server';
import sql from '@/app/api/utils/sql';

export async function GET(request: NextRequest) {
  const userId = request.headers.get('x-create-user');
  if (!userId && !process.env.CREATE_AUTH_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rows = await sql\`SELECT id, name, status, created_at FROM projects WHERE user_id = \${userId} ORDER BY created_at DESC\`;
  return NextResponse.json({ projects: rows, appUrl: process.env.NEXT_PUBLIC_APP_URL });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const userId = request.headers.get('x-create-user') ?? 'demo_user';
  const rows = await sql\`INSERT INTO projects (user_id, name, status) VALUES (\${userId}, \${body.name}, 'active') RETURNING id, name\`;

  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
  return NextResponse.json({ project: rows[0], billingEnabled: hasStripe }, { status: 201 });
}
`,
  },
  {
    relPath: 'src/app/api/upload/route.ts',
    content: `import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const response = await fetch('https://api.createanything.com/v1/blob/upload', {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${process.env.ANYTHING_PROJECT_ID ?? ''}\`,
    },
    body: formData,
  });

  if (!response.ok) {
    return NextResponse.json({ error: 'Platform upload failed' }, { status: 502 });
  }

  const data = await response.json();
  return NextResponse.json({
    url: data.url ?? 'https://ucarecdn.com/sample-asset-id/',
  });
}
`,
  },
  {
    relPath: 'src/app/api/utils/sql.ts',
    content: `import { neon } from '@neondatabase/serverless';

const connectionString = process.env.ANYTHING_DATABASE_URL;

if (!connectionString) {
  throw new Error('Missing ANYTHING_DATABASE_URL environment variable');
}

const sql = neon(connectionString);

export default sql;
`,
  },
  {
    relPath: 'src/app/dashboard/page.tsx',
    content: `'use client';

import React, { useState } from 'react';
import { useUser, useUpload } from '@/utilities/runtime-helpers';

export default function DashboardPage() {
  const { data: user } = useUser();
  const [upload, { loading: uploading }] = useUpload();
  const [assetUrl, setAssetUrl] = useState<string | null>(null);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const result = await upload({ file });
    if (result?.url) {
      setAssetUrl(result.url);
    }
  }

  return (
    <section>
      <h2>Dashboard — {user?.email ?? 'Guest'}</h2>
      <input type="file" onChange={handleFileChange} disabled={uploading} />
      {assetUrl ? <p>Uploaded to {assetUrl}</p> : null}
    </section>
  );
}
`,
  },
  {
    relPath: 'src/app/layout.tsx',
    content: `import React from 'react';

export const metadata = {
  title: 'ClientPulse AI — Exported from Anything',
  description: 'Client reporting and AI briefing portal exported before shutdown.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`,
  },
  {
    relPath: 'src/app/page.tsx',
    content: `'use client';

import React from 'react';
import { useUser } from '@/utilities/runtime-helpers';

export default function HomePage() {
  const { data: user, loading } = useUser();

  return (
    <main>
      <h1>ClientPulse AI</h1>
      <p>{loading ? 'Loading session...' : user ? \`Signed in as \${user.email}\` : 'Please sign in'}</p>
    </main>
  );
}
`,
  },
  {
    relPath: 'src/middleware.ts',
    content: `import { NextResponse } from 'next/server';
import { getAnythingSession } from '@anything/sdk/auth';

export async function middleware(request) {
  if (request.nextUrl.pathname.startsWith('/dashboard')) {
    const session = await getAnythingSession(request, {
      projectId: process.env.ANYTHING_PROJECT_ID,
      secret: process.env.CREATE_AUTH_SECRET,
    });

    if (!session?.userId) {
      return NextResponse.redirect(new URL('/', request.url));
    }

    const headers = new Headers(request.headers);
    headers.set('x-create-session', session.token);
    headers.set('x-create-user', session.userId);
    return NextResponse.next({ request: { headers } });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/projects/:path*'],
};
`,
  },
  {
    relPath: 'src/utilities/runtime-helpers.js',
    content: `'use client';

import { useEffect, useState } from 'react';

export function useUser() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/_create/api/auth/session')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (active) {
          setData(payload?.user ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { data, loading };
}

export function useUpload() {
  const [uploading, setUploading] = useState(false);

  async function upload({ file, url }) {
    setUploading(true);
    try {
      const formData = new FormData();
      if (file) formData.append('file', file);
      if (url) formData.append('url', url);

      const response = await fetch('/_create/api/upload/', {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) {
        return { error: \`Upload failed with status \${response.status}\` };
      }
      const data = await response.json();
      return { url: data.url, mimeType: data.mimeType || 'application/octet-stream' };
    } finally {
      setUploading(false);
    }
  }

  return [upload, { loading: uploading }];
}
`,
  },
];
