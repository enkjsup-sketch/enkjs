'use client';

import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import OrbitHero from './components/OrbitHero';
import MembershipForm from './components/MembershipForm';
import type {
  AdminUser,
  InvoiceRecord,
  MonthlyDonation,
  PortalNotification,
  RegistrationData,
} from './types';
import {
  fetchInvoicesFromCloud,
  fetchMonthlyDonationsFromCloud,
  fetchNotificationsFromCloud,
  fetchRegistrationDetails,
  fetchRegistrationsFromCloud,
  syncUnsyncedData,
} from './services/storageService';

const MembersShowcase = lazy(() => import('./components/MembersShowcase'));
const MonthlyDonationPage = lazy(() => import('./components/MonthlyDonationPage'));
const FernlyAdminDashboard = lazy(() => import('./components/FernlyAdminDashboard'));
const NotificationInvoiceDrawer = lazy(() => import('./components/NotificationInvoiceDrawer'));
const PortalFooter = lazy(() => import('./components/PortalFooter'));

type ViewTab = 'home' | 'form' | 'members' | 'donations' | 'admin';

export function App() {
  const [activeTab, setActiveTab] = useState<ViewTab>('home');
  const [currentAdmin, setCurrentAdmin] = useState<AdminUser | null>(null);
  const [editingRecord, setEditingRecord] = useState<RegistrationData | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationData[]>([]);
  const [donations, setDonations] = useState<MonthlyDonation[]>([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'notifications' | 'invoices'>('notifications');

  const formSectionRef = useRef<HTMLDivElement>(null);
  const membersSectionRef = useRef<HTMLDivElement>(null);
  const donationsSectionRef = useRef<HTMLDivElement>(null);

  const refreshData = async () => {
    const [data, donData, notifData, invData] = await Promise.all([
      fetchRegistrationsFromCloud(),
      fetchMonthlyDonationsFromCloud(),
      fetchNotificationsFromCloud(),
      fetchInvoicesFromCloud(),
    ]);
    setRegistrations([...data].reverse());
    setDonations(donData);
    setNotifications(notifData);
    setInvoices(invData);
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem('enkjs_current_admin');
      if (saved) setCurrentAdmin(JSON.parse(saved));
    } catch {
      // ignore
    }
    syncUnsyncedData().finally(() => {
      refreshData();
    });
    const onFocus = () => {
      refreshData();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const unreadCount = useMemo(
    () =>
      notifications.filter(
        (n) => !n.isRead && (n.audience === 'all' || n.audience === 'member')
      ).length,
    [notifications]
  );

  const ringPhotos = useMemo(
    () =>
      registrations
        .map((r) => r.photo)
        .filter((u): u is string => Boolean(u && /^(data:image\/|https?:\/\/|\/)/.test(u.trim()))),
    [registrations]
  );

  const handleNavClick = (target: ViewTab) => {
    setEditingRecord(null);
    setActiveTab(target);
    refreshData();
    if (target === 'form') {
      setTimeout(() => formSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else if (target === 'members') {
      setTimeout(() => membersSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else if (target === 'donations') {
      setTimeout(() => donationsSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAdminLogin = (admin: AdminUser) => {
    setCurrentAdmin(admin);
    localStorage.setItem('enkjs_current_admin', JSON.stringify(admin));
  };

  const handleAdminLogout = () => {
    setCurrentAdmin(null);
    localStorage.removeItem('enkjs_current_admin');
  };

  const handleEditRecord = async (record: RegistrationData) => {
    const full = (await fetchRegistrationDetails(record.timestamp)) || record;
    setEditingRecord(full);
    setActiveTab('form');
    setTimeout(() => formSectionRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  const handleInvoiceIssued = () => {
    refreshData();
    setDrawerTab('invoices');
    setDrawerOpen(true);
  };

  if (activeTab === 'admin') {
    return (
      <div className="enkjs-app" style={{ minHeight: '100dvh' }}>
        <Suspense
          fallback={
            <div style={{ padding: 48, textAlign: 'center', fontWeight: 600 }}>
              Loading Admin Panel...
            </div>
          }
        >
          <FernlyAdminDashboard
            currentAdmin={currentAdmin}
            onLogin={handleAdminLogin}
            onLogout={handleAdminLogout}
            onEdit={handleEditRecord}
            onNewMember={() => handleNavClick('form')}
            onBackToPortal={() => handleNavClick('home')}
            onDataChange={refreshData}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="enkjs-app">
      {/* Exact OrbitHero Header & Hero Stage */}
      <OrbitHero
        brand="E.N.K.J.S"
        titleLine1="A clearer path"
        titleLine2="for every member."
        subtitle={
          'E.N.K.J.S helps you register members, verify documents,\nand protect all records in Supabase — in one unified portal.'
        }
        primaryCta="Join Membership"
        secondaryCta="View Members"
        activeNav={activeTab}
        ringPhotos={ringPhotos}
        unreadCount={unreadCount}
        onNotificationsClick={() => {
          setDrawerTab('notifications');
          setDrawerOpen(true);
        }}
        onNavClick={handleNavClick}
        onPrimaryClick={() => handleNavClick('form')}
        onSecondaryClick={() => handleNavClick('members')}
      />

      {/* Main Portal Content */}
      <main className="portal-main">
        {(activeTab === 'home' || activeTab === 'form') && (
          <div ref={formSectionRef} className="portal-section">
            <MembershipForm
              key={editingRecord?.timestamp || 'new-form'}
              initialData={editingRecord}
              currentAdmin={currentAdmin}
              onSuccess={() => {
                setEditingRecord(null);
                refreshData();
                if (currentAdmin) setActiveTab('admin');
              }}
              onInvoiceIssued={handleInvoiceIssued}
              onClose={activeTab === 'form' ? () => setActiveTab('home') : undefined}
            />
          </div>
        )}

        {(activeTab === 'home' || activeTab === 'members') && (
          <div ref={membersSectionRef} className="portal-section">
            <Suspense fallback={<div style={{ padding: 24, textAlign: 'center' }}>Loading members...</div>}>
              <MembersShowcase
                registrations={registrations}
                onJoinClick={() => handleNavClick('form')}
              />
            </Suspense>
          </div>
        )}

        {(activeTab === 'home' || activeTab === 'donations') && (
          <div ref={donationsSectionRef} className="portal-section">
            <Suspense fallback={<div style={{ padding: 24, textAlign: 'center' }}>Loading donations...</div>}>
              <MonthlyDonationPage
                registrations={registrations}
                donations={donations}
                isAdmin={Boolean(currentAdmin)}
                adminName={currentAdmin?.name}
                onDonationSaved={refreshData}
                onInvoiceIssued={handleInvoiceIssued}
              />
            </Suspense>
          </div>
        )}
      </main>

      {drawerOpen && (
        <Suspense fallback={null}>
          <NotificationInvoiceDrawer
            open={drawerOpen}
            initialTab={drawerTab}
            notifications={notifications}
            invoices={invoices}
            onClose={() => setDrawerOpen(false)}
            onRefresh={refreshData}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <PortalFooter />
      </Suspense>
    </div>
  );
}

export default App;
