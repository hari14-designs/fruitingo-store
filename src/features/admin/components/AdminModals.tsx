'use client';

import { useEffect, useState } from 'react';
import { useSite } from '@/context/SiteContext';
import { generateOTP, validatePasswordStrength } from '@/lib/utils';

type ModalKind = 'password' | 'recovery' | 'forgot' | null;

function PasswordToggle({ inputId }: { inputId: string }) {
  const [show, setShow] = useState(false);
  return (
    <button
      type="button"
      className="password-toggle"
      onClick={() => {
        const input = document.getElementById(inputId) as HTMLInputElement | null;
        if (input) input.type = input.type === 'password' ? 'text' : 'password';
        setShow((s) => !s);
      }}
    >
      <i className={`fa-solid ${show ? 'fa-eye-slash' : 'fa-eye'}`}></i>
    </button>
  );
}

function StrengthMeter({ prefix, password, confirm }: { prefix: string; password: string; confirm: string }) {
  const checks = validatePasswordStrength(password);
  const allValid = Object.values(checks).every(Boolean);
  const match = password.length > 0 && password === confirm;
  return { checks, allValid, match } as const;
}

function StrengthList({ prefix, checks }: { prefix: string; checks: Record<string, boolean> }) {
  const labels: Record<string, string> = {
    length: 'Minimum 8 characters',
    uppercase: 'Uppercase letter',
    lowercase: 'Lowercase letter',
    number: 'Number',
    special: 'Special character',
  };
  return (
    <div className="password-strength" id={`${prefix}-password-strength`}>
      {Object.entries(labels).map(([key, label]) => (
        <div className={`strength-item${checks[key] ? ' valid' : ''}`} id={`${prefix}-strength-${key}`} key={key}>
          <i className={checks[key] ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle'}></i> {label}
        </div>
      ))}
    </div>
  );
}

export default function AdminModals({ openKind, setOpenKind }: { openKind: ModalKind; setOpenKind: (k: ModalKind) => void }) {
  const {
    adminAuth, setAdminAuth, adminSecurity, setAdminSecurity,
    addSecurityActivity, showToast, sendOtpEmail, verifyOtpEmail,
  } = useSite();

  // password modal state
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwOtpSent, setPwOtpSent] = useState(false);
  const [pwOtp, setPwOtp] = useState('');
  const [pwCountdown, setPwCountdown] = useState(0);
  const [pwResends, setPwResends] = useState(0);
  void pwResends;

  // recovery email modal state
  const [recCurrent, setRecCurrent] = useState('');
  const [recNew, setRecNew] = useState('');
  const [recConfirm, setRecConfirm] = useState('');
  const [recOtpSent, setRecOtpSent] = useState(false);
  const [recOtp, setRecOtp] = useState('');
  const [recCountdown, setRecCountdown] = useState(0);

  // forgot password modal state
  const [fpEmail, setFpEmail] = useState('');
  const [fpOtpSent, setFpOtpSent] = useState(false);
  const [fpOtp, setFpOtp] = useState('');
  const [fpNew, setFpNew] = useState('');
  const [fpConfirm, setFpConfirm] = useState('');
  const [fpCountdown, setFpCountdown] = useState(0);
  const [fpNewSection, setFpNewSection] = useState(false);

  // admin email (security tab) state
  const [aeEmail, setAeEmail] = useState('');
  const [aeOtpSent, setAeOtpSent] = useState(false);
  const [aeOtp, setAeOtp] = useState('');
  const [aeCountdown, setAeCountdown] = useState(0);

  // listen for forgot-password event from login screen
  useEffect(() => {
    const handler = () => setOpenKind('forgot');
    window.addEventListener('fruitingo:open-forgot-password', handler);
    return () => window.removeEventListener('fruitingo:open-forgot-password', handler);
  }, [setOpenKind]);

  const startCountdown = (setter: (n: number) => void) => {
    let c = 60;
    setter(c);
    const iv = setInterval(() => {
      c -= 1;
      if (c < 0) {
        clearInterval(iv);
        setter(0);
      } else setter(c);
    }, 1000);
  };

  // Server-side password check for the already-authenticated admin session.
  const verifyAdminPassword = async (pwd: string) => {
    try {
      const res = await fetch('/api/admin/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pwd }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  // Server-side admin email update: session + OTP verified atomically by the API.
  const updateServerAdminEmail = async (email: string, otp: string) => {
    try {
      const res = await fetch('/api/admin/security/email', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });
      const json = await res.json().catch(() => ({}));
      return res.ok ? { success: true as const } : { success: false as const, error: json.error || 'Failed to update email' };
    } catch {
      return { success: false as const, error: 'Network error. Please try again.' };
    }
  };

  const updateServerPassword = async (pwd: string) => {
    try {
      const res = await fetch('/api/admin/security/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pwd }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  // ---- Password change ----
  const sendPwOtp = async () => {
    if (pwResends >= 3) { showToast('error', 'Maximum resend attempts reached. Please try again later.'); return; }
    const email = adminSecurity.adminEmail || adminSecurity.recoveryEmail || 'fruitingonaturals@gmail.com';
    const result = await sendOtpEmail(email);
    if (result.success) {
      setPwOtpSent(true);
      addSecurityActivity('OTP Sent', 'Success');
      startCountdown(setPwCountdown);
    } else {
      showToast('error', result.error || 'Failed to send verification code');
      return;
    }
    setPwResends((r) => r + 1);
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await verifyAdminPassword(pwCurrent))) {
      showToast('error', 'Current password is incorrect.');
      addSecurityActivity('Password Change Failed', 'Failed - Wrong current password');
      return;
    }
    const email = adminSecurity.adminEmail || adminSecurity.recoveryEmail || 'fruitingonaturals@gmail.com';
    const result = await verifyOtpEmail(email, pwOtp);
    if (!result.success) {
      showToast('error', result.error === 'Invalid OTP' ? 'Invalid verification code.' : result.error || 'OTP verification failed.');
      addSecurityActivity('Password Change Failed', 'Failed - Invalid OTP');
      return;
    }
    if (pwNew !== pwConfirm) {
      showToast('error', 'Passwords do not match.');
      addSecurityActivity('Password Change Failed', 'Failed - Passwords mismatch');
      return;
    }
    if (!(await updateServerPassword(pwNew))) {
      showToast('error', 'Failed to update password on server. Please try again.');
      addSecurityActivity('Password Change Failed', 'Failed - Server error');
      return;
    }
    setAdminAuth({ ...adminAuth, password: pwNew });
    const now = new Date();
    setAdminSecurity({ ...adminSecurity, lastPasswordChanged: { date: now.toLocaleDateString(), time: now.toLocaleTimeString() }, passwordChangeCount: (adminSecurity.passwordChangeCount || 0) + 1 });
    addSecurityActivity('Password Changed', 'Success');
    showToast('success', 'Password Updated Successfully\nYour Fruitingo Admin password has been updated securely.');
    closeAll();
  };

  // ---- Recovery email ----
  const sendRecOtp = async () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recNew)) { showToast('error', 'Please enter a valid email address.'); return; }
    if (recNew !== recConfirm) { showToast('error', 'Email addresses do not match.'); return; }
    const result = await sendOtpEmail(recNew, 'admin_email_change');
    if (result.success) {
      setRecOtpSent(true);
      addSecurityActivity('Email Change OTP Sent', 'Success');
      startCountdown(setRecCountdown);
    } else {
      showToast('error', result.error || 'Failed to send verification code');
    }
  };

  const submitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await verifyAdminPassword(recCurrent))) {
      showToast('error', 'Current password is incorrect.');
      addSecurityActivity('Recovery Email Update Failed', 'Failed - Wrong current password');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recNew)) { showToast('error', 'Please enter a valid email address.'); return; }
    if (recNew !== recConfirm) { showToast('error', 'Email addresses do not match.'); return; }
    // OTP is sent to the server-configured ADMIN_EMAIL; the API verifies it.
    const result = await updateServerAdminEmail(recNew, recOtp);
    if (!result.success) {
      showToast('error', result.error === 'Invalid verification code' ? 'Invalid verification code.' : result.error || 'OTP verification failed.');
      addSecurityActivity('Recovery Email Update Failed', 'Failed - Invalid OTP');
      return;
    }
    const now = new Date();
    setAdminSecurity({ ...adminSecurity, recoveryEmail: recNew, adminEmail: recNew, lastEmailUpdated: `${now.toLocaleDateString()}, ${now.toLocaleTimeString()}`, otpEnabled: true });
    addSecurityActivity('Recovery Email Changed', 'Success');
    showToast('success', 'Recovery Email Updated Successfully\nThe new recovery email is now active for Admin password recovery.');
    closeAll();
  };

  // ---- Forgot password ----
  const sendFpOtp = async () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(fpEmail.trim())) { showToast('error', 'Please enter a valid email address.'); return; }
    // Server enforces the configured ADMIN_EMAIL; response is generic either way.
    try {
      await fetch('/api/admin/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: fpEmail.trim() }),
      });
      setFpOtpSent(true);
      addSecurityActivity('Password Reset OTP Sent', 'Success');
      startCountdown(setFpCountdown);
    } catch {
      showToast('error', 'Network error. Please try again.');
    }
  };

  const submitForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fpNew !== fpConfirm) {
      showToast('error', 'Passwords do not match.');
      addSecurityActivity('Password Reset Failed', 'Failed - Passwords mismatch');
      return;
    }
    if (fpNew.length < 8) {
      showToast('error', 'Password must be at least 8 characters.');
      return;
    }
    try {
      // Step 2: verify OTP → short-lived single-use reset grant.
      const vRes = await fetch('/api/admin/password-reset/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: fpOtp }),
      });
      const vJson = await vRes.json().catch(() => ({}));
      if (!vRes.ok || !vJson.success || !vJson.resetToken) {
        showToast('error', vJson.error === 'Invalid verification code' ? 'Invalid verification code.' : vJson.error || 'OTP verification failed.');
        addSecurityActivity('Password Reset Failed', 'Failed - Invalid OTP');
        return;
      }
      // Step 3: consume grant + set new password (no session required).
      const cRes = await fetch('/api/admin/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetToken: vJson.resetToken, password: fpNew }),
      });
      const cJson = await cRes.json().catch(() => ({}));
      if (!cRes.ok || !cJson.success) {
        showToast('error', cJson.error || 'Failed to reset password. Please try again.');
        addSecurityActivity('Password Reset Failed', 'Failed - Server error');
        return;
      }
    } catch {
      showToast('error', 'Network error. Please try again.');
      addSecurityActivity('Password Reset Failed', 'Failed - Network error');
      return;
    }
    setAdminAuth({ ...adminAuth, password: fpNew });
    const now = new Date();
    setAdminSecurity({ ...adminSecurity, lastPasswordChanged: { date: now.toLocaleDateString(), time: now.toLocaleTimeString() }, passwordResetCount: (adminSecurity.passwordResetCount || 0) + 1 });
    addSecurityActivity('Password Reset', 'Success');
    showToast('success', 'Password Reset Successfully\nYour Fruitingo Admin password has been updated securely.');
    closeAll();
  };

  // ---- Admin email (security tab) ----
  const sendAeOtp = async () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(aeEmail)) { showToast('error', 'Email format is invalid.'); return; }
    const result = await sendOtpEmail(aeEmail, 'admin_email_change');
    if (result.success) {
      setAeOtpSent(true);
      addSecurityActivity('Admin Email OTP Sent', 'Success');
      startCountdown(setAeCountdown);
    } else {
      showToast('error', result.error || 'Failed to send verification code');
    }
  };

  const updateAdminEmail = async () => {
    const result = await updateServerAdminEmail(aeEmail, aeOtp);
    if (!result.success) {
      showToast('error', result.error === 'Invalid verification code' ? 'Invalid verification code.' : result.error || 'OTP verification failed.');
      addSecurityActivity('Admin Email Update Failed', 'Failed - Invalid OTP');
      return;
    }
    const now = new Date();
    setAdminSecurity({ ...adminSecurity, adminEmail: aeEmail, recoveryEmail: aeEmail, lastEmailUpdated: `${now.toLocaleDateString()}, ${now.toLocaleTimeString()}` });
    addSecurityActivity('Admin Email Changed', 'Success');
    showToast('success', 'Admin email updated successfully');
    setAeEmail(''); setAeOtp(''); setAeOtpSent(false);
  };

  const closeAll = () => {
    setOpenKind(null);
    setPwCurrent(''); setPwNew(''); setPwConfirm(''); setPwOtp(''); setPwOtpSent(false);
    setRecCurrent(''); setRecNew(''); setRecConfirm(''); setRecOtp(''); setRecOtpSent(false);
    setFpEmail(''); setFpOtp(''); setFpNew(''); setFpConfirm(''); setFpOtpSent(false); setFpNewSection(false);
  };

  const pwStrength = StrengthMeter({ prefix: 'pw', password: pwNew, confirm: pwConfirm });
  const fpStrength = StrengthMeter({ prefix: 'fp', password: fpNew, confirm: fpConfirm });
  const pwSubmitEnabled = pwOtpSent && pwOtp.length === 6 && pwStrength.allValid && pwStrength.match;
  const fpSubmitEnabled = fpOtpSent && fpNewSection && fpOtp.length === 6 && fpStrength.allValid && fpStrength.match;

  return (
    <>
      {/* Password Settings Modal */}
      <div className={`password-modal${openKind === 'password' ? ' active' : ''}`} id="password-modal">
        <div className="password-modal-content">
          <button className="password-modal-close" onClick={closeAll}>&times;</button>
          <div className="password-modal-header">
            <h2>Admin Password Settings</h2>
            <p>Secure your Fruitingo Admin account before updating the password.</p>
          </div>
          <form id="password-settings-form" onSubmit={submitPassword}>
            <div className="password-form-group">
              <label htmlFor="current-password">Current Password</label>
              <div className="password-input-wrapper">
                <input type="password" id="current-password" className="password-input" required placeholder="Enter current password" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)} />
                <PasswordToggle inputId="current-password" />
              </div>
            </div>
            <div className="otp-section">
              <h3>📧 Email Verification</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--gray-muted)', marginBottom: '1rem' }}>Verify your identity using Email OTP before changing password.</p>
              <button type="button" className="send-otp-btn" id="send-otp-btn" onClick={sendPwOtp} disabled={pwCountdown > 0}>
                <i className="fa-solid fa-paper-plane"></i> {pwCountdown > 0 ? `Resend available in ${pwCountdown}s` : pwOtpSent ? 'Resend OTP' : 'Send Verification Code'}
              </button>
              {pwOtpSent && (
                <div id="otp-input-section" style={{ display: 'block', marginTop: '1rem' }}>
                  <label htmlFor="otp-code" style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Enter Verification Code</label>
                  <div className="password-input-wrapper">
                    <input type="text" id="otp-code" className="password-input" required placeholder="Enter 6-digit code" maxLength={6} pattern="[0-9]{6}" value={pwOtp} onChange={(e) => setPwOtp(e.target.value.replace(/\D/g, ''))} />
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--gray-muted)', marginTop: '0.5rem' }}>Code expires in 5 minutes. Maximum 5 attempts.</p>
                </div>
              )}
            </div>
            {pwOtpSent && (
              <div id="new-password-section" style={{ display: 'block' }}>
                <div className="password-form-group">
                  <label htmlFor="new-password">New Password</label>
                  <div className="password-input-wrapper">
                    <input type="password" id="new-password" className="password-input" required placeholder="Enter new password" value={pwNew} onChange={(e) => setPwNew(e.target.value)} />
                    <PasswordToggle inputId="new-password" />
                  </div>
                  <StrengthList prefix="strength" checks={pwStrength.checks} />
                </div>
                <div className="password-form-group">
                  <label htmlFor="confirm-password">Confirm New Password</label>
                  <div className="password-input-wrapper">
                    <input type="password" id="confirm-password" className="password-input" required placeholder="Confirm new password" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} />
                    <PasswordToggle inputId="confirm-password" />
                  </div>
                </div>
              </div>
            )}
            <button type="submit" className="password-submit-btn" id="password-submit-btn" disabled={!pwSubmitEnabled}>
              Update Password
            </button>
          </form>
        </div>
      </div>

      {/* Recovery Email Modal */}
      <div className={`password-modal${openKind === 'recovery' ? ' active' : ''}`} id="recovery-email-modal">
        <div className="password-modal-content">
          <button className="password-modal-close" onClick={closeAll}>&times;</button>
          <div className="password-modal-header">
            <h2>Update Recovery Email</h2>
            <p>Change your Admin recovery email for password reset OTP verification.</p>
          </div>
          <form id="recovery-email-form" onSubmit={submitRecovery}>
            <div className="password-form-group">
              <label htmlFor="recovery-current-password">Current Admin Password</label>
              <div className="password-input-wrapper">
                <input type="password" id="recovery-current-password" className="password-input" required placeholder="Enter current password" value={recCurrent} onChange={(e) => setRecCurrent(e.target.value)} />
                <PasswordToggle inputId="recovery-current-password" />
              </div>
            </div>
            <div className="password-form-group">
              <label htmlFor="new-recovery-email">New Recovery Email</label>
              <div className="password-input-wrapper">
                <input type="email" id="new-recovery-email" className="password-input" required placeholder="Enter new recovery email" value={recNew} onChange={(e) => setRecNew(e.target.value)} />
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--gray-muted)', marginTop: '0.5rem' }}>OTP will be sent to this email for verification.</p>
            </div>
            <div className="password-form-group">
              <label htmlFor="confirm-recovery-email">Confirm Recovery Email</label>
              <div className="password-input-wrapper">
                <input type="email" id="confirm-recovery-email" className="password-input" required placeholder="Confirm new recovery email" value={recConfirm} onChange={(e) => setRecConfirm(e.target.value)} />
              </div>
            </div>
            <div className="otp-section">
              <h3>📧 Verify New Email</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--gray-muted)', marginBottom: '1rem' }}>Verify the new recovery email using OTP before updating.</p>
              <button type="button" className="send-otp-btn" id="email-change-otp-btn" onClick={sendRecOtp} disabled={recCountdown > 0}>
                <i className="fa-solid fa-paper-plane"></i> {recCountdown > 0 ? `Resend available in ${recCountdown}s` : recOtpSent ? 'Resend OTP' : 'Send Verification Code'}
              </button>
              {recOtpSent && (
                <div id="email-change-otp-input-section" style={{ display: 'block', marginTop: '1rem' }}>
                  <label htmlFor="email-change-otp-code" style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Enter Verification Code</label>
                  <div className="password-input-wrapper">
                    <input type="text" id="email-change-otp-code" className="password-input" required placeholder="Enter 6-digit code" maxLength={6} pattern="[0-9]{6}" value={recOtp} onChange={(e) => setRecOtp(e.target.value.replace(/\D/g, ''))} />
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--gray-muted)', marginTop: '0.5rem' }}>Code expires in 5 minutes. Maximum 5 attempts.</p>
                </div>
              )}
            </div>
            <button type="submit" className="password-submit-btn" id="email-change-submit-btn" disabled={!(recOtpSent && recOtp.length === 6)}>
              Update Recovery Email
            </button>
          </form>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <div className={`password-modal${openKind === 'forgot' ? ' active' : ''}`} id="forgot-password-modal">
        <div className="password-modal-content">
          <button className="password-modal-close" onClick={closeAll}>&times;</button>
          <div className="password-modal-header">
            <h2>Admin Password Reset</h2>
            <p>Reset your Fruitingo Admin password using Email OTP verification.</p>
          </div>
          <form id="forgot-password-form" onSubmit={submitForgot}>
            <div className="password-form-group">
              <label>Email</label>
              <div className="password-input-wrapper">
                <input type="email" id="forgot-recovery-email" className="password-input" placeholder="Enter Admin Email" required value={fpEmail} onChange={(e) => setFpEmail(e.target.value)} />
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--gray-muted)', marginTop: '0.5rem' }}>Enter your registered admin email to receive OTP.</p>
            </div>
            <div className="otp-section">
              <h3>📧 Email Verification</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--gray-muted)', marginBottom: '1rem' }}>Verify your identity using Email OTP before resetting password.</p>
              <button type="button" className="send-otp-btn" id="forgot-send-otp-btn" onClick={sendFpOtp} disabled={fpCountdown > 0}>
                <i className="fa-solid fa-paper-plane"></i> {fpCountdown > 0 ? `Resend available in ${fpCountdown}s` : fpOtpSent ? 'Resend OTP' : 'Send Verification Code'}
              </button>
              {fpOtpSent && (
                <div id="forgot-otp-input-section" style={{ display: 'block', marginTop: '1rem' }}>
                  <label htmlFor="forgot-otp-code" style={{ display: 'block', fontWeight: 600, color: 'var(--chocolate)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Enter Verification Code</label>
                  <div className="password-input-wrapper">
                    <input type="text" id="forgot-otp-code" className="password-input" required placeholder="Enter 6-digit code" maxLength={6} pattern="[0-9]{6}" value={fpOtp} onChange={(e) => setFpOtp(e.target.value.replace(/\D/g, ''))} />
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--gray-muted)', marginTop: '0.5rem' }}>Code expires in 5 minutes. Maximum 5 attempts.</p>
                </div>
              )}
            </div>
            {fpOtpSent && (
              <div id="forgot-new-password-section" style={{ display: 'block' }}>
                <div className="password-form-group">
                  <label htmlFor="forgot-new-password">New Password</label>
                  <div className="password-input-wrapper">
                    <input type="password" id="forgot-new-password" className="password-input" required placeholder="Enter new password" value={fpNew} onChange={(e) => { setFpNew(e.target.value); setFpNewSection(true); }} />
                    <PasswordToggle inputId="forgot-new-password" />
                  </div>
                  <StrengthList prefix="fp" checks={fpStrength.checks} />
                </div>
                <div className="password-form-group">
                  <label htmlFor="forgot-confirm-password">Confirm New Password</label>
                  <div className="password-input-wrapper">
                    <input type="password" id="forgot-confirm-password" className="password-input" required placeholder="Confirm new password" value={fpConfirm} onChange={(e) => setFpConfirm(e.target.value)} />
                    <PasswordToggle inputId="forgot-confirm-password" />
                  </div>
                </div>
              </div>
            )}
            <button type="submit" className="password-submit-btn" id="forgot-password-submit-btn" disabled={!fpSubmitEnabled}>
              Reset Password
            </button>
          </form>
        </div>
      </div>

      {/* Admin Email OTP section (security tab) — rendered inline by dashboard via props is complex;
          this component also exposes the admin email update UI state through window events is avoided.
          The security tab implements its own inline OTP UI in AdminDashboard. */}
    </>
  );
}
