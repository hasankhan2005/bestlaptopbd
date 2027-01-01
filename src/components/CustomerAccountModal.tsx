import React, { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Check,
  Edit2,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { sanitizeCustomerUsername, useStore } from '../context/StoreContext';
import { CustomerOrder } from '../types/store';
import { formatBDT, formatDateTime } from '../utils/format';
import {
  getLocalMyOrders,
  mergeLocalAndCloudMyOrders,
  subscribeMyOrdersChange,
} from '../utils/myOrdersHistory';
import { evaluatePasswordStrength } from '../utils/passwordStrength';
import { PremiumPasswordField } from './PremiumPasswordField';

interface CustomerAccountModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'account' | 'orders';
}

function suggestUsernameBase(rawName: string): string {
  const base = sanitizeCustomerUsername(rawName.split(' ')[0] || '') || 'user';
  return base.length >= 3 ? base.slice(0, 15) : `${base}123`;
}

export function CustomerAccountModal({
  open,
  onClose,
  initialTab = 'account',
}: CustomerAccountModalProps) {
  const {
    state,
    notify,
    firebaseUser,
    isFirebaseAdmin,
    customerProfile,
    customerProfileLoading,
    customerSignInEmail,
    customerRegisterEmail,
    customerSignInGoogle,
    customerResetPassword,
    customerUpdatePassword,
    customerSaveProfile,
    customerCheckUsername,
    customerClaimUsername,
    customerSignOut,
    adminSignOut,
  } = useStore();

  const { products, settings, customerOrders: storeCustomerOrders = [] } = state;

  const [viewTab, setViewTab] = useState<'account' | 'orders'>(initialTab);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [localMyOrders, setLocalMyOrders] = useState<CustomerOrder[]>(() => getLocalMyOrders());
  const [trackLookupId, setTrackLookupId] = useState('');

  useEffect(() => {
    if (open) {
      setViewTab(initialTab);
      setLocalMyOrders(getLocalMyOrders());
    }
  }, [open, initialTab]);

  useEffect(() => {
    return subscribeMyOrdersChange(() => {
      setLocalMyOrders(getLocalMyOrders());
    });
  }, []);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Forgot password field
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotError, setForgotError] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regError, setRegError] = useState('');

  // Username setup / edit
  const [creatingUsername, setCreatingUsername] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<{
    clean: string;
    state: 'empty' | 'invalid' | 'reserved' | 'taken' | 'available' | 'checking';
    message: string;
  }>({ clean: '', state: 'empty', message: '' });
  const [usernameError, setUsernameError] = useState('');

  // Edit Profile fields
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editProfileError, setEditProfileError] = useState('');

  // Change Password fields
  const [changingPassword, setChangingPassword] = useState(false);
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [passError, setPassError] = useState('');

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData?.some((p) => p.providerId === 'password')
  );

  // Live async username availability check (only queries PII-free /usernames/{username})
  useEffect(() => {
    if (!creatingUsername) return;
    const clean = sanitizeCustomerUsername(usernameInput);
    if (!clean) {
      setUsernameStatus({ clean: '', state: 'empty', message: '' });
      return;
    }
    setUsernameStatus({ clean, state: 'checking', message: 'যাচাই করা হচ্ছে...' });
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const res = await customerCheckUsername(clean);
      if (!cancelled) {
        setUsernameStatus(res);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [usernameInput, creatingUsername, customerCheckUsername]);

  // Strict isolation: signed-in customer's UID-scoped Firestore orders merged with ONLY this browser's own placed orders
  const myOrders = useMemo(() => {
    if (!open) return [];
    const cloudOwnOrders = customerProfile
      ? storeCustomerOrders.filter((o) => o.customerUid === customerProfile.uid)
      : [];
    return mergeLocalAndCloudMyOrders(localMyOrders, cloudOwnOrders);
  }, [open, customerProfile, storeCustomerOrders, localMyOrders]);

  const handleTrackLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackLookupId.trim().toUpperCase();
    if (!cleaned) return;
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('track', cleaned);
      window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
      onClose();
    }
  };

  if (!open) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setSubmitting(true);
    try {
      const res = await customerSignInEmail(loginEmail, loginPassword);
      if (!res.ok) {
        setLoginError(res.error || 'লগইন সম্পন্ন করা যায়নি।');
        return;
      }
      setLoginEmail('');
      setLoginPassword('');
      notify('স্বাগতম! আপনার অ্যাকাউন্টে লগইন সম্পন্ন হয়েছে।', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    const strength = evaluatePasswordStrength(regPassword);
    if (!strength.isStrong) {
      setRegError(
        'পাসওয়ার্ড অবশ্যই সবগুলো শর্ত পূরণ করতে হবে (8 Chars, A-Z, a-z, 123, @#$)।'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await customerRegisterEmail({
        name: regName,
        phone: regPhone,
        email: regEmail,
        address: regAddress,
        password: regPassword,
      });
      if (!res.ok) {
        setRegError(res.error || 'অ্যাকাউন্ট তৈরি করা যায়নি।');
        return;
      }

      const suggested = suggestUsernameBase(regName);
      setUsernameInput(suggested);
      setUsernameError('');
      setCreatingUsername(true);
      setRegName('');
      setRegPhone('');
      setRegEmail('');
      setRegAddress('');
      setRegPassword('');
      notify('অ্যাকাউন্ট তৈরি হয়েছে! এখন আপনার ইউজারনেম সেট করুন।', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoginError('');
    setRegError('');
    setSubmitting(true);
    try {
      const res = await customerSignInGoogle();
      if (!res.ok) {
        const errText = res.error || 'গুগল সাইন-ইন সম্পন্ন হয়নি।';
        if (mode === 'register') setRegError(errText);
        else setLoginError(errText);
        return;
      }
      notify('গুগল অ্যাকাউন্ট দিয়ে লগইন সম্পন্ন হয়েছে।', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotMessage('');
    setSubmitting(true);
    try {
      const res = await customerResetPassword(forgotEmail);
      if (!res.ok) {
        setForgotError(res.error || 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।');
        return;
      }
      setForgotMessage(
        `${forgotEmail.trim()} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerProfile) return;
    setUsernameError('');
    setSubmitting(true);
    try {
      const res = await customerClaimUsername(usernameInput);
      if (!res.ok) {
        setUsernameError(res.error || 'ইউজারনেম সেভ করা যায়নি।');
        return;
      }
      setCreatingUsername(false);
      notify(`আপনার ইউজারনেম @${res.username} সেট করা হয়েছে!`, 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditProfileError('');
    setSubmitting(true);
    try {
      const res = await customerSaveProfile({
        name: editName,
        phone: editPhone,
        address: editAddress,
      });
      if (!res.ok) {
        setEditProfileError(res.error || 'তথ্য সেভ করা যায়নি।');
        return;
      }
      setEditingProfile(false);
      notify('প্রোফাইল তথ্য আপডেট করা হয়েছে।', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    const strength = evaluatePasswordStrength(newPassInput);
    if (!strength.isStrong) {
      setPassError(
        'নতুন পাসওয়ার্ড অবশ্যই সবগুলো শর্ত পূরণ করতে হবে (8 Chars, A-Z, a-z, 123, @#$)।'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await customerUpdatePassword(currentPassInput, newPassInput);
      if (!res.ok) {
        setPassError(res.error || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
        return;
      }
      setCurrentPassInput('');
      setNewPassInput('');
      setChangingPassword(false);
      notify('পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await customerSignOut();
    setCreatingUsername(false);
    setEditingProfile(false);
    setChangingPassword(false);
    notify('নিরাপদভাবে লগআউট সম্পন্ন হয়েছে।', 'info');
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#081621] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            {viewTab === 'orders' ? (
              <ShoppingBag className="w-4 h-4 text-[#EF4A23]" />
            ) : (
              <User className="w-4 h-4 text-[#EF4A23]" />
            )}
            <h3 className="text-sm font-bold">
              {viewTab === 'orders'
                ? `My Orders (${myOrders.length})`
                : isFirebaseAdmin
                ? 'Admin Session Active'
                : customerProfile
                ? creatingUsername
                  ? 'Create Username'
                  : 'My Account'
                : mode === 'forgot'
                ? 'Reset Password'
                : 'Customer Login'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close customer account"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Switcher Tabs: Account vs Order History (available to both guests & logged-in customers) */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={() => setViewTab('orders')}
            className={`py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              viewTab === 'orders'
                ? 'border-[#EF4A23] text-[#EF4A23] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>অর্ডার হিস্ট্রি ({myOrders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewTab('account')}
            className={`py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              viewTab === 'account'
                ? 'border-[#3749BB] text-[#3749BB] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>{customerProfile ? 'My Account' : 'Login / Account'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {viewTab === 'orders' ? (
            <div className="space-y-4">
              {/* Order ID Tracking Lookup */}
              <form onSubmit={handleTrackLookup} className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  অর্ডার নম্বর দিয়ে ট্র্যাক করুন (Track by Order ID)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={trackLookupId}
                      onChange={(e) => setTrackLookupId(e.target.value)}
                      placeholder="যেমন: ORD-123456"
                      className="w-full pl-8 pr-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white text-xs font-bold rounded-lg shrink-0 cursor-pointer"
                  >
                    Track
                  </button>
                </div>
              </form>

              {myOrders.length === 0 ? (
                <div className="border border-slate-200 rounded-xl p-6 text-center space-y-2">
                  <PackageCheck className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-800">
                    এখনো কোনো অর্ডার পাওয়া যায়নি
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    আপনি এই ব্রাউজার থেকে অর্ডার করলে অথবা আপনার অ্যাকাউন্টে লগইন করলে আপনার সব অর্ডার হিস্ট্রি এখানে স্থায়ীভাবে দেখা যাবে।
                  </p>
                  {!customerProfile && (
                    <button
                      type="button"
                      onClick={() => setViewTab('account')}
                      className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#3749BB] text-xs font-bold cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Login to Sync All Orders</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {myOrders.map((order) => {
                    const statusStyle =
                      order.status === 'Delivered'
                        ? 'bg-emerald-100 text-emerald-800'
                        : order.status === 'Cancelled'
                        ? 'bg-red-100 text-red-700'
                        : order.status === 'Out for Delivery'
                        ? 'bg-purple-100 text-purple-800'
                        : order.status === 'Processing'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-amber-100 text-amber-800';
                    return (
                      <div
                        key={`hist_${order.id}`}
                        className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-white shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono-num font-bold text-slate-900">
                              #{order.orderNumber}
                            </span>
                            <span className="block font-mono-num text-[11px] text-slate-500">
                              {formatDateTime(order.date)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${statusStyle}`}
                            >
                              {order.status}
                            </span>
                            {order.courierName && (
                              <span className="block text-[10px] text-slate-500 mt-0.5">
                                {order.courierName}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          {order.items.map((item, idx) => {
                            const prod = products.find((p) => p.id === item.productId);
                            return (
                              <div
                                key={`${item.productId}_${idx}`}
                                className="flex items-center justify-between text-xs text-slate-700"
                              >
                                <span className="truncate pr-2">
                                  {item.productName || prod?.name || 'Product'} × {item.quantity}
                                </span>
                                <span className="font-mono-num font-semibold shrink-0">
                                  {formatBDT(item.unitPrice * item.quantity)}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-700">
                            Total ({order.paymentMethod || 'Cash'})
                          </span>
                          <span className="text-[#EF4A23] font-mono-num">
                            {formatBDT(order.total)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (typeof window !== 'undefined') {
                                const url = new URL(window.location.href);
                                url.searchParams.set('track', order.orderNumber);
                                window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
                                window.dispatchEvent(new PopStateEvent('popstate'));
                                onClose();
                              }
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#3749BB] cursor-pointer"
                          >
                            Live Status
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : isFirebaseAdmin && firebaseUser ? (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  <span>Admin Account Active</span>
                </p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  You are currently signed in as <span className="font-semibold">{firebaseUser.email}</span>{' '}
                  (Admin). Sign out of the admin session first if you want to switch to a separate customer account.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await adminSignOut();
                  notify('Admin session signed out. You can now sign in as a customer.', 'info');
                }}
                className="w-full py-2.5 bg-[#081621] hover:bg-slate-800 text-white text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout Admin to Switch Account</span>
              </button>
            </div>
          ) : customerProfileLoading && !customerProfile ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-7 h-7 border-2 border-[#3749BB] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-slate-500 font-medium">
                Loading your account...
              </p>
            </div>
          ) : customerProfile ? (
            creatingUsername ? (
              /* Username Creation / Update */
              <form onSubmit={handleSaveUsername} className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1">
                  <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Welcome, {customerProfile.name}!</span>
                  </p>
                  <p className="text-xs text-emerald-800">
                    Choose a unique username for your profile.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Username *
                  </label>
                  <div className="relative">
                    <AtSign className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      autoFocus
                      required
                      minLength={3}
                      maxLength={20}
                      value={usernameInput}
                      onChange={(e) => {
                        setUsernameInput(sanitizeCustomerUsername(e.target.value));
                        if (usernameError) setUsernameError('');
                      }}
                      placeholder="rakibul_bd"
                      className="w-full pl-9 pr-3 py-2.5 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Use lowercase letters (a-z), numbers (0-9), and underscores (_) only.
                  </p>
                  {usernameStatus.state !== 'empty' && !usernameError && (
                    <p
                      className={`text-xs font-semibold mt-1.5 ${
                        usernameStatus.state === 'available'
                          ? 'text-emerald-700'
                          : usernameStatus.state === 'checking'
                          ? 'text-slate-500'
                          : 'text-red-600'
                      }`}
                    >
                      {usernameStatus.message}
                    </p>
                  )}
                  {usernameError && (
                    <p className="text-xs text-red-600 font-medium mt-1.5">
                      {usernameError}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCreatingUsername(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    {customerProfile.username ? 'Cancel' : 'Skip for Now'}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || usernameStatus.state !== 'available'}
                    className={`flex-1 py-2.5 px-4 text-sm font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                      usernameStatus.state === 'available' && !submitting
                        ? 'bg-[#3749BB] hover:bg-[#2a3998] text-white cursor-pointer'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Username</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                {/* Private Profile Card (UID-scoped) */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-base font-bold text-slate-900 truncate">
                          {customerProfile.name}
                        </p>
                        <span title="Private UID Verified Account" className="inline-flex shrink-0">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        </span>
                      </div>

                      {customerProfile.username ? (
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs font-mono-num font-bold text-[#3749BB]">
                            @{customerProfile.username}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setUsernameInput(customerProfile.username || '');
                              setUsernameError('');
                              setCreatingUsername(true);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setUsernameInput(suggestUsernameBase(customerProfile.name));
                            setUsernameError('');
                            setCreatingUsername(true);
                          }}
                          className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-[#3749BB] text-xs font-bold cursor-pointer"
                        >
                          <AtSign className="w-3.5 h-3.5" />
                          <span>Create Username</span>
                        </button>
                      )}

                      {customerProfile.phone && (
                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-1.5 font-mono-num">
                          <Phone className="w-3.5 h-3.5 text-[#3749BB]" />
                          {customerProfile.phone}
                        </p>
                      )}
                      {customerProfile.email && (
                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Mail className="w-3.5 h-3.5 text-[#EF4A23]" />
                          {customerProfile.email}
                        </p>
                      )}
                      {customerProfile.address && (
                        <p className="text-xs text-slate-600 flex items-start gap-1 mt-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{customerProfile.address}</span>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:text-red-600 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Logout</span>
                    </button>
                  </div>

                  {/* Quick Profile / Password Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setEditName(customerProfile.name);
                        setEditPhone(customerProfile.phone);
                        setEditAddress(customerProfile.address || '');
                        setEditProfileError('');
                        setEditingProfile((v) => !v);
                        setChangingPassword(false);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit Info</span>
                    </button>

                    {hasPasswordProvider && (
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentPassInput('');
                          setNewPassInput('');
                          setPassError('');
                          setChangingPassword((v) => !v);
                          setEditingProfile(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Change Password</span>
                      </button>
                    )}

                    <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      <Lock className="w-2.5 h-2.5" />
                      Private Data Isolated
                    </span>
                  </div>

                  {editingProfile && (
                    <form
                      onSubmit={handleSaveProfile}
                      className="pt-2 border-t border-slate-200 space-y-2.5"
                    >
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Full Name *"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="Mobile Number (01XXXXXXXXX)"
                        className="w-full px-3 py-1.5 text-xs font-mono-num bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                      <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="Delivery Address"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                      {editProfileError && (
                        <p className="text-xs text-red-600 font-medium">
                          {editProfileError}
                        </p>
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingProfile(false)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="px-3 py-1.5 bg-[#3749BB] text-white text-xs font-bold rounded-lg hover:bg-[#2a3998] cursor-pointer"
                        >
                          Save Changes
                        </button>
                      </div>
                    </form>
                  )}

                  {changingPassword && (
                    <form
                      onSubmit={handleChangePassword}
                      className="pt-2 border-t border-slate-200 space-y-3"
                    >
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Current Password *
                        </label>
                        <input
                          type="password"
                          required
                          value={currentPassInput}
                          onChange={(e) => setCurrentPassInput(e.target.value)}
                          placeholder="Enter current password"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                        />
                      </div>

                      <PremiumPasswordField
                        label="New Password"
                        value={newPassInput}
                        onChange={setNewPassInput}
                        required
                        autoComplete="new-password"
                        showStrengthMeter
                      />

                      {passError && (
                        <p className="text-xs text-red-600 font-medium">{passError}</p>
                      )}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setChangingPassword(false)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submitting || !evaluatePasswordStrength(newPassInput).isStrong}
                          className="px-3 py-1.5 bg-[#3749BB] disabled:bg-slate-300 text-white text-xs font-bold rounded-lg hover:bg-[#2a3998] cursor-pointer"
                        >
                          Update Password
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Order History (Strictly scoped to authenticated customer's UID) */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4 text-[#EF4A23]" />
                    <span>My Orders ({myOrders.length})</span>
                  </h4>

                  {myOrders.length === 0 ? (
                    <div className="border border-slate-200 rounded-xl p-6 text-center space-y-1.5">
                      <PackageCheck className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-xs font-semibold text-slate-700">
                        No orders placed yet
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Add products from {settings.shopName} to place an order. Only your own private orders appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {myOrders.map((order) => {
                        const statusStyle =
                          order.status === 'Delivered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'Cancelled'
                            ? 'bg-red-100 text-red-700'
                            : order.status === 'Out for Delivery'
                            ? 'bg-purple-100 text-purple-800'
                            : order.status === 'Processing'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800';
                        return (
                          <div
                            key={order.id}
                            className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-white"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div>
                                <span className="font-mono-num font-bold text-slate-900">
                                  #{order.orderNumber}
                                </span>
                                <span className="block font-mono-num text-[11px] text-slate-500">
                                  {formatDateTime(order.date)}
                                </span>
                              </div>
                              <div className="text-right">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${statusStyle}`}
                                >
                                  {order.status}
                                </span>
                                {order.invoiceNumber && (
                                  <span className="block text-[10px] font-mono-num text-slate-500 mt-0.5">
                                    Inv: {order.invoiceNumber}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="space-y-1">
                              {order.items.map((item) => {
                                const prod = products.find(
                                  (p) => p.id === item.productId
                                );
                                return (
                                  <div
                                    key={item.productId}
                                    className="flex items-center justify-between text-xs text-slate-700"
                                  >
                                    <span className="truncate pr-2">
                                      {item.productName || prod?.name || 'Product'} ×{' '}
                                      {item.quantity}
                                    </span>
                                    <span className="font-mono-num font-semibold shrink-0">
                                      {formatBDT(item.unitPrice * item.quantity)}
                                    </span>
                                  </div>
                                );
                              })}
                              {(order.deliveryCharge ?? 0) > 0 && (
                                <div className="flex items-center justify-between text-xs text-slate-500">
                                  <span>Delivery Charge</span>
                                  <span className="font-mono-num">
                                    {formatBDT(order.deliveryCharge ?? 0)}
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold">
                              <span className="text-slate-700">
                                Total ({order.paymentMethod || 'Cash'})
                              </span>
                              <span className="text-[#EF4A23] font-mono-num">
                                {formatBDT(order.total)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )
          ) : mode === 'forgot' ? (
            /* Forgot Password Flow */
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 leading-relaxed">
                Enter your account email address. A secure password reset link will be sent to your inbox.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
              </div>

              {forgotError && (
                <p className="text-xs text-red-600 font-medium">{forgotError}</p>
              )}
              {forgotMessage && (
                <p className="text-xs text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                  {forgotMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Sending...' : 'Send Reset Link'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setForgotError('');
                  setForgotMessage('');
                }}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ← Back to Login
              </button>
            </form>
          ) : (
            /* Login / Register Form */
            <div className="space-y-4">
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLoginError('');
                  }}
                  className={`py-2 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-[#3749BB] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setRegError('');
                  }}
                  className={`py-2 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-[#3749BB] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Register
                </button>
              </div>

              {mode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="example@gmail.com"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>

                  <PremiumPasswordField
                    label="Password"
                    value={loginPassword}
                    onChange={setLoginPassword}
                    required
                    autoComplete="current-password"
                    showStrengthMeter
                  />

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-600" />
                      <span>Private &amp; isolated customer data</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(loginEmail);
                        setForgotError('');
                        setForgotMessage('');
                        setMode('forgot');
                      }}
                      className="font-semibold text-[#3749BB] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>

                  {loginError && (
                    <p className="text-xs text-red-600 font-medium">{loginError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g., Rakibul Hasan"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="example@gmail.com"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Delivery Address
                    </label>
                    <input
                      type="text"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="House, Road, Area, City"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                    />
                  </div>

                  <PremiumPasswordField
                    label="Password"
                    value={regPassword}
                    onChange={setRegPassword}
                    required
                    autoComplete="new-password"
                    showStrengthMeter
                  />

                  {regError && (
                    <p className="text-xs text-red-600 font-medium">{regError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !evaluatePasswordStrength(regPassword).isStrong}
                    className={`w-full py-2.5 text-sm font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                      evaluatePasswordStrength(regPassword).isStrong && !submitting
                        ? 'bg-[#EF4A23] hover:bg-[#d83e19] text-white cursor-pointer'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Creating Account...'
                        : 'Create Account'}
                    </span>
                  </button>
                </form>
              )}

              {/* Google Sign-In Alternative */}
              <div className="pt-1 space-y-2.5">
                <div className="relative flex items-center justify-center">
                  <div className="border-t border-slate-200 w-full" />
                  <span className="bg-white px-2.5 text-[11px] font-medium text-slate-400">
                    OR
                  </span>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.14 7.21 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.03 14.02A7.18 7.18 0 0 1 4.65 12c0-.7.13-1.39.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.16l4-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.84l4 3.14c.98-2.94 3.73-5.23 6.97-5.23Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
