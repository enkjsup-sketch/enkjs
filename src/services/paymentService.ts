export interface YoupiCreatePaymentResponse {
  paymentId: string;
  orderId: string;
  amount: string;
  amountPaise: string;
  currency: string;
  status: string;
  queuePosition?: number;
  checkoutUrl: string;
}

export interface YoupiPaymentStatusResponse {
  paymentId: string;
  orderId: string;
  amount: string;
  status: string;
  verificationLevel?: number;
  completedAt?: string | null;
}

export async function createYoupiPayment(params: {
  orderId: string;
  amount: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  role: 'member' | 'adhyaksh';
  postName: string;
  description?: string;
}): Promise<YoupiCreatePaymentResponse> {
  const res = await fetch('/api/youpi-checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      orderId: params.orderId,
      amount: params.amount,
      currency: 'INR',
      method: 'MANUAL_UPI',
      customer: {
        name: params.customerName || 'ENKJS Applicant',
        email: params.customerEmail || 'member@enkjs.org',
        phoneNumber: params.customerPhone || '9999999999',
      },
      description:
        params.description ||
        `E.N.K.J.S Registration Fee (${params.role === 'adhyaksh' ? 'Party Leader ₹200' : 'Party Member ₹100'})`,
      returnUrl: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173',
      metadata: {
        role: params.role,
        postName: params.postName || (params.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'),
      },
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Gateway returned HTTP ${res.status}`);
  }

  return res.json();
}

export async function getYoupiPaymentStatus(
  paymentId: string
): Promise<YoupiPaymentStatusResponse> {
  const res = await fetch(`/api/youpi-checkout?paymentId=${encodeURIComponent(paymentId)}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch payment status (HTTP ${res.status})`);
  }
  return res.json();
}

export const DEFAULT_ENKJS_UPI_ID = '6394610880-3@axl';
export const DEFAULT_ENKJS_PAYEE_NAME = 'GEETA KUMARI';

export function buildUpiDeepLink(params: {
  amount: string;
  orderId: string;
  note: string;
  upiId?: string;
}): string {
  const pa = encodeURIComponent(params.upiId || DEFAULT_ENKJS_UPI_ID);
  const pn = encodeURIComponent(DEFAULT_ENKJS_PAYEE_NAME);
  const am = encodeURIComponent(Number(params.amount || 0).toFixed(2));
  const tn = encodeURIComponent(params.note.replace(/[^a-zA-Z0-9 ._-]/g, ' ').trim() || 'ENKJS Fee');
  const tr = encodeURIComponent(params.orderId.replace(/[^a-zA-Z0-9_-]/g, ''));
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}&tr=${tr}`;
}
