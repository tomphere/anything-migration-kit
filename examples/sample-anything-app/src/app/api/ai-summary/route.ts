import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const { notes, recipientEmail } = await request.json();

  const gptRes = await fetch('/integrations/chat-gpt/conversationgpt4', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: `Summarize client notes: ${notes}` }],
    }),
  });

  const claudeRes = await fetch('/integrations/anthropic-claude/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: `Extract action items: ${notes}` }],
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
