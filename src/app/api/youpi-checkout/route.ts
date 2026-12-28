import { NextRequest, NextResponse } from 'next/server';

const getConfig = () => ({
  gatewayUrl: (process.env.YOUPI_GATEWAY_URL || 'http://localhost:7000').replace(/\/+$/, ''),
  merchantId: process.env.YOUPI_MERCHANT_ID || 'd913d3ff-6e19-4f97-8c6c-43c55470260f',
  merchantKey: process.env.YOUPI_MERCHANT_KEY || '',
});

export async function GET(req: NextRequest) {
  const { gatewayUrl, merchantId, merchantKey } = getConfig();
  if (!merchantKey) {
    return NextResponse.json({ error: 'YOUPI_MERCHANT_KEY is not configured on the server.' }, { status: 500 });
  }
  const paymentId = req.nextUrl.searchParams.get('paymentId');
  if (!paymentId) {
    return NextResponse.json({ error: 'Missing paymentId query parameter.' }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${gatewayUrl}/api/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: {
        'X-Merchant-Id': merchantId,
        'X-Merchant-Key': merchantKey,
      },
    });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to reach YouPI-PG gateway.' },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { gatewayUrl, merchantId, merchantKey } = getConfig();
  if (!merchantKey) {
    return NextResponse.json({ error: 'YOUPI_MERCHANT_KEY is not configured on the server.' }, { status: 500 });
  }
  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  const orderId = String(payload?.orderId || `ENKJS-${Date.now()}`);
  try {
    const upstream = await fetch(`${gatewayUrl}/api/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Merchant-Id': merchantId,
        'X-Merchant-Key': merchantKey,
        'Idempotency-Key': `idem_${orderId}`,
      },
      body: JSON.stringify({
        orderId,
        amount: String(payload?.amount || '100.00'),
        currency: 'INR',
        method: 'MANUAL_UPI',
        customer: payload?.customer,
        description: payload?.description,
        returnUrl: payload?.returnUrl,
        metadata: payload?.metadata,
      }),
    });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to reach YouPI-PG gateway.' },
      { status: 502 }
    );
  }
}
