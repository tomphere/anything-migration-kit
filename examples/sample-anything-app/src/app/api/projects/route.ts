import { NextRequest, NextResponse } from 'next/server';
import sql from '@/app/api/utils/sql';

export async function GET(request: NextRequest) {
  const userId = request.headers.get('x-create-user');
  if (!userId && !process.env.CREATE_AUTH_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rows = await sql`SELECT id, name, status, created_at FROM projects WHERE user_id = ${userId} ORDER BY created_at DESC`;
  return NextResponse.json({ projects: rows, appUrl: process.env.NEXT_PUBLIC_APP_URL });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const userId = request.headers.get('x-create-user') ?? 'demo_user';
  const rows = await sql`INSERT INTO projects (user_id, name, status) VALUES (${userId}, ${body.name}, 'active') RETURNING id, name`;

  // Stripe billing check reference
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
  return NextResponse.json({ project: rows[0], billingEnabled: hasStripe }, { status: 201 });
}
