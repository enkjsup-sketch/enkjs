export interface RegistrationData {
  fullName: string;
  phoneNumber: string;
  email: string;
  isEmailVerified: boolean;
  role: 'member' | 'adhyaksh';
  postName?: string;
  address: string;
  age: string;
  rollNumber?: string;
  restorationFees: 'done' | 'pending';
  adhaarCard?: string;
  shapathPatra?: string;
  photo?: string;
  signature?: string;
  paymentApp?: string;
  paymentUtr?: string;
  paymentScreenshot?: string;
  addedByAdmin?: string;
  timestamp: string;
  syncedToCloud?: boolean;
}

export interface AdminUser {
  email: string;
  name: string;
  pin: string;
  role: 'super_admin' | 'admin';
  isActive: boolean;
}

export interface MonthlyDonation {
  id: string;
  memberTimestamp: string;
  memberName: string;
  memberPhone: string;
  memberRole: 'member' | 'adhyaksh';
  memberPostName?: string;
  month: string; // YYYY-MM
  amount: number;
  status: 'paid' | 'pending';
  paymentMethod: string;
  paymentApp?: string;
  paymentId?: string;
  paymentScreenshot?: string;
  notes?: string;
  recordedBy?: string;
  createdAt: string;
  syncedToCloud?: boolean;
}

export interface PortalNotification {
  id: string;
  title: string;
  message: string;
  type: 'registration' | 'payment' | 'donation' | 'invoice' | 'event' | 'system';
  recipientEmail?: string; // 'ALL' for all members, specific email, or empty for admin/portal
  audience: 'all' | 'admin' | 'member';
  isRead: boolean;
  createdAt: string;
  relatedId?: string;
  syncedToCloud?: boolean;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  category: 'membership_fee' | 'monthly_donation' | 'custom';
  memberTimestamp?: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  roleLabel: string;
  description: string;
  amount: number;
  currency: 'INR';
  paymentStatus: 'paid' | 'pending';
  paymentMethod: string;
  paymentId?: string;
  issuedBy: string;
  issuedAt: string;
  emailStatus: 'sent' | 'queued' | 'failed';
  emailError?: string;
  emailSentAt?: string;
  syncedToCloud?: boolean;
}
