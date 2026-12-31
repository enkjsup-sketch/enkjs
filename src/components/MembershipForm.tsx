import React, { useRef, useState, useEffect } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import {
  Check,
  X,
  Upload,
  Camera,
  RotateCcw,
  ShieldCheck,
  Mail,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  CreditCard,
} from 'lucide-react';
import type { AdminUser, InvoiceRecord, RegistrationData } from '../types';
import { saveRegistration } from '../services/storageService';
import {
  issueAndEmailInvoice,
  notifyAdminNewRegistration,
  sendOtpVerificationEmail,
} from '../services/mailService';
import type { YoupiCreatePaymentResponse } from '../services/paymentService';
import DirectUpiPanel from './DirectUpiPanel';

interface MembershipFormProps {
  initialData?: RegistrationData | null;
  currentAdmin?: AdminUser | null;
  onSuccess: () => void;
  onInvoiceIssued?: (invoice: InvoiceRecord) => void;
  onClose?: () => void;
}

const TOTAL_STEPS = 4;

const MembershipForm: React.FC<MembershipFormProps> = ({
  initialData,
  currentAdmin,
  onSuccess,
  onInvoiceIssued,
  onClose,
}) => {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Form state — preserves all original fields
  const [role, setRole] = useState<'member' | 'adhyaksh'>(initialData?.role || 'member');
  const [postName, setPostName] = useState(initialData?.postName || '');
  const [restorationFees, setRestorationFees] = useState<'done' | 'pending'>(
    initialData?.restorationFees || 'pending'
  );
  const [fullName, setFullName] = useState(initialData?.fullName || '');
  const [phoneNumber, setPhoneNumber] = useState(initialData?.phoneNumber || '');
  const [email, setEmail] = useState(initialData?.email || '');
  const [isEmailVerified, setIsEmailVerified] = useState(initialData?.isEmailVerified || false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const [age, setAge] = useState(initialData?.age || '');
  const [dob, setDob] = useState('');
  const [rollNumber, setRollNumber] = useState(initialData?.rollNumber || '');

  const handleDobChange = (nextDob: string) => {
    setDob(nextDob);
    if (!nextDob) return;
    const birth = new Date(`${nextDob}T00:00:00`);
    if (Number.isNaN(birth.getTime())) return;
    const today = new Date();
    let computed = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      computed -= 1;
    }
    if (computed >= 0) {
      setAge(String(computed));
    }
  };
  const [address, setAddress] = useState(initialData?.address || '');

  const [adhaarCard, setAdhaarCard] = useState<string | undefined>(initialData?.adhaarCard);
  const [shapathPatra, setShapathPatra] = useState<string | undefined>(initialData?.shapathPatra);
  const [photo, setPhoto] = useState<string | undefined>(initialData?.photo);
  const [signature, setSignature] = useState<string | undefined>(initialData?.signature);
  const [paymentApp, setPaymentApp] = useState<string>(initialData?.paymentApp || 'PhonePe');
  const [paymentScreenshot, setPaymentScreenshot] = useState<string | undefined>(
    initialData?.paymentScreenshot
  );

  const [cameraOpen, setCameraOpen] = useState(false);
  const [pgError, setPgError] = useState<string | null>(null);
  const [pgSession, setPgSession] = useState<YoupiCreatePaymentResponse | null>(null);
  const [pgModalOpen, setPgModalOpen] = useState(false);
  const [directUtr, setDirectUtr] = useState(initialData?.paymentUtr || '');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sigRef = useRef<SignatureCanvas | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleStartDirectUpiPayment = () => {
    setPgError(null);
    const amount = role === 'adhyaksh' ? '200.00' : '100.00';
    const orderId = `ENKJS-${Date.now()}`;
    setPgSession({
      paymentId: directUtr.trim() || `DIRECT-${orderId}`,
      orderId,
      amount,
      amountPaise: String(Number(amount) * 100),
      currency: 'INR',
      status: 'DIRECT_UPI_READY',
      checkoutUrl: '',
    });
    setPgModalOpen(true);
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string | undefined>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const rawUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          const maxDim = 960;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            setter(canvas.toDataURL('image/jpeg', 0.72));
          } else {
            setter(rawUrl);
          }
        };
        img.onerror = () => setter(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setter(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch {
      alert('Camera access denied or unavailable. Please upload from gallery.');
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const vw = videoRef.current.videoWidth || 400;
    const vh = videoRef.current.videoHeight || 400;
    const scale = Math.min(1, 720 / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      setPhoto(canvas.toDataURL('image/jpeg', 0.72));
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    setCameraOpen(false);
  };

  const handleSendOtp = async () => {
    setOtpError(null);
    setOtpNotice(null);
    const trimmed = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      setOtpError('Please enter a valid email address first (e.g. name@gmail.com).');
      return;
    }
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setOtpSent(true);
    setOtpCode('');
    setOtpNotice(`Sending verification OTP to ${trimmed}...`);
    const mailRes = await sendOtpVerificationEmail(trimmed, code);
    if (mailRes.delivered) {
      setOtpNotice(`Verification OTP sent to ${trimmed}. Please check your email inbox (or Spam folder).`);
    } else {
      setOtpNotice(null);
      setOtpError(
        mailRes.reason ||
          'Unable to send verification email right now. Please check SMTP configuration and try again.'
      );
    }
  };

  const handleVerifyOtp = () => {
    setOtpError(null);
    if (!generatedOtp) {
      setOtpError('Please click "Send OTP" first.');
      return;
    }
    if (otpCode.trim() === generatedOtp) {
      setIsEmailVerified(true);
      setOtpSent(false);
      setOtpNotice(`Email ${email.trim()} verified successfully.`);
    } else {
      setOtpError('Incorrect OTP code. Please enter the exact 6-digit code shown above.');
    }
  };

  const validateStep = (current: number) => {
    if (current === 2) {
      if (!fullName.trim() || !phoneNumber.trim() || !email.trim() || !age.trim() || !address.trim()) {
        alert('Please fill in Full Name, Phone Number, Email, Age, and Address.');
        return false;
      }
      if (!isEmailVerified && !currentAdmin) {
        setOtpError('Please verify your email address using OTP before continuing.');
        return false;
      }
    }
    if (current === 3 && !photo) {
      alert('Digital Photo is required! Please upload a photo or capture one using the live camera.');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    if (step < TOTAL_STEPS) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleSubmit = async () => {
    let finalSig = signature;
    if (sigRef.current && !sigRef.current.isEmpty()) {
      finalSig = sigRef.current.toDataURL();
      setSignature(finalSig);
    }

    setSubmitting(true);
    const payload: RegistrationData = {
      fullName: fullName.trim(),
      phoneNumber: phoneNumber.trim(),
      email: email.trim(),
      isEmailVerified,
      role,
      postName: currentAdmin ? postName.trim() : initialData?.postName || '',
      address: address.trim(),
      age: age.trim(),
      rollNumber: rollNumber.trim(),
      restorationFees,
      adhaarCard,
      shapathPatra,
      photo,
      signature: finalSig,
      paymentApp: directUtr.trim() || paymentScreenshot ? paymentApp : undefined,
      paymentUtr: directUtr.trim() || undefined,
      paymentScreenshot,
      addedByAdmin: currentAdmin ? `${currentAdmin.name} (${currentAdmin.email})` : 'Self',
      timestamp: initialData?.timestamp || new Date().toISOString(),
      syncedToCloud: false,
    };

    const ok = await saveRegistration(payload);
    if (ok) {
      const feeAmount = role === 'adhyaksh' ? 200 : 100;
      if (!initialData) {
        const { invoice, mailResult } = await issueAndEmailInvoice({
          category: 'membership_fee',
          memberTimestamp: payload.timestamp,
          clientName: payload.fullName,
          clientEmail: payload.email,
          clientPhone: payload.phoneNumber,
          roleLabel: `${role === 'adhyaksh' ? 'Party Leader' : 'Party Member'}${payload.postName ? ` • ${payload.postName}` : ''}`,
          description: `E.N.K.J.S. Membership Registration Fee (${role === 'adhyaksh' ? 'Party Leader' : 'Party Member'})`,
          amount: feeAmount,
          paymentStatus: payload.restorationFees === 'done' ? 'paid' : 'pending',
          paymentMethod: directUtr.trim() ? `${paymentApp} (Direct UPI)` : payload.restorationFees === 'done' ? 'Direct / Paid' : 'Pending Payment',
          paymentId: directUtr.trim() || pgSession?.paymentId,
          issuedBy: currentAdmin ? currentAdmin.name : 'E.N.K.J.S Portal',
        });
        await notifyAdminNewRegistration(payload, invoice);
        setSubmitting(false);
        onInvoiceIssued?.(invoice);
        alert(
          `Registration complete! Invoice ${invoice.invoiceNumber} ${mailResult.delivered ? `emailed to ${payload.email}` : 'saved in Invoices drawer'}, and admin notification sent.`
        );
      } else {
        setSubmitting(false);
        alert('Member record updated successfully.');
      }
      onSuccess();
    } else {
      setSubmitting(false);
      alert('Something went wrong while saving.');
    }
  };

  return (
    <div className="mf-wrapper">
      <div className="mf-card-back" />
      <div className="mf-card">
        {/* Top segmented progress bar + close */}
        <div className="mf-header">
          <div className="mf-progress-wrap">
            <div className="mf-segments">
              {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
                <span
                  key={idx}
                  className={`mf-seg ${idx + 1 <= step ? 'active' : ''}`}
                />
              ))}
            </div>
            <span className="mf-step-label">
              Step {step}/{TOTAL_STEPS} {initialData ? '• Editing Record' : ''}
            </span>
          </div>
          {onClose && (
            <button type="button" className="mf-close" onClick={onClose} aria-label="Close form">
              <X size={16} />
            </button>
          )}
        </div>

        {/* STEP 1: Role & Restoration Fees */}
        {step === 1 && (
          <div className="mf-body">
            <span className="mf-kicker">QUESTION 01</span>
            <h2 className="mf-title">What role are you registering for?</h2>
            <p className="mf-desc">
              Select your membership category and restoration fee status so we can route your application.
            </p>

            <div className="mf-field-group">
              <label className="mf-label">Membership Role:</label>
              <div className="mf-pill-grid">
                <button
                  type="button"
                  className={`mf-pill ${role === 'member' ? 'selected' : ''}`}
                  onClick={() => setRole('member')}
                >
                  {role === 'member' && (
                    <span className="mf-check-dot">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                  <span>Party Member (100 Rs)</span>
                </button>
                <button
                  type="button"
                  className={`mf-pill ${role === 'adhyaksh' ? 'selected' : ''}`}
                  onClick={() => setRole('adhyaksh')}
                >
                  {role === 'adhyaksh' && (
                    <span className="mf-check-dot">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                  <span>Party Leader / Adhyaksh (200 Rs)</span>
                </button>
              </div>
            </div>

            {currentAdmin ? (
              <div className="mf-field-group">
                <label className="mf-label">Post Name (Admin Only • Pad / Designation):</label>
                <input
                  className="mf-input"
                  placeholder="e.g. District Adhyaksh, Block President, Secretary"
                  value={postName}
                  onChange={(e) => setPostName(e.target.value)}
                />
              </div>
            ) : (
              <div className="mf-field-group">
                <label className="mf-label">Post Name (Pad / Designation):</label>
                <div className="mf-input" style={{ background: '#f5f4ef', color: '#6e6d68', display: 'flex', alignItems: 'center' }}>
                  {initialData?.postName
                    ? `${initialData.postName} (Assigned by Admin)`
                    : 'Assigned by Admin only after verification'}
                </div>
              </div>
            )}

            <div className="mf-field-group">
              <label className="mf-label">Restoration Fees Status:</label>
              <div className="mf-pill-grid">
                <button
                  type="button"
                  className={`mf-pill ${restorationFees === 'done' ? 'selected' : ''}`}
                  onClick={() => setRestorationFees('done')}
                >
                  {restorationFees === 'done' && (
                    <span className="mf-check-dot">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                  <span>Paid / Done</span>
                </button>
                <button
                  type="button"
                  className={`mf-pill ${restorationFees === 'pending' ? 'selected' : ''}`}
                  onClick={() => setRestorationFees('pending')}
                >
                  {restorationFees === 'pending' && (
                    <span className="mf-check-dot">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                  <span>Pending</span>
                </button>
              </div>
            </div>

            <div className="mf-info-chip">
              <Sparkles size={15} />
              <span>
                Selected Fee: <strong>{role === 'adhyaksh' ? '₹200' : '₹100'}</strong> • Saved securely to Supabase
              </span>
            </div>

            <div className="mf-pg-box">
              <div className="mf-pg-row">
                <div>
                  <strong>Direct UPI Payment (PhonePe / GPay / Paytm)</strong>
                  <span>
                    Pay {role === 'adhyaksh' ? '₹200' : '₹100'} via UPI QR / ID, enter UTR &amp; upload screenshot
                  </span>
                </div>
                <button
                  type="button"
                  className="mf-pg-btn"
                  onClick={handleStartDirectUpiPayment}
                >
                  <CreditCard size={15} />
                  {restorationFees === 'done'
                    ? 'Paid (View / Update Proof)'
                    : `Pay ₹${role === 'adhyaksh' ? '200' : '100'} Now`}
                </button>
              </div>
              {(pgSession || directUtr) && (
                <div className="mf-pg-status-line">
                  App: <strong>{paymentApp}</strong> • UTR: <code>{directUtr || pgSession?.paymentId}</code>
                </div>
              )}
              {pgError && <div className="mf-pg-error">{pgError}</div>}
            </div>
          </div>
        )}

        {/* STEP 2: Personal Details & Email Verification */}
        {step === 2 && (
          <div className="mf-body">
            <span className="mf-kicker">QUESTION 02</span>
            <h2 className="mf-title">Tell us about the member</h2>
            <p className="mf-desc">
              Enter personal details, contact number, and verify email address.
            </p>

            <div className="mf-two-col">
              <div className="mf-field-group">
                <label className="mf-label">Full Name *</label>
                <input
                  className="mf-input"
                  placeholder="e.g. Rahul Sharma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="mf-field-group">
                <label className="mf-label">Phone Number *</label>
                <input
                  className="mf-input"
                  placeholder="10-digit mobile number"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="mf-field-group">
              <label className="mf-label">
                Email Address *{' '}
                {isEmailVerified && (
                  <span className="mf-verified-badge">
                    <ShieldCheck size={12} /> Verified
                  </span>
                )}
              </label>
              <div className="mf-inline-row">
                <input
                  className="mf-input"
                  type="email"
                  placeholder="member@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setIsEmailVerified(false);
                  }}
                />
                {!isEmailVerified && (
                  <button type="button" className="mf-otp-btn" onClick={handleSendOtp}>
                    <Mail size={14} /> {otpSent ? 'Resend OTP' : 'Send OTP'}
                  </button>
                )}
              </div>
              {otpNotice && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: isEmailVerified ? '#edfbe4' : '#f1f6ff',
                    border: '1px solid #d7e6cf',
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#174e28',
                  }}
                >
                  {otpNotice}
                </div>
              )}
              {otpError && (
                <div style={{ marginTop: 6, fontSize: 12, fontWeight: 600, color: '#c23b3b' }}>
                  {otpError}
                </div>
              )}
              {otpSent && !isEmailVerified && (
                <div className="mf-inline-row" style={{ marginTop: 8 }}>
                  <input
                    className="mf-input"
                    placeholder="Enter 6-digit OTP"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                  />
                  <button type="button" className="mf-otp-btn verify" onClick={handleVerifyOtp}>
                    Verify OTP
                  </button>
                </div>
              )}
            </div>

            <div className="mf-two-col">
              <div className="mf-field-group">
                <label className="mf-label">Date of Birth (Calendar) &amp; Age *</label>
                <div className="mf-inline-row" style={{ gap: 8 }}>
                  <input
                    className="mf-input"
                    type="date"
                    max={new Date().toISOString().split('T')[0]}
                    value={dob}
                    onChange={(e) => handleDobChange(e.target.value)}
                    title="Select Date, Month & Year"
                    style={{ flex: 1.4, minWidth: 145 }}
                  />
                  <input
                    className="mf-input"
                    type="number"
                    placeholder="Age"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    style={{ flex: 0.7, minWidth: 74 }}
                  />
                </div>
              </div>
              <div className="mf-field-group">
                <label className="mf-label">Roll / ID Number (Optional)</label>
                <input
                  className="mf-input"
                  placeholder="e.g. ENK-1042"
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="mf-field-group">
              <label className="mf-label">Full Address *</label>
              <textarea
                className="mf-input mf-textarea"
                placeholder="House No, Street, City, State"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* STEP 3: Documents & Photo */}
        {step === 3 && (
          <div className="mf-body">
            <span className="mf-kicker">QUESTION 03</span>
            <h2 className="mf-title">Upload documents & photo</h2>
            <p className="mf-desc">
              Attach Adhaar Card, Shapath Patra (Affidavit), and a member portrait photo.
            </p>

            <div className="mf-upload-grid">
              <label className={`mf-upload-box ${adhaarCard ? 'uploaded' : ''}`}>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  hidden
                  onChange={(e) => handleFileUpload(e, setAdhaarCard)}
                />
                <Upload size={18} />
                <strong>Adhaar Card</strong>
                <span>{adhaarCard ? 'File Attached ✓' : 'Click to upload'}</span>
              </label>

              <label className={`mf-upload-box ${shapathPatra ? 'uploaded' : ''}`}>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  hidden
                  onChange={(e) => handleFileUpload(e, setShapathPatra)}
                />
                <Upload size={18} />
                <strong>Shapath Patra</strong>
                <span>{shapathPatra ? 'File Attached ✓' : 'Click to upload'}</span>
              </label>
            </div>

            <div className="mf-field-group" style={{ marginTop: 18, padding: 16, borderRadius: 18, border: '1.5px solid #141414', background: '#fafaf7' }}>
              <label className="mf-label">
                Digital Photo (Important / Required) *
              </label>
              <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#6b6a65' }}>
                Upload a clear digital passport-style photo or capture live via camera.
              </p>
              <div className="mf-photo-actions">
                <label className="mf-pill" style={{ cursor: 'pointer' }}>
                  <Upload size={14} />
                  <span>Upload Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => handleFileUpload(e, setPhoto)}
                  />
                </label>
                <button type="button" className="mf-pill" onClick={startCamera}>
                  <Camera size={14} />
                  <span>Live Camera</span>
                </button>
              </div>

              {cameraOpen && (
                <div className="mf-camera-box">
                  <video ref={videoRef} autoPlay playsInline />
                  <button type="button" className="mf-btn-next" onClick={capturePhoto}>
                    Capture Photo
                  </button>
                </div>
              )}

              {photo && !cameraOpen && (
                <div className="mf-photo-preview">
                  <img src={photo} alt="Member preview" />
                  <button type="button" className="mf-clear-link" onClick={() => setPhoto(undefined)}>
                    Remove photo
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: Digital Signature & Final Submit */}
        {step === 4 && (
          <div className="mf-body">
            <span className="mf-kicker">QUESTION 04</span>
            <h2 className="mf-title">Digital signature & confirmation</h2>
            <p className="mf-desc">
              Sign below to confirm all membership details and save to the protected database.
            </p>

            <div className="mf-sig-box">
              <SignatureCanvas
                ref={sigRef}
                penColor="#111111"
                canvasProps={{ className: 'mf-sig-canvas' }}
              />
              <div className="mf-sig-toolbar">
                <span>Sign inside the box above</span>
                <button
                  type="button"
                  className="mf-clear-link"
                  onClick={() => {
                    sigRef.current?.clear();
                    setSignature(undefined);
                  }}
                >
                  <RotateCcw size={13} /> Clear
                </button>
              </div>
            </div>

            <div className="mf-summary-card">
              <div>
                <span>Name</span>
                <strong>{fullName}</strong>
              </div>
              <div>
                <span>Role & Post</span>
                <strong>
                  {role === 'adhyaksh' ? 'Party Leader (₹200)' : 'Party Member (₹100)'}
                  {postName ? ` • ${postName}` : ''}
                </strong>
              </div>
              <div>
                <span>Fee Status</span>
                <strong>{restorationFees === 'done' ? 'Paid' : 'Pending'}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{isEmailVerified ? `${email} ✓` : email}</strong>
              </div>
            </div>

            <div className="mf-pg-box" style={{ marginTop: 14 }}>
              <div className="mf-pg-row">
                <div>
                  <strong>Pay Registration Fee via UPI (PhonePe / GPay / Paytm)</strong>
                  <span>
                    Amount: <strong>₹{role === 'adhyaksh' ? '200.00' : '100.00'}</strong> • Upload Screenshot + Transaction ID
                  </span>
                </div>
                <button
                  type="button"
                  className="mf-pg-btn"
                  onClick={handleStartDirectUpiPayment}
                >
                  <CreditCard size={15} />
                  {restorationFees === 'done'
                    ? 'View Receipt / Update Proof'
                    : `Pay ₹${role === 'adhyaksh' ? '200' : '100'} UPI`}
                </button>
              </div>
              {(pgSession || directUtr) && (
                <div className="mf-pg-status-line">
                  App: <strong>{paymentApp}</strong> • UTR: <code>{directUtr || pgSession?.paymentId}</code> •{' '}
                  {paymentScreenshot ? 'Screenshot Attached ✓' : 'No screenshot'}
                </div>
              )}
              {pgError && <div className="mf-pg-error">{pgError}</div>}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="mf-footer">
          {step > 1 ? (
            <button type="button" className="mf-btn-back" onClick={handleBack}>
              <ArrowLeft size={15} /> Back
            </button>
          ) : (
            <div />
          )}

          {step < TOTAL_STEPS ? (
            <button type="button" className="mf-btn-next" onClick={handleNext}>
              Next <ArrowRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="mf-btn-next"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting ? 'Saving...' : initialData ? 'Update Member' : 'Complete Registration'}
              <Check size={15} />
            </button>
          )}
        </div>
      </div>

      {pgModalOpen && pgSession && (
        <div className="mf-pg-modal-backdrop" role="dialog" aria-modal="true">
          <div className="mf-pg-modal">
            <div className="mf-pg-modal-head">
              <div>
                <strong>Direct UPI Checkout &amp; Proof</strong>
                <span>
                  Order {pgSession.orderId} • ₹{pgSession.amount} • App: <b>{paymentApp}</b>
                </span>
              </div>
              <div className="mf-pg-modal-actions">
                <button
                  type="button"
                  className="mf-close"
                  onClick={() => setPgModalOpen(false)}
                  aria-label="Close payment checkout"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <DirectUpiPanel
              amount={pgSession.amount}
              orderId={pgSession.orderId}
              note={`ENKJS Registration ${pgSession.orderId}`}
              paymentApp={paymentApp}
              onPaymentAppChange={setPaymentApp}
              utrValue={directUtr}
              onUtrChange={setDirectUtr}
              screenshotValue={paymentScreenshot}
              onScreenshotChange={setPaymentScreenshot}
              confirmLabel="Save Payment Proof & Mark Paid ✓"
              onConfirm={() => {
                if (!directUtr.trim()) {
                  alert('Please enter your UPI Transaction ID / UTR number.');
                  return;
                }
                if (!paymentScreenshot) {
                  alert('Please upload your payment screenshot.');
                  return;
                }
                setPgSession({ ...pgSession, paymentId: directUtr.trim() });
                setRestorationFees('done');
                setPgModalOpen(false);
              }}
            />

            <div className="mf-pg-modal-foot">
              <button
                type="button"
                className="mf-btn-back"
                onClick={() => setPgModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MembershipForm;
