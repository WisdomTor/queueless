import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  UserCheck,
  BellRing,
  CheckCircle2,
  Users,
  Clock,
  Inbox,
  Plus,
  ArrowLeft,
  AlertCircle,
  Lock,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  UserPlus,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { AuthForm } from './AuthPanel';
import { formatAuthError, resendVerification } from '../lib/authHelpers';
import {
  CentreIconKey,
  NewServiceCentreInput,
  ServiceCentreId,
  calculateWaitMinutes,
  formatTimeShort,
  formatWaitTime,
  suggestTicketPrefix,
} from '../lib/queue';
import {
  FirestoreCentreDoc,
  FirestoreTicketDoc,
  StaffMemberDoc,
  addStaffMember,
  fetchTicketDetailsMap,
  removeStaffMember,
  subscribeToStaffMembers,
  timestampToIso,
} from '../lib/firestoreQueue';
import { CENTRE_ICON_OPTIONS, getCentreIcon } from '../lib/centreIcons';

interface StaffDashboardProps {
  centres: FirestoreCentreDoc[];
  centresLoading: boolean;
  user: User | null;
  emailVerified: boolean;
  authLoading: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  staffCheckLoading: boolean;
  busyAction: boolean;
  onSignIn: () => Promise<User | null>;
  onSignOut: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onBackToStudent: () => void;
  onCallNext: (centreId: ServiceCentreId) => Promise<void>;
  onMarkAsServed: (centreId: ServiceCentreId) => Promise<void>;
  onAddLocation: (
    input: NewServiceCentreInput
  ) => Promise<{ newCentreId?: ServiceCentreId; error?: string }>;
  onDeleteLocation: (centre: FirestoreCentreDoc) => Promise<void>;
  onSeedDemo: () => Promise<void>;
}

type StaffSubView = 'queues' | 'add-location' | 'staff-access';

export function StaffDashboard({
  centres,
  centresLoading,
  user,
  emailVerified,
  authLoading,
  isStaff,
  isAdmin,
  staffCheckLoading,
  busyAction,
  onSignIn,
  onSignOut,
  onRefreshVerification,
  onBackToStudent,
  onCallNext,
  onMarkAsServed,
  onAddLocation,
  onDeleteLocation,
  onSeedDemo,
}: StaffDashboardProps) {
  const [subView, setSubView] = useState<StaffSubView>('queues');
  const [selectedCentreId, setSelectedCentreId] = useState<ServiceCentreId>('cafeteria');
  const [ticketDetails, setTicketDetails] = useState<Record<string, FirestoreTicketDoc>>({});
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [confirmDeleteCentre, setConfirmDeleteCentre] = useState<FirestoreCentreDoc | null>(null);
  const [deletingLocation, setDeletingLocation] = useState(false);

  // Add Location form state (staff-only)
  const [name, setName] = useState('');
  const [ticketPrefix, setTicketPrefix] = useState('');
  const [prefixTouched, setPrefixTouched] = useState(false);
  const [avgServiceTimeMinutes, setAvgServiceTimeMinutes] = useState('5');
  const [location, setLocation] = useState('');
  const [hours, setHours] = useState('08:00 – 17:00');
  const [description, setDescription] = useState('');
  const [iconKey, setIconKey] = useState<CentreIconKey>('building');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingLocation, setSubmittingLocation] = useState(false);

  // Admin-only Staff Access management
  const [staffMembers, setStaffMembers] = useState<StaffMemberDoc[]>([]);
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [staffFormError, setStaffFormError] = useState<string | null>(null);

  const activeCentre =
    centres.find((c) => c.id === selectedCentreId) ?? centres[0] ?? null;

  // Fetch ticket details (studentName, createdAt) for the active centre's queue
  useEffect(() => {
    if (!isStaff || !activeCentre) {
      return;
    }
    const ids = [
      ...(activeCentre.nowServing ? [activeCentre.nowServing.ticketId] : []),
      ...activeCentre.waitingOrder.map((s) => s.ticketId),
    ];
    if (ids.length === 0) {
      setTicketDetails({});
      return;
    }
    let cancelled = false;
    void fetchTicketDetailsMap(ids).then((map) => {
      if (!cancelled) {
        setTicketDetails(map);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isStaff, activeCentre]);

  // Subscribe to authorized staff list when Admin is viewing Staff Access
  useEffect(() => {
    if (!isAdmin) return;
    const unsubscribe = subscribeToStaffMembers(setStaffMembers);
    return () => unsubscribe();
  }, [isAdmin]);

  // 1. Auth / Role Loading Gate
  if (authLoading || staffCheckLoading) {
    return (
      <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center space-y-3 max-w-lg mx-auto my-8">
        <div className="w-10 h-10 rounded-lg bg-zinc-100 mx-auto animate-pulse" />
        <p className="text-sm font-medium text-zinc-600">Verifying FUTMINNA staff access...</p>
      </div>
    );
  }

  // 2. Unauthenticated Gate
  if (!user) {
    return (
      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-7 sm:p-9 max-w-md mx-auto my-6 space-y-6">
        <div className="text-center space-y-2.5">
          <div className="w-12 h-12 rounded-xl bg-[#1E1035] text-white flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold text-[#1E1035]">Staff Sign-In Required</h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Sign in with your authorized FUTMINNA staff email &amp; password or Google account to
            access the Staff Queue Console.
          </p>
        </div>

        <AuthForm
          onGoogleSignIn={onSignIn}
          reviewerDemo={{
            email: 'stuffworks101@gmail.com',
            password: 'helloworld123',
          }}
        />

        <div className="pt-2 border-t border-zinc-100 text-center">
          <button
            type="button"
            onClick={onBackToStudent}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#1E1035] py-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Student Portal</span>
          </button>
        </div>
      </div>
    );
  }

  // 2.5 Email Verification Gate (for Email/Password accounts not yet verified)
  if (!emailVerified) {
    const handleResend = async () => {
      setVerifyBusy(true);
      setVerifyMessage(null);
      try {
        await resendVerification(user);
        setVerifyMessage({
          type: 'info',
          text: `Verification email sent to ${user.email}. Click the link in your inbox, then press Refresh.`,
        });
      } catch (err) {
        setVerifyMessage({
          type: 'error',
          text: formatAuthError(err),
        });
      } finally {
        setVerifyBusy(false);
      }
    };

    const handleCheckVerified = async () => {
      setVerifyBusy(true);
      setVerifyMessage(null);
      try {
        const verified = await onRefreshVerification();
        if (!verified) {
          setVerifyMessage({
            type: 'error',
            text: 'Your email is not verified yet. Please click the verification link in your inbox first.',
          });
        }
      } finally {
        setVerifyBusy(false);
      }
    };

    return (
      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-8 sm:p-10 max-w-lg mx-auto my-6 space-y-6 text-center">
        <div className="w-12 h-12 rounded-xl bg-[#1E1035] text-white flex items-center justify-center mx-auto">
          <MailCheck className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-[#1E1035]">Verify Your Email Address</h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            You are signed in as{' '}
            <span className="font-semibold text-[#1E1035]">{user.email}</span>. For security,
            Firestore requires a verified email before granting Staff Console access.
          </p>
        </div>

        {verifyMessage && (
          <div
            role={verifyMessage.type === 'error' ? 'alert' : 'status'}
            className={`text-left text-xs p-3.5 rounded-lg border ${
              verifyMessage.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-violet-50 border-violet-200 text-[#1E1035]'
            }`}
          >
            {verifyMessage.text}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <button
            type="button"
            disabled={verifyBusy}
            onClick={() => void handleCheckVerified()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{verifyBusy ? 'Checking...' : "I've Verified — Refresh"}</span>
          </button>
          <button
            type="button"
            disabled={verifyBusy}
            onClick={() => void handleResend()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Resend Email</span>
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-zinc-600 hover:text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  // 3. Authenticated Non-Staff Gate
  if (!isStaff) {
    return (
      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-8 sm:p-10 max-w-lg mx-auto my-6 space-y-6 text-center">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-[#1E1035]">Staff Authorization Required</h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            You are signed in as{' '}
            <span className="font-semibold text-[#1E1035]">{user.email}</span>, which is not on
            the authorized FUTMINNA staff roster. Ask the system administrator to add your email
            to grant Staff Console access.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onBackToStudent}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Go to Student Portal</span>
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  const resetForm = () => {
    setName('');
    setTicketPrefix('');
    setPrefixTouched(false);
    setAvgServiceTimeMinutes('5');
    setLocation('');
    setHours('08:00 – 17:00');
    setDescription('');
    setIconKey('building');
    setFormError(null);
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (!prefixTouched) {
      setTicketPrefix(value.trim() ? suggestTicketPrefix(value) : '');
    }
    if (formError) setFormError(null);
  };

  const handlePrefixChange = (value: string) => {
    setPrefixTouched(true);
    setTicketPrefix(value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5));
    if (formError) setFormError(null);
  };

  const handleSubmitLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingLocation(true);
    const result = await onAddLocation({
      name,
      ticketPrefix,
      avgServiceTimeMinutes: Number(avgServiceTimeMinutes),
      location,
      hours,
      description,
      iconKey,
    });
    setSubmittingLocation(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    if (result.newCentreId) {
      setSelectedCentreId(result.newCentreId);
    }
    resetForm();
    setSubView('queues');
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffFormError(null);
    const res = await addStaffMember(newStaffEmail, newStaffName, user);
    if (res.error) {
      setStaffFormError(res.error);
      return;
    }
    setNewStaffEmail('');
    setNewStaffName('');
  };

  // Staff-only Add Location Sub-view
  if (subView === 'add-location') {
    const PreviewIcon = getCentreIcon(iconKey);
    const previewName = name.trim() || 'New Service Centre';
    const previewPrefix = ticketPrefix.trim() || 'LOC';
    const previewAvg = Math.max(1, Math.round(Number(avgServiceTimeMinutes) || 5));

    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#1E1035]">
              Add Campus Location
            </h2>
            <p className="text-sm text-zinc-600">
              Staff-only setup. New locations immediately get their own queue and appear for students.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setSubView('queues');
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#1E1035] bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Queues</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSubmitLocation(e)}
            className="lg:col-span-7 bg-white rounded-xl border border-zinc-200 shadow-sm p-6 space-y-5"
          >
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="location-name"
                  className="block text-xs font-semibold text-zinc-700 mb-1.5"
                >
                  Location Name
                </label>
                <input
                  id="location-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g., Campus Library Desk"
                  maxLength={50}
                  className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="location-prefix"
                  className="block text-xs font-semibold text-zinc-700 mb-1.5"
                >
                  Ticket Prefix
                </label>
                <input
                  id="location-prefix"
                  type="text"
                  required
                  value={ticketPrefix}
                  onChange={(e) => handlePrefixChange(e.target.value)}
                  placeholder="LIB"
                  maxLength={5}
                  className="w-full px-3.5 py-2.5 min-h-[42px] text-sm font-mono uppercase bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="location-building"
                  className="block text-xs font-semibold text-zinc-700 mb-1.5"
                >
                  Building / Room
                </label>
                <input
                  id="location-building"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g., Central Library, Ground Floor"
                  maxLength={60}
                  className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="location-avg-time"
                    className="block text-xs font-semibold text-zinc-700 mb-1.5"
                  >
                    Avg. Service (min)
                  </label>
                  <input
                    id="location-avg-time"
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={avgServiceTimeMinutes}
                    onChange={(e) => {
                      setAvgServiceTimeMinutes(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full px-3.5 py-2.5 min-h-[42px] text-sm font-mono tabular-nums bg-white border border-zinc-200 rounded-lg text-[#1E1035] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="location-hours"
                    className="block text-xs font-semibold text-zinc-700 mb-1.5"
                  >
                    Hours
                  </label>
                  <input
                    id="location-hours"
                    type="text"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                    placeholder="08:00 – 17:00"
                    maxLength={25}
                    className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="location-description"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                Service Description
              </label>
              <input
                id="location-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Book loans, study room reservations, and printing support."
                maxLength={120}
                className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-zinc-700 mb-2">
                Location Icon
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {CENTRE_ICON_OPTIONS.map((option) => {
                  const OptionIcon = option.Icon;
                  const active = iconKey === option.key;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setIconKey(option.key)}
                      className={`flex items-center gap-2 px-3 py-2.5 min-h-[40px] rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1E1035] text-white border-[#1E1035]'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300'
                      }`}
                    >
                      <OptionIcon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setSubView('queues');
                }}
                className="px-4 py-2.5 min-h-[44px] text-sm font-semibold text-zinc-600 hover:text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingLocation}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]"
              >
                <Plus className="w-4 h-4" />
                <span>{submittingLocation ? 'Creating...' : 'Create Location'}</span>
              </button>
            </div>
          </form>

          {/* Right Column: Live Card Preview & Existing Prefixes */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-6 space-y-4">
              <div className="text-xs font-semibold text-zinc-500">Student Card Preview</div>
              <div className="pt-3 border-t border-zinc-100 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-lg bg-[#1E1035] text-white flex items-center justify-center shrink-0">
                    <PreviewIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-bold text-[#1E1035] truncate">
                      {previewName}
                    </div>
                    <div className="text-xs text-zinc-500 truncate">
                      {location.trim() || 'Campus Building / Room'}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-zinc-600">
                  {description.trim() || 'Campus student service desk.'}
                </p>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                  <span>Open {hours.trim() || '08:00 – 17:00'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{previewAvg} min avg service</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#1E1035]">
                    First ticket {previewPrefix}-101
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-zinc-200 shadow-sm p-6 space-y-3">
              <div className="text-xs font-semibold text-zinc-500">
                Active Locations ({centres.length})
              </div>
              <div className="divide-y divide-zinc-100">
                {centres.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium text-[#1E1035] truncate">{item.name}</div>
                      <div className="font-mono text-xs font-semibold text-zinc-500 whitespace-nowrap">
                        {item.ticketPrefix} · {item.avgServiceTimeMinutes}m avg · {item.waitingOrder.length} waiting
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={busyAction || deletingLocation}
                        onClick={() => setConfirmDeleteCentre(item)}
                        aria-label={`Delete ${item.name}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {isAdmin && confirmDeleteCentre && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-location-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#130924]/60 backdrop-blur-xs"
          >
            <div className="bg-white rounded-xl border border-zinc-200 shadow-xl w-full max-w-md p-6 space-y-4">
              <div className="space-y-1.5">
                <h3 id="delete-location-title" className="text-lg font-bold text-[#1E1035]">
                  Delete {confirmDeleteCentre.name}?
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  This permanently removes this service centre and clears its{' '}
                  <span className="font-semibold text-[#1E1035]">
                    {confirmDeleteCentre.waitingOrder.length +
                      (confirmDeleteCentre.nowServing ? 1 : 0)}{' '}
                    active ticket(s)
                  </span>{' '}
                  from Firestore. This action cannot be undone.
                </p>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deletingLocation}
                  onClick={() => setConfirmDeleteCentre(null)}
                  className="px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingLocation}
                  onClick={async () => {
                    const target = confirmDeleteCentre;
                    setDeletingLocation(true);
                    try {
                      await onDeleteLocation(target);
                      const remaining = centres.filter((c) => c.id !== target.id);
                      if (selectedCentreId === target.id) {
                        setSelectedCentreId(remaining[0]?.id ?? '');
                      }
                      setConfirmDeleteCentre(null);
                    } finally {
                      setDeletingLocation(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{deletingLocation ? 'Deleting...' : 'Delete Location'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Admin-only Staff Access Management Sub-view
  if (subView === 'staff-access' && isAdmin) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#1E1035]">
              Authorized Staff Roster
            </h2>
            <p className="text-sm text-zinc-600">
              Add FUTMINNA staff Google accounts allowed to access the Staff Console and manage queues.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubView('queues')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#1E1035] bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Queues</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleAddStaff(e)}
            className="lg:col-span-5 bg-white rounded-xl border border-zinc-200 shadow-sm p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[#1E1035]">Authorize Staff Email</h3>

            {staffFormError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{staffFormError}</span>
              </div>
            )}

            <div>
              <label htmlFor="staff-email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Staff Google Email
              </label>
              <input
                id="staff-email"
                type="email"
                required
                value={newStaffEmail}
                onChange={(e) => setNewStaffEmail(e.target.value)}
                placeholder="staff.name@futminna.edu.ng"
                className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            <div>
              <label htmlFor="staff-name" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Staff Name / Unit
              </label>
              <input
                id="staff-name"
                type="text"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="e.g., Dr. Bello (Clinic)"
                className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Grant Staff Access</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-xl border border-zinc-200 shadow-sm p-6 space-y-4">
            <h3 className="text-base font-bold text-[#1E1035]">
              Authorized Accounts ({staffMembers.length + 1})
            </h3>
            <div className="divide-y divide-zinc-100">
              <div className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#1E1035]">{user.email}</div>
                  <div className="text-xs text-zinc-500">Primary Administrator</div>
                </div>
                <span className="text-xs font-semibold text-[#6D28D9]">Admin</span>
              </div>

              {staffMembers.map((member) => (
                <div key={member.email} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1E1035] truncate">
                      {member.email}
                    </div>
                    <div className="text-xs text-zinc-500 truncate">{member.displayName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeStaffMember(member.email)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Authenticated Staff Bar */}
      <div className="bg-white rounded-xl border border-zinc-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-zinc-700">
          Staff session:{' '}
          <span className="font-semibold text-[#1E1035]">{user.email}</span>
          {isAdmin && <span className="text-[#6D28D9] font-semibold"> · Admin</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubView('staff-access')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E1035] px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Manage Staff</span>
            </button>
          )}
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void onSeedDemo()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E1035] px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{centres.length === 0 ? 'Initialize Demo Queues' : 'Reset Demo'}</span>
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#1E1035] px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Centre Selector Strip */}
      <section aria-label="Select service centre queue" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#1E1035]">
              Staff Queue Console
            </h2>
            <p className="text-sm text-zinc-600">
              Call the next student in line, mark tickets as served, or add a new campus location.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setSubView('add-location');
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Location</span>
          </button>
        </div>

        {centresLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-white rounded-xl border border-zinc-200 animate-pulse" />
            ))}
          </div>
        ) : centres.length === 0 ? (
          <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center space-y-4">
            <h3 className="text-base font-bold text-[#1E1035]">
              No service centres in Firestore yet
            </h3>
            <p className="text-sm text-zinc-600 max-w-md mx-auto">
              Initialize the default FUTMINNA service centres (Main Cafeteria, School Clinic, ICT
              Centre) with sample student queues, or add a custom location above.
            </p>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void onSeedDemo()}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{busyAction ? 'Initializing...' : 'Initialize Demo Queues'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {centres.map((item) => {
              const Icon = getCentreIcon(item.iconKey);
              const isSelected = activeCentre?.id === item.id;
              const totalEstWait = calculateWaitMinutes(
                item.waitingOrder.length,
                item.avgServiceTimeMinutes
              );

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedCentreId(item.id)}
                  className={`text-left rounded-xl p-5 border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9] ${
                    isSelected
                      ? 'bg-[#1E1035] text-white border-[#1E1035] shadow-sm'
                      : 'bg-white text-[#1E1035] border-zinc-200 hover:border-zinc-300 shadow-xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-[#6D28D9] text-white' : 'bg-zinc-100 text-[#1E1035]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{item.name}</div>
                        <div
                          className={`text-xs truncate ${
                            isSelected ? 'text-purple-200/75' : 'text-zinc-500'
                          }`}
                        >
                          {item.nowServing
                            ? `Serving ${item.nowServing.ticketNumber}`
                            : 'Counter ready'}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-xl font-bold tabular-nums">
                        {item.waitingOrder.length}
                      </div>
                      <div
                        className={`text-xs tabular-nums ${
                          isSelected ? 'text-violet-300' : 'text-zinc-500'
                        }`}
                      >
                        {formatWaitTime(totalEstWait)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Centre Management Grid */}
      {activeCentre && (() => {
        const ActiveIcon = getCentreIcon(activeCentre.iconKey);
        const waitingList = activeCentre.waitingOrder;
        const nowServingSlot = activeCentre.nowServing;
        const nowServingDetail = nowServingSlot ? ticketDetails[nowServingSlot.ticketId] : undefined;
        const canCallNext = waitingList.length > 0 && !busyAction;
        const canMarkServed = (nowServingSlot !== null || waitingList.length > 0) && !busyAction;

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Now Serving & Primary Controls */}
            <section
              aria-labelledby="now-serving-heading"
              className="lg:col-span-5 bg-white rounded-xl border border-zinc-200 shadow-sm p-6 space-y-6"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#1E1035] text-white flex items-center justify-center shrink-0">
                    <ActiveIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 id="now-serving-heading" className="text-base font-bold text-[#1E1035] truncate">
                      {activeCentre.name}
                    </h3>
                    <p className="text-xs text-zinc-500">
                      {activeCentre.avgServiceTimeMinutes} min avg service · {activeCentre.servedCount} served today
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={busyAction || deletingLocation}
                    onClick={() => setConfirmDeleteCentre(activeCentre)}
                    aria-label={`Delete ${activeCentre.name}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <div className="pt-5 border-t border-zinc-100 space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
                  <BellRing className="w-3.5 h-3.5 text-[#6D28D9]" />
                  <span>Now Serving at Counter</span>
                </div>

                {nowServingSlot ? (
                  <div className="pt-1 flex items-baseline justify-between gap-4">
                    <div>
                      <div className="font-mono text-3xl font-bold text-[#1E1035] tabular-nums">
                        {nowServingSlot.ticketNumber}
                      </div>
                      <div className="text-sm font-medium text-zinc-700 mt-1">
                        {nowServingDetail?.studentName || 'Student'}
                      </div>
                      {nowServingDetail?.createdAt && (
                        <div className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                          Joined at {formatTimeShort(timestampToIso(nowServingDetail.createdAt))}
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-[#6D28D9] whitespace-nowrap">
                      At Counter
                    </span>
                  </div>
                ) : (
                  <div className="py-3">
                    <div className="font-mono text-2xl font-bold text-zinc-300 tabular-nums">
                      ---
                    </div>
                    <p className="text-sm text-zinc-500 mt-1">
                      {waitingList.length > 0
                        ? `No ticket called yet. Click Call Next to bring ${waitingList[0].ticketNumber} to the counter.`
                        : 'No students currently waiting in this queue.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Primary Staff Actions */}
              <div className="pt-5 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void onCallNext(activeCentre.id)}
                  disabled={!canCallNext}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-zinc-200 disabled:text-zinc-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Call Next</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onMarkAsServed(activeCentre.id)}
                  disabled={!canMarkServed}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#1E1035] hover:bg-[#331D59] disabled:bg-zinc-200 disabled:text-zinc-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E1035]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mark as Served</span>
                </button>
              </div>

              <div className="pt-4 border-t border-zinc-100 grid grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <Users className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Waiting in Queue</span>
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#1E1035] tabular-nums">
                    {waitingList.length}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Backlog Wait</span>
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#6D28D9] tabular-nums">
                    {formatWaitTime(
                      calculateWaitMinutes(waitingList.length, activeCentre.avgServiceTimeMinutes)
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Right Column: Active Queue Table */}
            <section
              aria-labelledby="active-queue-heading"
              className="lg:col-span-7 bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden"
            >
              <div className="px-6 py-5 border-b border-zinc-100 flex items-center justify-between gap-4">
                <div>
                  <h3 id="active-queue-heading" className="text-base font-bold text-[#1E1035]">
                    Active Queue — {activeCentre.name}
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    First-in, first-out order · Wait times update automatically
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#1E1035] tabular-nums whitespace-nowrap">
                  {waitingList.length} {waitingList.length === 1 ? 'person' : 'people'}
                </span>
              </div>

              {waitingList.length === 0 ? (
                <div className="px-6 py-14 text-center space-y-2">
                  <Inbox className="w-8 h-8 text-zinc-300 mx-auto" />
                  <p className="text-sm font-semibold text-[#1E1035]">Queue is currently empty</p>
                  <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                    Students who join the {activeCentre.name} queue from the Student Dashboard will
                    appear here in sequential order.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-100 text-xs font-semibold text-zinc-500 bg-zinc-50/70">
                        <th className="py-3 pl-6 pr-3 whitespace-nowrap">Pos</th>
                        <th className="py-3 px-3 whitespace-nowrap">Ticket</th>
                        <th className="py-3 px-3 whitespace-nowrap">Student</th>
                        <th className="py-3 px-3 whitespace-nowrap">Joined</th>
                        <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">Est. Wait</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-sm">
                      {waitingList.map((slot, index) => {
                        const position = index + 1;
                        const peopleAhead = index;
                        const estWait = calculateWaitMinutes(
                          peopleAhead,
                          activeCentre.avgServiceTimeMinutes
                        );
                        const detail = ticketDetails[slot.ticketId];
                        const isMine = detail?.ownerUid === user.uid;

                        return (
                          <tr
                            key={slot.ticketId}
                            className={`transition-colors ${
                              isMine ? 'bg-violet-50/70' : 'hover:bg-zinc-50/80'
                            }`}
                          >
                            <td className="py-3.5 pl-6 pr-3 font-mono font-semibold text-zinc-600 tabular-nums whitespace-nowrap">
                              #{position}
                            </td>
                            <td className="py-3.5 px-3 font-mono font-bold text-[#1E1035] tabular-nums whitespace-nowrap">
                              {slot.ticketNumber}
                            </td>
                            <td className="py-3.5 px-3 text-zinc-800 font-medium">
                              <span>{detail?.studentName || 'Loading...'}</span>
                              {isMine && (
                                <span className="ml-2 text-xs font-semibold text-[#6D28D9]">
                                  (Your ticket)
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 font-mono text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                              {detail?.createdAt
                                ? formatTimeShort(timestampToIso(detail.createdAt))
                                : '--:--'}
                            </td>
                            <td className="py-3.5 pl-3 pr-6 text-right font-mono font-semibold text-[#6D28D9] tabular-nums whitespace-nowrap">
                              {peopleAhead === 0 ? 'Next up (0 min)' : formatWaitTime(estWait)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {isAdmin && confirmDeleteCentre && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-location-queue-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#130924]/60 backdrop-blur-xs"
        >
          <div className="bg-white rounded-xl border border-zinc-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="space-y-1.5">
              <h3 id="delete-location-queue-title" className="text-lg font-bold text-[#1E1035]">
                Delete {confirmDeleteCentre.name}?
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                This permanently removes this service centre and clears its{' '}
                <span className="font-semibold text-[#1E1035]">
                  {confirmDeleteCentre.waitingOrder.length +
                    (confirmDeleteCentre.nowServing ? 1 : 0)}{' '}
                  active ticket(s)
                </span>{' '}
                from Firestore. This action cannot be undone.
              </p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingLocation}
                onClick={() => setConfirmDeleteCentre(null)}
                className="px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingLocation}
                onClick={async () => {
                  const target = confirmDeleteCentre;
                  setDeletingLocation(true);
                  try {
                    await onDeleteLocation(target);
                    const remaining = centres.filter((c) => c.id !== target.id);
                    if (selectedCentreId === target.id) {
                      setSelectedCentreId(remaining[0]?.id ?? '');
                    }
                    setConfirmDeleteCentre(null);
                  } finally {
                    setDeletingLocation(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{deletingLocation ? 'Deleting...' : 'Delete Location'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
