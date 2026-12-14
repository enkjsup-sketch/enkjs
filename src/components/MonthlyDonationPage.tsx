import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  HeartHandshake,
  IndianRupee,
  Printer,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import type { InvoiceRecord, MonthlyDonation, RegistrationData } from '../types';
import { saveMonthlyDonation, saveNotification } from '../services/storageService';
import { issueAndEmailInvoice, openPrintableInvoice } from '../services/mailService';
import type { YoupiCreatePaymentResponse } from '../services/paymentService';
import DirectUpiPanel from './DirectUpiPanel';

interface MonthlyDonationPageProps {
  registrations: RegistrationData[];
  donations: MonthlyDonation[];
  isAdmin?: boolean;
  adminName?: string;
  onDonationSaved: () => void;
  onInvoiceIssued?: (invoice: InvoiceRecord) => void;
}

const currentYearMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const formatMonthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });
};

const MonthlyDonationPage: React.FC<MonthlyDonationPageProps> = ({
  registrations,
  donations,
  isAdmin = false,
  adminName,
  onDonationSaved,
  onInvoiceIssued,
}) => {
  const [selectedMemberTs, setSelectedMemberTs] = useState<string>('');
  const [customName, setCustomName] = useState('');
  const [customPhone, setCustomPhone] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [month, setMonth] = useState(currentYearMonth());
  const [amount, setAmount] = useState('100');
  const [notes, setNotes] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLedgerMemberTs, setSelectedLedgerMemberTs] = useState<string | null>(null);
  const [lastInvoice, setLastInvoice] = useState<InvoiceRecord | null>(null);

  const [pgSession, setPgSession] = useState<YoupiCreatePaymentResponse | null>(null);
  const [pgModalOpen, setPgModalOpen] = useState(false);
  const [directUtr, setDirectUtr] = useState('');
  const [paymentApp, setPaymentApp] = useState('PhonePe');
  const [paymentScreenshot, setPaymentScreenshot] = useState<string | undefined>(undefined);
  const [pgError, setPgError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const selectedMember = useMemo(
    () => registrations.find((r) => r.timestamp === selectedMemberTs) || null,
    [registrations, selectedMemberTs]
  );

  const persistDonation = async (
    status: 'paid' | 'pending',
    paymentMethod: string,
    paymentId?: string,
    appName?: string,
    screenshotUrl?: string
  ) => {
    const numAmount = Math.max(1, Number(amount) || 0);
    const donation: MonthlyDonation = {
      id: `don_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      memberTimestamp: activeTs,
      memberName: activeName || 'Member',
      memberPhone: activePhone,
      memberRole: activeRole,
      memberPostName: activePost,
      month,
      amount: numAmount,
      status,
      paymentMethod,
      paymentApp: appName,
      paymentId,
      paymentScreenshot: screenshotUrl,
      notes: notes.trim() || undefined,
      recordedBy: isAdmin && adminName ? adminName : 'Self',
      createdAt: new Date().toISOString(),
    };
    const ok = await saveMonthlyDonation(donation);
    if (ok) {
      const targetEmail = (selectedMember?.email || customEmail).trim();
      let mailNote = '';
      if (/^\S+@\S+\.\S+$/.test(targetEmail)) {
        const { invoice, mailResult } = await issueAndEmailInvoice({
          category: 'monthly_donation',
          memberTimestamp: donation.memberTimestamp,
          clientName: donation.memberName,
          clientEmail: targetEmail,
          clientPhone: donation.memberPhone || 'N/A',
          roleLabel: `${donation.memberRole === 'adhyaksh' ? 'Party Leader' : 'Party Member'}${donation.memberPostName ? ` • ${donation.memberPostName}` : ''}`,
          description: `E.N.K.J.S. Monthly Donation (${formatMonthLabel(month)})${notes.trim() ? ` — ${notes.trim()}` : ''}`,
          amount: numAmount,
          paymentStatus: status,
          paymentMethod,
          paymentId,
          issuedBy: isAdmin && adminName ? adminName : 'E.N.K.J.S Portal',
        });
        setLastInvoice(invoice);
        onInvoiceIssued?.(invoice);
        mailNote = mailResult.delivered
          ? ` • Invoice ${invoice.invoiceNumber} emailed to ${targetEmail} ✓`
          : ` • Invoice ${invoice.invoiceNumber} ready (Print/Outbox)`;
      } else {
        setLastInvoice(null);
        await saveNotification({
          id: `notif_don_${Date.now()}`,
          title: `Monthly Donation Received: ₹${numAmount}`,
          message: `${donation.memberName} (${formatMonthLabel(month)}) via ${paymentMethod}`,
          type: 'donation',
          recipientEmail: 'ALL',
          audience: 'admin',
          isRead: false,
          relatedId: donation.id,
          createdAt: new Date().toISOString(),
        });
      }
      setBannerMsg(
        `Saved ${status === 'paid' ? 'Paid' : 'Pending'} donation of ₹${numAmount} for ${donation.memberName} (${formatMonthLabel(month)})${mailNote}.`
      );
      onDonationSaved();
    }
  };

  const activeName = selectedMember ? selectedMember.fullName : customName.trim();
  const activePhone = selectedMember ? selectedMember.phoneNumber : customPhone.trim();
  const activeRole = selectedMember ? selectedMember.role : 'member';
  const activePost = selectedMember ? selectedMember.postName || '' : '';
  const activeTs = selectedMember ? selectedMember.timestamp : `guest-${activePhone || activeName}`;

  const handlePayWithYoupi = (e: React.FormEvent) => {
    e.preventDefault();
    setPgError(null);
    setBannerMsg(null);
    if (!activeName) {
      setPgError('Please select a member or enter your name.');
      return;
    }
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setPgError('Please enter a valid donation amount in ₹.');
      return;
    }

    const orderId = `DON-${Date.now()}`;
    setPgSession({
      paymentId: directUtr.trim() || `DIRECT-${orderId}`,
      orderId,
      amount: numAmount.toFixed(2),
      amountPaise: String(numAmount * 100),
      currency: 'INR',
      status: 'DIRECT_UPI_READY',
      checkoutUrl: '',
    });
    setPgModalOpen(true);
  };

  const handleManualSubmit = async () => {
    setPgError(null);
    if (!activeName) {
      setPgError('Please select a member or enter your name.');
      return;
    }
    await persistDonation('paid', 'Cash / Direct Transfer');
  };

  // Build per-member separate summaries (registered members + any extra guest donors)
  const memberSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<
      string,
      {
        memberTimestamp: string;
        name: string;
        phone: string;
        role: 'member' | 'adhyaksh';
        postName: string;
        photo?: string;
        entries: MonthlyDonation[];
        totalPaid: number;
        totalPending: number;
        selectedMonthPaid: number;
      }
    >();

    for (const m of registrations) {
      map.set(m.timestamp, {
        memberTimestamp: m.timestamp,
        name: m.fullName,
        phone: m.phoneNumber,
        role: m.role,
        postName: m.postName || (m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'),
        photo: m.photo,
        entries: [],
        totalPaid: 0,
        totalPending: 0,
        selectedMonthPaid: 0,
      });
    }

    for (const d of donations) {
      let bucket = map.get(d.memberTimestamp);
      if (!bucket) {
        bucket = {
          memberTimestamp: d.memberTimestamp,
          name: d.memberName,
          phone: d.memberPhone,
          role: d.memberRole,
          postName: d.memberPostName || 'Supporter',
          entries: [],
          totalPaid: 0,
          totalPending: 0,
          selectedMonthPaid: 0,
        };
        map.set(d.memberTimestamp, bucket);
      }
      bucket.entries.push(d);
      if (d.status === 'paid') {
        bucket.totalPaid += Number(d.amount || 0);
        if (d.month === month) bucket.selectedMonthPaid += Number(d.amount || 0);
      } else {
        bucket.totalPending += Number(d.amount || 0);
      }
    }

    const list = Array.from(map.values()).sort((a, b) => b.totalPaid - a.totalPaid);
    if (!q) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.postName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q)
    );
  }, [registrations, donations, month, searchQuery]);

  const totalCollectedAll = useMemo(
    () =>
      donations
        .filter((d) => d.status === 'paid')
        .reduce((sum, d) => sum + Number(d.amount || 0), 0),
    [donations]
  );

  const selectedMonthTotal = useMemo(
    () =>
      donations
        .filter((d) => d.status === 'paid' && d.month === month)
        .reduce((sum, d) => sum + Number(d.amount || 0), 0),
    [donations, month]
  );

  const inspectedMember = useMemo(
    () => memberSummaries.find((m) => m.memberTimestamp === selectedLedgerMemberTs) || null,
    [memberSummaries, selectedLedgerMemberTs]
  );

  return (
    <section className="md-wrap">
      <div className="md-head">
        <div>
          <span className="mf-kicker">MONTHLY CONTRIBUTION &amp; SUPPORT</span>
          <h2 className="ms-heading">Member Monthly Donations</h2>
          <p className="ms-sub">
            Contribute monthly donations via YouPI-PG UPI or view how much every member has paid separately.
          </p>
        </div>
        <div className="md-kpi-strip">
          <div className="md-kpi">
            <span>{formatMonthLabel(month)}</span>
            <strong>₹{selectedMonthTotal.toLocaleString('en-IN')}</strong>
          </div>
          <div className="md-kpi dark">
            <span>Total Donations</span>
            <strong>₹{totalCollectedAll.toLocaleString('en-IN')}</strong>
          </div>
        </div>
      </div>

      <div className="md-layout">
        {/* Left: User Monthly Donation Payment Form */}
        <form className="md-form-card" onSubmit={handlePayWithYoupi}>
          <div className="md-form-title">
            <HeartHandshake size={20} />
            <div>
              <h3>Make Monthly Donation</h3>
              <span>Pay securely with YouPI-PG UPI or log contribution</span>
            </div>
          </div>

          <div className="mf-field-group">
            <label className="mf-label">Select Member Profile (or leave Guest):</label>
            <select
              className="mf-input"
              value={selectedMemberTs}
              onChange={(e) => setSelectedMemberTs(e.target.value)}
            >
              <option value="">-- Enter Name Manually / Guest Member --</option>
              {registrations.map((m) => (
                <option key={m.timestamp} value={m.timestamp}>
                  {m.fullName} ({m.postName || (m.role === 'adhyaksh' ? 'Party Leader' : 'Member')}) • {m.phoneNumber}
                </option>
              ))}
            </select>
          </div>

          {!selectedMember && (
            <div style={{ display: 'grid', gap: 10, marginBottom: 12 }}>
              <div className="mf-two-col">
                <div>
                  <label className="mf-label">Member Name *</label>
                  <input
                    className="mf-input"
                    placeholder="Full name"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mf-label">Phone Number</label>
                  <input
                    className="mf-input"
                    placeholder="10-digit mobile"
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="mf-label">Client Email (for Invoice Receipt)</label>
                <input
                  type="email"
                  className="mf-input"
                  placeholder="client@example.com"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="mf-two-col">
            <div className="mf-field-group">
              <label className="mf-label">
                <Calendar size={13} style={{ display: 'inline', marginRight: 4 }} /> Donation Month
              </label>
              <input
                type="month"
                className="mf-input"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </div>

            <div className="mf-field-group">
              <label className="mf-label">
                <IndianRupee size={13} style={{ display: 'inline', marginRight: 2 }} /> Amount (₹)
              </label>
              <input
                type="number"
                min={1}
                className="mf-input"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="md-presets">
            {['100', '200', '500', '1000', '2100'].map((val) => (
              <button
                key={val}
                type="button"
                className={`md-preset-btn ${amount === val ? 'active' : ''}`}
                onClick={() => setAmount(val)}
              >
                ₹{val}
              </button>
            ))}
          </div>

          <div className="mf-field-group">
            <label className="mf-label">Note / Purpose (optional)</label>
            <input
              className="mf-input"
              placeholder="e.g. Monthly Seva Fund, Community Drive"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {pgError && <div className="mf-pg-error" style={{ marginBottom: 10 }}>{pgError}</div>}
          {bannerMsg && (
            <div className="md-success-banner" style={{ flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={15} /> {bannerMsg}
              </span>
              {lastInvoice && (
                <button
                  type="button"
                  onClick={() => openPrintableInvoice(lastInvoice)}
                  className="mf-pill"
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                >
                  <Printer size={12} /> Print / PDF Invoice
                </button>
              )}
            </div>
          )}

          <div className="md-form-actions">
            <button type="submit" className="mf-btn-next" style={{ flex: 1, justifyContent: 'center' }}>
              <CreditCard size={15} />
              {`Pay ₹${amount || 0} via UPI (PhonePe / GPay / Paytm)`}
            </button>
            {isAdmin && (
              <button type="button" className="mf-btn-back" onClick={handleManualSubmit}>
                Record Direct Payment (Admin)
              </button>
            )}
          </div>
        </form>

        {/* Right: Separate Per-Member Donation Tracker */}
        <div className="md-ledger-card">
          <div className="md-ledger-head">
            <div>
              <h3>Every Member Separate Ledger</h3>
              <span>{memberSummaries.length} member accounts tracked</span>
            </div>
            <div className="md-search">
              <Search size={14} />
              <input
                placeholder="Filter by member or post..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="md-member-grid">
            {memberSummaries.map((m) => (
              <article
                key={m.memberTimestamp}
                className={`md-member-item ${
                  selectedLedgerMemberTs === m.memberTimestamp ? 'selected' : ''
                }`}
                onClick={() =>
                  setSelectedLedgerMemberTs(
                    selectedLedgerMemberTs === m.memberTimestamp ? null : m.memberTimestamp
                  )
                }
              >
                <div className="md-member-top">
                  <div className="md-avatar">
                    {m.photo ? (
                      <img src={m.photo} alt={m.name} />
                    ) : (
                      <span>{m.name.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="md-member-meta">
                    <strong>{m.name}</strong>
                    <span>{m.postName}</span>
                  </div>
                  <span
                    className={`md-status-pill ${m.selectedMonthPaid > 0 ? 'paid' : 'pending'}`}
                  >
                    {m.selectedMonthPaid > 0
                      ? `${month}: ₹${m.selectedMonthPaid}`
                      : `${month}: Due`}
                  </span>
                </div>

                <div className="md-member-stats">
                  <div>
                    <span>Total Paid</span>
                    <b>₹{m.totalPaid.toLocaleString('en-IN')}</b>
                  </div>
                  <div>
                    <span>Months Paid</span>
                    <b>{m.entries.filter((e) => e.status === 'paid').length} entries</b>
                  </div>
                </div>
              </article>
            ))}

            {memberSummaries.length === 0 && (
              <p className="ms-empty">No matching member records found.</p>
            )}
          </div>

          {inspectedMember && (
            <div className="md-detail-drawer">
              <div className="md-detail-head">
                <div>
                  <UserCheck size={16} />
                  <strong>{inspectedMember.name} — Monthly History</strong>
                </div>
                <button
                  type="button"
                  className="mf-clear-link"
                  onClick={() => setSelectedLedgerMemberTs(null)}
                >
                  Close
                </button>
              </div>
              {inspectedMember.entries.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  No monthly donations recorded yet for this member.
                </p>
              ) : (
                <div className="md-history-list">
                  {inspectedMember.entries.map((entry) => (
                    <div key={entry.id} className="md-history-row">
                      <div>
                        <strong>{formatMonthLabel(entry.month)}</strong>
                        <span>
                          {entry.paymentMethod} {entry.notes ? `• ${entry.notes}` : ''}
                        </span>
                      </div>
                      <span className={`md-status-pill ${entry.status}`}>
                        ₹{entry.amount} • {entry.status === 'paid' ? 'Paid' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Embedded YouPI-PG UPI Checkout Modal */}
      {pgModalOpen && pgSession && (
        <div className="mf-pg-modal-backdrop" role="dialog" aria-modal="true">
          <div className="mf-pg-modal">
            <div className="mf-pg-modal-head">
              <div>
                <strong>Monthly Donation UPI Checkout &amp; Proof</strong>
                <span>
                  Order {pgSession.orderId} • ₹{pgSession.amount} • App: <b>{paymentApp}</b>
                </span>
              </div>
              <div className="mf-pg-modal-actions">
                <button
                  type="button"
                  className="mf-close"
                  onClick={() => setPgModalOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <DirectUpiPanel
              amount={pgSession.amount}
              orderId={pgSession.orderId}
              note={`ENKJS Donation ${month}`}
              paymentApp={paymentApp}
              onPaymentAppChange={setPaymentApp}
              utrValue={directUtr}
              onUtrChange={setDirectUtr}
              screenshotValue={paymentScreenshot}
              onScreenshotChange={setPaymentScreenshot}
              confirmLabel="Submit Payment Proof & Email Invoice ✓"
              onConfirm={async () => {
                if (!directUtr.trim()) {
                  alert('Please enter your UPI Transaction ID / UTR reference number.');
                  return;
                }
                if (!paymentScreenshot) {
                  alert('Please upload your payment screenshot.');
                  return;
                }
                await persistDonation(
                  'paid',
                  `${paymentApp} (Direct UPI)`,
                  directUtr.trim(),
                  paymentApp,
                  paymentScreenshot
                );
                setDirectUtr('');
                setPaymentScreenshot(undefined);
                setPgModalOpen(false);
              }}
            />

            <div className="mf-pg-modal-foot">
              <button
                type="button"
                className="mf-btn-back"
                onClick={() => setPgModalOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default MonthlyDonationPage;
