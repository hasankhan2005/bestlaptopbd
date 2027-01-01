import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface AdminLoginPanelProps {
  homeHref: string;
  onUnlocked: () => void;
}

type PinServerState = 'checking' | 'online' | 'offline';

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export const AdminLoginPanel: React.FC<AdminLoginPanelProps> = ({
  homeHref,
  onUnlocked,
}) => {
  const {
    state,
    firebaseUser,
    isFirebaseAdmin,
    ownerPinUnlock,
    ownerSetupPin,
    adminSignInGoogle,
    adminSignInEmail,
    unlockOwnerWithFirebase,
    notify,
  } = useStore();

  const [pinServerState, setPinServerState] = useState<PinServerState>('checking');
  const [pinNeedsSetup, setPinNeedsSetup] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [pinConfirmInput, setPinConfirmInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinSubmitting, setPinSubmitting] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    void fetch('/api/owner/pin-status')
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          if (active) setPinServerState('offline');
          return null;
        }
        return (await res.json()) as { configured?: boolean };
      })
      .then((json) => {
        if (!active || !json) return;
        setPinNeedsSetup(json.configured === false);
        setPinServerState('online');
      })
      .catch(() => {
        if (active) setPinServerState('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const finishFirebaseUnlock = (message: string) => {
    const res = unlockOwnerWithFirebase();
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not open Admin Panel.');
      return;
    }
    notify(message, 'success');
    onUnlocked();
  };

  const handleContinueVerified = () => {
    setErrorMsg('');
    finishFirebaseUnlock('Admin Panel unlocked.');
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setErrorMsg('');
    setGoogleLoading(true);
    try {
      const res = await adminSignInGoogle();
      if (!res.ok) {
        setErrorMsg(res.error || 'Google sign-in failed.');
        return;
      }
      finishFirebaseUnlock('Signed in with Google.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinSubmitting) return;
    setErrorMsg('');
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setErrorMsg('Please enter your Owner PIN.');
      return;
    }
    setPinSubmitting(true);
    try {
      if (pinNeedsSetup) {
        if (trimmed.length < 4 || trimmed.length > 64) {
          setErrorMsg('Owner PIN must be between 4 and 64 characters.');
          return;
        }
        if (pinConfirmInput.trim() !== trimmed) {
          setErrorMsg('PINs do not match.');
          return;
        }
        const setupRes = await ownerSetupPin(trimmed);
        if (!setupRes.ok) {
          setErrorMsg(setupRes.error || 'Could not save Owner PIN.');
          return;
        }
        setPinNeedsSetup(false);
        notify('Owner PIN created & Admin Panel unlocked.', 'success');
        onUnlocked();
        return;
      }

      const res = await ownerPinUnlock(trimmed);
      if (res.ok) {
        notify('Owner Admin Panel unlocked.', 'success');
        onUnlocked();
      } else if (res.notConfigured) {
        setPinNeedsSetup(true);
        setPinConfirmInput('');
        setErrorMsg('Create a new 4+ character Owner PIN to get started.');
      } else {
        setErrorMsg(res.error || 'Incorrect Owner PIN.');
      }
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailLoading) return;
    setErrorMsg('');
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !passwordInput) {
      setErrorMsg('Please enter your admin email and password.');
      return;
    }
    setEmailLoading(true);
    try {
      const res = await adminSignInEmail(cleanEmail, passwordInput);
      if (!res.ok) {
        setErrorMsg(res.error || 'Invalid email or password.');
        return;
      }
      finishFirebaseUnlock('Signed in to Admin Panel.');
    } finally {
      setEmailLoading(false);
    }
  };

  const isBusy = googleLoading || pinSubmitting || emailLoading;

  return (
    <div className="min-h-[72vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-[420px] bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-7 py-6 bg-[#081621] text-white text-center space-y-2.5">
          <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 text-[#EF4A23] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Owner Admin Login
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              {state.settings.shopName || 'Best Laptop BD'} · Authorized Owner Only
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs text-slate-600 text-center leading-relaxed bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
            Only your verified Owner email account can access this panel. Any other Google account is automatically blocked.
          </p>
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isFirebaseAdmin && (
            <button
              type="button"
              onClick={handleContinueVerified}
              disabled={isBusy}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Open Admin Panel ({firebaseUser?.email || 'Owner'})
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isBusy}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-60 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <GoogleIcon />
            <span>
              {googleLoading ? 'Signing in...' : 'Continue with Google'}
            </span>
          </button>

          {pinServerState === 'online' && (!pinNeedsSetup || isFirebaseAdmin) && (
            <>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-[11px] font-medium text-slate-400">
                  {pinNeedsSetup ? 'or set up Owner PIN' : 'or use Owner PIN'}
                </span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              <form onSubmit={handlePinSubmit} className="space-y-3">
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    required
                    minLength={pinNeedsSetup ? 4 : undefined}
                    maxLength={64}
                    autoComplete={pinNeedsSetup ? 'new-password' : 'current-password'}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder={pinNeedsSetup ? 'New Owner PIN (4+ chars)' : 'Enter Owner PIN'}
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 text-sm font-mono-num tracking-[0.12em] placeholder:tracking-normal placeholder:font-sans text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Toggle PIN visibility"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {pinNeedsSetup && (
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPin ? 'text' : 'password'}
                      required
                      minLength={4}
                      maxLength={64}
                      autoComplete="new-password"
                      value={pinConfirmInput}
                      onChange={(e) => {
                        setPinConfirmInput(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Confirm new Owner PIN"
                      className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm font-mono-num tracking-[0.12em] placeholder:tracking-normal placeholder:font-sans text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
                >
                  {pinSubmitting
                    ? pinNeedsSetup
                      ? 'Saving...'
                      : 'Unlocking...'
                    : pinNeedsSetup
                    ? 'Save PIN & Enter'
                    : 'Unlock with PIN'}
                </button>
              </form>
            </>
          )}

          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                setShowEmailForm((v) => !v);
                setErrorMsg('');
              }}
              className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <span>Sign in with Admin Email</span>
              {showEmailForm ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showEmailForm && (
              <form onSubmit={handleEmailSubmit} className="mt-2 pt-3 border-t border-slate-100 space-y-2.5">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Admin email"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                />
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Password"
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm text-slate-900 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#3749BB] focus:ring-2 focus:ring-[#3749BB]/20 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                >
                  {emailLoading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 text-center">
            <a
              href={homeHref}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#3749BB] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
