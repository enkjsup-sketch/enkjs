import type { IncomingMessage, ServerResponse } from 'node:http';
import nodemailer from 'nodemailer';

interface MailRequest {
  to: string | string[];
  bcc?: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

const normalizeRecipients = (val?: string | string[]): string[] => {
  if (!val) return [];
  const raw = Array.isArray(val) ? val : val.split(',');
  return Array.from(
    new Set(
      raw
        .map((s) => String(s || '').trim())
        .filter((s) => /^\S+@\S+\.\S+$/.test(s))
    )
  );
};

export async function dispatchMail(payload: MailRequest): Promise<{
  delivered: boolean;
  provider: 'resend' | 'smtp' | 'outbox';
  messageId?: string;
  reason?: string;
  recipients: string[];
}> {
  const recipients = normalizeRecipients(payload.to);
  const bccRecipients = normalizeRecipients(payload.bcc);
  if (recipients.length === 0 && bccRecipients.length === 0) {
    return {
      delivered: false,
      provider: 'outbox',
      reason: 'No valid recipient email address provided.',
      recipients: [],
    };
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const smtpSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465;
  const fromAddress = (
    process.env.MAIL_FROM ||
    (smtpUser ? `E.N.K.J.S Sewa Samiti <${smtpUser}>` : 'E.N.K.J.S Sewa Samiti <onboarding@resend.dev>')
  ).trim();

  // 1. Resend API (HTTPS)
  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: recipients.length > 0 ? recipients : [fromAddress],
          ...(bccRecipients.length > 0 ? { bcc: bccRecipients } : {}),
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
      if (resp.ok) {
        return {
          delivered: true,
          provider: 'resend',
          messageId: json.id,
          recipients: [...recipients, ...bccRecipients],
        };
      }
      return {
        delivered: false,
        provider: 'resend',
        reason: json.message || `Resend returned HTTP ${resp.status}`,
        recipients: [...recipients, ...bccRecipients],
      };
    } catch (err) {
      return {
        delivered: false,
        provider: 'resend',
        reason: err instanceof Error ? err.message : 'Resend request failed',
        recipients: [...recipients, ...bccRecipients],
      };
    }
  }

  // 2. Nodemailer SMTP (Gmail App Password or custom SMTP)
  if (smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      const info = await transporter.sendMail({
        from: fromAddress,
        to: recipients.join(', ') || smtpUser,
        ...(bccRecipients.length > 0 ? { bcc: bccRecipients.join(', ') } : {}),
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
      });
      return {
        delivered: true,
        provider: 'smtp',
        messageId: info.messageId,
        recipients: [...recipients, ...bccRecipients],
      };
    } catch (err) {
      return {
        delivered: false,
        provider: 'smtp',
        reason: err instanceof Error ? err.message : 'SMTP delivery failed',
        recipients: [...recipients, ...bccRecipients],
      };
    }
  }

  // 3. No mail credentials configured — gracefully save to in-app Outbox
  return {
    delivered: false,
    provider: 'outbox',
    reason: 'SMTP_USER/SMTP_PASS or RESEND_API_KEY not configured in .env. Saved to portal Outbox.',
    recipients: [...recipients, ...bccRecipients],
  };
}

export default async function handler(
  req: IncomingMessage & { body?: MailRequest },
  res: ServerResponse
) {
  const send = (statusCode: number, data: unknown) => {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
  };

  if (req.method !== 'POST') {
    return send(405, { error: 'Method not allowed' });
  }

  let body = req.body;
  if (!body) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      return send(400, { error: 'Invalid JSON request body.' });
    }
  }

  if (!body?.subject || (!body?.html && !body?.text)) {
    return send(400, { error: 'Missing email subject or body.' });
  }

  const result = await dispatchMail({
    to: body.to,
    bcc: body.bcc,
    subject: body.subject,
    html: body.html || `<pre>${body.text || ''}</pre>`,
    text: body.text,
    replyTo: body.replyTo,
  });

  return send(200, result);
}
