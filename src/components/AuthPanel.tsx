import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Mail, X } from 'lucide-react';
import {
  formatAuthError,
  sendPasswordReset,
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '../lib/authHelpers';

interface AuthFormProps {
  onGoogleSignIn: () => Promise<User | null>;
  onAuthSuccess?: (user: User) => void;
  defaultMode?: 'signin' | 'signup';
  subtitle?: string;
  reviewerDemo?: {
    email: string;
    password: string;
  };
}

export function AuthForm({
  onGoogleSignIn,
  onAuthSuccess,
  defaultMode = 'signin',
  subtitle,
  reviewerDemo,
}: AuthFormProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>(defaultMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const signedInUser = await signInWithEmailPassword(email, password);
        onAuthSuccess?.(signedInUser);
      } else {
        const { user: createdUser, verificationSent } = await signUpWithEmailPassword(
          email,
          password,
          fullName
        );
        if (verificationSent) {
          setNotice(
            'Account created. Check your email inbox for the verification link before accessing queues.'
          );
        }
        onAuthSuccess?.(createdUser);
      }
    } catch (err) {
      const msg = formatAuthError(err);
      if (msg) setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Enter your email address above first, then click Forgot password.');
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setNotice(`Password reset link sent to ${email.trim()}. Check your inbox.`);
    } catch (err) {
      const msg = formatAuthError(err);
      if (msg) setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const signedInUser = await onGoogleSignIn();
      if (signedInUser) {
        onAuthSuccess?.(signedInUser);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillReviewer = () => {
    if (!reviewerDemo) return;
    setMode('signin');
    setEmail(reviewerDemo.email);
    setPassword(reviewerDemo.password);
    setError(null);
    setNotice(null);
  };

  return (
    <div className="space-y-5 text-left">
      {subtitle && <p className="text-sm text-zinc-600 leading-relaxed">{subtitle}</p>}

      {reviewerDemo && (
        <div className="rounded-lg border border-violet-200 bg-violet-50/70 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#1E1035]">Reviewer Test Access</span>
            <button
              type="button"
              onClick={handleFillReviewer}
              className="text-xs font-semibold text-[#6D28D9] hover:text-[#5B21B6] underline underline-offset-2 cursor-pointer"
            >
              Fill credentials
            </button>
          </div>
          <div className="text-xs text-zinc-700 space-y-0.5 font-mono">
            <div>
              <span className="text-zinc-500 font-sans">Email: </span>
              <span className="select-all text-[#1E1035] font-semibold">{reviewerDemo.email}</span>
            </div>
            <div>
              <span className="text-zinc-500 font-sans">Password: </span>
              <span className="select-all text-[#1E1035] font-semibold">{reviewerDemo.password}</span>
            </div>
          </div>
        </div>
      )}

      {/* Mode Switch */}
      <div
        role="tablist"
        aria-label="Email authentication mode"
        className="grid grid-cols-2 p-1 bg-zinc-100 rounded-lg"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signin'}
          onClick={() => {
            setMode('signin');
            setError(null);
            setNotice(null);
          }}
          className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            mode === 'signin'
              ? 'bg-white text-[#1E1035] shadow-xs'
              : 'text-zinc-600 hover:text-[#1E1035]'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          onClick={() => {
            setMode('signup');
            setError(null);
            setNotice(null);
          }}
          className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            mode === 'signup'
              ? 'bg-white text-[#1E1035] shadow-xs'
              : 'text-zinc-600 hover:text-[#1E1035]'
          }`}
        >
          Create Account
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3 rounded-lg bg-violet-50 border border-violet-200 text-xs text-[#1E1035]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#6D28D9] shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {mode === 'signup' && (
          <div>
            <label
              htmlFor="auth-full-name"
              className="block text-xs font-semibold text-zinc-700 mb-1.5"
            >
              Full Name (optional)
            </label>
            <input
              id="auth-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Amina Ibrahim"
              maxLength={60}
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-xs font-semibold text-zinc-700 mb-1.5"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="you@futminna.edu.ng"
              className="w-full pl-10 pr-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-zinc-700"
            >
              Password
            </label>
            {mode === 'signin' && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleForgotPassword()}
                className="text-xs font-semibold text-[#6D28D9] hover:text-[#5B21B6] cursor-pointer"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="At least 6 characters"
              className="w-full pl-10 pr-10 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]"
        >
          <span>
            {submitting
              ? mode === 'signin'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'signin'
                ? 'Sign In with Email'
                : 'Create Account'}
          </span>
        </button>
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-zinc-200" />
        <span className="shrink mx-3 text-xs font-medium text-zinc-400">or</span>
        <div className="flex-grow border-t border-zinc-200" />
      </div>

      <button
        type="button"
        disabled={submitting}
        onClick={() => void handleGoogleClick()}
        className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-[#1E1035] bg-white border border-zinc-200 hover:bg-zinc-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
        <span>Continue with Google</span>
      </button>
    </div>
  );
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<User | null>;
  onAuthSuccess?: (user: User) => void;
}

export function AuthModal({
  open,
  onClose,
  onGoogleSignIn,
  onAuthSuccess,
}: AuthModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#130924]/60 backdrop-blur-xs"
    >
      <div className="bg-white rounded-xl border border-zinc-200 shadow-xl w-full max-w-md p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-bold text-[#1E1035]">
              Sign in to QueueLess
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Use email &amp; password or your Google account to continue.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-[#1E1035] hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AuthForm
          onGoogleSignIn={onGoogleSignIn}
          onAuthSuccess={(signedInUser) => {
            onAuthSuccess?.(signedInUser);
            onClose();
          }}
        />
      </div>
    </div>
  );
}
