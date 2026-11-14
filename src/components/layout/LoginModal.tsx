'use client';

import { useState } from 'react';
import { useSite } from '@/context/SiteContext';

export default function LoginModal() {
  const {
    loginModalOpen,
    setLoginModalOpen,
    loginTab,
    setLoginTab,
    handleLogin,
    handleRegister,
  } = useSite();
  const [loginMobile, setLoginMobile] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [regMobile, setRegMobile] = useState('');
  const [regName, setRegName] = useState('');

  if (!loginModalOpen) return null;

  return (
    <div className="login-modal active" id="login-modal">
      <div className="login-modal-content">
        <button className="login-modal-close" onClick={() => setLoginModalOpen(false)}>&times;</button>
        <div className="login-header">
          <h2>Welcome to Fruitingo</h2>
          <p>Login to access your account and track orders</p>
        </div>

        <div className="login-tabs">
          <button
            className={`login-tab${loginTab === 'login' ? ' active' : ''}`}
            onClick={() => setLoginTab('login')}
          >
            Login
          </button>
          <button
            className={`login-tab${loginTab === 'register' ? ' active' : ''}`}
            onClick={() => setLoginTab('register')}
          >
            Register
          </button>
        </div>

        {loginTab === 'login' ? (
          <form
            className="login-form active"
            id="login-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const result = await handleLogin(loginMobile.trim(), passwordRequired ? loginPassword : undefined);
              if (result === 'password_required') setPasswordRequired(true);
            }}
          >
            <div className="login-input-group">
              <label>Mobile Number</label>
              <div className="phone-input-wrapper">
                <div className="country-code-fixed">🇮🇳 +91</div>
                <input
                  type="tel"
                  id="login-mobile"
                  className="phone-input-field"
                  placeholder="Enter Mobile Number"
                  maxLength={10}
                  required
                  value={loginMobile}
                  onChange={(e) => setLoginMobile(e.target.value)}
                />
              </div>
            </div>
            {passwordRequired && (
              <div className="login-input-group">
                <label>Password</label>
                <input
                  type="password"
                  className="login-input"
                  placeholder="Enter account password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>
            )}
            <button type="submit" className="login-submit-btn">Login</button>
          </form>
        ) : (
          <form
            className="login-form active"
            id="register-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleRegister(regMobile.trim(), regName.trim());
            }}
          >
            <div className="login-input-group">
              <label>Mobile Number</label>
              <div className="phone-input-wrapper">
                <div className="country-code-fixed">🇮🇳 +91</div>
                <input
                  type="tel"
                  id="register-mobile"
                  className="phone-input-field"
                  placeholder="Enter Mobile Number"
                  maxLength={10}
                  required
                  value={regMobile}
                  onChange={(e) => setRegMobile(e.target.value)}
                />
              </div>
            </div>
            <div className="login-input-group">
              <label>Display Name</label>
              <input
                type="text"
                id="register-name"
                className="login-input"
                placeholder="Your Name"
                required
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
              />
            </div>
            <button type="submit" className="login-submit-btn">Register</button>
          </form>
        )}
      </div>
    </div>
  );
}
