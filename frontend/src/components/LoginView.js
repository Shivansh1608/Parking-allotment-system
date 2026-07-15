'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, ShieldAlert, ArrowRight, Shield, Car, User } from 'lucide-react';
import styles from './LoginView.module.css';

export default function LoginView({ onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

  const handleLogin = async (e, customEmail = null, customPassword = null) => {
    if (e) e.preventDefault();
    
    setError('');
    const targetEmail = customEmail || email;
    const targetPassword = customPassword || password;

    if (!targetEmail || !targetPassword) {
      setError('Please fill in all fields.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: targetPassword })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Login failed. Please check your credentials.');
      }

      // Save token and user details to localStorage
      localStorage.setItem('parkallot_token', data.token);
      localStorage.setItem('parkallot_user', JSON.stringify(data.user));

      // Trigger success callback
      onLoginSuccess(data.token, data.user);
    } catch (err) {
      console.error('Login error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUseDemo = (role) => {
    let demoEmail = '';
    let demoPassword = '';

    if (role === 'admin') {
      demoEmail = 'admin@parking.com';
      demoPassword = 'admin123';
    } else if (role === 'staff') {
      demoEmail = 'staff@parking.com';
      demoPassword = 'staff123';
    } else if (role === 'driver') {
      demoEmail = 'driver@parking.com';
      demoPassword = 'driver123';
    }

    setEmail(demoEmail);
    setPassword(demoPassword);
    
    // Automatically trigger login for demo ease
    handleLogin(null, demoEmail, demoPassword);
  };

  return (
    <div className={styles.loginContainer}>
      <div className={styles.loginCard}>
        <div className={styles.logoArea}>
          <div className={styles.logoIcon}>P</div>
          <span>ParkAllot</span>
        </div>

        <div className={styles.headerText}>
          <h2>Sign in</h2>
          <p>Enter your credentials to access the parking management system.</p>
        </div>

        {error && (
          <div className={styles.errorAlert}>
            <ShieldAlert size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              className="inputField"
              placeholder="you@parkallot.io"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="password">Password</label>
            <div className={styles.passwordInputWrapper}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                className="inputField"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />
              <button
                type="button"
                className={styles.passwordToggle}
                onClick={() => setShowPassword(!showPassword)}
                tabIndex="-1"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className={styles.rememberRow}>
            <label className={styles.checkboxLabel}>
              <input type="checkbox" className={styles.checkboxInput} defaultChecked />
              <span>Keep me signed in for 30 days</span>
            </label>
            <a href="#" className={styles.forgotLink} onClick={(e) => e.preventDefault()}>Forgot password?</a>
          </div>

          <button
            type="submit"
            className="btn btnPrimary styles.submitBtn"
            style={{ width: '100%', padding: '0.85rem', marginTop: '0.5rem' }}
            disabled={loading}
          >
            {loading ? 'Signing In...' : 'Sign In'} <ArrowRight size={18} />
          </button>
        </form>

        <div className={styles.demoDivider}>Demo Accounts</div>

        <div className={styles.demoAccounts}>
          {/* Admin Demo */}
          <div className={styles.demoAccountCard}>
            <div className={styles.demoAccountInfo}>
              <div className={styles.demoIcon}><Shield size={20} /></div>
              <div className={styles.demoDetails}>
                <div className={styles.demoRole}>Admin <span className={styles.demoDesc}>· Full access</span></div>
                <div className={styles.demoEmail}>admin@parking.com</div>
              </div>
            </div>
            <button
              type="button"
              className="btn btnSecondary styles.demoActionBtn"
              style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', borderRadius: '6px' }}
              onClick={() => handleUseDemo('admin')}
              disabled={loading}
            >
              Use
            </button>
          </div>

          {/* Staff Demo */}
          <div className={styles.demoAccountCard}>
            <div className={styles.demoAccountInfo}>
              <div className={styles.demoIcon}><Car size={20} /></div>
              <div className={styles.demoDetails}>
                <div className={styles.demoRole}>Staff <span className={styles.demoDesc}>· Book, checkout, view map</span></div>
                <div className={styles.demoEmail}>staff@parking.com</div>
              </div>
            </div>
            <button
              type="button"
              className="btn btnSecondary styles.demoActionBtn"
              style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', borderRadius: '6px' }}
              onClick={() => handleUseDemo('staff')}
              disabled={loading}
            >
              Use
            </button>
          </div>

          {/* Driver Demo */}
          <div className={styles.demoAccountCard}>
            <div className={styles.demoAccountInfo}>
              <div className={styles.demoIcon}><User size={20} /></div>
              <div className={styles.demoDetails}>
                <div className={styles.demoRole}>Driver <span className={styles.demoDesc}>· Book auto, view map</span></div>
                <div className={styles.demoEmail}>driver@parking.com</div>
              </div>
            </div>
            <button
              type="button"
              className="btn btnSecondary styles.demoActionBtn"
              style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', borderRadius: '6px' }}
              onClick={() => handleUseDemo('driver')}
              disabled={loading}
            >
              Use
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
