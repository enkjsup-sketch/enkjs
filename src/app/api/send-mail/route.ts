import { NextRequest, NextResponse } from 'next/server';
import { dispatchMail } from '../../../../api/send-mail';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body?.subject || (!body?.html && !body?.text)) {
      return NextResponse.json({ error: 'Missing email subject or body.' }, { status: 400 });
    }
    const result = await dispatchMail({
      to: body.to,
      bcc: body.bcc,
      subject: body.subject,
      html: body.html || `<pre>${body.text || ''}</pre>`,
      text: body.text,
      replyTo: body.replyTo,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid JSON request body.' },
      { status: 400 }
    );
  }
}
