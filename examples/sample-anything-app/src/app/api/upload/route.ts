import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const response = await fetch('https://api.createanything.com/v1/blob/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.ANYTHING_PROJECT_ID ?? ''}`,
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
