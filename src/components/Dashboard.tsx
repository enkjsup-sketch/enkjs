import React, { useEffect, useState } from 'react';
import {
  Search,
  Lock,
  Edit,
  LogOut,
  CloudUpload,
  RefreshCw,
  Trash2,
  ChevronDown,
  ChevronUp,
  UserPlus,
  Users,
  ShieldCheck,
  Database,
} from 'lucide-react';
import type { AdminUser, RegistrationData } from '../types';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  addAdminUser,
  deleteRegistration,
  fetchAdmins,
  fetchRegistrationsFromCloud,
  syncUnsyncedData,
  verifyAdminLogin,
} from '../services/storageService';

interface DashboardProps {
  currentAdmin: AdminUser | null;
  onLogin: (admin: AdminUser) => void;
  onLogout: () => void;
  onEdit: (data: RegistrationData) => void;
  onNewMember: () => void;
  onDataChange?: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({
  currentAdmin,
  onLogin,
  onLogout,
  onEdit,
  onNewMember,
  onDataChange,
}) => {
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [registrations, setRegistrations] = useState<RegistrationData[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'member' | 'adhyaksh'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Add new admin form
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');

  const loadAllData = async () => {
    const data = await fetchRegistrationsFromCloud();
    setRegistrations([...data].reverse());
    const adminList = await fetchAdmins();
    setAdmins(adminList);
  };

  useEffect(() => {
    if (currentAdmin) {
      loadAllData();
    }
  }, [currentAdmin]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    const admin = await verifyAdminLogin(loginEmail, loginPin);
    setLoggingIn(false);

    if (admin) {
      onLogin(admin);
    } else {
      setAuthError('Invalid admin email or PIN. Default: admin@enkjs.com / 2245');
    }
  };

  const handleSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    const result = await syncUnsyncedData();
    setIsSyncing(false);

    if (!result.configured) {
      alert(
        'Supabase keys are not configured yet in .env (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY). Data is safely stored locally until connected.'
      );
      return;
    }

    await loadAllData();
    onDataChange?.();
    if (result.total === 0) {
      alert('All records are already synced with Supabase!');
    } else {
      alert(`Synced ${result.success} of ${result.total} records to Supabase.`);
    }
  };

  const handleDelete = async (reg: RegistrationData) => {
    if (!window.confirm(`Are you sure you want to delete ${reg.fullName}?`)) return;
    const ok = await deleteRegistration(reg.timestamp);
    if (ok) {
      await loadAllData();
      onDataChange?.();
    } else {
      alert('Failed to delete record.');
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminName.trim() || !newAdminEmail.trim() || newAdminPin.trim().length < 4) {
      alert('Please enter Name, Email, and a 4+ digit PIN.');
      return;
    }
    const added = await addAdminUser({
      name: newAdminName.trim(),
      email: newAdminEmail.trim().toLowerCase(),
      pin: newAdminPin.trim(),
      role: 'admin',
      isActive: true,
    });
    if (added) {
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPin('');
      setShowAddAdmin(false);
      await loadAllData();
      alert('New admin added! They can now log in with their email & PIN.');
    } else {
      alert('An admin with this email already exists.');
    }
  };

  if (!currentAdmin) {
    return (
      <div className="mf-wrapper">
        <div className="mf-card-back" />
        <div className="mf-card" style={{ maxWidth: 460 }}>
          <div className="mf-body">
            <span className="mf-kicker">MULTI-ADMIN ACCESS</span>
            <h2 className="mf-title">Admin Portal Login</h2>
            <p className="mf-desc">
              Sign in with your authorized admin email and PIN to manage members and Supabase cloud protection.
            </p>

            <form onSubmit={handleLoginSubmit} className="ad-login-form">
              <div className="mf-field-group">
                <label className="mf-label">Admin Email</label>
                <input
                  className="mf-input"
                  type="email"
                  placeholder="admin@enkjs.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </div>

              <div className="mf-field-group">
                <label className="mf-label">Security PIN</label>
                <input
                  className="mf-input"
                  type="password"
                  placeholder="Enter PIN (e.g. 2245)"
                  value={loginPin}
                  onChange={(e) => setLoginPin(e.target.value)}
                  required
                />
              </div>

              {authError && <p className="ad-error">{authError}</p>}

              <button type="submit" className="mf-btn-next" style={{ width: '100%' }} disabled={loggingIn}>
                <Lock size={15} /> {loggingIn ? 'Verifying...' : 'Unlock Admin Dashboard'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const filtered = registrations.filter((r) => {
    const matchesRole = roleFilter === 'all' || r.role === roleFilter;
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      r.fullName.toLowerCase().includes(q) ||
      r.phoneNumber.includes(q) ||
      (r.rollNumber || '').toLowerCase().includes(q) ||
      r.email.toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  const paidCount = registrations.filter((r) => r.restorationFees === 'done').length;
  const syncedCount = registrations.filter((r) => r.syncedToCloud).length;

  return (
    <section className="ad-shell">
      <div className="ad-main">
        {/* Top bar */}
        <div className="ad-topbar">
          <div>
            <span className="ms-eyebrow">• SUPABASE PROTECTED • MULTI-ADMIN PANEL</span>
            <h2 className="ad-title">Manage Registrations</h2>
          </div>

          <div className="ad-actions">
            <button type="button" className="mf-btn-back" onClick={handleSync} disabled={isSyncing}>
              {isSyncing ? <RefreshCw size={15} className="spin-icon" /> : <CloudUpload size={15} />}
              {isSyncing ? 'Syncing...' : 'Sync to Supabase'}
            </button>
            <button type="button" className="mf-btn-next" onClick={onNewMember}>
              <UserPlus size={15} /> Add Member
            </button>
          </div>
        </div>

        {/* Filter pills */}
        <div className="ad-filter-row">
          <div className="ad-pills">
            <button
              type="button"
              className={`ad-pill ${roleFilter === 'all' ? 'active' : ''}`}
              onClick={() => setRoleFilter('all')}
            >
              All ({registrations.length})
            </button>
            <button
              type="button"
              className={`ad-pill ${roleFilter === 'member' ? 'active' : ''}`}
              onClick={() => setRoleFilter('member')}
            >
              Members
            </button>
            <button
              type="button"
              className={`ad-pill ${roleFilter === 'adhyaksh' ? 'active' : ''}`}
              onClick={() => setRoleFilter('adhyaksh')}
            >
              Adhyaksh
            </button>
          </div>

          <div className="ad-search-box">
            <Search size={15} />
            <input
              placeholder="Search name, phone, email, roll no..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* Records Grid */}
        <div className="ad-records">
          {filtered.length === 0 ? (
            <div className="ad-empty">No matching member records found.</div>
          ) : (
            filtered.map((reg) => {
              const isExpanded = expandedId === reg.timestamp;
              return (
                <div key={reg.timestamp} className="ad-record-card">
                  <div
                    className="ad-record-head"
                    onClick={() => setExpandedId(isExpanded ? null : reg.timestamp)}
                  >
                    <div className="ad-record-id">
                      <div className="ad-avatar-mini">
                        {reg.photo ? (
                          <img src={reg.photo} alt={reg.fullName} />
                        ) : (
                          reg.fullName.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div>
                        <h4>
                          {reg.fullName}{' '}
                          <span className="ad-cloud-pill">
                            {reg.syncedToCloud ? '☁️ Protected' : 'Local'}
                          </span>
                        </h4>
                        <p>
                          {reg.role === 'adhyaksh' ? 'Party Leader' : 'Member'} • {reg.phoneNumber}
                        </p>
                      </div>
                    </div>

                    <div className="ad-record-right">
                      <span
                        className={`ms-status-tag ${reg.restorationFees === 'done' ? 'paid' : ''}`}
                      >
                        {reg.restorationFees === 'done' ? 'PAID' : 'PENDING'}
                      </span>
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="ad-record-body">
                      <div className="ad-detail-grid">
                        <div>
                          <label>Email</label>
                          <p>
                            {reg.email} {reg.isEmailVerified ? '✓' : '(Unverified)'}
                          </p>
                        </div>
                        <div>
                          <label>Age</label>
                          <p>{reg.age}</p>
                        </div>
                        <div>
                          <label>Roll Number</label>
                          <p>{reg.rollNumber || 'N/A'}</p>
                        </div>
                        <div>
                          <label>Added / Edited By</label>
                          <p>{reg.addedByAdmin || 'Self'}</p>
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                          <label>Address</label>
                          <p>{reg.address}</p>
                        </div>
                      </div>

                      <div className="ad-record-actions">
                        <button type="button" className="mf-btn-back" onClick={() => onEdit(reg)}>
                          <Edit size={14} /> Edit Details
                        </button>
                        <button
                          type="button"
                          className="ad-btn-delete"
                          onClick={() => handleDelete(reg)}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right Sidebar — Inspired by Image 5 */}
      <aside className="ad-sidebar">
        <div className="ad-profile-card">
          <div className="ad-profile-top">
            <span className="ad-db-badge">
              <Database size={13} /> {isSupabaseConfigured ? 'Supabase Live' : 'Local Cache'}
            </span>
            <button type="button" className="ad-logout-btn" onClick={onLogout} title="Logout">
              <LogOut size={15} />
            </button>
          </div>
          <div className="ad-admin-avatar">{currentAdmin.name.slice(0, 2).toUpperCase()}</div>
          <h3>{currentAdmin.name}</h3>
          <p>{currentAdmin.email}</p>
        </div>

        <div className="ad-stat-card">
          <h4>Portal Overview</h4>
          <div className="ad-stat-row">
            <span>Total Members</span>
            <strong>{registrations.length}</strong>
          </div>
          <div className="ad-stat-row">
            <span>Fees Paid</span>
            <strong>{paidCount}</strong>
          </div>
          <div className="ad-stat-row">
            <span>Cloud Protected</span>
            <strong>{syncedCount}</strong>
          </div>
        </div>

        <div className="ad-stat-card">
          <div className="ad-admins-head">
            <h4>
              <Users size={14} /> Active Admins ({admins.length})
            </h4>
            <button
              type="button"
              className="mf-clear-link"
              onClick={() => setShowAddAdmin(!showAddAdmin)}
            >
              {showAddAdmin ? 'Cancel' : '+ Add Admin'}
            </button>
          </div>

          {showAddAdmin && (
            <form onSubmit={handleCreateAdmin} className="ad-add-admin-form">
              <input
                className="mf-input"
                placeholder="Admin Name"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
              />
              <input
                className="mf-input"
                type="email"
                placeholder="Admin Email"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
              />
              <input
                className="mf-input"
                type="password"
                placeholder="PIN (4+ digits)"
                value={newAdminPin}
                onChange={(e) => setNewAdminPin(e.target.value)}
              />
              <button type="submit" className="mf-btn-next" style={{ width: '100%' }}>
                Save Admin
              </button>
            </form>
          )}

          <div className="ad-admin-list">
            {admins.map((a) => (
              <div key={a.email} className="ad-admin-item">
                <ShieldCheck size={14} />
                <div>
                  <strong>{a.name}</strong>
                  <span>{a.email}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </section>
  );
};

export default Dashboard;
