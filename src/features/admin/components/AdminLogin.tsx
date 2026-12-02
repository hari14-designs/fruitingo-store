'use client';

import { useState } from 'react';
import { useSite } from '@/context/SiteContext';

export default function AdminLogin() {
  const { setAdminLoggedIn, addSecurityActivity } = useSite();
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Server-side Supabase admin credentials are authoritative.
  // LocalStorage credentials alone can never grant admin access.
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user.trim(), password: pass }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        sessionStorage.setItem('fruitingo_admin_logged_in', 'true');
        setAdminLoggedIn(true);
        addSecurityActivity('Admin Login', 'Success');
        setUser('');
        setPass('');
      } else {
        setError(json.error || 'Invalid username or password.');
        addSecurityActivity('Failed Login Attempt', 'Failed');
      }
    } catch {
      setError('Network error. Please try again.');
      addSecurityActivity('Failed Login Attempt', 'Failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="admin-login-container" className="admin-container" style={{ display: 'block', maxWidth: '450px', margin: '6rem auto' }}>
      <div className="admin-card" style={{ textAlign: 'center' }}>
        <h2 style={{ justifyContent: 'center' }}>
          <i className="fa-solid fa-lock" style={{ color: 'var(--secondary)', marginRight: '0.5rem' }}></i> Admin Login
        </h2>
        <p style={{ color: 'var(--gray-muted)', marginBottom: '2rem', fontSize: '0.9rem' }}>Sign in to manage Fruitingo products, orders, and feedback</p>
        <form id="admin-login-form" onSubmit={submit}>
          <div className="form-group" style={{ textAlign: 'left' }}>
            <label htmlFor="admin-user">Username</label>
            <input type="text" id="admin-user" className="form-input" required placeholder="Enter username" style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={user} onChange={(e) => setUser(e.target.value)} />
          </div>
          <div className="form-group" style={{ textAlign: 'left', marginTop: '1.25rem' }}>
            <label htmlFor="admin-pass">Password</label>
            <input type="password" id="admin-pass" className="form-input" required placeholder="Enter password" style={{ color: 'var(--dark)', background: 'var(--gray-light)', border: '1px solid var(--border-color)' }} value={pass} onChange={(e) => setPass(e.target.value)} />
          </div>
          <div id="login-error-msg" style={{ color: '#EF4444', fontSize: '0.85rem', marginTop: '1rem', display: error ? 'block' : 'none', fontWeight: 600 }}>
            <i className="fa-solid fa-circle-exclamation"></i> {error || 'Invalid username or password.'}
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '1rem', borderRadius: '12px', marginTop: '2rem', justifyContent: 'center' }} disabled={busy}>
            {busy ? 'Signing in…' : 'Login to Dashboard'}
          </button>
          <div style={{ textAlign: 'right', marginTop: '1rem' }}>
            <a
              href="#"
              className="password-change-link"
              onClick={(e) => {
                e.preventDefault();
                window.dispatchEvent(new CustomEvent('fruitingo:open-forgot-password'));
              }}
            >
              Forgot Password?
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
