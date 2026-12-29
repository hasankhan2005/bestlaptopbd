import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PRIMARY_ADMIN_EMAIL, isEmailAllowedAdmin } from '../firebase';

interface AdminAuthGateProps {
  onBackToStorefront: () => void;
  onAuthenticated?: () => void;
}

export function AdminAuthGate({
  onBackToStorefront,
  onAuthenticated,
}: AdminAuthGateProps) {
  const {
    state,
    firebaseUser,
    authReady,
    adminSignInEmail,
    adminRegisterEmail,
    adminSignInGoogle,
    adminSendVerification,
    adminResetPassword,
    adminReloadUser,
    adminSignOut,
    notify,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(PRIMARY_ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const isSignedInNonAdmin = Boolean(
    firebaseUser &&
      !isEmailAllowedAdmin(firebaseUser.email, state.settings.allowedAdminEmails)
  );
  const needsEmailVerification = Boolean(
    firebaseUser &&
      isEmailAllowedAdmin(firebaseUser.email, state.settings.allowedAdminEmails) &&
      !firebaseUser.emailVerified
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await adminSignInEmail(email, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Failed to sign in.');
        } else {
          notify('Signed in to Admin Panel!', 'success');
          onAuthenticated?.();
        }
      } else {
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters.');
          setSubmitting(false);
          return;
        }
        const res = await adminRegisterEmail(email, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Failed to register admin account.');
        } else {
          setInfoMsg(
            'Admin account created! We sent a verification link to your email. Please verify and click Check Verification.'
          );
          notify('Verification email sent!', 'info');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const res = await adminSignInGoogle();
      if (!res.ok) {
        setErrorMsg(res.error || 'Google sign-in failed.');
      } else {
        notify('Signed in as Admin with Google!', 'success');
        onAuthenticated?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg('');
    const res = await adminSendVerification();
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not send verification email.');
    } else {
      setInfoMsg(`Verification email resent to ${firebaseUser?.email}.`);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      const res = await adminResetPassword(email);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not send password reset email.');
      } else {
        setInfoMsg(
          `Password reset link sent to ${email.trim().toLowerCase()}. Check your inbox (and spam folder) to set a new password.`
        );
        notify('Password reset email sent!', 'info');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    setSubmitting(true);
    const verified = await adminReloadUser();
    setSubmitting(false);
    if (verified) {
      notify('Email verified! Welcome to Admin Panel.', 'success');
      onAuthenticated?.();
    } else {
      setErrorMsg(
        'Email is not verified yet. Please click the verification link in your inbox, then try again.'
      );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3 max-w-sm w-full">
          <div className="w-8 h-8 border-2 border-[#3749BB] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-600">
            Verifying admin session...
          </p>
        </div>
      </div>
    );
  }

  // Case 1: Signed in with a non-admin email
  if (isSignedInNonAdmin && firebaseUser) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-4">
        <div className="bg-white border border-red-200 rounded-2xl shadow-lg max-w-md w-full overflow-hidden">
          <div className="px-6 py-4 bg-red-600 text-white flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5" />
            <h1 className="text-base font-bold">Access Denied</h1>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              The signed-in account{' '}
              <span className="font-bold text-slate-900">{firebaseUser.email}</span> is
              not authorized to access the <span className="font-mono-num">/admin</span>{' '}
              dashboard. Only approved admin emails can manage products, orders,
              coupons, and banners.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void adminSignOut()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#081621] hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out &amp; Switch Account</span>
              </button>
              <button
                type="button"
                onClick={onBackToStorefront}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Storefront</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Allowed admin email, awaiting email verification
  if (needsEmailVerification && firebaseUser) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-lg max-w-md w-full overflow-hidden">
          <div className="px-6 py-4 bg-[#081621] text-white flex items-center gap-2.5">
            <MailCheck className="w-5 h-5 text-amber-400" />
            <h1 className="text-base font-bold">Verify Admin Email</h1>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              Signed in as{' '}
              <span className="font-bold text-slate-900">{firebaseUser.email}</span>.
              To enforce Firebase Security Rules, please verify your email address via
              the link sent to your inbox.
            </p>

            {errorMsg && (
              <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {infoMsg && (
              <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCheckVerification()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>I&apos;ve Verified — Continue</span>
              </button>
              <button
                type="button"
                onClick={() => void handleResendVerification()}
                className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={() => void adminSignOut()}
                className="px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Case 3: Unauthenticated Admin Login / First-Time Admin Setup
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
        <div className="px-6 py-4 bg-[#081621] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#3749BB] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-white" />
            </span>
            <div>
              <h1 className="text-sm font-bold">
                Admin Portal · /admin
              </h1>
              <p className="text-[11px] text-slate-300">
                Protected by Firebase Auth &amp; Security Rules
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToStorefront}
            className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Store</span>
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`py-2 rounded-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#081621] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`py-2 rounded-md transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#081621] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              First-Time Setup
            </button>
          </div>

          <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3 text-xs text-blue-950">
            <p className="font-semibold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#3749BB]" />
              <span>Authorized Admin Emails Only</span>
            </p>
            <p className="text-[11px] text-blue-800 mt-1">
              Only allowlisted admin emails (including{' '}
              <span className="font-mono-num font-semibold">{PRIMARY_ADMIN_EMAIL}</span>)
              can sign in and modify inventory, orders, coupons, or banners.
            </p>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Admin Email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Password *
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleForgotPassword()}
                    className="text-[11px] font-semibold text-[#3749BB] hover:underline cursor-pointer"
                  >
                    Forgot / Reset Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-3 pr-10 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-[#3749BB] hover:bg-[#2a3998] disabled:bg-slate-400 text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In to Admin Panel'
                : 'Create Admin Account'}
            </button>
          </form>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase">
              <span className="bg-white px-2 text-slate-400 font-semibold">or</span>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogleLogin()}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Admin Google Account</span>
          </button>
        </div>
      </div>
    </div>
  );
}
