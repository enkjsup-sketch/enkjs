import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Smartphone, Trash2, Upload } from 'lucide-react';
import { buildUpiDeepLink, DEFAULT_ENKJS_UPI_ID } from '../services/paymentService';

export const UPI_APPS = [
  { id: 'PhonePe', label: 'PhonePe', accent: '#5f259f' },
  { id: 'Google Pay', label: 'Google Pay', accent: '#1a73e8' },
  { id: 'Paytm', label: 'Paytm', accent: '#00baf2' },
  { id: 'BHIM / Other UPI', label: 'BHIM / Other', accent: '#141414' },
] as const;

interface DirectUpiPanelProps {
  amount: string;
  orderId: string;
  note: string;
  upiId?: string;
  paymentApp: string;
  onPaymentAppChange: (app: string) => void;
  utrValue: string;
  onUtrChange: (val: string) => void;
  screenshotValue?: string;
  onScreenshotChange: (val: string | undefined) => void;
  onConfirm: () => void;
  confirmLabel?: string;
}

const compressImageFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(String(reader.result || ''));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read screenshot'));
    reader.readAsDataURL(file);
  });

const DirectUpiPanel: React.FC<DirectUpiPanelProps> = ({
  amount,
  orderId,
  note,
  upiId = DEFAULT_ENKJS_UPI_ID,
  paymentApp,
  onPaymentAppChange,
  utrValue,
  onUtrChange,
  screenshotValue,
  onScreenshotChange,
  onConfirm,
  confirmLabel = 'Confirm Direct UPI Payment ✓',
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const upiUri = buildUpiDeepLink({ amount, orderId, note, upiId });

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 2,
      color: { dark: '#141414', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  const handleCopyVpa = () => {
    navigator.clipboard?.writeText(upiId).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      onScreenshotChange(dataUrl);
    } catch {
      alert('Unable to read image file. Please try again.');
    }
  };

  return (
    <div style={{ padding: 20, display: 'grid', gap: 14, maxHeight: '76vh', overflowY: 'auto' }}>
      {/* Step 1: Select Payment App */}
      <div>
        <label className="mf-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Smartphone size={13} /> 1. Choose UPI Payment App *
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8, marginTop: 6 }}>
          {UPI_APPS.map((app) => {
            const active = paymentApp === app.id;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onPaymentAppChange(app.id)}
                style={{
                  padding: '9px 10px',
                  borderRadius: 12,
                  border: active ? `2px solid ${app.accent}` : '1px solid #dedcd6',
                  background: active ? '#141414' : '#ffffff',
                  color: active ? '#ffffff' : '#141414',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: app.accent,
                    flexShrink: 0,
                  }}
                />
                {app.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: QR + UPI ID Pay Card */}
      <div
        style={{
          borderRadius: 16,
          border: '1px solid #e6e4de',
          background: '#fafaf7',
          padding: 16,
          display: 'grid',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 190 }}>
            <p style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 700, color: '#141414' }}>
              2. Pay ₹{Number(amount || 0).toFixed(2)} via {paymentApp || 'UPI'}
            </p>
            <p style={{ margin: 0, fontSize: 12, color: '#555', lineHeight: 1.45 }}>
              Open <strong>{paymentApp}</strong> → scan this QR (or save QR &amp; pick from Gallery), or copy UPI ID{' '}
              <strong>{upiId}</strong> (<strong>GEETA KUMARI</strong>) and pay directly.
            </p>
          </div>
          <div style={{ textAlign: 'center', background: '#fff', padding: 8, borderRadius: 12, border: '1px solid #e5e4df' }}>
            <img
              src="/enkjs-upi-qr.jpg?v=2"
              onError={(e) => {
                if (qrDataUrl && e.currentTarget.src !== qrDataUrl) {
                  e.currentTarget.src = qrDataUrl;
                }
              }}
              alt="UPI Payment QR"
              style={{ width: 128, height: 128, display: 'block', borderRadius: 6 }}
            />
            <a
              href="/enkjs-upi-qr.jpg"
              download="ENKJS_PhonePe_QR.jpg"
              style={{
                marginTop: 6,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                fontWeight: 600,
                color: '#141414',
                textDecoration: 'underline',
              }}
            >
              <Download size={11} /> Save QR
            </a>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleCopyVpa}
            className="mf-pill"
            style={{ background: '#141414', color: '#fff', fontSize: 12, padding: '8px 14px' }}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? `Copied: ${upiId}` : `Copy UPI ID: ${upiId}`}
          </button>
          <a
            href={upiUri}
            className="mf-pill"
            style={{ fontSize: 12, padding: '8px 14px', textDecoration: 'none' }}
          >
            <ExternalLink size={13} /> Open {paymentApp} / UPI
          </a>
        </div>
      </div>

      {/* Step 3: Transaction ID + Payment Screenshot Upload */}
      <div style={{ display: 'grid', gap: 12 }}>
        <div>
          <label className="mf-label">3. Transaction ID / 12-Digit UTR Number *</label>
          <input
            className="mf-input"
            placeholder={`Paste UTR from ${paymentApp} (e.g. 434912345678)`}
            value={utrValue}
            onChange={(e) => onUtrChange(e.target.value)}
          />
        </div>

        <div>
          <label className="mf-label">4. Upload Payment Screenshot *</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <label
              className={`mf-upload-box ${screenshotValue ? 'uploaded' : ''}`}
              style={{ flex: 1, minHeight: 74, padding: '12px 16px' }}
            >
              <input type="file" accept="image/*" hidden onChange={handleScreenshotUpload} />
              <Upload size={16} />
              <strong>{screenshotValue ? 'Screenshot Uploaded ✓' : 'Tap to Upload Payment Screenshot'}</strong>
              <span>{screenshotValue ? 'Click to replace image' : `${paymentApp} receipt photo`}</span>
            </label>

            {screenshotValue && (
              <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid #dedcd6', background: '#fff', padding: 4 }}>
                <img
                  src={screenshotValue}
                  alt="Payment screenshot preview"
                  style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8, display: 'block' }}
                />
                <button
                  type="button"
                  onClick={() => onScreenshotChange(undefined)}
                  aria-label="Remove screenshot"
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'rgba(20,20,20,0.85)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <button type="button" className="mf-btn-next" style={{ justifyContent: 'center' }} onClick={onConfirm}>
        {confirmLabel}
      </button>
    </div>
  );
};

export default DirectUpiPanel;
