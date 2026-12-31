import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type Variants,
} from 'motion/react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudUpload,
  Download,
  Edit,
  Eye,
  Flag,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogOut,
  Mail,
  Moon,
  Palette,
  Pause,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Square,
  SquareCheckBig,
  Sun,
  Trash2,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import type {
  AdminUser,
  InvoiceRecord,
  MonthlyDonation,
  PortalNotification,
  RegistrationData,
} from '../types';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  addAdminUser,
  deleteMonthlyDonation,
  deleteRegistration,
  fetchAdmins,
  fetchInvoicesFromCloud,
  fetchMonthlyDonationsFromCloud,
  fetchNotificationsFromCloud,
  fetchRegistrationDetails,
  fetchRegistrationsFromCloud,
  markAllNotificationsRead,
  markNotificationRead,
  removeAdminUser,
  saveMonthlyDonation,
  saveNotification,
  saveRegistration,
  syncUnsyncedData,
  verifyAdminLogin,
} from '../services/storageService';
import {
  broadcastEventPlanToMembers,
  emailMemberDossierToAdmin,
  issueAndEmailInvoice,
  openPrintableInvoice,
  resendInvoiceEmail,
  sendMailViaApi,
  sendOtpVerificationEmail,
} from '../services/mailService';

type View =
  | 'dashboard'
  | 'tasks'
  | 'members'
  | 'donations'
  | 'invoices'
  | 'calendar'
  | 'analytics'
  | 'team'
  | 'settings'
  | 'help';
type Theme = 'light' | 'dark';
type MemberFilter = 'all' | 'member' | 'adhyaksh' | 'pending';
type TaskStatus = 'todo' | 'progress' | 'review' | 'done';
type TaskPri = 'high' | 'med' | 'low';
type TaskFilter = 'all' | 'high' | 'week';
type ReportPeriod = 'weekly' | 'monthly' | 'yearly';
type EventKind = 'meeting' | 'task' | 'review' | 'deadline';

interface AdminTask {
  id: string;
  title: string;
  tag: string;
  pri: TaskPri;
  status: TaskStatus;
  dueDate: string; // YYYY-MM-DD
  notes?: string;
}

interface CalEvent {
  id: string;
  date: string; // YYYY-MM-DD
  from: string;
  to: string;
  title: string;
  kind: EventKind;
  notes?: string;
}

const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const E_IN: [number, number, number, number] = [0.4, 0, 1, 1];

const TINTS = ['#f6c6c2', '#cdeccf', '#cfd6f7', '#f5dfb5', '#e5d3f5', '#c9ebf0'];

const ACCENTS = [
  { id: '#1d7347', label: 'Forest', hex: '#1d7347' },
  { id: '#1f4fa8', label: 'Ocean', hex: '#1f4fa8' },
  { id: '#0f766e', label: 'Teal', hex: '#0f766e' },
  { id: '#b1491d', label: 'Ember', hex: '#b1491d' },
];

const NAV_GROUPS: { id: string; label: string; items: { id: View; label: string; icon: LucideIcon }[] }[] = [
  {
    id: 'menu',
    label: 'Menu',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'tasks', label: 'Tasks', icon: SquareCheckBig },
      { id: 'members', label: 'Members', icon: Users },
      { id: 'donations', label: 'Donations', icon: IndianRupee },
      { id: 'invoices', label: 'Invoices & Mail', icon: Mail },
      { id: 'calendar', label: 'Calendar', icon: CalendarDays },
      { id: 'analytics', label: 'Analytics', icon: ChartNoAxesColumn },
      { id: 'team', label: 'Admins', icon: ShieldCheck },
    ],
  },
  {
    id: 'general',
    label: 'General',
    items: [
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'help', label: 'Help', icon: LifeBuoy },
    ],
  },
];

const STATUS_COLS: { id: TaskStatus; label: string; dot: string }[] = [
  { id: 'todo', label: 'To do', dot: 'var(--fy-hatch)' },
  { id: 'progress', label: 'In progress', dot: '#d99a1e' },
  { id: 'review', label: 'In review', dot: '#4f6d43' },
  { id: 'done', label: 'Done', dot: 'var(--fy-600)' },
];

const TASKS_KEY = 'enkjs_admin_tasks';
const EVENTS_KEY = 'enkjs_calendar_events';

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const addDaysIso = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDate(d);
};

const SEED_TASKS: AdminTask[] = [
  { id: 't1', title: 'Verify new Adhaar & Shapath Patra uploads', tag: 'Verification', pri: 'high', status: 'progress', dueDate: addDaysIso(1), notes: 'Check digital photo clarity' },
  { id: 't2', title: 'Confirm ₹200 Party Leader fee receipts', tag: 'Finance', pri: 'high', status: 'todo', dueDate: addDaysIso(2), notes: 'Cross-check with Supabase' },
  { id: 't3', title: 'Assign district post names to new members', tag: 'Operations', pri: 'med', status: 'review', dueDate: addDaysIso(4) },
  { id: 't4', title: 'Weekly Supabase backup verification', tag: 'Cloud', pri: 'low', status: 'done', dueDate: addDaysIso(-1) },
];

const SEED_EVENTS: CalEvent[] = [
  { id: 'e1', date: addDaysIso(0), from: '10:00', to: '11:00', title: 'Member Verification Review', kind: 'review', notes: 'Check pending OTP & photos' },
  { id: 'e2', date: addDaysIso(0), from: '15:00', to: '16:00', title: 'Adhyaksh Coordination Call', kind: 'meeting', notes: 'Monthly planning' },
  { id: 'e3', date: addDaysIso(2), from: '11:00', to: '12:00', title: 'Fee Audit Deadline', kind: 'deadline', notes: '₹100 / ₹200 reconciliation' },
];

const STYLE = `
.fy-root{
  --fy-950:color-mix(in srgb,var(--fy-a) 46%,#000);--fy-800:color-mix(in srgb,var(--fy-a) 76%,#000);
  --fy-700:var(--fy-a);--fy-600:color-mix(in oklab,var(--fy-a) 86%,#fff);
  --fy-400:color-mix(in oklab,var(--fy-a) 60%,#fff);--fy-100:color-mix(in oklab,var(--fy-a) 13%,#fff);
  --background:#e9ebe9;--muted:rgba(245,246,245,0.78);--card:rgba(253,253,252,0.85);--card-foreground:#131a15;--foreground:#131a15;
  --muted-foreground:#646d67;--border:#e3e7e4;--ring:var(--fy-600);
  --fy-faint:#6c756f;--fy-hatch:#8d9a92;--fy-text:var(--fy-800);--fy-mark:var(--fy-700);--fy-strong:var(--fy-950);
  --fy-line:var(--fy-950);--fy-soft:var(--fy-100);--fy-mark-bg:#cdeedb;
  --fy-amber:#b06d0a;--fy-amber-bg:#fdf3e2;--fy-rose:#c23b3b;--fy-rose-bg:#fdeceb;
  --fy-shadow:0 1px 2px rgb(19 26 21/.04),0 8px 24px -12px rgb(19 26 21/.10);
  --fy-pop:0 0 0 1px var(--border),0 24px 60px -20px rgb(19 26 21/.35);
  --fy-deep:color-mix(in srgb,var(--fy-950) 55%,#000);--fy-swirl:color-mix(in srgb,var(--fy-400) 22%,transparent);
  font-family:"Plus Jakarta Sans","Orbit Inter",ui-sans-serif,system-ui,-apple-system,sans-serif;
  font-size:15px;line-height:1.45;color:var(--foreground);background:var(--background);
  font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;color-scheme:light;
}
.fy-root.fy-dark{
  --background:#0a0e0b;--muted:rgba(17,23,18,0.82);--card:rgba(23,32,25,0.86);--card-foreground:#e7eee9;--foreground:#e7eee9;
  --muted-foreground:#9ba69f;--border:#243029;--fy-faint:#8d9891;--fy-hatch:#5f6d65;
  --fy-text:var(--fy-400);--fy-mark:var(--fy-400);--fy-strong:color-mix(in oklab,var(--fy-400) 38%,#eef4f0);
  --fy-line:color-mix(in oklab,var(--fy-400) 60%,transparent);--fy-soft:color-mix(in oklab,var(--fy-a) 24%,#172019);
  --fy-mark-bg:color-mix(in oklab,var(--fy-a) 45%,transparent);
  --fy-amber:#f0b45a;--fy-amber-bg:rgb(240 180 90/.12);--fy-rose:#f39191;--fy-rose-bg:rgb(243 145 145/.12);
  --fy-shadow:0 1px 2px rgb(0 0 0/.3),0 14px 30px -16px rgb(0 0 0/.7);
  --fy-pop:0 0 0 1px var(--border),0 24px 60px -20px rgb(0 0 0/.8);color-scheme:dark;
}
.fy-glass{
  backdrop-filter:blur(18px) saturate(140%);
  -webkit-backdrop-filter:blur(18px) saturate(140%);
  border:1px solid var(--border);
}
.fy-root .bg-muted{background-color:var(--muted)}
.fy-root .bg-card{background-color:var(--card)}
.fy-root .text-foreground{color:var(--foreground)}
.fy-root .text-muted-foreground{color:var(--muted-foreground)}
.fy-root .border-border{border-color:var(--border)}
.fy-scroll{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--fy-hatch) 55%,transparent) transparent}
.fy-primary{color:#f3f8f1;background:linear-gradient(180deg,var(--fy-700),var(--fy-950))}
.fy-primary:hover{background:linear-gradient(180deg,var(--fy-600),var(--fy-800))}
.fy-ghost{color:var(--foreground);background:var(--card);box-shadow:inset 0 0 0 1.5px var(--fy-line)}
.fy-ghost:hover{background:var(--fy-soft)}
.fy-chip{box-shadow:inset 0 0 0 1.5px var(--fy-line)}.fy-chip:hover{background:var(--fy-soft)}
.fy-hero{color:#f1f8f0;background:linear-gradient(135deg,var(--fy-800) 0%,var(--fy-950) 100%);box-shadow:0 14px 30px -16px color-mix(in srgb,var(--fy-950) 70%,transparent)}
.fy-swirl{position:relative;isolation:isolate;overflow:hidden;color:#eef6ec;background:var(--fy-deep)}
.fy-swirl::before{content:"";position:absolute;inset:-40%;z-index:-1;background:
  repeating-radial-gradient(circle at 78% 70%,transparent 0 14px,var(--fy-swirl) 15px 16px),
  radial-gradient(70% 60% at 85% 85%,var(--fy-700),transparent 70%),
  radial-gradient(60% 50% at 10% 0%,var(--fy-950),transparent 70%)}
.fy-hatch{background:repeating-linear-gradient(-45deg,var(--fy-hatch) 0 2.4px,transparent 2.4px 8px);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--fy-hatch) 35%,transparent)}
.fy-grid{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));
  grid-template-areas:"s1 s2" "s3 s4" "an an" "re re" "pr pr" "tm tm" "pg pg" "tr tr"}
.fy-side{display:contents}
@media (min-width:768px){.fy-grid{gap:16px;grid-template-areas:"s1 s2" "s3 s4" "an an" "re pr" "tm tm" "pg tr"}}
@media (min-width:1280px){
  .fy-grid{grid-template-columns:repeat(12,minmax(0,1fr));grid-template-areas:
    "s1 s1 s1 s2 s2 s2 s3 s3 s3 s4 s4 s4" "an an an an an an re re re sd sd sd" "tm tm tm tm tm pg pg pg pg sd sd sd"}
  .fy-grid{flex:1}
  .fy-side{display:flex;flex-direction:column;gap:16px;grid-area:sd;min-width:0}
  .fy-side>.fy-grow{flex:1}
}
`;

const viewV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.06 } },
  exit: { opacity: 0, y: 10, transition: { duration: 0.16, ease: E_IN } },
};
const cardV: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.99 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.45, ease: E_OUT } },
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

const hms = (s: number) =>
  [s / 3600, (s % 3600) / 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');

function Avatar({ name, tint, photo, size = 44 }: { name: string; tint: string; photo?: string; size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center overflow-hidden rounded-full font-semibold text-[rgb(19_26_21/0.78)]"
      style={{ width: size, height: size, background: tint, fontSize: Math.round(size * 0.32) }}
    >
      {photo ? <img src={photo} alt={name} className="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
}

function Magnetic({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick: () => void }) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 });
  const y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 });
  return (
    <motion.button
      type="button"
      onClick={onClick}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left - r.width / 2) * 0.2);
        my.set((e.clientY - r.top - r.height / 2) * 0.2);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={`inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[14.5px] font-medium transition-colors ${className}`}
    >
      {children}
    </motion.button>
  );
}

function CountUp({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? value : 0);
  const cur = useRef(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      setV(value);
      return;
    }
    const c = animate(cur.current, value, {
      duration: 0.85,
      ease: E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    return () => c.stop();
  }, [value, reduce]);
  return <>{Math.round(v)}</>;
}

interface FernlyAdminDashboardProps {
  currentAdmin: AdminUser | null;
  onLogin: (admin: AdminUser) => void;
  onLogout: () => void;
  onEdit: (data: RegistrationData) => void;
  onNewMember: () => void;
  onBackToPortal?: () => void;
  onDataChange?: () => void;
}

export default function FernlyAdminDashboard({
  currentAdmin,
  onLogin,
  onLogout,
  onEdit,
  onNewMember,
  onBackToPortal,
  onDataChange,
}: FernlyAdminDashboardProps) {
  const isSuperAdmin = Boolean(
    currentAdmin &&
      (currentAdmin.role === 'super_admin' || currentAdmin.email.toLowerCase() === 'enkjsup@gmail.com')
  );
  const [loginEmail, setLoginEmail] = useState('enkjsup@gmail.com');
  const [loginPin, setLoginPin] = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // 2FA verification state for Admin Login (Email-routed OTP — never displayed in UI)
  const [pendingAdmin, setPendingAdmin] = useState<AdminUser | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [generated2faCode, setGenerated2faCode] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [twoFactorMailMsg, setTwoFactorMailMsg] = useState<string | null>(null);
  const [twoFactorMailDelivered, setTwoFactorMailDelivered] = useState(false);
  const [trustDeviceOn2fa, setTrustDeviceOn2fa] = useState(true);

  // Admin-only Document Preview + Post Name assignment inside Member Modal
  const [previewDoc, setPreviewDoc] = useState<{ label: string; url: string; filename: string } | null>(null);
  const [adminPostDraft, setAdminPostDraft] = useState('');

  const [theme, setTheme] = useState<Theme>('light');
  const [accent, setAccent] = useState('#1d7347'); // Previous Forest green default
  const [view, setView] = useState<View>('dashboard');
  const [query, setQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all');
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('weekly');

  const [registrations, setRegistrations] = useState<RegistrationData[]>([]);
  const [donations, setDonations] = useState<MonthlyDonation[]>([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);

  // Custom / Client Invoice & Broadcast Mail state
  const [invMemberTs, setInvMemberTs] = useState('');
  const [invClientName, setInvClientName] = useState('');
  const [invClientEmail, setInvClientEmail] = useState('');
  const [invClientPhone, setInvClientPhone] = useState('');
  const [invDesc, setInvDesc] = useState('E.N.K.J.S. Membership / Seva Contribution');
  const [invAmount, setInvAmount] = useState('100');
  const [invStatus, setInvStatus] = useState<'paid' | 'pending'>('paid');
  const [invMethod, setInvMethod] = useState('UPI (YouPI-PG)');
  const [sendingInv, setSendingInv] = useState(false);

  const [bcTitle, setBcTitle] = useState('Upcoming E.N.K.J.S. Event Plan & Schedule');
  const [bcMessage, setBcMessage] = useState('');
  const [bcIncludeEvents, setBcIncludeEvents] = useState(true);
  const [bcAudience, setBcAudience] = useState<'all_members' | 'single'>('all_members');
  const [bcSingleEmail, setBcSingleEmail] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [donMonth, setDonMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [donModalOpen, setDonModalOpen] = useState(false);
  const [editingDonation, setEditingDonation] = useState<MonthlyDonation | null>(null);
  const [donMemberTs, setDonMemberTs] = useState('');
  const [donAmount, setDonAmount] = useState('100');
  const [donStatus, setDonStatus] = useState<'paid' | 'pending'>('paid');
  const [donMethod, setDonMethod] = useState('UPI (YouPI-PG)');
  const [donNotes, setDonNotes] = useState('');
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [tasks, setTasks] = useState<AdminTask[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || 'null');
      return Array.isArray(saved) && saved.length > 0 ? saved : SEED_TASKS;
    } catch {
      return SEED_TASKS;
    }
  });
  const [events, setEvents] = useState<CalEvent[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(EVENTS_KEY) || 'null');
      return Array.isArray(saved) && saved.length > 0 ? saved : SEED_EVENTS;
    } catch {
      return SEED_EVENTS;
    }
  });

  const [selectedMember, setSelectedMember] = useState<RegistrationData | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');

  // Task Modal (create/edit)
  const [editingTask, setEditingTask] = useState<AdminTask | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tTag, setTTag] = useState('Operations');
  const [tPri, setTPri] = useState<TaskPri>('med');
  const [tStatus, setTStatus] = useState<TaskStatus>('todo');
  const [tDue, setTDue] = useState(isoDate(new Date()));
  const [tNotes, setTNotes] = useState('');

  // Google Calendar-style Day Event Modal (create/edit)
  const [selectedDate, setSelectedDate] = useState(isoDate(new Date()));
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1, 12);
  });
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalEvent | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(isoDate(new Date()));
  const [evFrom, setEvFrom] = useState('10:00');
  const [evTo, setEvTo] = useState('11:00');
  const [evKind, setEvKind] = useState<EventKind>('task');
  const [evNotes, setEvNotes] = useState('');

  // Admin Timer widget
  const [tracker, setTracker] = useState<{ acc: number; since: number | null }>({ acc: 5048, since: null });
  const [now, setNow] = useState(() => Date.now());

  const pid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const say = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  }, [events]);

  const loadAll = async () => {
    const [data, donList, adminList, notifList, invList] = await Promise.all([
      fetchRegistrationsFromCloud(),
      fetchMonthlyDonationsFromCloud(),
      fetchAdmins(),
      fetchNotificationsFromCloud(),
      fetchInvoicesFromCloud(),
    ]);
    setRegistrations([...data].reverse());
    setDonations(donList);
    setAdmins(adminList);
    setNotifications(notifList);
    setInvoices(invList);
  };

  useEffect(() => {
    if (currentAdmin) loadAll();
  }, [currentAdmin]);

  useEffect(() => {
    if (tracker.since === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [tracker.since]);

  const elapsed = Math.floor(tracker.acc + (tracker.since !== null ? Math.max(0, now - tracker.since) / 1000 : 0));

  const generate2FaCode = () => Math.floor(100000 + Math.random() * 900000).toString();

  const dispatch2faToEmail = async (admin: AdminUser, code: string) => {
    setTwoFactorMailMsg(`Sending 6-digit 2FA verification code to ${admin.email}...`);
    setTwoFactorMailDelivered(false);
    const mailRes = await sendOtpVerificationEmail(admin.email, code);
    await saveNotification({
      id: `notif_2fa_${Date.now()}`,
      title: `Admin 2FA Login Requested (${admin.email})`,
      message: mailRes.delivered
        ? `6-digit 2FA verification code emailed directly to ${admin.email}.`
        : `2FA requested for ${admin.email}, but live email requires SMTP/RESEND env configuration.`,
      type: 'system',
      recipientEmail: admin.email,
      audience: 'admin',
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    if (mailRes.delivered) {
      setTwoFactorMailDelivered(true);
      setTwoFactorMailMsg(`2FA verification code sent to ${admin.email}. Check your inbox or spam folder.`);
    } else {
      setTwoFactorMailDelivered(false);
      setTwoFactorMailMsg(
        `Could not deliver 2FA email (${mailRes.reason || 'Configure SMTP_USER & SMTP_PASS or RESEND_API_KEY in .env'}).`
      );
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    const admin = await verifyAdminLogin(loginEmail, loginPin);
    setLoggingIn(false);
    if (admin) {
      const normalized = admin.email.trim().toLowerCase();
      const alreadyVerifiedEmail =
        localStorage.getItem(`enkjs_verified_2fa_${normalized}`) === 'true';

      if (twoFactorEnabled && !alreadyVerifiedEmail) {
        const code = generate2FaCode();
        setGenerated2faCode(code);
        setTwoFactorCode('');
        setPendingAdmin(admin);
        await dispatch2faToEmail(admin, code);
      } else {
        onLogin(admin);
      }
    } else {
      setAuthError('Invalid admin Gmail or password.');
    }
  };

  const handleVerify2faSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!pendingAdmin) return;
    if (twoFactorCode.trim() === generated2faCode) {
      const verifiedAdmin = pendingAdmin;
      if (trustDeviceOn2fa) {
        localStorage.setItem(`enkjs_verified_2fa_${verifiedAdmin.email.trim().toLowerCase()}`, 'true');
      }
      setPendingAdmin(null);
      setGenerated2faCode('');
      setTwoFactorCode('');
      setTwoFactorMailMsg(null);
      onLogin(verifiedAdmin);
    } else {
      setAuthError('Invalid 2FA security code. Please check the 6-digit code sent to your email.');
    }
  };

  const openMemberDetails = (m: RegistrationData) => {
    setAdminPostDraft(m.postName || '');
    setSelectedMember(m);
    fetchRegistrationDetails(m.timestamp).then((full) => {
      if (full) {
        setSelectedMember((cur) => (cur && cur.timestamp === full.timestamp ? full : cur));
      }
    });
  };

  const handleAssignPostName = async () => {
    if (!isSuperAdmin) {
      say('Only Super Admin can update member post details');
      return;
    }
    if (!selectedMember) return;
    const updated: RegistrationData = {
      ...selectedMember,
      postName: adminPostDraft.trim(),
      addedByAdmin: currentAdmin ? `${currentAdmin.name} (${currentAdmin.email})` : selectedMember.addedByAdmin,
    };
    const ok = await saveRegistration(updated);
    if (ok) {
      setSelectedMember(updated);
      await loadAll();
      onDataChange?.();
      say(`Post Name updated for ${updated.fullName}`);
    }
  };

  const handleSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    const res = await syncUnsyncedData();
    setIsSyncing(false);
    if (!res.configured) {
      say('Supabase keys not configured in .env yet (saved locally)');
      return;
    }
    await loadAll();
    onDataChange?.();
    say(res.total === 0 ? 'All records already synced to Supabase' : `Synced ${res.success}/${res.total} records`);
  };

  const handleDeleteMember = async (reg: RegistrationData) => {
    if (!isSuperAdmin) {
      say('Only Super Admin can delete members');
      return;
    }
    if (!window.confirm(`Delete ${reg.fullName} permanently?`)) return;
    const ok = await deleteRegistration(reg.timestamp);
    if (ok) {
      setSelectedMember(null);
      await loadAll();
      onDataChange?.();
      say(`${reg.fullName} deleted`);
    }
  };

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      say('Only Super Admin can add or remove admins');
      return;
    }
    if (!newAdminName.trim() || !newAdminEmail.trim() || newAdminPin.trim().length < 4) {
      say('Enter Name, Gmail and 4+ digit password');
      return;
    }
    const ok = await addAdminUser({
      name: newAdminName.trim(),
      email: newAdminEmail.trim().toLowerCase(),
      pin: newAdminPin.trim(),
      role: 'admin',
      isActive: true,
    });
    if (ok) {
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPin('');
      setShowAdminModal(false);
      await loadAll();
      say('New Admin added');
    } else {
      say('Admin email already exists');
    }
  };

  const handleRemoveAdmin = async (admin: AdminUser) => {
    if (!isSuperAdmin) {
      say('Only Super Admin can remove admins');
      return;
    }
    if (admin.email.toLowerCase() === 'enkjsup@gmail.com' || admin.role === 'super_admin') {
      say('Primary Super Admin cannot be removed');
      return;
    }
    if (!window.confirm(`Remove admin ${admin.name} (${admin.email})?`)) return;
    const ok = await removeAdminUser(admin.email);
    if (ok) {
      await loadAll();
      say(`Removed admin ${admin.email}`);
    }
  };

  const openNewDonation = (member?: RegistrationData) => {
    setEditingDonation(null);
    setDonMemberTs(member?.timestamp || registrations[0]?.timestamp || '');
    setDonAmount(member?.role === 'adhyaksh' ? '200' : '100');
    setDonStatus('paid');
    setDonMethod('UPI (YouPI-PG)');
    setDonNotes('');
    setDonModalOpen(true);
  };

  const openEditDonation = (don: MonthlyDonation) => {
    setEditingDonation(don);
    setDonMemberTs(don.memberTimestamp);
    setDonAmount(String(don.amount));
    setDonStatus(don.status);
    setDonMethod(don.paymentMethod);
    setDonNotes(don.notes || '');
    setDonModalOpen(true);
  };

  const handleSaveDonation = async (e: FormEvent) => {
    e.preventDefault();
    const member = registrations.find((m) => m.timestamp === donMemberTs);
    const numAmt = Math.max(1, Number(donAmount) || 0);
    const payload: MonthlyDonation = editingDonation
      ? {
          ...editingDonation,
          memberTimestamp: donMemberTs || editingDonation.memberTimestamp,
          memberName: member?.fullName || editingDonation.memberName,
          memberPhone: member?.phoneNumber || editingDonation.memberPhone,
          memberRole: member?.role || editingDonation.memberRole,
          memberPostName: member?.postName || editingDonation.memberPostName,
          month: donMonth,
          amount: numAmt,
          status: donStatus,
          paymentMethod: donMethod,
          notes: donNotes.trim() || undefined,
          recordedBy: currentAdmin ? currentAdmin.name : 'Admin',
        }
      : {
          id: `don_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          memberTimestamp: donMemberTs || `guest-${Date.now()}`,
          memberName: member?.fullName || 'Member',
          memberPhone: member?.phoneNumber || '',
          memberRole: member?.role || 'member',
          memberPostName: member?.postName || (member?.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'),
          month: donMonth,
          amount: numAmt,
          status: donStatus,
          paymentMethod: donMethod,
          notes: donNotes.trim() || undefined,
          recordedBy: currentAdmin ? currentAdmin.name : 'Admin',
          createdAt: new Date().toISOString(),
        };

    const ok = await saveMonthlyDonation(payload);
    if (ok) {
      setDonModalOpen(false);
      await loadAll();
      onDataChange?.();
      say(editingDonation ? 'Donation updated' : 'Monthly donation recorded');
    }
  };

  const handleDeleteDonation = async (id: string) => {
    if (!window.confirm('Delete this donation entry?')) return;
    await deleteMonthlyDonation(id);
    await loadAll();
    onDataChange?.();
    say('Donation deleted');
  };

  const exportDonationsCsv = () => {
    const headers = ['ID', 'Member Name', 'Phone', 'Role', 'Post', 'Month', 'Amount (INR)', 'Status', 'Method', 'Notes', 'Recorded By'];
    const rows = donations.map((d) => [
      d.id,
      d.memberName,
      d.memberPhone,
      d.memberRole,
      d.memberPostName || '',
      d.month,
      d.amount,
      d.status,
      d.paymentMethod,
      d.notes || '',
      d.recordedBy || '',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `enkjs-monthly-donations-${donMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    say('Donations CSV exported');
  };

  const memberDonationLedger = useMemo(() => {
    const map = new Map<
      string,
      {
        memberTimestamp: string;
        member?: RegistrationData;
        name: string;
        phone: string;
        role: 'member' | 'adhyaksh';
        postName: string;
        entries: MonthlyDonation[];
        totalPaid: number;
        monthPaid: number;
        monthPending: number;
      }
    >();

    for (const m of registrations) {
      map.set(m.timestamp, {
        memberTimestamp: m.timestamp,
        member: m,
        name: m.fullName,
        phone: m.phoneNumber,
        role: m.role,
        postName: m.postName || (m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'),
        entries: [],
        totalPaid: 0,
        monthPaid: 0,
        monthPending: 0,
      });
    }

    for (const d of donations) {
      let row = map.get(d.memberTimestamp);
      if (!row) {
        row = {
          memberTimestamp: d.memberTimestamp,
          name: d.memberName,
          phone: d.memberPhone,
          role: d.memberRole,
          postName: d.memberPostName || 'Supporter',
          entries: [],
          totalPaid: 0,
          monthPaid: 0,
          monthPending: 0,
        };
        map.set(d.memberTimestamp, row);
      }
      row.entries.push(d);
      if (d.status === 'paid') {
        row.totalPaid += Number(d.amount || 0);
        if (d.month === donMonth) row.monthPaid += Number(d.amount || 0);
      } else if (d.month === donMonth) {
        row.monthPending += Number(d.amount || 0);
      }
    }

    const qLower = query.trim().toLowerCase();
    const list = Array.from(map.values()).sort((a, b) => b.totalPaid - a.totalPaid);
    if (!qLower) return list;
    return list.filter(
      (r) =>
        r.name.toLowerCase().includes(qLower) ||
        r.phone.toLowerCase().includes(qLower) ||
        r.postName.toLowerCase().includes(qLower)
    );
  }, [registrations, donations, donMonth, query]);

  const handleSaveDonationQuick = async (m: RegistrationData, amt: number) => {
    await saveMonthlyDonation({
      id: `don_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      memberTimestamp: m.timestamp,
      memberName: m.fullName,
      memberPhone: m.phoneNumber,
      memberRole: m.role,
      memberPostName: m.postName || (m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'),
      month: donMonth,
      amount: amt,
      status: 'paid',
      paymentMethod: 'Admin Recorded',
      recordedBy: currentAdmin ? currentAdmin.name : 'Admin',
      createdAt: new Date().toISOString(),
    });
    await loadAll();
    onDataChange?.();
    say(`Recorded ₹${amt} for ${m.fullName}`);
  };

  // Task handlers
  const openNewTask = (status: TaskStatus = 'todo') => {
    setEditingTask(null);
    setTTitle('');
    setTTag('Operations');
    setTPri('med');
    setTStatus(status);
    setTDue(isoDate(new Date()));
    setTNotes('');
    setTaskModalOpen(true);
  };

  const openEditTask = (t: AdminTask) => {
    setEditingTask(t);
    setTTitle(t.title);
    setTTag(t.tag);
    setTPri(t.pri);
    setTStatus(t.status);
    setTDue(t.dueDate);
    setTNotes(t.notes || '');
    setTaskModalOpen(true);
  };

  const saveTask = (e: FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    if (editingTask) {
      setTasks((prev) =>
        prev.map((x) =>
          x.id === editingTask.id
            ? { ...x, title: tTitle.trim(), tag: tTag, pri: tPri, status: tStatus, dueDate: tDue, notes: tNotes.trim() }
            : x
        )
      );
      say('Task updated');
    } else {
      setTasks((prev) => [
        {
          id: `t-${Date.now()}`,
          title: tTitle.trim(),
          tag: tTag,
          pri: tPri,
          status: tStatus,
          dueDate: tDue,
          notes: tNotes.trim(),
        },
        ...prev,
      ]);
      say('Task added');
    }
    setTaskModalOpen(false);
  };

  const moveTaskStage = (id: string, status: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    say(`Task moved to ${STATUS_COLS.find((c) => c.id === status)?.label}`);
  };

  const deleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    say('Task deleted');
  };

  // Calendar event handlers (Google Calendar style)
  const openNewEvent = (dateStr: string) => {
    setEditingEvent(null);
    setEvTitle('');
    setEvDate(dateStr);
    setEvFrom('10:00');
    setEvTo('11:00');
    setEvKind('task');
    setEvNotes('');
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CalEvent) => {
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvDate(ev.date);
    setEvFrom(ev.from);
    setEvTo(ev.to);
    setEvKind(ev.kind);
    setEvNotes(ev.notes || '');
    setEventModalOpen(true);
  };

  const saveEvent = (e: FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    if (editingEvent) {
      setEvents((prev) =>
        prev.map((x) =>
          x.id === editingEvent.id
            ? { ...x, title: evTitle.trim(), date: evDate, from: evFrom, to: evTo, kind: evKind, notes: evNotes.trim() }
            : x
        )
      );
      say('Calendar task updated');
    } else {
      setEvents((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          title: evTitle.trim(),
          date: evDate,
          from: evFrom,
          to: evTo,
          kind: evKind,
          notes: evNotes.trim(),
        },
      ]);
      say('Calendar task scheduled');
    }
    setSelectedDate(evDate);
    setEventModalOpen(false);
  };

  const deleteEvent = (id: string) => {
    setEvents((prev) => prev.filter((x) => x.id !== id));
    setEventModalOpen(false);
    say('Calendar task removed');
  };

  const handleSelectInvoiceMember = (ts: string) => {
    setInvMemberTs(ts);
    const m = registrations.find((r) => r.timestamp === ts);
    if (m) {
      setInvClientName(m.fullName);
      setInvClientEmail(m.email);
      setInvClientPhone(m.phoneNumber);
      setInvAmount(m.role === 'adhyaksh' ? '200' : '100');
      setInvDesc(
        `E.N.K.J.S. ${m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'} Contribution (${m.postName || 'Member'})`
      );
    }
  };

  const handleCreateAndEmailInvoice = async (e: FormEvent) => {
    e.preventDefault();
    if (!invClientName.trim() || !/^\S+@\S+\.\S+$/.test(invClientEmail.trim())) {
      say('Enter a valid client name & email address');
      return;
    }
    setSendingInv(true);
    const member = registrations.find((r) => r.timestamp === invMemberTs);
    const { invoice, mailResult } = await issueAndEmailInvoice({
      category: 'custom',
      memberTimestamp: member?.timestamp,
      clientName: invClientName.trim(),
      clientEmail: invClientEmail.trim(),
      clientPhone: invClientPhone.trim() || 'N/A',
      roleLabel: member ? member.postName || member.role : 'Client / Supporter',
      description: invDesc.trim() || 'E.N.K.J.S. Official Invoice',
      amount: Math.max(1, Number(invAmount) || 0),
      paymentStatus: invStatus,
      paymentMethod: invMethod,
      issuedBy: currentAdmin?.name || 'Admin',
    });
    setSendingInv(false);
    await loadAll();
    onDataChange?.();
    say(
      mailResult.delivered
        ? `Invoice ${invoice.invoiceNumber} emailed to ${invoice.clientEmail} ✓`
        : `Invoice ${invoice.invoiceNumber} saved to Outbox (configure SMTP for live mail)`
    );
  };

  const handleQuickMemberInvoice = async (m: RegistrationData) => {
    const feeAmt = m.role === 'adhyaksh' ? 200 : 100;
    const { invoice, mailResult } = await issueAndEmailInvoice({
      category: 'membership_fee',
      memberTimestamp: m.timestamp,
      clientName: m.fullName,
      clientEmail: m.email,
      clientPhone: m.phoneNumber,
      roleLabel: `${m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'}${m.postName ? ` • ${m.postName}` : ''}`,
      description: `E.N.K.J.S. Membership Registration Fee (${m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member'})`,
      amount: feeAmt,
      paymentStatus: m.restorationFees === 'done' ? 'paid' : 'pending',
      paymentMethod: m.restorationFees === 'done' ? 'UPI / Direct' : 'Pending',
      issuedBy: currentAdmin?.name || 'Admin',
    });
    await loadAll();
    onDataChange?.();
    say(
      mailResult.delivered
        ? `Invoice ${invoice.invoiceNumber} emailed to ${m.email} ✓`
        : `Invoice ${invoice.invoiceNumber} generated & saved to Invoices`
    );
  };

  const handleQuickDonationInvoice = async (entry: MonthlyDonation, member?: RegistrationData) => {
    const emailToUse = member?.email || 'enkjsup@gmail.com';
    const { invoice, mailResult } = await issueAndEmailInvoice({
      category: 'monthly_donation',
      memberTimestamp: entry.memberTimestamp,
      clientName: entry.memberName,
      clientEmail: emailToUse,
      clientPhone: entry.memberPhone || 'N/A',
      roleLabel: entry.memberPostName || entry.memberRole,
      description: `E.N.K.J.S. Monthly Donation (${entry.month})${entry.notes ? ` — ${entry.notes}` : ''}`,
      amount: entry.amount,
      paymentStatus: entry.status,
      paymentMethod: entry.paymentMethod,
      paymentId: entry.paymentId,
      issuedBy: currentAdmin?.name || 'Admin',
    });
    await loadAll();
    onDataChange?.();
    say(
      mailResult.delivered
        ? `Receipt ${invoice.invoiceNumber} emailed to ${emailToUse} ✓`
        : `Receipt ${invoice.invoiceNumber} saved to Invoices`
    );
  };

  const handleSendBroadcast = async (e?: FormEvent) => {
    e?.preventDefault();
    setSendingBroadcast(true);
    const memberEmails =
      bcAudience === 'single'
        ? [bcSingleEmail.trim()]
        : registrations.map((r) => r.email).filter(Boolean);

    if (bcIncludeEvents) {
      const res = await broadcastEventPlanToMembers({
        title: bcTitle.trim() || 'E.N.K.J.S. Event Plan & Schedule',
        events: filteredEvents.length > 0 ? filteredEvents : events,
        extraNote: bcMessage.trim(),
        memberEmails,
        senderName: currentAdmin?.name || 'E.N.K.J.S. Admin',
      });
      setSendingBroadcast(false);
      await loadAll();
      onDataChange?.();
      say(
        res.delivered
          ? `Event Plan emailed to ${memberEmails.length} member(s) & Admin ✓`
          : 'Event Plan notification published to portal (SMTP needed for external email)'
      );
      return;
    }

    const recipients = Array.from(new Set(memberEmails.filter((em) => /^\S+@\S+\.\S+$/.test(em))));
    const mailRes =
      recipients.length > 0
        ? await sendMailViaApi({
            to: currentAdmin?.email || 'enkjsup@gmail.com',
            bcc: recipients,
            subject: `[E.N.K.J.S Notice] ${bcTitle.trim() || 'Portal Update'}`,
            html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e4df;border-radius:16px;"><div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;"><img src="${typeof window !== 'undefined' ? `${window.location.origin}/enkjs-logo.jpg` : ''}" alt="E.N.K.J.S" width="44" height="44" style="border-radius:50%;object-fit:cover;" /><h2 style="margin:0;">${bcTitle.trim()}</h2></div><p>${bcMessage.trim() || 'Official update from E.N.K.J.S. Sewa Samiti.'}</p></div>`,
            text: `${bcTitle.trim()}\n\n${bcMessage.trim()}`,
          })
        : { delivered: false, provider: 'outbox' as const, recipients: [] };

    await saveNotification({
      id: `notif_bc_${Date.now()}`,
      title: bcTitle.trim() || 'Admin Announcement',
      message: bcMessage.trim() || 'Official notice from E.N.K.J.S Admin.',
      type: 'system',
      recipientEmail: bcAudience === 'single' ? bcSingleEmail.trim() : 'ALL',
      audience: 'all',
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    setSendingBroadcast(false);
    await loadAll();
    onDataChange?.();
    say(mailRes.delivered ? `Notification emailed to ${recipients.length} recipient(s) ✓` : 'Notification published to Portal ✓');
  };

  const handleEmailDossierToAdmin = async () => {
    const res = await emailMemberDossierToAdmin({
      registrations,
      donations,
      invoices,
      senderName: currentAdmin?.name || 'Admin Panel',
    });
    await loadAll();
    onDataChange?.();
    say(
      res.delivered
        ? 'Complete Client & Member Dossier emailed to Admins ✓'
        : 'Client Dossier logged to Admin Notifications (configure SMTP for live mail)'
    );
  };

  // Working Search across all sections
  const q = query.trim().toLowerCase();

  const filteredMembers = useMemo(() => {
    return registrations.filter((r) => {
      if (memberFilter === 'member' && r.role !== 'member') return false;
      if (memberFilter === 'adhyaksh' && r.role !== 'adhyaksh') return false;
      if (memberFilter === 'pending' && r.restorationFees !== 'pending') return false;
      if (!q) return true;
      return `${r.fullName} ${r.phoneNumber} ${r.email} ${r.postName || ''} ${r.rollNumber || ''} ${r.address}`
        .toLowerCase()
        .includes(q);
    });
  }, [registrations, memberFilter, q]);

  const filteredTasks = useMemo(() => {
    const todayStr = isoDate(new Date());
    const weekStr = addDaysIso(7);
    return tasks.filter((t) => {
      if (taskFilter === 'high' && t.pri !== 'high') return false;
      if (taskFilter === 'week' && (t.dueDate < todayStr || t.dueDate > weekStr)) return false;
      if (!q) return true;
      return `${t.title} ${t.tag} ${t.notes || ''}`.toLowerCase().includes(q);
    });
  }, [tasks, taskFilter, q]);

  const filteredAdmins = useMemo(() => {
    if (!q) return admins;
    return admins.filter((a) => `${a.name} ${a.email} ${a.role}`.toLowerCase().includes(q));
  }, [admins, q]);

  const filteredEvents = useMemo(() => {
    if (!q) return events;
    return events.filter((ev) => `${ev.title} ${ev.kind} ${ev.notes || ''}`.toLowerCase().includes(q));
  }, [events, q]);

  // Period-based Analytics Report computation (Weekly / Monthly / Yearly)
  const reportData = useMemo(() => {
    const nowDate = new Date();
    const daysLimit = reportPeriod === 'weekly' ? 7 : reportPeriod === 'monthly' ? 30 : 365;
    const cutoff = new Date(nowDate.getTime() - daysLimit * 86400000);

    const periodRegs = registrations.filter((r) => {
      const d = new Date(r.timestamp);
      return !Number.isNaN(d.getTime()) ? d >= cutoff : true;
    });

    const total = periodRegs.length;
    const leaders = periodRegs.filter((r) => r.role === 'adhyaksh').length;
    const members = total - leaders;
    const paid = periodRegs.filter((r) => r.restorationFees === 'done');
    const revenue = paid.reduce((sum, r) => sum + (r.role === 'adhyaksh' ? 200 : 100), 0);
    const verified = periodRegs.filter((r) => r.isEmailVerified).length;
    const withPhoto = periodRegs.filter((r) => !!r.photo).length;

    const bars =
      reportPeriod === 'weekly'
        ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, idx) => ({
            label,
            count: periodRegs.filter((r) => new Date(r.timestamp).getDay() === idx).length,
          }))
        : reportPeriod === 'monthly'
        ? ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'].map((label, idx) => ({
            label,
            count: periodRegs.filter((r) => Math.min(3, Math.floor((new Date(r.timestamp).getDate() - 1) / 7)) === idx)
              .length,
          }))
        : ['Q1', 'Q2', 'Q3', 'Q4'].map((label, idx) => ({
            label,
            count: periodRegs.filter((r) => Math.floor(new Date(r.timestamp).getMonth() / 3) === idx).length,
          }));

    const maxBar = Math.max(1, ...bars.map((b) => b.count));
    return { total, leaders, members, paidCount: paid.length, revenue, verified, withPhoto, bars, maxBar };
  }, [registrations, reportPeriod]);

  const exportCsvReport = () => {
    const header = ['Name', 'Post Name', 'Role', 'Fee (INR)', 'Fee Status', 'Phone', 'Email', 'Verified', 'Date'];
    const rows = filteredMembers.map((r) => [
      `"${r.fullName}"`,
      `"${r.postName || ''}"`,
      r.role,
      r.role === 'adhyaksh' ? '200' : '100',
      r.restorationFees,
      r.phoneNumber,
      r.email,
      r.isEmailVerified ? 'Yes' : 'No',
      r.timestamp,
    ]);
    const csv = [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `enkjs-${reportPeriod}-report-${isoDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    say(`Downloaded ${reportPeriod} CSV report`);
  };

  if (!currentAdmin) {
    return (
      <div className="fy-root min-h-[100dvh] grid place-items-center p-4" style={{ '--fy-a': accent } as CSSProperties}>
        <style>{STYLE}</style>
        <div className="fy-glass w-full max-w-[440px] rounded-[28px] bg-card p-8 shadow-[var(--fy-shadow)]">
          {onBackToPortal && (
            <button
              type="button"
              onClick={onBackToPortal}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Portal
            </button>
          )}
          <div className="mb-2 flex items-center gap-2.5">
            <img
              src="/enkjs-logo.jpg"
              alt="E.N.K.J.S. Logo"
              className="h-9 w-9 rounded-full object-cover ring-1 ring-black/10"
            />
            <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fy-text)]">
              ADMIN 2FA AUTHENTICATION
            </span>
          </div>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.03em]">
            {pendingAdmin ? 'Two-Factor Verification' : 'Sign in to Admin Panel'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {pendingAdmin
              ? `Enter the 6-digit 2FA verification code for ${pendingAdmin.email}.`
              : '2FA-protected login: only authorized admins can view/download documents or assign posts.'}
          </p>

          {!pendingAdmin ? (
            <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold">Admin Gmail</label>
                <input
                  className="h-11 w-full rounded-xl border border-border bg-muted px-3.5 text-sm outline-none"
                  type="email"
                  placeholder="enkjsup@gmail.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold">Password / PIN</label>
                <input
                  className="h-11 w-full rounded-xl border border-border bg-muted px-3.5 text-sm outline-none"
                  type="password"
                  placeholder="Enter password"
                  value={loginPin}
                  onChange={(e) => setLoginPin(e.target.value)}
                  required
                />
              </div>
              {authError && <p className="text-xs font-medium text-[var(--fy-rose)]">{authError}</p>}
              <button type="submit" className="fy-primary flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold" disabled={loggingIn}>
                <Lock className="h-4 w-4" /> {loggingIn ? 'Verifying Credentials...' : 'Continue to 2FA Verification'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify2faSubmit} className="mt-5 space-y-4">
              <div
                className={`rounded-2xl border p-4 text-xs leading-relaxed ${
                  twoFactorMailDelivered
                    ? 'border-[#b6dec5] bg-[#eef6f1] text-[#166534]'
                    : 'border-border bg-muted text-muted-foreground'
                }`}
              >
                <p className="font-semibold">
                  <Mail className="mr-1.5 inline h-3.5 w-3.5" />
                  {twoFactorMailDelivered
                    ? `6-digit verification code sent to ${pendingAdmin.email}`
                    : `2FA Email Dispatch (${pendingAdmin.email})`}
                </p>
                {twoFactorMailMsg && <p className="mt-1">{twoFactorMailMsg}</p>}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold">Enter 6-Digit Email 2FA Code</label>
                <input
                  className="h-11 w-full rounded-xl border border-border bg-muted px-3.5 text-center text-base font-semibold tracking-[0.25em] outline-none"
                  type="text"
                  maxLength={6}
                  placeholder="000000"
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  required
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={trustDeviceOn2fa}
                  onChange={(e) => setTrustDeviceOn2fa(e.target.checked)}
                />
                Trust this verified email on this device (open with Password next time)
              </label>
              {authError && <p className="text-xs font-medium text-[var(--fy-rose)]">{authError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingAdmin(null);
                    setAuthError('');
                    setTwoFactorMailMsg(null);
                  }}
                  className="fy-ghost h-11 rounded-full px-4 text-xs font-semibold"
                >
                  Back
                </button>
                <button type="submit" className="fy-primary flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4" /> Verify Email 2FA &amp; Unlock
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!pendingAdmin) return;
                  const code = generate2FaCode();
                  setGenerated2faCode(code);
                  await dispatch2faToEmail(pendingAdmin, code);
                }}
                className="w-full text-center text-xs font-medium text-[var(--fy-text)] hover:underline"
              >
                Resend 2FA Code to {pendingAdmin.email}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const totalMembers = registrations.length;
  const paidCount = registrations.filter((r) => r.restorationFees === 'done').length;
  const leaderCount = registrations.filter((r) => r.role === 'adhyaksh').length;
  const pendingCount = registrations.filter((r) => r.restorationFees === 'pending').length;
  const paidPct = totalMembers ? Math.round((paidCount / totalMembers) * 100) : 0;
  const openTasksCount = tasks.filter((t) => t.status !== 'done').length;
  const dark = theme === 'dark';

  const lead = (month.getDay() - 1 + 7) % 7;
  const dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + dim) / 7) * 7 }, (_, i) => {
    return new Date(month.getFullYear(), month.getMonth(), 1 - lead + i, 12);
  });

  const dayEvents = filteredEvents
    .filter((ev) => ev.date === selectedDate)
    .sort((a, b) => a.from.localeCompare(b.from));
  const dayRegistrations = registrations.filter((r) => {
    const d = new Date(r.timestamp);
    return !Number.isNaN(d.getTime()) && isoDate(d) === selectedDate;
  });

  return (
    <MotionConfig reducedMotion="user">
      <div className={`fy-root ${dark ? 'fy-dark' : ''} min-h-[100dvh] w-full`} style={{ '--fy-a': accent } as CSSProperties}>
        <style>{STYLE}</style>
        <div className="mx-auto flex min-h-[100dvh] w-full max-w-[100rem] gap-[14px] p-2.5 sm:p-[14px] lg:h-[100dvh] lg:overflow-hidden">
          {/* Sidebar */}
          <aside className="fy-glass fy-scroll hidden h-full w-[238px] flex-none flex-col overflow-y-auto rounded-[26px] bg-muted pb-[18px] pt-[22px] lg:flex">
            <div className="flex items-center gap-3 px-[24px]">
              <img
                src="/enkjs-logo.jpg"
                alt="E.N.K.J.S. Logo"
                className="h-9 w-9 rounded-full object-cover ring-1 ring-black/10"
              />
              <span className="truncate text-[20px] font-semibold tracking-[-0.03em]">E.N.K.J.S</span>
            </div>

            <div className="mt-7">
              {NAV_GROUPS.map((g, gi) => (
                <nav key={g.id} className={gi ? 'mt-5' : ''}>
                  <p className="px-7 pb-2 text-xs font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]">
                    {g.label}
                  </p>
                  <ul>
                    {g.items.map((n) => {
                      const on = n.id === view;
                      const Icon = n.icon;
                      return (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => setView(n.id)}
                            className={`relative flex w-full items-center gap-3.5 px-7 py-2.5 text-left text-[15px] transition-colors ${
                              on ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {on && (
                              <span className="absolute left-0 top-1.5 bottom-1.5 w-[4px] rounded-r-md bg-[var(--fy-700)]" />
                            )}
                            <Icon className={`h-5 w-5 flex-none ${on ? 'text-[var(--fy-mark)]' : ''}`} strokeWidth={1.8} />
                            {n.label}
                            {n.id === 'tasks' && (
                              <span className="ml-auto rounded-md bg-[var(--fy-950)] px-[7px] py-0.5 text-[10.5px] font-semibold text-[#f0f7f2]">
                                {openTasksCount}
                              </span>
                            )}
                            {n.id === 'members' && (
                              <span className="ml-auto rounded-md bg-[var(--fy-soft)] px-[7px] py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
                                {totalMembers}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </nav>
              ))}
            </div>

            <div className="fy-swirl mx-[16px] mt-auto rounded-[20px] px-4 pb-4 pt-[18px]">
              <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-[#eef6f1] text-[#071a10]">
                <Flag className="h-[14px] w-[14px]" />
              </span>
              <p className="mt-3 text-[18px] leading-[1.2] font-semibold">Supabase Protected</p>
              <p className="mt-1.5 text-xs text-[#b9d4c3]">
                {paidCount} paid · {paidPct}% verified
              </p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[rgb(238_246_241/0.18)]">
                <div className="h-full rounded-full bg-[#eef6f1]" style={{ width: `${paidPct}%` }} />
              </div>
              <button
                type="button"
                onClick={handleSync}
                className="mt-4 block w-full rounded-full bg-[var(--fy-800)] p-2.5 text-center text-[13px] font-semibold text-white hover:bg-[var(--fy-700)]"
              >
                {isSyncing ? 'Syncing...' : 'Sync Cloud'}
              </button>
            </div>
          </aside>

          {/* Main Column */}
          <div className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0">
            {/* Top Bar */}
            <header className="fy-glass relative z-30 flex items-center gap-2 rounded-[22px] bg-muted p-2.5 sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-3">
              {onBackToPortal && (
                <button
                  type="button"
                  onClick={onBackToPortal}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-semibold hover:bg-[var(--fy-soft)]"
                  title="Back to Public Home"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Portal
                </button>
              )}

              <div className="relative min-w-0 flex-1 sm:max-w-[380px]">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search members, tasks, events, admins..."
                  className="h-11 w-full rounded-full border border-border bg-card pl-10 pr-8 text-[14px] text-foreground outline-none placeholder:text-[var(--fy-faint)]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTheme(dark ? 'light' : 'dark')}
                  aria-label="Toggle theme"
                  className="grid h-11 w-11 place-items-center rounded-full bg-card"
                >
                  {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setTrayOpen(!trayOpen)}
                    aria-label="Notifications"
                    className="relative grid h-11 w-11 place-items-center rounded-full bg-card"
                  >
                    <Bell className="h-5 w-5" />
                    {notifications.filter((n) => !n.isRead).length > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-[20px] place-items-center rounded-full bg-[var(--fy-rose)] px-1 text-[10px] font-bold text-white">
                        {notifications.filter((n) => !n.isRead).length}
                      </span>
                    )}
                  </button>
                  {trayOpen && (
                    <div className="fy-glass absolute right-0 top-[calc(100%+10px)] z-50 w-[340px] rounded-[20px] bg-card p-4 shadow-[var(--fy-pop)]">
                      <div className="mb-2 flex items-center justify-between border-b border-border pb-2">
                        <p className="font-semibold text-sm">Admin Notifications</p>
                        <button
                          type="button"
                          onClick={async () => {
                            await markAllNotificationsRead();
                            await loadAll();
                          }}
                          className="text-xs font-semibold text-[var(--fy-text)] hover:underline"
                        >
                          Mark all read
                        </button>
                      </div>
                      <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                        {notifications.slice(0, 8).map((n) => (
                          <div
                            key={n.id}
                            onClick={async () => {
                              await markNotificationRead(n.id);
                              await loadAll();
                            }}
                            className={`cursor-pointer rounded-xl border p-2.5 text-xs ${
                              n.isRead ? 'border-border bg-muted/50' : 'border-[var(--fy-600)] bg-[var(--fy-soft)]'
                            }`}
                          >
                            <p className="font-semibold text-foreground">{n.title}</p>
                            <p className="mt-0.5 text-muted-foreground line-clamp-2">{n.message}</p>
                          </div>
                        ))}
                        {notifications.length === 0 && (
                          <p className="py-4 text-center text-xs text-muted-foreground">
                            No notifications yet. Cloud: {isSupabaseConfigured ? 'Connected' : 'Local'}.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTrayOpen(false);
                          setView('invoices');
                        }}
                        className="fy-primary mt-3 w-full rounded-full py-2 text-xs font-semibold"
                      >
                        Open Invoices &amp; Broadcast Mail
                      </button>
                    </div>
                  )}
                </div>

                <div className="hidden items-center gap-2.5 rounded-full py-0.5 pl-1 pr-2 sm:flex">
                  <Avatar name={currentAdmin.name} tint="#cdeccf" size={40} />
                  <div className="hidden xl:block">
                    <p className="text-[14px] font-semibold leading-tight">{currentAdmin.name}</p>
                    <p className="text-[12px] text-muted-foreground">{currentAdmin.email}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout Admin"
                  className="grid h-11 w-11 place-items-center rounded-full bg-card text-foreground hover:bg-[var(--fy-rose-bg)]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Mobile Nav Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
              {NAV_GROUPS.flatMap((g) => g.items).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setView(n.id)}
                  className={`rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                    view === n.id ? 'fy-primary' : 'bg-card text-muted-foreground'
                  }`}
                >
                  {n.label}
                </button>
              ))}
            </div>

            {/* Main Board */}
            <main className="fy-glass fy-scroll min-w-0 flex-1 overflow-y-auto rounded-[22px] bg-muted p-4 sm:rounded-[26px] sm:p-6">
              <AnimatePresence mode="wait">
                <motion.div key={view} variants={viewV} initial="hidden" animate="show" exit="exit">
                  {view === 'dashboard' && (
                    <>
                      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Dashboard</h1>
                          <p className="mt-1 text-muted-foreground">
                            {q
                              ? `Showing search results for "${query}" (${filteredMembers.length} members, ${filteredTasks.length} tasks)`
                              : 'Complete admin control over members, tasks, calendar, and reports.'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          {isSuperAdmin && (
                            <Magnetic className="fy-primary" onClick={onNewMember}>
                              <Plus className="h-4 w-4" /> Add Member
                            </Magnetic>
                          )}
                          <Magnetic className="fy-ghost" onClick={() => openNewTask('todo')}>
                            <SquareCheckBig className="h-4 w-4" /> New Task
                          </Magnetic>
                        </div>
                      </div>

                      <div className="fy-grid">
                        <motion.article variants={cardV} style={{ gridArea: 's1' }} className="fy-hero flex flex-col rounded-[20px] p-5">
                          <div className="flex items-start justify-between">
                            <h2 className="text-[15.5px] font-medium">Total Members</h2>
                            <button type="button" onClick={() => setView('members')} className="grid h-9 w-9 place-items-center rounded-full bg-[#f1f8f3] text-[var(--fy-950)]">
                              <ArrowUpRight className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-4 text-[44px] font-semibold leading-none"><CountUp value={totalMembers} /></p>
                          <p className="mt-2 text-xs text-[#c7dec0]">All registered members</p>
                        </motion.article>

                        <motion.article variants={cardV} style={{ gridArea: 's2' }} className="fy-glass flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <div className="flex items-start justify-between">
                            <h2 className="text-[15.5px] font-medium">Fees Paid</h2>
                            <button type="button" onClick={() => setView('analytics')} className="grid h-9 w-9 place-items-center rounded-full shadow-[inset_0_0_0_1.5px_currentColor]">
                              <ArrowUpRight className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-4 text-[44px] font-semibold leading-none"><CountUp value={paidCount} /></p>
                          <p className="mt-2 text-xs text-muted-foreground">₹100 Member / ₹200 Leader</p>
                        </motion.article>

                        <motion.article variants={cardV} style={{ gridArea: 's3' }} className="fy-glass flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <div className="flex items-start justify-between">
                            <h2 className="text-[15.5px] font-medium">Open Tasks</h2>
                            <button type="button" onClick={() => setView('tasks')} className="grid h-9 w-9 place-items-center rounded-full shadow-[inset_0_0_0_1.5px_currentColor]">
                              <ArrowUpRight className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-4 text-[44px] font-semibold leading-none"><CountUp value={openTasksCount} /></p>
                          <p className="mt-2 text-xs text-muted-foreground">Kanban & calendar tasks</p>
                        </motion.article>

                        <motion.article variants={cardV} style={{ gridArea: 's4' }} className="fy-glass flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <div className="flex items-start justify-between">
                            <h2 className="text-[15.5px] font-medium">Pending Fees</h2>
                            <button type="button" onClick={() => { setMemberFilter('pending'); setView('members'); }} className="grid h-9 w-9 place-items-center rounded-full shadow-[inset_0_0_0_1.5px_currentColor]">
                              <ArrowUpRight className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-4 text-[44px] font-semibold leading-none"><CountUp value={pendingCount} /></p>
                          <p className="mt-2 text-xs text-[var(--fy-text)]">{leaderCount} Party Leaders</p>
                        </motion.article>

                        {/* Weekly Registration Analytics */}
                        <motion.section variants={cardV} style={{ gridArea: 'an' }} className="fy-glass flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <div className="flex items-center justify-between">
                            <h2 className="text-[18px] font-medium">Weekly Activity</h2>
                            <button type="button" onClick={() => setView('analytics')} className="fy-chip rounded-full px-3 py-1 text-xs font-medium">
                              Full Report
                            </button>
                          </div>
                          <ol className="mt-5 grid min-h-[160px] flex-1 grid-cols-7 gap-2.5">
                            {reportData.bars.map((bar, i) => {
                              const pct = Math.max(18, Math.round((bar.count / reportData.maxBar) * 100));
                              return (
                                <li key={bar.label} className="grid grid-rows-[1fr_auto] gap-2">
                                  <div
                                    style={{ height: `${pct}%` }}
                                    className={`relative min-h-10 w-full self-end rounded-full ${
                                      bar.count === 0 ? 'fy-hatch' : i % 2 === 0 ? 'bg-[var(--fy-700)]' : 'bg-[var(--fy-400)]'
                                    }`}
                                    title={`${bar.label}: ${bar.count} registrations`}
                                  />
                                  <span className="text-center text-xs text-[var(--fy-faint)]">{bar.label}</span>
                                </li>
                              );
                            })}
                          </ol>
                        </motion.section>

                        {/* Cloud Sync */}
                        <motion.section variants={cardV} style={{ gridArea: 're' }} className="fy-glass flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <h2 className="text-[18px] font-medium">Cloud Protection</h2>
                          <p className="mt-4 text-[20px] font-semibold text-[var(--fy-text)]">Supabase Sync</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {registrations.filter((r) => r.syncedToCloud).length} of {totalMembers} records synced
                          </p>
                          <button
                            type="button"
                            onClick={handleSync}
                            className="fy-primary mt-auto inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[14.5px] font-medium"
                          >
                            {isSyncing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
                            {isSyncing ? 'Syncing...' : 'Sync to Supabase'}
                          </button>
                        </motion.section>

                        {/* Side Column */}
                        <div className="fy-side">
                          <motion.section variants={cardV} style={{ gridArea: 'pr' }} className="fy-glass fy-grow flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                            <div className="flex items-center justify-between gap-2">
                              <h2 className="text-[18px] font-medium">Recent Members</h2>
                              <button type="button" onClick={() => setView('members')} className="fy-chip rounded-full px-3 py-1 text-xs font-medium">
                                View All
                              </button>
                            </div>
                            <ul className="fy-scroll mt-4 grid max-h-[220px] gap-2.5 overflow-y-auto pr-1">
                              {filteredMembers.slice(0, 6).map((m, idx) => (
                                <li
                                  key={m.timestamp}
                                  onClick={() => openMemberDetails(m)}
                                  className="flex cursor-pointer items-center gap-3 rounded-xl p-1.5 hover:bg-[var(--fy-soft)]"
                                >
                                  <Avatar name={m.fullName} tint={TINTS[idx % TINTS.length]} photo={m.photo} size={36} />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-[14px] font-medium">{m.fullName}</p>
                                    <p className="truncate text-xs text-[var(--fy-faint)]">
                                      {m.postName || (m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member')}
                                    </p>
                                  </div>
                                  <Eye className="h-4 w-4 text-muted-foreground" />
                                </li>
                              ))}
                              {filteredMembers.length === 0 && (
                                <p className="text-sm text-muted-foreground">No matching members.</p>
                              )}
                            </ul>
                          </motion.section>

                          <motion.section variants={cardV} style={{ gridArea: 'tr' }} className="fy-swirl flex min-h-[190px] flex-col rounded-[20px] p-5 shadow-[var(--fy-shadow)]">
                            <h2 className="text-[18px] font-medium">Admin Session</h2>
                            <p className="mt-auto text-center text-[36px] font-semibold">{hms(elapsed)}</p>
                            <div className="mt-3 flex justify-center gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  const t = Date.now();
                                  setNow(t);
                                  setTracker((s) =>
                                    s.since !== null ? { acc: s.acc + (t - s.since) / 1000, since: null } : { acc: s.acc, since: t }
                                  );
                                }}
                                className="grid h-11 w-11 place-items-center rounded-full bg-[#f1f8f3] text-[var(--fy-950)]"
                              >
                                {tracker.since !== null ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTracker({ acc: 0, since: null });
                                  say('Session timer reset');
                                }}
                                className="grid h-11 w-11 place-items-center rounded-full bg-[#d63a3a] text-white"
                              >
                                <Square className="h-4 w-4" />
                              </button>
                            </div>
                          </motion.section>
                        </div>

                        {/* Team / Multi-Admin Collaboration */}
                        <motion.section variants={cardV} style={{ gridArea: 'tm' }} className="fy-glass rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="text-[18px] font-medium">Admin Team</h2>
                            {isSuperAdmin && (
                              <button type="button" onClick={() => setShowAdminModal(true)} className="fy-chip inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium">
                                <Plus className="h-3.5 w-3.5" /> Add Admin
                              </button>
                            )}
                          </div>
                          <ul className="mt-4 grid gap-3">
                            {filteredAdmins.map((a, i) => (
                              <li key={a.email} className="flex items-center gap-3">
                                <Avatar name={a.name} tint={TINTS[i % TINTS.length]} size={40} />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[14.5px] font-medium">{a.name}</p>
                                  <p className="truncate text-xs text-[var(--fy-faint)]">{a.email}</p>
                                </div>
                                <span className="rounded-md bg-[var(--fy-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--fy-text)]">
                                  {a.role === 'super_admin' ? 'Super Admin' : 'Admin'}
                                </span>
                                {isSuperAdmin && a.role !== 'super_admin' && a.email.toLowerCase() !== 'enkjsup@gmail.com' && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAdmin(a)}
                                    className="grid h-7 w-7 place-items-center rounded-full bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                                    title="Remove Admin"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        </motion.section>

                        {/* Fee Progress Gauge */}
                        <motion.section variants={cardV} style={{ gridArea: 'pg' }} className="fy-glass flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <h2 className="text-[18px] font-medium">Fee Collection</h2>
                          <div className="relative mx-auto mt-3 grid w-full max-w-[260px] flex-1 place-items-end">
                            <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible">
                              <defs>
                                <pattern id={`h-${pid}`} patternUnits="userSpaceOnUse" width="8" height="8">
                                  <rect width="8" height="8" style={{ fill: 'transparent' }} />
                                  <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: 'var(--fy-hatch)', strokeWidth: 2 }} />
                                </pattern>
                              </defs>
                              <path d="M32 120a98 98 0 0 1 196 0" pathLength={100} fill="none" strokeWidth={40} strokeLinecap="round" style={{ stroke: `url(#h-${pid})` }} />
                              <path
                                d="M32 120a98 98 0 0 1 196 0"
                                pathLength={100}
                                fill="none"
                                strokeWidth={40}
                                strokeLinecap="round"
                                strokeDasharray={`${paidPct} 100`}
                                style={{ stroke: 'var(--fy-700)' }}
                              />
                            </svg>
                            <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
                              <span className="text-[40px] font-semibold leading-none">{paidPct}%</span>
                              <span className="mt-1 text-xs text-muted-foreground">Fees Completed</span>
                            </p>
                          </div>
                        </motion.section>
                      </div>
                    </>
                  )}

                  {/* KANBAN TASKS SECTION */}
                  {view === 'tasks' && (
                    <>
                      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Tasks Board</h1>
                          <p className="mt-1 text-muted-foreground">
                            Manage admin tasks, verification checklists, and stage progress.
                          </p>
                        </div>
                        <Magnetic className="fy-primary" onClick={() => openNewTask('todo')}>
                          <Plus className="h-4 w-4" /> New Task
                        </Magnetic>
                      </div>

                      <div className="mb-5 flex flex-wrap gap-2">
                        {(['all', 'high', 'week'] as TaskFilter[]).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setTaskFilter(f)}
                            className={`rounded-full px-4 py-2 text-sm font-medium ${
                              taskFilter === f ? 'fy-primary' : 'fy-glass bg-card text-muted-foreground'
                            }`}
                          >
                            {f === 'all' ? `All (${tasks.length})` : f === 'high' ? 'High Priority' : 'Due This Week'}
                          </button>
                        ))}
                      </div>

                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        {STATUS_COLS.map((col) => {
                          const colTasks = filteredTasks.filter((t) => t.status === col.id);
                          return (
                            <section key={col.id} className="fy-glass flex min-h-[420px] flex-col rounded-[20px] bg-card p-3.5">
                              <div className="mb-3 flex items-center gap-2 px-1">
                                <span className="h-2.5 w-2.5 rounded-full" style={{ background: col.dot }} />
                                <h2 className="text-[15px] font-semibold">{col.label}</h2>
                                <span className="ml-auto rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
                                  {colTasks.length}
                                </span>
                              </div>
                              <div className="flex flex-1 flex-col gap-3">
                                {colTasks.map((t) => (
                                  <article key={t.id} className="rounded-2xl border border-border bg-card p-3.5 shadow-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                                        {t.tag}
                                      </span>
                                      <span
                                        className={`text-[11px] font-semibold uppercase ${
                                          t.pri === 'high'
                                            ? 'text-[var(--fy-rose)]'
                                            : t.pri === 'med'
                                            ? 'text-[var(--fy-amber)]'
                                            : 'text-muted-foreground'
                                        }`}
                                      >
                                        {t.pri}
                                      </span>
                                    </div>
                                    <h3 className="mt-2 text-sm font-semibold">{t.title}</h3>
                                    {t.notes && <p className="mt-1 text-xs text-muted-foreground">{t.notes}</p>}
                                    <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
                                      <Clock className="h-3 w-3" /> Due {t.dueDate}
                                    </p>
                                    <div className="mt-3 flex items-center justify-between gap-1 border-t border-border pt-2.5">
                                      <select
                                        value={t.status}
                                        onChange={(e) => moveTaskStage(t.id, e.target.value as TaskStatus)}
                                        className="rounded-lg border border-border bg-muted px-2 py-1 text-[11px] font-medium outline-none"
                                      >
                                        {STATUS_COLS.map((c) => (
                                          <option key={c.id} value={c.id}>
                                            {c.label}
                                          </option>
                                        ))}
                                      </select>
                                      <div className="flex gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openEditTask(t)}
                                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                          title="Edit task"
                                        >
                                          <Edit className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => deleteTask(t.id)}
                                          className="rounded-lg p-1.5 text-[var(--fy-rose)] hover:bg-[var(--fy-rose-bg)]"
                                          title="Delete task"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </article>
                                ))}
                                {colTasks.length === 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openNewTask(col.id)}
                                    className="rounded-2xl border border-dashed border-border p-4 text-xs text-muted-foreground hover:bg-[var(--fy-soft)]"
                                  >
                                    + Add task to {col.label}
                                  </button>
                                )}
                              </div>
                            </section>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* MEMBERS DIRECTORY */}
                  {view === 'members' && (
                    <>
                      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Members Directory</h1>
                          <p className="mt-1 text-muted-foreground">
                            Admin-only full details, edit, and delete controls.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Magnetic className="fy-ghost" onClick={handleEmailDossierToAdmin}>
                            <Mail className="h-4 w-4" /> Email Client Report to Admin
                          </Magnetic>
                          <Magnetic className="fy-primary" onClick={onNewMember}>
                            <Plus className="h-4 w-4" /> Register Member
                          </Magnetic>
                        </div>
                      </div>

                      <div className="mb-5 flex flex-wrap gap-2">
                        {(['all', 'member', 'adhyaksh', 'pending'] as MemberFilter[]).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setMemberFilter(f)}
                            className={`rounded-full px-4 py-2 text-sm font-medium ${
                              memberFilter === f ? 'fy-primary' : 'fy-glass bg-card text-muted-foreground'
                            }`}
                          >
                            {f === 'all'
                              ? `All (${totalMembers})`
                              : f === 'member'
                              ? 'Party Members (₹100)'
                              : f === 'adhyaksh'
                              ? 'Leaders / Adhyaksh (₹200)'
                              : 'Pending Fees'}
                          </button>
                        ))}
                      </div>

                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {filteredMembers.map((m, i) => (
                          <article key={m.timestamp} className="fy-glass flex flex-col justify-between rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                            <div>
                              <div className="flex items-start gap-3.5">
                                <Avatar name={m.fullName} tint={TINTS[i % TINTS.length]} photo={m.photo} size={52} />
                                <div className="min-w-0 flex-1">
                                  <h3 className="truncate text-[16.5px] font-semibold">{m.fullName}</h3>
                                  <p className="truncate text-xs font-medium text-[var(--fy-text)]">
                                    {m.postName || (m.role === 'adhyaksh' ? 'Party Leader' : 'Party Member')}
                                  </p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {m.phoneNumber} • {m.email}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-muted p-3 text-xs">
                                <div>
                                  <span className="text-[var(--fy-faint)]">Fee</span>
                                  <p className="font-semibold">
                                    {m.role === 'adhyaksh' ? '₹200' : '₹100'} ({m.restorationFees === 'done' ? 'Paid' : 'Pending'})
                                  </p>
                                </div>
                                <div>
                                  <span className="text-[var(--fy-faint)]">Roll / Age</span>
                                  <p className="font-semibold">{m.rollNumber || 'N/A'} • {m.age} yrs</p>
                                </div>
                              </div>
                            </div>

                            <div className="mt-4 flex gap-2">
                              <button
                                type="button"
                                onClick={() => openMemberDetails(m)}
                                className="fy-ghost flex-1 rounded-full py-2 text-xs font-semibold"
                              >
                                Full Details
                              </button>
                              {isSuperAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onEdit(m)}
                                    className="fy-primary inline-flex items-center justify-center gap-1 rounded-full px-4 py-2 text-xs font-semibold"
                                  >
                                    <Edit className="h-3.5 w-3.5" /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMember(m)}
                                    className="inline-flex items-center justify-center rounded-full bg-[var(--fy-rose-bg)] px-3 py-2 text-xs font-semibold text-[var(--fy-rose)]"
                                    title="Delete Member"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </article>
                        ))}
                        {filteredMembers.length === 0 && (
                          <p className="col-span-full rounded-[20px] bg-card p-8 text-center text-muted-foreground">
                            No members match "{query}".
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* ADMIN MONTHLY DONATIONS (PER-MEMBER SEPARATE SECTION) */}
                  {view === 'donations' && (
                    <>
                      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Monthly Donations</h1>
                          <p className="mt-1 text-muted-foreground">
                            Track monthly donations taken from every member separately and record payments.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <input
                            type="month"
                            value={donMonth}
                            onChange={(e) => setDonMonth(e.target.value)}
                            className="h-10 rounded-full border border-border bg-card px-4 text-sm font-medium outline-none"
                          />
                          <Magnetic className="fy-ghost" onClick={exportDonationsCsv}>
                            <Download className="h-4 w-4" /> Export CSV
                          </Magnetic>
                          <Magnetic className="fy-primary" onClick={() => openNewDonation()}>
                            <Plus className="h-4 w-4" /> Record Donation
                          </Magnetic>
                        </div>
                      </div>

                      <div className="mb-5 grid gap-4 sm:grid-cols-3">
                        <div className="fy-hero rounded-[20px] p-5">
                          <p className="text-sm font-medium text-[#d7e8d0]">Collection ({donMonth})</p>
                          <p className="mt-2 text-[34px] font-semibold leading-none">
                            ₹{donations
                              .filter((d) => d.status === 'paid' && d.month === donMonth)
                              .reduce((s, d) => s + Number(d.amount || 0), 0)
                              .toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="fy-glass rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <p className="text-sm font-medium text-muted-foreground">All-Time Total Donations</p>
                          <p className="mt-2 text-[34px] font-semibold leading-none">
                            ₹{donations
                              .filter((d) => d.status === 'paid')
                              .reduce((s, d) => s + Number(d.amount || 0), 0)
                              .toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="fy-glass rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <p className="text-sm font-medium text-muted-foreground">Members Paid ({donMonth})</p>
                          <p className="mt-2 text-[34px] font-semibold leading-none">
                            {memberDonationLedger.filter((m) => m.monthPaid > 0).length} / {memberDonationLedger.length}
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        {memberDonationLedger.map((item, idx) => (
                          <article
                            key={item.memberTimestamp}
                            className="fy-glass flex flex-col justify-between rounded-[22px] bg-card p-5 shadow-[var(--fy-shadow)]"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <Avatar
                                    name={item.name}
                                    tint={TINTS[idx % TINTS.length]}
                                    photo={item.member?.photo}
                                    size={46}
                                  />
                                  <div className="min-w-0">
                                    <h3 className="truncate text-[16.5px] font-semibold">{item.name}</h3>
                                    <p className="truncate text-xs text-[var(--fy-text)] font-medium">
                                      {item.postName} • {item.phone || 'No Phone'}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                                    item.monthPaid > 0
                                      ? 'bg-[var(--fy-soft)] text-[var(--fy-text)]'
                                      : 'bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]'
                                  }`}
                                >
                                  {item.monthPaid > 0 ? `${donMonth}: ₹${item.monthPaid}` : `${donMonth}: Not Paid`}
                                </span>
                              </div>

                              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-muted p-3 text-xs">
                                <div>
                                  <span className="text-[var(--fy-faint)]">Total Donated</span>
                                  <p className="text-[15px] font-semibold">₹{item.totalPaid.toLocaleString('en-IN')}</p>
                                </div>
                                <div>
                                  <span className="text-[var(--fy-faint)]">This Month</span>
                                  <p className="text-[15px] font-semibold">₹{item.monthPaid.toLocaleString('en-IN')}</p>
                                </div>
                                <div>
                                  <span className="text-[var(--fy-faint)]">Entries</span>
                                  <p className="text-[15px] font-semibold">{item.entries.length} months</p>
                                </div>
                              </div>

                              {item.entries.length > 0 && (
                                <div className="mt-3 max-h-[150px] space-y-1.5 overflow-y-auto pr-1">
                                  {item.entries.map((entry) => (
                                    <div
                                      key={entry.id}
                                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-semibold">
                                          {entry.month} • ₹{entry.amount}{' '}
                                          <span
                                            className={
                                              entry.status === 'paid'
                                                ? 'text-[var(--fy-text)]'
                                                : 'text-[var(--fy-amber)]'
                                            }
                                          >
                                            ({entry.status})
                                          </span>
                                        </p>
                                        <p className="truncate text-[11px] text-muted-foreground">
                                          {entry.paymentApp || entry.paymentMethod}
                                          {entry.paymentId ? ` • UTR: ${entry.paymentId}` : ''}
                                          {entry.notes ? ` • ${entry.notes}` : ''}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        {entry.paymentScreenshot && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPreviewDoc({
                                                label: `${entry.memberName} Payment Proof (${entry.paymentApp || 'UPI'})`,
                                                url: entry.paymentScreenshot!,
                                                filename: `${entry.memberName.replace(/\s+/g, '_')}_Donation_${entry.month}.jpg`,
                                              })
                                            }
                                            className="rounded-lg p-1.5 text-[var(--fy-text)] hover:bg-[var(--fy-soft)]"
                                            title="View Payment Screenshot"
                                          >
                                            <Eye className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleQuickDonationInvoice(entry, item.member)}
                                          className="rounded-lg p-1.5 text-[var(--fy-text)] hover:bg-[var(--fy-soft)]"
                                          title="Email Donation Invoice Receipt"
                                        >
                                          <Mail className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => openEditDonation(entry)}
                                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
                                          title="Edit donation"
                                        >
                                          <Edit className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteDonation(entry.id)}
                                          className="rounded-lg p-1.5 text-[var(--fy-rose)] hover:bg-[var(--fy-rose-bg)]"
                                          title="Delete donation"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                              {item.member && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openNewDonation(item.member)}
                                    className="fy-primary flex-1 rounded-full py-2 text-xs font-semibold"
                                  >
                                    + Take / Record Donation
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSaveDonationQuick(
                                        item.member!,
                                        item.member!.role === 'adhyaksh' ? 200 : 100
                                      )
                                    }
                                    className="fy-ghost rounded-full px-3.5 py-2 text-xs font-semibold"
                                  >
                                    Quick ₹{item.member.role === 'adhyaksh' ? 200 : 100}
                                  </button>
                                </>
                              )}
                            </div>
                          </article>
                        ))}
                        {memberDonationLedger.length === 0 && (
                          <p className="col-span-full rounded-[20px] bg-card p-8 text-center text-muted-foreground">
                            No members found.
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {/* ADMIN INVOICES, CLIENT BILLING & BROADCAST MAIL */}
                  {view === 'invoices' && (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Invoices, Notifications &amp; Mail</h1>
                          <p className="mt-1 text-muted-foreground">
                            Email PDF-ready invoices to clients, send full member dossiers to Admins, and broadcast Event Plans to all members.
                          </p>
                        </div>
                        <Magnetic className="fy-primary" onClick={handleEmailDossierToAdmin}>
                          <Send className="h-4 w-4" /> Email All Client Details to Admin
                        </Magnetic>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-3">
                        <div className="fy-hero rounded-[20px] p-5">
                          <p className="text-sm font-medium text-[#d7e8d0]">Total Invoices Issued</p>
                          <p className="mt-2 text-[34px] font-semibold leading-none">{invoices.length}</p>
                        </div>
                        <div className="fy-glass rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <p className="text-sm font-medium text-muted-foreground">Paid Invoice Volume</p>
                          <p className="mt-2 text-[34px] font-semibold leading-none">
                            ₹{invoices.filter((i) => i.paymentStatus === 'paid').reduce((s, i) => s + Number(i.amount || 0), 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="fy-glass rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <p className="text-sm font-medium text-muted-foreground">Emails Delivered</p>
                          <p className="mt-2 text-[34px] font-semibold leading-none">
                            {invoices.filter((i) => i.emailStatus === 'sent').length} / {invoices.length}
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-4 xl:grid-cols-2">
                        {/* Create & Email Invoice */}
                        <form onSubmit={handleCreateAndEmailInvoice} className="fy-glass space-y-3 rounded-[22px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <h2 className="text-[18px] font-semibold">Generate &amp; Email Client Invoice</h2>
                          <select
                            className="h-10 w-full rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                            value={invMemberTs}
                            onChange={(e) => handleSelectInvoiceMember(e.target.value)}
                          >
                            <option value="">-- Select Member or Enter External Client --</option>
                            {registrations.map((m) => (
                              <option key={m.timestamp} value={m.timestamp}>
                                {m.fullName} ({m.email})
                              </option>
                            ))}
                          </select>
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <input
                              className="h-10 rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                              placeholder="Client / Member Name *"
                              value={invClientName}
                              onChange={(e) => setInvClientName(e.target.value)}
                              required
                            />
                            <input
                              type="email"
                              className="h-10 rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                              placeholder="Client Email *"
                              value={invClientEmail}
                              onChange={(e) => setInvClientEmail(e.target.value)}
                              required
                            />
                          </div>
                          <div className="grid gap-2.5 sm:grid-cols-3">
                            <input
                              className="h-10 rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                              placeholder="Phone"
                              value={invClientPhone}
                              onChange={(e) => setInvClientPhone(e.target.value)}
                            />
                            <input
                              type="number"
                              min={1}
                              className="h-10 rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                              placeholder="Amount ₹"
                              value={invAmount}
                              onChange={(e) => setInvAmount(e.target.value)}
                              required
                            />
                            <select
                              className="h-10 rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                              value={invStatus}
                              onChange={(e) => setInvStatus(e.target.value === 'pending' ? 'pending' : 'paid')}
                            >
                              <option value="paid">Paid</option>
                              <option value="pending">Pending</option>
                            </select>
                          </div>
                          <input
                            className="h-10 w-full rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                            placeholder="Description / Service"
                            value={invDesc}
                            onChange={(e) => setInvDesc(e.target.value)}
                          />
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <input
                              className="h-10 rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                              placeholder="Payment Method"
                              value={invMethod}
                              onChange={(e) => setInvMethod(e.target.value)}
                            />
                            <button type="submit" disabled={sendingInv} className="fy-primary h-10 rounded-full text-xs font-semibold">
                              <Mail className="mr-1.5 inline h-3.5 w-3.5" />
                              {sendingInv ? 'Sending Invoice...' : 'Create & Email Invoice'}
                            </button>
                          </div>
                        </form>

                        {/* Broadcast Notification & Event Plan */}
                        <form onSubmit={handleSendBroadcast} className="fy-glass space-y-3 rounded-[22px] bg-card p-5 shadow-[var(--fy-shadow)]">
                          <h2 className="text-[18px] font-semibold">Broadcast Event Plan &amp; Notification</h2>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setBcAudience('all_members')}
                              className={`flex-1 rounded-full py-2 text-xs font-semibold ${bcAudience === 'all_members' ? 'fy-primary' : 'bg-muted'}`}
                            >
                              All Members ({registrations.length}) + Admins
                            </button>
                            <button
                              type="button"
                              onClick={() => setBcAudience('single')}
                              className={`flex-1 rounded-full py-2 text-xs font-semibold ${bcAudience === 'single' ? 'fy-primary' : 'bg-muted'}`}
                            >
                              Specific Client Email
                            </button>
                          </div>
                          {bcAudience === 'single' && (
                            <input
                              type="email"
                              className="h-10 w-full rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                              placeholder="recipient@gmail.com"
                              value={bcSingleEmail}
                              onChange={(e) => setBcSingleEmail(e.target.value)}
                              required
                            />
                          )}
                          <input
                            className="h-10 w-full rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                            placeholder="Notification / Event Plan Subject"
                            value={bcTitle}
                            onChange={(e) => setBcTitle(e.target.value)}
                            required
                          />
                          <textarea
                            rows={2}
                            className="w-full rounded-xl border border-border bg-muted p-3 text-sm outline-none"
                            placeholder="Message or announcement details..."
                            value={bcMessage}
                            onChange={(e) => setBcMessage(e.target.value)}
                          />
                          <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                            <input
                              type="checkbox"
                              checked={bcIncludeEvents}
                              onChange={(e) => setBcIncludeEvents(e.target.checked)}
                            />
                            Attach upcoming Calendar Event Plan ({events.length} scheduled events)
                          </label>
                          <button type="submit" disabled={sendingBroadcast} className="fy-primary h-10 w-full rounded-full text-xs font-semibold">
                            <Send className="mr-1.5 inline h-3.5 w-3.5" />
                            {sendingBroadcast ? 'Broadcasting...' : 'Send Notification & Email Now'}
                          </button>
                        </form>
                      </div>

                      {/* Invoices Ledger */}
                      <div className="fy-glass rounded-[22px] bg-card p-5 shadow-[var(--fy-shadow)]">
                        <h3 className="mb-3 text-[17px] font-semibold">Client Invoices Ledger</h3>
                        <div className="space-y-2.5">
                          {invoices.map((inv) => (
                            <div
                              key={inv.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/50 px-4 py-3 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-sm">
                                  {inv.invoiceNumber} — {inv.clientName} ({inv.clientEmail})
                                </p>
                                <p className="text-muted-foreground">
                                  {inv.description} • ₹{inv.amount} • {inv.paymentStatus.toUpperCase()} • Mail:{' '}
                                  <strong>{inv.emailStatus === 'sent' ? 'Sent ✓' : 'Outbox'}</strong>
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openPrintableInvoice(inv)}
                                  className="fy-ghost inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold"
                                >
                                  <Printer className="h-3.5 w-3.5" /> Print / PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await resendInvoiceEmail(inv);
                                    await loadAll();
                                    say(
                                      res.mailResult.delivered
                                        ? `Re-sent ${inv.invoiceNumber} to ${inv.clientEmail} ✓`
                                        : 'Updated in Outbox (SMTP required for external mail)'
                                    );
                                  }}
                                  className="fy-primary inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold"
                                >
                                  <Send className="h-3.5 w-3.5" /> Email Client
                                </button>
                              </div>
                            </div>
                          ))}
                          {invoices.length === 0 && (
                            <p className="py-6 text-center text-sm text-muted-foreground">
                              No invoices issued yet. Invoices generate automatically on registration/donation or above.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* GOOGLE CALENDAR-STYLE INTERACTIVE CALENDAR */}
                  {view === 'calendar' && (
                    <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
                      <div className="fy-glass rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <h1 className="text-[24px] font-semibold">
                            {month.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
                          </h1>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                broadcastEventPlanToMembers({
                                  title: `E.N.K.J.S. ${month.toLocaleString('en-US', { month: 'long', year: 'numeric' })} Event Plan`,
                                  events: filteredEvents,
                                  memberEmails: registrations.map((r) => r.email).filter(Boolean),
                                  senderName: currentAdmin.name,
                                }).then((res) => {
                                  loadAll();
                                  onDataChange?.();
                                  say(
                                    res.delivered
                                      ? 'Event Plan emailed to all Members & Admin ✓'
                                      : 'Event Plan broadcast logged in Notifications ✓'
                                  );
                                })
                              }
                              className="fy-ghost inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
                            >
                              <Send className="h-3.5 w-3.5" /> Email Plan to Members
                            </button>
                            <button
                              type="button"
                              onClick={() => openNewEvent(selectedDate)}
                              className="fy-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                            >
                              <Plus className="h-3.5 w-3.5" /> Set Task on Day
                            </button>
                            <button
                              type="button"
                              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1, 12))}
                              className="grid h-9 w-9 place-items-center rounded-full bg-muted"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1, 12))}
                              className="grid h-9 w-9 place-items-center rounded-full bg-muted"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="mb-2 grid grid-cols-7 gap-2 text-center text-xs font-semibold text-muted-foreground">
                          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                            <span key={d}>{d}</span>
                          ))}
                        </div>

                        <div className="grid grid-cols-7 gap-1.5">
                          {cells.map((d) => {
                            const key = isoDate(d);
                            const out = d.getMonth() !== month.getMonth();
                            const isSel = key === selectedDate;
                            const dayEvts = filteredEvents.filter((ev) => ev.date === key);
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setSelectedDate(key)}
                                onDoubleClick={() => openNewEvent(key)}
                                className={`flex min-h-[82px] flex-col items-start rounded-xl p-2 text-left text-xs transition ${
                                  isSel
                                    ? 'bg-[var(--fy-soft)] ring-2 ring-[var(--fy-600)]'
                                    : out
                                    ? 'opacity-40 hover:bg-muted'
                                    : 'bg-muted hover:bg-[var(--fy-soft)]'
                                }`}
                              >
                                <span className="font-semibold">{d.getDate()}</span>
                                <div className="mt-1 flex w-full flex-col gap-1">
                                  {dayEvts.slice(0, 2).map((ev) => (
                                    <span
                                      key={ev.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedDate(key);
                                        openEditEvent(ev);
                                      }}
                                      className="block w-full truncate rounded bg-[var(--fy-700)] px-1.5 py-0.5 text-[10px] font-medium text-white"
                                    >
                                      {ev.from} {ev.title}
                                    </span>
                                  ))}
                                  {dayEvts.length > 2 && (
                                    <span className="text-[10px] text-muted-foreground">+{dayEvts.length - 2} more</span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Day Agenda Panel */}
                      <div className="fy-glass flex flex-col rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                        <div className="flex items-center justify-between border-b border-border pb-3">
                          <div>
                            <span className="text-xs font-semibold uppercase text-[var(--fy-text)]">Day Schedule</span>
                            <h2 className="text-lg font-semibold">{selectedDate}</h2>
                          </div>
                          <button
                            type="button"
                            onClick={() => openNewEvent(selectedDate)}
                            className="fy-chip rounded-full px-3 py-1 text-xs font-semibold"
                          >
                            + Add
                          </button>
                        </div>

                        <div className="mt-4 flex-1 space-y-3">
                          {dayEvents.map((ev) => (
                            <div
                              key={ev.id}
                              onClick={() => openEditEvent(ev)}
                              className="cursor-pointer rounded-xl border border-border bg-muted p-3 hover:bg-[var(--fy-soft)]"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[var(--fy-text)]">
                                  {ev.from} – {ev.to} • {ev.kind.toUpperCase()}
                                </span>
                                <Edit className="h-3.5 w-3.5 text-muted-foreground" />
                              </div>
                              <p className="mt-1 text-sm font-semibold">{ev.title}</p>
                              {ev.notes && <p className="mt-0.5 text-xs text-muted-foreground">{ev.notes}</p>}
                            </div>
                          ))}

                          {dayRegistrations.length > 0 && (
                            <div className="rounded-xl bg-[var(--fy-soft)] p-3 text-xs">
                              <strong>{dayRegistrations.length}</strong> member(s) registered on this day.
                            </div>
                          )}

                          {dayEvents.length === 0 && dayRegistrations.length === 0 && (
                            <p className="py-8 text-center text-sm text-muted-foreground">
                              No tasks scheduled. Click <strong>+ Add</strong> to set a task for {selectedDate}.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* WEEKLY / MONTHLY / YEARLY ANALYTICS REPORT SYSTEM */}
                  {view === 'analytics' && (
                    <>
                      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Analytics & Reports</h1>
                          <p className="mt-1 text-muted-foreground">
                            Weekly, Monthly, and Yearly membership & fee reports.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex rounded-full bg-card p-1 shadow-xs">
                            {(['weekly', 'monthly', 'yearly'] as ReportPeriod[]).map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => setReportPeriod(p)}
                                className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                                  reportPeriod === p ? 'fy-primary' : 'text-muted-foreground'
                                }`}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                          <Magnetic className="fy-ghost" onClick={exportCsvReport}>
                            <Download className="h-4 w-4" /> Export CSV
                          </Magnetic>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
                        <div className="fy-glass rounded-[20px] bg-card p-5">
                          <span className="text-xs text-muted-foreground">Period Registrations</span>
                          <p className="mt-2 text-3xl font-semibold">{reportData.total}</p>
                        </div>
                        <div className="fy-glass rounded-[20px] bg-card p-5">
                          <span className="text-xs text-muted-foreground">Fees Collected</span>
                          <p className="mt-2 text-3xl font-semibold">₹{reportData.revenue}</p>
                        </div>
                        <div className="fy-glass rounded-[20px] bg-card p-5">
                          <span className="text-xs text-muted-foreground">Email Verified</span>
                          <p className="mt-2 text-3xl font-semibold">{reportData.verified}</p>
                        </div>
                        <div className="fy-glass rounded-[20px] bg-card p-5">
                          <span className="text-xs text-muted-foreground">Digital Photos</span>
                          <p className="mt-2 text-3xl font-semibold">{reportData.withPhoto}</p>
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="fy-glass rounded-[20px] bg-card p-6">
                          <h2 className="mb-4 text-[18px] font-semibold capitalize">{reportPeriod} Registration Trend</h2>
                          <div className="flex h-[180px] items-end gap-3">
                            {reportData.bars.map((b) => (
                              <div key={b.label} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                                <span className="text-xs font-semibold">{b.count}</span>
                                <div
                                  className="w-full rounded-full bg-[var(--fy-700)]"
                                  style={{ height: `${Math.max(12, Math.round((b.count / reportData.maxBar) * 140))}px` }}
                                />
                                <span className="text-xs text-muted-foreground">{b.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="fy-glass rounded-[20px] bg-card p-6">
                          <h2 className="mb-4 text-[18px] font-semibold">Category Breakdown ({reportPeriod})</h2>
                          <div className="space-y-4">
                            <div>
                              <div className="mb-1 flex justify-between text-sm font-medium">
                                <span>Party Members (₹100)</span>
                                <span>{reportData.members}</span>
                              </div>
                              <div className="h-3 overflow-hidden rounded-full bg-muted">
                                <div
                                  className="h-full bg-[var(--fy-700)]"
                                  style={{ width: `${reportData.total ? (reportData.members / reportData.total) * 100 : 0}%` }}
                                />
                              </div>
                            </div>
                            <div>
                              <div className="mb-1 flex justify-between text-sm font-medium">
                                <span>Party Leaders / Adhyaksh (₹200)</span>
                                <span>{reportData.leaders}</span>
                              </div>
                              <div className="h-3 overflow-hidden rounded-full bg-muted">
                                <div
                                  className="h-full bg-[var(--fy-400)]"
                                  style={{ width: `${reportData.total ? (reportData.leaders / reportData.total) * 100 : 0}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                  {view === 'team' && (
                    <div className="fy-glass rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]">
                      <div className="mb-5 flex items-center justify-between">
                        <div>
                          <h1 className="text-[24px] font-semibold">Multi-Admin Access</h1>
                          <p className="text-sm text-muted-foreground">
                            {isSuperAdmin
                              ? 'Super Admin: add/remove admins and edit, update, or delete any member.'
                              : 'Standard Admin: read-only access (only Super Admin can add/remove admins or edit members).'}
                          </p>
                        </div>
                        {isSuperAdmin && (
                          <Magnetic className="fy-primary" onClick={() => setShowAdminModal(true)}>
                            <UserPlus className="h-4 w-4" /> Add Admin
                          </Magnetic>
                        )}
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        {filteredAdmins.map((a, i) => (
                          <div key={a.email} className="flex items-center gap-3 rounded-2xl bg-muted p-4">
                            <Avatar name={a.name} tint={TINTS[i % TINTS.length]} size={44} />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">{a.name}</p>
                              <p className="truncate text-xs text-muted-foreground">{a.email}</p>
                            </div>
                            <span className="rounded-md bg-[var(--fy-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--fy-text)]">
                              {a.role === 'super_admin' ? 'Super Admin' : 'Admin'}
                            </span>
                            {isSuperAdmin && a.role !== 'super_admin' && a.email.toLowerCase() !== 'enkjsup@gmail.com' && (
                              <button
                                type="button"
                                onClick={() => handleRemoveAdmin(a)}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--fy-rose-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--fy-rose)]"
                                title="Remove Admin"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Remove
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {view === 'settings' && (
                    <div className="fy-glass space-y-6 rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]">
                      <div>
                        <h1 className="text-[24px] font-semibold">Appearance & Workspace</h1>
                        <p className="text-sm text-muted-foreground">Glassmorphic Olive theme and workspace preferences.</p>
                      </div>
                      <div>
                        <p className="mb-2 text-sm font-semibold">Theme</p>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setTheme('light')} className={`rounded-full px-4 py-2 text-sm font-medium ${!dark ? 'fy-primary' : 'bg-muted'}`}>
                            <Sun className="mr-1 inline h-4 w-4" /> Light Glass
                          </button>
                          <button type="button" onClick={() => setTheme('dark')} className={`rounded-full px-4 py-2 text-sm font-medium ${dark ? 'fy-primary' : 'bg-muted'}`}>
                            <Moon className="mr-1 inline h-4 w-4" /> Dark Glass
                          </button>
                        </div>
                      </div>
                      <div>
                        <p className="mb-2 text-sm font-semibold">Two-Factor Authentication (2FA)</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTwoFactorEnabled((v) => !v);
                              say(`Admin 2FA ${!twoFactorEnabled ? 'Enabled' : 'Disabled'}`);
                            }}
                            className={`rounded-full px-4 py-2 text-sm font-medium ${
                              twoFactorEnabled ? 'fy-primary' : 'bg-muted'
                            }`}
                          >
                            <ShieldCheck className="mr-1.5 inline h-4 w-4" />
                            {twoFactorEnabled ? '2FA Enabled (Recommended)' : '2FA Disabled'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              localStorage.removeItem(`enkjs_verified_2fa_${currentAdmin.email.trim().toLowerCase()}`);
                              say(`Cleared trusted password-only flag for ${currentAdmin.email}`);
                            }}
                            className="rounded-full bg-muted px-4 py-2 text-sm font-medium hover:bg-[var(--fy-soft)]"
                          >
                            Require Email 2FA on Next Login
                          </button>
                        </div>
                      </div>
                      <div>
                        <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                          <Palette className="h-4 w-4" /> Accent Color
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {ACCENTS.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => setAccent(a.hex)}
                              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                                accent === a.hex ? 'bg-muted ring-2 ring-[var(--fy-600)]' : 'bg-muted'
                              }`}
                            >
                              <span className="h-4 w-4 rounded-full" style={{ background: a.hex }} />
                              {a.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {view === 'help' && (
                    <div className="fy-glass rounded-[20px] bg-card p-6 shadow-[var(--fy-shadow)]">
                      <h1 className="mb-2 text-[24px] font-semibold">Admin Help Center</h1>
                      <ul className="space-y-2 text-sm text-muted-foreground">
                        <li>• Only logged-in Admins can inspect full member details, edit records, or delete members.</li>
                        <li>• Party Member fee is ₹100; Party Leader (Adhyaksh) fee is ₹200.</li>
                        <li>• Click any day in the Calendar to set, edit, or update tasks for that day.</li>
                        <li>• Switch Weekly / Monthly / Yearly in Analytics and export CSV reports anytime.</li>
                      </ul>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>

        {/* Full Member Detail Modal */}
        {selectedMember && (
          <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4 backdrop-blur-xs">
            <div className="fy-glass max-h-[90vh] w-full max-w-[580px] overflow-y-auto rounded-[24px] bg-card p-6 text-foreground shadow-[var(--fy-pop)]">
              <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                <div className="flex items-center gap-3.5">
                  <Avatar name={selectedMember.fullName} tint="#cdeccf" photo={selectedMember.photo} size={60} />
                  <div>
                    <h2 className="text-[20px] font-semibold">{selectedMember.fullName}</h2>
                    <p className="text-sm text-muted-foreground">
                      {selectedMember.postName || (selectedMember.role === 'adhyaksh' ? 'Party Leader' : 'Party Member')}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={() => setSelectedMember(null)} className="grid h-9 w-9 place-items-center rounded-full bg-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-muted p-3">
                  <span className="text-xs text-[var(--fy-faint)]">Phone</span>
                  <p className="font-semibold">{selectedMember.phoneNumber}</p>
                </div>
                <div className="rounded-xl bg-muted p-3">
                  <span className="text-xs text-[var(--fy-faint)]">Email</span>
                  <p className="truncate font-semibold">{selectedMember.email} {selectedMember.isEmailVerified ? '✓' : ''}</p>
                </div>
                <div className="rounded-xl bg-muted p-3">
                  <span className="text-xs text-[var(--fy-faint)]">Role & Fee</span>
                  <p className="font-semibold">
                    {selectedMember.role === 'adhyaksh' ? 'Leader (₹200)' : 'Member (₹100)'} • {selectedMember.restorationFees.toUpperCase()}
                  </p>
                </div>
                <div className="rounded-xl bg-muted p-3">
                  <span className="text-xs text-[var(--fy-faint)]">Age / Roll No</span>
                  <p className="font-semibold">{selectedMember.age} yrs • {selectedMember.rollNumber || 'N/A'}</p>
                </div>
                <div className="col-span-2 rounded-xl bg-muted p-3">
                  <span className="text-xs text-[var(--fy-faint)]">Full Address</span>
                  <p className="font-semibold">{selectedMember.address}</p>
                </div>
                <div className="col-span-2 rounded-xl bg-muted p-3">
                  <span className="text-xs text-[var(--fy-faint)]">Payment App &amp; Transaction ID (UTR)</span>
                  <p className="font-semibold">
                    {selectedMember.paymentApp || 'Not recorded'} •{' '}
                    {selectedMember.paymentUtr ? `UTR: ${selectedMember.paymentUtr}` : 'No UTR'}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl bg-muted p-3">
                  <span className="text-xs text-[var(--fy-faint)]">Added / Edited By</span>
                  <p className="font-semibold">{selectedMember.addedByAdmin || 'Self'}</p>
                </div>
                {isSuperAdmin && (
                  <div className="col-span-2 rounded-xl border border-border bg-card p-3">
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--fy-faint)]">
                      Assign / Update Post Name (Super Admin Only)
                    </label>
                    <div className="flex gap-2">
                      <input
                        className="h-10 flex-1 rounded-xl border border-border bg-muted px-3 text-sm outline-none"
                        placeholder="e.g. District Adhyaksh, Block President, Secretary"
                        value={adminPostDraft}
                        onChange={(e) => setAdminPostDraft(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={handleAssignPostName}
                        className="fy-primary rounded-xl px-4 text-xs font-semibold"
                      >
                        Save Post
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--fy-faint)]">
                  Uploaded Documents (Admin Only — View &amp; Download)
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    {
                      label: 'Digital Photo',
                      url: selectedMember.photo,
                      filename: `${selectedMember.fullName.replace(/\s+/g, '_')}_Photo`,
                    },
                    {
                      label: 'Adhaar Card',
                      url: selectedMember.adhaarCard,
                      filename: `${selectedMember.fullName.replace(/\s+/g, '_')}_AdhaarCard`,
                    },
                    {
                      label: 'Shapath Patra',
                      url: selectedMember.shapathPatra,
                      filename: `${selectedMember.fullName.replace(/\s+/g, '_')}_ShapathPatra`,
                    },
                    {
                      label: 'Digital Signature',
                      url: selectedMember.signature,
                      filename: `${selectedMember.fullName.replace(/\s+/g, '_')}_Signature`,
                    },
                    {
                      label: 'Payment Screenshot',
                      url: selectedMember.paymentScreenshot,
                      filename: `${selectedMember.fullName.replace(/\s+/g, '_')}_PaymentReceipt`,
                    },
                  ].map((doc) => {
                    if (!doc.url) {
                      return (
                        <div key={doc.label} className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                          <span className="block font-semibold">{doc.label}</span>
                          <span className="mt-1 block">Not uploaded</span>
                        </div>
                      );
                    }
                    const isPdf = doc.url.startsWith('data:application/pdf');
                    const ext = isPdf ? 'pdf' : 'png';
                    const fullFilename = `${doc.filename}.${ext}`;
                    return (
                      <div key={doc.label} className="flex flex-col justify-between rounded-xl border border-border bg-card p-2.5 text-center">
                        {isPdf ? (
                          <div className="grid h-24 w-full place-items-center rounded-lg bg-muted text-xs font-semibold">
                            PDF Document
                          </div>
                        ) : (
                          <img src={doc.url} alt={doc.label} className="h-24 w-full rounded-lg bg-white object-contain" />
                        )}
                        <span className="mt-1.5 block text-[11.5px] font-semibold">{doc.label}</span>
                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ label: doc.label, url: doc.url!, filename: fullFilename })}
                            className="fy-ghost flex-1 rounded-lg py-1.5 text-[11px] font-semibold"
                          >
                            <Eye className="mr-1 inline h-3 w-3" /> View
                          </button>
                          <a
                            href={doc.url}
                            download={fullFilename}
                            className="fy-primary flex-1 rounded-lg py-1.5 text-[11px] font-semibold"
                          >
                            <Download className="mr-1 inline h-3 w-3" /> Save
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickMemberInvoice(selectedMember)}
                  className="fy-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold"
                >
                  <Mail className="h-4 w-4" /> Email Invoice
                </button>
                {isSuperAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDeleteMember(selectedMember)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-rose-bg)] px-4 py-2 text-sm font-semibold text-[var(--fy-rose)]"
                    >
                      <Trash2 className="h-4 w-4" /> Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedMember;
                        setSelectedMember(null);
                        onEdit(target);
                      }}
                      className="fy-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold"
                    >
                      <Edit className="h-4 w-4" /> Edit Member
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Create/Edit Kanban Task Modal */}
        {taskModalOpen && (
          <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4 backdrop-blur-xs">
            <form onSubmit={saveTask} className="fy-glass grid w-full max-w-[420px] gap-3 rounded-[22px] bg-card p-6 shadow-[var(--fy-pop)]">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold">{editingTask ? 'Update Task' : 'New Task'}</h2>
                <button type="button" onClick={() => setTaskModalOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" placeholder="Task title" value={tTitle} onChange={(e) => setTTitle(e.target.value)} required />
              <div className="grid grid-cols-2 gap-2">
                <input className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" placeholder="Category" value={tTag} onChange={(e) => setTTag(e.target.value)} />
                <select className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" value={tPri} onChange={(e) => setTPri(e.target.value as TaskPri)}>
                  <option value="high">High Priority</option>
                  <option value="med">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" value={tStatus} onChange={(e) => setTStatus(e.target.value as TaskStatus)}>
                  {STATUS_COLS.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <input type="date" className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" value={tDue} onChange={(e) => setTDue(e.target.value)} />
              </div>
              <textarea className="rounded-xl border border-border bg-muted p-3 text-sm" rows={2} placeholder="Notes (optional)" value={tNotes} onChange={(e) => setTNotes(e.target.value)} />
              <button type="submit" className="fy-primary h-11 rounded-full text-sm font-semibold">
                {editingTask ? 'Save Changes' : 'Create Task'}
              </button>
            </form>
          </div>
        )}

        {/* Google Calendar-style Day Task Modal */}
        {eventModalOpen && (
          <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4 backdrop-blur-xs">
            <form onSubmit={saveEvent} className="fy-glass grid w-full max-w-[430px] gap-3 rounded-[22px] bg-card p-6 shadow-[var(--fy-pop)]">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold">{editingEvent ? 'Edit Day Task' : 'Set Day Task'}</h2>
                <button type="button" onClick={() => setEventModalOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" placeholder="Task / Event title" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} required />
              <div className="grid grid-cols-2 gap-2">
                <input type="date" className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" value={evDate} onChange={(e) => setEvDate(e.target.value)} required />
                <select className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" value={evKind} onChange={(e) => setEvKind(e.target.value as EventKind)}>
                  <option value="task">Task</option>
                  <option value="meeting">Meeting</option>
                  <option value="review">Review</option>
                  <option value="deadline">Deadline</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="time" className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" value={evFrom} onChange={(e) => setEvFrom(e.target.value)} />
                <input type="time" className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" value={evTo} onChange={(e) => setEvTo(e.target.value)} />
              </div>
              <textarea className="rounded-xl border border-border bg-muted p-3 text-sm" rows={2} placeholder="Description / Notes" value={evNotes} onChange={(e) => setEvNotes(e.target.value)} />
              <div className="flex gap-2">
                {editingEvent && (
                  <button
                    type="button"
                    onClick={() => deleteEvent(editingEvent.id)}
                    className="rounded-full bg-[var(--fy-rose-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--fy-rose)]"
                  >
                    Delete
                  </button>
                )}
                <button type="submit" className="fy-primary flex-1 h-11 rounded-full text-sm font-semibold">
                  {editingEvent ? 'Update Task' : 'Save to Calendar'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Add Admin Modal */}
        {showAdminModal && (
          <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4 backdrop-blur-xs">
            <form onSubmit={handleAddAdmin} className="fy-glass grid w-full max-w-[400px] gap-3 rounded-[22px] bg-card p-6 shadow-[var(--fy-pop)]">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold">Add New Admin</h2>
                <button type="button" onClick={() => setShowAdminModal(false)} className="grid h-8 w-8 place-items-center rounded-full bg-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" placeholder="Admin Name" value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)} required />
              <input className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" type="email" placeholder="Admin Gmail" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} required />
              <input className="h-11 rounded-xl border border-border bg-muted px-3 text-sm" type="password" placeholder="Password / PIN (4+ digits)" value={newAdminPin} onChange={(e) => setNewAdminPin(e.target.value)} required />
              <button type="submit" className="fy-primary mt-2 h-11 rounded-full text-sm font-semibold">
                Save Admin
              </button>
            </form>
          </div>
        )}

        {/* Record / Edit Monthly Donation Modal */}
        {donModalOpen && (
          <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4 backdrop-blur-xs">
            <form onSubmit={handleSaveDonation} className="fy-glass grid w-full max-w-[440px] gap-3 rounded-[22px] bg-card p-6 shadow-[var(--fy-pop)]">
              <div className="flex items-center justify-between">
                <h2 className="text-[20px] font-semibold">
                  {editingDonation ? 'Edit Monthly Donation' : 'Record Member Donation'}
                </h2>
                <button type="button" onClick={() => setDonModalOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <label className="text-xs font-semibold text-muted-foreground">Member</label>
              <select
                className="h-11 rounded-xl border border-border bg-muted px-3 text-sm"
                value={donMemberTs}
                onChange={(e) => setDonMemberTs(e.target.value)}
                required
              >
                <option value="">Select Member...</option>
                {registrations.map((m) => (
                  <option key={m.timestamp} value={m.timestamp}>
                    {m.fullName} ({m.postName || m.role})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Month</label>
                  <input
                    type="month"
                    className="mt-1 h-11 w-full rounded-xl border border-border bg-muted px-3 text-sm"
                    value={donMonth}
                    onChange={(e) => setDonMonth(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    className="mt-1 h-11 w-full rounded-xl border border-border bg-muted px-3 text-sm"
                    value={donAmount}
                    onChange={(e) => setDonAmount(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  className="h-11 rounded-xl border border-border bg-muted px-3 text-sm"
                  value={donStatus}
                  onChange={(e) => setDonStatus(e.target.value as 'paid' | 'pending')}
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                </select>
                <select
                  className="h-11 rounded-xl border border-border bg-muted px-3 text-sm"
                  value={donMethod}
                  onChange={(e) => setDonMethod(e.target.value)}
                >
                  <option value="UPI (YouPI-PG)">UPI (YouPI-PG)</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
              <textarea
                className="rounded-xl border border-border bg-muted p-3 text-sm"
                rows={2}
                placeholder="Notes (e.g. Receipt / Purpose)"
                value={donNotes}
                onChange={(e) => setDonNotes(e.target.value)}
              />
              <button type="submit" className="fy-primary mt-1 h-11 rounded-full text-sm font-semibold">
                {editingDonation ? 'Update Donation' : 'Save Donation'}
              </button>
            </form>
          </div>
        )}

        {/* Admin Full Document Preview Lightbox */}
        {previewDoc && (
          <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4 backdrop-blur-xs">
            <div className="fy-glass flex max-h-[90vh] w-full max-w-[760px] flex-col rounded-[22px] bg-card p-5 shadow-[var(--fy-pop)]">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">{previewDoc.label}</h3>
                <div className="flex items-center gap-2">
                  <a
                    href={previewDoc.url}
                    download={previewDoc.filename}
                    className="fy-primary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(null)}
                    className="grid h-8 w-8 place-items-center rounded-full bg-muted"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {previewDoc.url.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.label}
                  className="h-[70vh] w-full rounded-xl border border-border bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.label}
                  className="max-h-[70vh] w-full rounded-xl bg-white object-contain"
                />
              )}
            </div>
          </div>
        )}

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-[var(--fy-950)] px-5 py-2.5 text-sm font-medium text-white shadow-lg">
            {toast}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
