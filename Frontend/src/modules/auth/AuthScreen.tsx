import React, { useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
  User,
  Zap,
} from 'lucide-react';
import { loginAccountViaApi, registerAccountViaApi } from '../../services/api';
import { AppRole, AuthSession } from '../../types';

interface AuthScreenProps {
  role: AppRole;
  onAuthenticated: (session: AuthSession) => void;
  onNavigateHome?: () => void;
  isModal?: boolean;
  onCloseModal?: () => void;
}

const ROLE_META: Record<
  AppRole,
  {
    title: string;
    subtitle: string;
    badge: string;
    demoPhone: string;
    demoEmail?: string;
    demoPassword: string;
    demoLabel: string;
    accentClass: string;
    icon: React.ReactNode;
  }
> = {
  user: {
    title: 'Welcome to Zestoo',
    subtitle: 'Login or register to save orders, wallet & faster voice checkout.',
    badge: 'User Account (/auth)',
    demoPhone: '9876543210',
    demoPassword: '123456',
    demoLabel: 'Quick Demo User (Ananya)',
    accentClass: 'bg-[#E11D48] text-white hover:bg-rose-700',
    icon: <User className="h-6 w-6" />,
  },
  restaurant: {
    title: 'Zestoo Store • Restaurant Partner',
    subtitle: 'Manage incoming orders, menu inventory, payouts & kitchen alerts.',
    badge: 'Restaurant Portal (/restaurant)',
    demoPhone: '9811122233',
    demoPassword: '123456',
    demoLabel: 'Demo Store (Zestoo Oven Kitchen)',
    accentClass: 'bg-[#4F46E5] text-white hover:bg-indigo-700',
    icon: <Store className="h-6 w-6" />,
  },
  delivery: {
    title: 'Zestoo Captain • Delivery Partner',
    subtitle: 'Pick up ready orders, manage pocket earnings & send arrival alerts.',
    badge: 'Delivery Boy App (/delivery)',
    demoPhone: '9811033210',
    demoPassword: '123456',
    demoLabel: 'Demo Captain (Aarav Sharma)',
    accentClass: 'bg-[#0D9488] text-white hover:bg-teal-700',
    icon: <Bike className="h-6 w-6" />,
  },
  admin: {
    title: 'Eqosy Food Admin • Command HQ',
    subtitle: 'Login with Admin Gmail & Password for live GMV, commissions & fleet control.',
    badge: 'Food Admin Panel (/admin)',
    demoPhone: '9800000000',
    demoEmail: 'admin@gmail.com',
    demoPassword: 'admin123',
    demoLabel: 'Demo Admin (admin@gmail.com)',
    accentClass: 'bg-[#1E1B4B] text-amber-300 hover:bg-slate-900',
    icon: <ShieldCheck className="h-6 w-6" />,
  },
};

export const AuthScreen: React.FC<AuthScreenProps> = ({
  role,
  onAuthenticated,
  onNavigateHome,
  isModal = false,
  onCloseModal,
}) => {
  const meta = ROLE_META[role];
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [storeName, setStoreName] = useState('');
  const [cuisine, setCuisine] = useState('North Indian • Fast Food');
  const [address, setAddress] = useState('');
  const [vehicleType, setVehicleType] = useState('Electric Scooter');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [city, setCity] = useState('Noida • Sector 62');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await loginAccountViaApi({
              role,
              email: role === 'admin' ? email : undefined,
              phone: role === 'admin' ? undefined : phone,
              password,
            })
          : await registerAccountViaApi({
              role,
              name,
              phone: role === 'admin' ? phone || undefined : phone,
              password,
              email,
              storeName,
              cuisine,
              address,
              vehicleType,
              vehicleNumber,
              city,
            });

      if (res.error || !res.session) {
        setError(res.error || 'Authentication failed');
      } else {
        onAuthenticated(res.session);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await loginAccountViaApi({
        role,
        email: meta.demoEmail,
        phone: meta.demoPhone,
        password: meta.demoPassword,
      });
      if (res.session) {
        onAuthenticated(res.session);
      } else {
        setError(res.error || 'Demo login failed — make sure Backend is running');
      }
    } finally {
      setLoading(false);
    }
  };

  const card = (
    <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
      <div className="bg-[#0F172A] p-6 text-white">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-3 w-3" />
            {meta.badge}
          </span>
          {onNavigateHome && !isModal && (
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              User App
            </button>
          )}
          {isModal && onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-300 hover:text-white"
            >
              Close
            </button>
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 text-slate-950">
            {meta.icon}
          </div>
          <div>
            <h1 className="font-display text-xl font-black">{meta.title}</h1>
            <p className="text-xs text-slate-300">{meta.subtitle}</p>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="mb-5 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-xl py-2 text-xs font-extrabold transition ${
              mode === 'login' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-500'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`rounded-xl py-2 text-xs font-extrabold transition ${
              mode === 'register' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-500'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {role === 'restaurant' ? 'Owner Full Name' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Riya Verma"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#E11D48]"
              />
            </div>
          )}

          {mode === 'register' && role === 'restaurant' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Restaurant / Store Name
                </label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Spice Villa Kitchen"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#4F46E5]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Cuisine</label>
                  <input
                    type="text"
                    value={cuisine}
                    onChange={(e) => setCuisine(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Store Area</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Sector 62, Noida"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#4F46E5]"
                  />
                </div>
              </div>
            </>
          )}

          {mode === 'register' && role === 'delivery' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Vehicle Type</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold outline-none focus:border-[#0D9488]"
                  >
                    <option>Electric Scooter</option>
                    <option>Bike / Motorcycle</option>
                    <option>Zestoo EV Cab</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Vehicle Number
                  </label>
                  <input
                    type="text"
                    required
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="DL 8S ZT 4021"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">City / Zone</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-[#0D9488]"
                />
              </div>
            </>
          )}

          {(role === 'admin' || (mode === 'register' && role === 'user')) && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {role === 'admin' ? 'Admin Gmail / Email' : 'Email (Optional)'}
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 focus-within:border-[#4F46E5]">
                <Mail className="h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required={role === 'admin'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === 'admin' ? 'admin@gmail.com' : 'you@example.com'}
                  className="w-full text-sm outline-none"
                />
              </div>
            </div>
          )}

          {role !== 'admin' && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Phone Number</label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 focus-within:border-[#E11D48]">
                <Phone className="h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full text-sm outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Password</label>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 focus-within:border-[#E11D48]">
              <Lock className="h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full text-sm outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full rounded-2xl py-3 text-sm font-black shadow-md transition disabled:opacity-50 ${meta.accentClass}`}
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
              ? 'Login & Continue'
              : 'Create Account'}
          </button>
        </form>

        <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
          {role === 'admin' && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-center text-[11px] font-semibold text-slate-700">
              DB Admin Gmail: <strong className="text-[#1E1B4B]">admin@gmail.com</strong> •
              Password: <strong className="text-[#1E1B4B]">admin123</strong>
            </div>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={handleDemoLogin}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-amber-400 hover:bg-amber-50"
          >
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            {meta.demoLabel} (1-Tap Login)
          </button>
        </div>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
        {card}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] p-4">
      {card}
    </div>
  );
};
