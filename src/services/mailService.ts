import type { InvoiceRecord, MonthlyDonation, PortalNotification, RegistrationData } from '../types';
import { getLocalAdmins, saveInvoice, saveNotification } from './storageService';

export interface SendMailResult {
  delivered: boolean;
  provider: 'resend' | 'smtp' | 'outbox';
  messageId?: string;
  reason?: string;
  recipients: string[];
}

const ADMIN_PRIMARY_EMAIL = 'enkjsup@gmail.com';

const getPortalLogoUrl = () =>
  typeof window !== 'undefined' && window.location?.origin
    ? `${window.location.origin}/enkjs-logo.jpg`
    : 'https://enkjs.vercel.app/enkjs-logo.jpg';

const emailLogoImg = (size = 48) =>
  `<img src="${esc(getPortalLogoUrl())}" alt="E.N.K.J.S Logo" width="${size}" height="${size}" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;display:block;border:2px solid rgba(255,255,255,0.28);flex-shrink:0;" />`;

const esc = (v: string | number | undefined) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const sendMailViaApi = async (payload: {
  to: string | string[];
  bcc?: string | string[];
  subject: string;
  html: string;
  text?: string;
}): Promise<SendMailResult> => {
  try {
    const res = await fetch('/api/send-mail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return {
        delivered: false,
        provider: 'outbox',
        reason: txt || `Mail endpoint HTTP ${res.status}`,
        recipients: Array.isArray(payload.to) ? payload.to : [payload.to],
      };
    }
    return (await res.json()) as SendMailResult;
  } catch (err) {
    return {
      delivered: false,
      provider: 'outbox',
      reason: err instanceof Error ? err.message : 'Mail service unavailable',
      recipients: Array.isArray(payload.to) ? payload.to : [payload.to],
    };
  }
};

export const generateInvoiceNumber = () => {
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const rnd = Math.floor(1000 + Math.random() * 9000);
  return `INV-ENKJS-${ym}-${rnd}`;
};

export const buildInvoiceHtml = (inv: InvoiceRecord): string => {
  const issuedDate = new Date(inv.issuedAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const isPaid = inv.paymentStatus === 'paid';
  const badgeBg = isPaid ? '#e6f5ec' : '#fef3c7';
  const badgeColor = isPaid ? '#166534' : '#92400e';

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${esc(inv.invoiceNumber)}</title></head>
<body style="margin:0;padding:24px;background:#f5f4f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#141414;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e4df;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,0.06);">
    <div style="background:#141414;color:#ffffff;padding:28px 32px;display:flex;justify-content:space-between;align-items:flex-start;">
      <div style="display:flex;align-items:center;gap:14px;">
        ${emailLogoImg(52)}
        <div>
          <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#a3a3a0;">Official Receipt &amp; Invoice</div>
          <h1 style="margin:6px 0 2px;font-size:24px;font-weight:700;">E.N.K.J.S. Sewa Samiti</h1>
          <p style="margin:0;font-size:12.5px;color:#d4d3ce;">Er. Kamla Kant Jan Kalyan Sewa Samiti • Varanasi</p>
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:12px;color:#a3a3a0;">Invoice No.</div>
        <div style="font-size:15px;font-weight:700;margin-top:2px;">${esc(inv.invoiceNumber)}</div>
        <span style="display:inline-block;margin-top:8px;padding:4px 12px;border-radius:999px;font-size:11px;font-weight:700;background:${badgeBg};color:${badgeColor};">
          ${isPaid ? 'PAID ✓' : 'PENDING'}
        </span>
      </div>
    </div>

    <div style="padding:28px 32px;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:22px;font-size:13.5px;">
        <tr>
          <td style="vertical-align:top;width:55%;padding-right:12px;">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7d7c79;margin-bottom:4px;">Billed To</div>
            <div style="font-size:16px;font-weight:700;color:#141414;">${esc(inv.clientName)}</div>
            <div style="color:#4a4945;margin-top:2px;">${esc(inv.clientEmail)}</div>
            <div style="color:#4a4945;">${esc(inv.clientPhone || 'N/A')}</div>
            <div style="color:#6b6a65;font-size:12px;margin-top:2px;">${esc(inv.roleLabel)}</div>
          </td>
          <td style="vertical-align:top;text-align:right;">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#7d7c79;margin-bottom:4px;">Invoice Details</div>
            <div><strong>Date:</strong> ${esc(issuedDate)}</div>
            <div><strong>Method:</strong> ${esc(inv.paymentMethod)}</div>
            ${inv.paymentId ? `<div><strong>Txn ID:</strong> ${esc(inv.paymentId)}</div>` : ''}
            <div><strong>Issued By:</strong> ${esc(inv.issuedBy)}</div>
          </td>
        </tr>
      </table>

      <table style="width:100%;border-collapse:collapse;border:1px solid #e7e6e1;border-radius:12px;overflow:hidden;font-size:13.5px;">
        <thead>
          <tr style="background:#f8f7f4;border-bottom:1px solid #e7e6e1;">
            <th style="text-align:left;padding:12px 16px;font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em;color:#6b6a65;">Description</th>
            <th style="text-align:right;padding:12px 16px;font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em;color:#6b6a65;">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom:1px solid #efeee9;">
            <td style="padding:14px 16px;">
              <strong>${esc(inv.description)}</strong>
              <div style="font-size:12px;color:#7d7c79;margin-top:2px;">Category: ${esc(inv.category.replace('_', ' ').toUpperCase())}</div>
            </td>
            <td style="padding:14px 16px;text-align:right;font-weight:600;">₹${inv.amount.toLocaleString('en-IN')}.00</td>
          </tr>
          <tr style="border-bottom:1px solid #efeee9;">
            <td style="padding:10px 16px;color:#6b6a65;">Portal / Gateway Convenience Fee</td>
            <td style="padding:10px 16px;text-align:right;color:#6b6a65;">₹0.00 (0%)</td>
          </tr>
          <tr style="background:#fafaf8;">
            <td style="padding:14px 16px;font-size:15px;font-weight:700;">Total Amount (${esc(inv.currency)})</td>
            <td style="padding:14px 16px;text-align:right;font-size:18px;font-weight:700;">₹${inv.amount.toLocaleString('en-IN')}.00</td>
          </tr>
        </tbody>
      </table>

      <div style="margin-top:22px;padding:14px 16px;border-radius:12px;background:#fafaf7;border:1px dashed #d6d4cd;font-size:12px;color:#555;">
        Thank you for supporting <strong>E.N.K.J.S. Sewa Samiti</strong>. This is an electronically generated invoice &amp; receipt synced with the protected portal ledger. For support, write to <strong>${ADMIN_PRIMARY_EMAIL}</strong>.
      </div>
    </div>
  </div>
</body>
</html>`;
};

export const openPrintableInvoice = (inv: InvoiceRecord) => {
  const html = buildInvoiceHtml(inv);
  const win = window.open('', '_blank', 'width=760,height=900');
  if (!win) {
    alert('Popup blocked! Please allow popups to view or print the PDF invoice.');
    return;
  }
  win.document.open();
  win.document.write(
    html.replace(
      '</body>',
      `<div style="max-width:640px;margin:18px auto 0;text-align:center;"><button onclick="window.print()" style="background:#141414;color:#fff;border:none;border-radius:999px;padding:10px 24px;font-size:14px;font-weight:600;cursor:pointer;">Print / Save PDF Invoice</button></div></body>`
    )
  );
  win.document.close();
};

export const buildMailtoInvoiceUrl = (inv: InvoiceRecord) => {
  const subject = encodeURIComponent(
    `[E.N.K.J.S] Invoice ${inv.invoiceNumber} — ₹${inv.amount} (${inv.paymentStatus.toUpperCase()})`
  );
  const body = encodeURIComponent(
    `Namaste ${inv.clientName},\n\nHere are your official E.N.K.J.S. Sewa Samiti invoice details:\n\n` +
      `Invoice No: ${inv.invoiceNumber}\n` +
      `Description: ${inv.description}\n` +
      `Amount: ₹${inv.amount}.00 INR\n` +
      `Status: ${inv.paymentStatus.toUpperCase()}\n` +
      `Payment Method: ${inv.paymentMethod}\n` +
      (inv.paymentId ? `Payment ID: ${inv.paymentId}\n` : '') +
      `Issued Date: ${new Date(inv.issuedAt).toLocaleString('en-IN')}\n\n` +
      `Regards,\nE.N.K.J.S. Sewa Samiti`
  );
  return `mailto:${encodeURIComponent(inv.clientEmail)}?subject=${subject}&body=${body}`;
};

export const getActiveAdminEmails = (): string[] => {
  const admins = getLocalAdmins().filter((a) => a.isActive);
  return Array.from(new Set([ADMIN_PRIMARY_EMAIL, ...admins.map((a) => a.email.trim().toLowerCase())]));
};

export const sendOtpVerificationEmail = async (email: string, otpCode: string): Promise<SendMailResult> => {
  const html = `
    <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e4df;border-radius:16px;background:#fff;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
        ${emailLogoImg(44)}
        <h2 style="margin:0;color:#141414;">E.N.K.J.S. Email Verification</h2>
      </div>
      <p style="color:#4a4945;font-size:14px;">Use this 6-digit OTP code to verify your email address on the E.N.K.J.S Membership Portal:</p>
      <div style="margin:18px 0;padding:16px;text-align:center;font-size:28px;font-weight:800;letter-spacing:0.25em;background:#141414;color:#fff;border-radius:12px;">${esc(otpCode)}</div>
      <p style="color:#7d7c79;font-size:12px;">If you did not request this verification, please ignore this email.</p>
    </div>`;
  return sendMailViaApi({
    to: email,
    subject: `[E.N.K.J.S] Your Email Verification OTP: ${otpCode}`,
    html,
    text: `Your E.N.K.J.S Email Verification OTP is ${otpCode}`,
  });
};

export const issueAndEmailInvoice = async (params: {
  category: 'membership_fee' | 'monthly_donation' | 'custom';
  memberTimestamp?: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  roleLabel: string;
  description: string;
  amount: number;
  paymentStatus: 'paid' | 'pending';
  paymentMethod: string;
  paymentId?: string;
  issuedBy: string;
  notifyAdminCopy?: boolean;
}): Promise<{ invoice: InvoiceRecord; mailResult: SendMailResult }> => {
  const invoice: InvoiceRecord = {
    id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    invoiceNumber: generateInvoiceNumber(),
    category: params.category,
    memberTimestamp: params.memberTimestamp,
    clientName: params.clientName,
    clientEmail: params.clientEmail.trim(),
    clientPhone: params.clientPhone,
    roleLabel: params.roleLabel,
    description: params.description,
    amount: Number(params.amount || 0),
    currency: 'INR',
    paymentStatus: params.paymentStatus,
    paymentMethod: params.paymentMethod,
    paymentId: params.paymentId,
    issuedBy: params.issuedBy,
    issuedAt: new Date().toISOString(),
    emailStatus: 'queued',
  };

  const html = buildInvoiceHtml(invoice);
  const bccList = params.notifyAdminCopy !== false ? getActiveAdminEmails().filter((e) => e !== invoice.clientEmail.toLowerCase()) : [];

  const mailResult = await sendMailViaApi({
    to: invoice.clientEmail,
    bcc: bccList,
    subject: `[E.N.K.J.S Invoice] ${invoice.invoiceNumber} — ₹${invoice.amount} (${invoice.paymentStatus.toUpperCase()})`,
    html,
    text: `Invoice ${invoice.invoiceNumber} for ${invoice.clientName}: ₹${invoice.amount} (${invoice.paymentStatus.toUpperCase()}) - ${invoice.description}`,
  });

  invoice.emailStatus = mailResult.delivered ? 'sent' : 'queued';
  invoice.emailError = mailResult.reason;
  if (mailResult.delivered) {
    invoice.emailSentAt = new Date().toISOString();
  }

  await saveInvoice(invoice);

  // Create Member/Client notification + Admin notification
  const clientNotif: PortalNotification = {
    id: `notif_c_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    title: `Invoice ${invoice.invoiceNumber} (${invoice.paymentStatus.toUpperCase()})`,
    message: `${invoice.description} — ₹${invoice.amount}. ${
      mailResult.delivered
        ? `Sent to ${invoice.clientEmail}.`
        : `Ready in your portal Invoices drawer (${mailResult.reason || 'Outbox'}).`
    }`,
    type: 'invoice',
    recipientEmail: invoice.clientEmail || 'ALL',
    audience: 'member',
    isRead: false,
    relatedId: invoice.id,
    createdAt: new Date().toISOString(),
  };

  const adminNotif: PortalNotification = {
    id: `notif_a_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    title: `${invoice.category === 'monthly_donation' ? 'Donation' : 'Client'} Invoice Issued: ₹${invoice.amount}`,
    message: `${invoice.clientName} (${invoice.clientEmail}) • ${invoice.invoiceNumber} • Mail ${
      mailResult.delivered ? 'Sent ✓' : 'Outbox'
    }`,
    type: invoice.category === 'monthly_donation' ? 'donation' : 'payment',
    recipientEmail: ADMIN_PRIMARY_EMAIL,
    audience: 'admin',
    isRead: false,
    relatedId: invoice.id,
    createdAt: new Date().toISOString(),
  };

  await Promise.all([saveNotification(clientNotif), saveNotification(adminNotif)]);
  return { invoice, mailResult };
};

export const resendInvoiceEmail = async (invoice: InvoiceRecord): Promise<{ updated: InvoiceRecord; mailResult: SendMailResult }> => {
  const html = buildInvoiceHtml(invoice);
  const mailResult = await sendMailViaApi({
    to: invoice.clientEmail,
    subject: `[E.N.K.J.S Invoice] ${invoice.invoiceNumber} — ₹${invoice.amount} (${invoice.paymentStatus.toUpperCase()})`,
    html,
    text: `Invoice ${invoice.invoiceNumber} for ${invoice.clientName}: ₹${invoice.amount} (${invoice.paymentStatus.toUpperCase()})`,
  });
  const updated: InvoiceRecord = {
    ...invoice,
    emailStatus: mailResult.delivered ? 'sent' : 'queued',
    emailError: mailResult.reason,
    emailSentAt: mailResult.delivered ? new Date().toISOString() : invoice.emailSentAt,
  };
  await saveInvoice(updated);
  return { updated, mailResult };
};

export const notifyAdminNewRegistration = async (reg: RegistrationData, invoice: InvoiceRecord) => {
  const adminEmails = getActiveAdminEmails();
  const feeAmt = reg.role === 'adhyaksh' ? 200 : 100;
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e4df;border-radius:16px;background:#fff;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
        ${emailLogoImg(44)}
        <h2 style="margin:0;color:#141414;">New Member Registration Alert — E.N.K.J.S</h2>
      </div>
      <p style="font-size:14px;color:#4a4945;">Full client &amp; member details have been logged in Supabase:</p>
      <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-top:12px;">
        <tr><td style="padding:6px 0;color:#7d7c79;">Full Name</td><td><strong>${esc(reg.fullName)}</strong></td></tr>
        <tr><td style="padding:6px 0;color:#7d7c79;">Email</td><td>${esc(reg.email)} ${reg.isEmailVerified ? '✓ Verified' : '(Pending)'}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7c79;">Phone</td><td>${esc(reg.phoneNumber)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7c79;">Role &amp; Fee</td><td>${reg.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'} (₹${feeAmt}) • ${reg.restorationFees.toUpperCase()}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7c79;">Age / Roll No</td><td>${esc(reg.age)} yrs • ${esc(reg.rollNumber || 'N/A')}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7c79;">Address</td><td>${esc(reg.address)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7c79;">Invoice No</td><td><strong>${esc(invoice.invoiceNumber)}</strong></td></tr>
      </table>
    </div>`;

  await sendMailViaApi({
    to: adminEmails,
    subject: `[E.N.K.J.S Admin] New Member Details: ${reg.fullName} (₹${feeAmt})`,
    html,
    text: `New member: ${reg.fullName}, ${reg.email}, ${reg.phoneNumber}, Role: ${reg.role}, Fee: ₹${feeAmt} (${reg.restorationFees})`,
  });

  await saveNotification({
    id: `notif_reg_${Date.now()}`,
    title: `New Member Registered: ${reg.fullName}`,
    message: `${reg.email} • ${reg.phoneNumber} • ${reg.role === 'adhyaksh' ? 'Leader ₹200' : 'Member ₹100'} (${reg.restorationFees})`,
    type: 'registration',
    recipientEmail: ADMIN_PRIMARY_EMAIL,
    audience: 'admin',
    isRead: false,
    relatedId: reg.timestamp,
    createdAt: new Date().toISOString(),
  });
};

export const broadcastEventPlanToMembers = async (params: {
  title: string;
  events: Array<{ date: string; from: string; to: string; title: string; kind: string; notes?: string }>;
  extraNote?: string;
  memberEmails: string[];
  senderName: string;
}): Promise<SendMailResult> => {
  const adminEmails = getActiveAdminEmails();
  const memberRecipients = Array.from(
    new Set(params.memberEmails.map((e) => e.trim().toLowerCase()).filter((e) => /^\S+@\S+\.\S+$/.test(e)))
  );

  const eventRows = params.events
    .map(
      (ev) => `
      <tr style="border-bottom:1px solid #efeee9;">
        <td style="padding:10px 12px;font-weight:600;">${esc(ev.date)}</td>
        <td style="padding:10px 12px;">${esc(ev.from)} – ${esc(ev.to)}</td>
        <td style="padding:10px 12px;"><strong>${esc(ev.title)}</strong>${ev.notes ? `<div style="font-size:12px;color:#6b6a65;">${esc(ev.notes)}</div>` : ''}</td>
        <td style="padding:10px 12px;text-transform:uppercase;font-size:11px;font-weight:700;">${esc(ev.kind)}</td>
      </tr>`
    )
    .join('');

  const html = `
    <div style="font-family:sans-serif;max-width:640px;margin:0 auto;padding:24px;border:1px solid #e5e4df;border-radius:16px;background:#fff;">
      <div style="background:#141414;color:#fff;padding:20px 24px;border-radius:12px 12px 0 0;display:flex;align-items:center;gap:14px;">
        ${emailLogoImg(48)}
        <div>
          <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#a3a3a0;">E.N.K.J.S. Official Schedule</div>
          <h2 style="margin:6px 0 0;">${esc(params.title)}</h2>
        </div>
      </div>
      <div style="padding:20px 4px;">
        ${params.extraNote ? `<p style="font-size:14px;color:#333;margin-bottom:14px;">${esc(params.extraNote)}</p>` : ''}
        <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e7e6e1;">
          <thead>
            <tr style="background:#f8f7f4;">
              <th style="padding:10px 12px;text-align:left;">Date</th>
              <th style="padding:10px 12px;text-align:left;">Time</th>
              <th style="padding:10px 12px;text-align:left;">Event / Plan</th>
              <th style="padding:10px 12px;text-align:left;">Type</th>
            </tr>
          </thead>
          <tbody>${eventRows || '<tr><td colspan="4" style="padding:12px;">No events listed.</td></tr>'}</tbody>
        </table>
        <p style="margin-top:16px;font-size:12px;color:#6b6a65;">Sent by ${esc(params.senderName)} • E.N.K.J.S. Admin Portal</p>
      </div>
    </div>`;

  const result = await sendMailViaApi({
    to: adminEmails[0],
    bcc: [...memberRecipients, ...adminEmails],
    subject: `[E.N.K.J.S Event Plan] ${params.title}`,
    html,
    text: `${params.title}\n\n${params.extraNote || ''}\n\n` + params.events.map((e) => `${e.date} ${e.from}-${e.to}: ${e.title} (${e.kind})`).join('\n'),
  });

  await saveNotification({
    id: `notif_ev_${Date.now()}`,
    title: `Event Plan Sent: ${params.title}`,
    message:
      params.events
        .slice(0, 3)
        .map((e) => `${e.date} ${e.from} — ${e.title}`)
        .join(' | ') + (params.extraNote ? ` • ${params.extraNote}` : ''),
    type: 'event',
    recipientEmail: 'ALL',
    audience: 'all',
    isRead: false,
    createdAt: new Date().toISOString(),
  });

  return result;
};

export const emailMemberDossierToAdmin = async (params: {
  registrations: RegistrationData[];
  donations: MonthlyDonation[];
  invoices: InvoiceRecord[];
  senderName: string;
}): Promise<SendMailResult> => {
  const adminEmails = getActiveAdminEmails();
  const totalDonations = params.donations.filter((d) => d.status === 'paid').reduce((s, d) => s + Number(d.amount || 0), 0);
  const rows = params.registrations
    .slice(0, 50)
    .map(
      (r) => `
      <tr style="border-bottom:1px solid #efeee9;">
        <td style="padding:8px 10px;"><strong>${esc(r.fullName)}</strong><br><span style="font-size:11px;color:#666;">${esc(r.postName || r.role)}</span></td>
        <td style="padding:8px 10px;">${esc(r.phoneNumber)}<br><span style="font-size:11px;color:#666;">${esc(r.email)}</span></td>
        <td style="padding:8px 10px;">₹${r.role === 'adhyaksh' ? 200 : 100} (${esc(r.restorationFees.toUpperCase())})</td>
        <td style="padding:8px 10px;">${esc(r.address)}</td>
      </tr>`
    )
    .join('');

  const html = `
    <div style="font-family:sans-serif;max-width:720px;margin:0 auto;padding:24px;border:1px solid #e5e4df;border-radius:16px;background:#fff;">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px;">
        ${emailLogoImg(44)}
        <h2 style="margin:0;">E.N.K.J.S Complete Client &amp; Member Report</h2>
      </div>
      <p style="font-size:13px;color:#555;">
        Members: <strong>${params.registrations.length}</strong> • Monthly Donations Collected: <strong>₹${totalDonations.toLocaleString('en-IN')}</strong> • Invoices Issued: <strong>${params.invoices.length}</strong>
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;border:1px solid #e5e4df;margin-top:12px;">
        <thead>
          <tr style="background:#f8f7f4;">
            <th style="padding:8px 10px;text-align:left;">Member &amp; Post</th>
            <th style="padding:8px 10px;text-align:left;">Phone &amp; Email</th>
            <th style="padding:8px 10px;text-align:left;">Fee Status</th>
            <th style="padding:8px 10px;text-align:left;">Address</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin-top:14px;font-size:12px;color:#777;">Dispatched by ${esc(params.senderName)}</p>
    </div>`;

  const result = await sendMailViaApi({
    to: adminEmails,
    subject: `[E.N.K.J.S Admin Report] ${params.registrations.length} Members & Client Details`,
    html,
    text: `Total Members: ${params.registrations.length}, Total Donations: ₹${totalDonations}, Invoices: ${params.invoices.length}`,
  });

  await saveNotification({
    id: `notif_admrep_${Date.now()}`,
    title: 'Client & Member Dossier Sent to Admin',
    message: `Summary of ${params.registrations.length} members & ₹${totalDonations} donations sent to ${adminEmails.join(', ')}.`,
    type: 'system',
    recipientEmail: ADMIN_PRIMARY_EMAIL,
    audience: 'admin',
    isRead: false,
    createdAt: new Date().toISOString(),
  });

  return result;
};
