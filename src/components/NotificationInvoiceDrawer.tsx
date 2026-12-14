import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCheck,
  FileText,
  Mail,
  Printer,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import type { InvoiceRecord, PortalNotification } from '../types';
import {
  buildMailtoInvoiceUrl,
  openPrintableInvoice,
  resendInvoiceEmail,
} from '../services/mailService';
import { markAllNotificationsRead, markNotificationRead } from '../services/storageService';

interface NotificationInvoiceDrawerProps {
  open: boolean;
  initialTab?: 'notifications' | 'invoices';
  notifications: PortalNotification[];
  invoices: InvoiceRecord[];
  onClose: () => void;
  onRefresh: () => void;
}

const NotificationInvoiceDrawer: React.FC<NotificationInvoiceDrawerProps> = ({
  open,
  initialTab = 'notifications',
  notifications,
  invoices,
  onClose,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'notifications' | 'invoices'>(initialTab);
  const [emailFilter, setEmailFilter] = useState('');
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const portalNotifications = useMemo(
    () => notifications.filter((n) => n.audience === 'all' || n.audience === 'member'),
    [notifications]
  );

  const unreadCount = useMemo(
    () => portalNotifications.filter((n) => !n.isRead).length,
    [portalNotifications]
  );

  const filteredInvoices = useMemo(() => {
    const q = emailFilter.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (i) =>
        i.clientEmail.toLowerCase().includes(q) ||
        i.clientName.toLowerCase().includes(q) ||
        i.invoiceNumber.toLowerCase().includes(q)
    );
  }, [invoices, emailFilter]);

  if (!open) return null;

  const handleMarkRead = async (id: string) => {
    await markNotificationRead(id);
    onRefresh();
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead('member');
    onRefresh();
  };

  const handleResend = async (inv: InvoiceRecord) => {
    setResendingId(inv.id);
    setStatusMsg(null);
    const { mailResult } = await resendInvoiceEmail(inv);
    setResendingId(null);
    setStatusMsg(
      mailResult.delivered
        ? `Invoice ${inv.invoiceNumber} emailed to ${inv.clientEmail} ✓`
        : `${inv.invoiceNumber} saved to Outbox (${mailResult.reason || 'Configure SMTP in .env for live email'}). Use Print PDF or Mail App below.`
    );
    onRefresh();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: 'rgba(15,15,15,0.45)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(480px, 100vw)',
          height: '100%',
          background: '#fbfaf7',
          borderLeft: '1px solid #e6e4de',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-16px 0 48px rgba(0,0,0,0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '20px 22px 14px',
            borderBottom: '1px solid #e8e6e0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <span className="mf-kicker" style={{ marginBottom: 2 }}>
              PORTAL UPDATES &amp; BILLING
            </span>
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: '#141414' }}>
              Notifications &amp; Invoices
            </h3>
          </div>
          <button
            type="button"
            className="mf-close"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            padding: '12px 22px',
            borderBottom: '1px solid #efeee9',
            background: '#ffffff',
          }}
        >
          <button
            type="button"
            onClick={() => setTab('notifications')}
            style={{
              flex: 1,
              height: 36,
              borderRadius: 999,
              border: 'none',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: tab === 'notifications' ? '#141414' : '#f1efea',
              color: tab === 'notifications' ? '#fff' : '#333',
            }}
          >
            <Bell size={14} /> Notifications ({unreadCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('invoices')}
            style={{
              flex: 1,
              height: 36,
              borderRadius: 999,
              border: 'none',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: tab === 'invoices' ? '#141414' : '#f1efea',
              color: tab === 'invoices' ? '#fff' : '#333',
            }}
          >
            <FileText size={14} /> Invoices ({invoices.length})
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
          {statusMsg && (
            <div
              style={{
                marginBottom: 12,
                padding: '10px 14px',
                borderRadius: 12,
                background: '#eef6f1',
                border: '1px solid #b6dec5',
                color: '#166534',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {statusMsg}
            </div>
          )}

          {tab === 'notifications' && (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12,
                }}
              >
                <span style={{ fontSize: 12.5, color: '#6b6a65' }}>
                  Events, invoices &amp; registration updates
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAll}
                    className="mf-clear-link"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <CheckCheck size={13} /> Mark all read
                  </button>
                )}
              </div>

              {portalNotifications.length === 0 ? (
                <div
                  style={{
                    background: '#fff',
                    border: '1px dashed #d8d6d0',
                    borderRadius: 16,
                    padding: 28,
                    textAlign: 'center',
                    color: '#7d7c79',
                    fontSize: 13.5,
                  }}
                >
                  No notifications yet. Event plans, payment alerts, and emailed invoices will appear here.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {portalNotifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => !n.isRead && handleMarkRead(n.id)}
                      style={{
                        background: n.isRead ? '#ffffff' : '#f3f7f4',
                        border: n.isRead ? '1px solid #e7e6e1' : '1.5px solid #141414',
                        borderRadius: 14,
                        padding: '12px 14px',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.06em',
                            color: '#4a4945',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {n.type === 'event' ? <Calendar size={11} /> : <Bell size={11} />}
                          {n.type}
                        </span>
                        <span style={{ fontSize: 11, color: '#8c8b88' }}>
                          {new Date(n.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>
                      <p style={{ margin: '5px 0 3px', fontSize: 14, fontWeight: 700, color: '#141414' }}>
                        {n.title}
                      </p>
                      <p style={{ margin: 0, fontSize: 12.5, color: '#52514d', lineHeight: 1.45 }}>
                        {n.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'invoices' && (
            <>
              <div style={{ marginBottom: 14 }}>
                <input
                  className="mf-input"
                  placeholder="Filter invoices by client email, name, or INV-..."
                  value={emailFilter}
                  onChange={(e) => setEmailFilter(e.target.value)}
                />
              </div>

              {filteredInvoices.length === 0 ? (
                <div
                  style={{
                    background: '#fff',
                    border: '1px dashed #d8d6d0',
                    borderRadius: 16,
                    padding: 28,
                    textAlign: 'center',
                    color: '#7d7c79',
                    fontSize: 13.5,
                  }}
                >
                  No invoices found yet. Invoices are automatically issued on registration &amp; donations.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 12 }}>
                  {filteredInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e7e6e1',
                        borderRadius: 16,
                        padding: 14,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#6b6a65' }}>
                            {inv.invoiceNumber}
                          </div>
                          <div style={{ fontSize: 15, fontWeight: 700, color: '#141414' }}>
                            {inv.clientName}
                          </div>
                          <div style={{ fontSize: 12, color: '#555' }}>{inv.clientEmail}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 16, fontWeight: 800, color: '#141414' }}>
                            ₹{inv.amount.toLocaleString('en-IN')}
                          </div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: 4,
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 999,
                              background: inv.paymentStatus === 'paid' ? '#e6f5ec' : '#fef3c7',
                              color: inv.paymentStatus === 'paid' ? '#166534' : '#92400e',
                            }}
                          >
                            {inv.paymentStatus.toUpperCase()} • Mail{' '}
                            {inv.emailStatus === 'sent' ? 'Sent ✓' : 'Outbox'}
                          </span>
                        </div>
                      </div>

                      <p style={{ margin: '8px 0 10px', fontSize: 12.5, color: '#555' }}>
                        {inv.description}
                      </p>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => openPrintableInvoice(inv)}
                          className="mf-pill"
                          style={{ fontSize: 11.5, padding: '6px 12px' }}
                        >
                          <Printer size={12} /> Print / PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResend(inv)}
                          disabled={resendingId === inv.id}
                          className="mf-pill"
                          style={{
                            fontSize: 11.5,
                            padding: '6px 12px',
                            background: '#141414',
                            color: '#fff',
                          }}
                        >
                          {resendingId === inv.id ? (
                            <RefreshCw size={12} />
                          ) : (
                            <Send size={12} />
                          )}
                          {resendingId === inv.id ? 'Sending...' : 'Email Client'}
                        </button>
                        <a
                          href={buildMailtoInvoiceUrl(inv)}
                          className="mf-pill"
                          style={{ fontSize: 11.5, padding: '6px 12px' }}
                        >
                          <Mail size={12} /> Mail App
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default NotificationInvoiceDrawer;
