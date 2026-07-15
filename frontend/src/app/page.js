'use client';

import React, { useState, useEffect } from 'react';
import LoginView from '../components/LoginView';
import DashboardView from '../components/DashboardView';

export default function Home() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Read auth token from localStorage
    const savedToken = localStorage.getItem('parkallot_token');
    const savedUser = localStorage.getItem('parkallot_user');

    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
    }
    setChecking(false);
  }, []);

  const handleLoginSuccess = (userToken, userData) => {
    setToken(userToken);
    setUser(userData);
  };

  const handleSignOut = () => {
    localStorage.removeItem('parkallot_token');
    localStorage.removeItem('parkallot_user');
    setToken(null);
    setUser(null);
  };

  if (checking) {
    return (
      <div style={{
        height: '100vh',
        width: '100vw',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#060913',
        color: '#f8fafc',
        fontFamily: 'var(--font-sans)',
        fontSize: '1.1rem'
      }}>
        Initializing system...
      </div>
    );
  }

  if (!token) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <DashboardView 
      token={token} 
      user={user} 
      onSignOut={handleSignOut} 
    />
  );
}
