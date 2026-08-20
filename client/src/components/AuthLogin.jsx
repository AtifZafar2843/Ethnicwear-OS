import React, { useState } from 'react';
import { Scissors, Lock, Mail, AlertCircle, ArrowRight, ShieldCheck, UserCheck } from 'lucide-react';
import { supabase } from '../supabaseClient';

export default function AuthLogin({ onLoginSuccess }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      return setError('Please enter both your Email / Username and Password.');
    }

    setLoading(true);
    setError('');

    // If user entered username (e.g. "rashid"), append domain if no "@"
    let emailToUse = identifier.trim();
    if (!emailToUse.includes('@')) {
      emailToUse = `${emailToUse.toLowerCase()}@ethnicwear.com`;
    }

    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password: password.trim()
      });

      if (authErr) throw authErr;

      const user = data.user;
      if (user) {
        if (onLoginSuccess) {
          onLoginSuccess(user);
        }
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please check your email/username and password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)',
      padding: '1.25rem'
    }}>
      <div style={{
        background: 'white',
        borderRadius: '1.25rem',
        padding: '2.25rem 2rem',
        maxWidth: '440px',
        width: '100%',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        animation: 'modalSlideUp 0.3s ease-out'
      }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div style={{
            background: 'var(--primary)',
            width: '3.25rem',
            height: '3.25rem',
            borderRadius: '0.875rem',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '0.875rem',
            boxShadow: '0 10px 15px -3px rgba(79, 70, 229, 0.4)'
          }}>
            <Scissors color="white" size={26} />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '800', color: '#0f172a' }}>EthnicWear OS</h2>
          <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.25rem' }}>
            Ladies Ethnic Wear Manufacturing ERP
          </p>
        </div>

        {error && (
          <div style={{
            background: '#fee2e2',
            color: '#b91c1c',
            padding: '0.75rem 1rem',
            borderRadius: '0.625rem',
            marginBottom: '1.25rem',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontWeight: '500'
          }}>
            <AlertCircle size={18} /> {error}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Mail size={15} color="var(--primary)" /> Email or Username *
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. admin@ethnicwear.com or rashid"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Lock size={15} color="var(--primary)" /> Password *
            </label>
            <input
              type="password"
              className="form-input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
            disabled={loading}
          >
            {loading ? (
              <span>Signing In...</span>
            ) : (
              <>
                <span>Sign In to Workspace</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div style={{
          marginTop: '1.75rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid #e2e8f0',
          textAlign: 'center',
          fontSize: '0.775rem',
          color: '#64748b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.4rem'
        }}>
          <ShieldCheck size={14} color="#10b981" />
          <span>Role-Based Access Control • Supabase Auth</span>
        </div>
      </div>
    </div>
  );
}
