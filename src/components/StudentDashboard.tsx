import { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Users,
  Clock,
  Ticket as TicketIcon,
  ArrowRight,
  X,
  CheckCircle2,
  Bell,
  BellRing,
  LogIn,
  LogOut,
  AlertCircle,
  MailCheck,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ServiceCentreId,
  calculateWaitMinutes,
  formatWaitTime,
} from '../lib/queue';
import { FirestoreCentreDoc } from '../lib/firestoreQueue';
import { getCentreIcon } from '../lib/centreIcons';
import { formatAuthError, resendVerification } from '../lib/authHelpers';
import {
  BrowserNotificationStatus,
  COUNTDOWN_THRESHOLD,
  ComputedTicketStatus,
  QueueAlertItem,
  getNotificationSupportContext,
} from '../lib/notifications';

interface StudentDashboardProps {
  centres: FirestoreCentreDoc[];
  centresLoading: boolean;
  activeStatuses: ComputedTicketStatus[];
  user: User | null;
  emailVerified: boolean;
  authLoading: boolean;
  studentName: string;
  busyCentreId: string | null;
  actionError: string | null;
  lastServedBanner: {
    centreId: ServiceCentreId;
    ticketNumber: string;
    centreName: string;
  } | null;
  queueAlerts: QueueAlertItem[];
  soundEnabled: boolean;
  browserNotifStatus: BrowserNotificationStatus;
  onToggleSound: () => void;
  onEnableBrowserAlerts: () => Promise<void>;
  onDismissAlert: (alertId: string) => void;
  onClearAlerts: () => void;
  onOpenAuthModal: () => void;
  onRefreshVerification: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onStudentNameChange: (name: string) => void;
  onJoinQueue: (centreId: ServiceCentreId) => Promise<void>;
  onCancelTicket: (centreId: ServiceCentreId, ticketId: string) => Promise<void>;
  onDismissBanner: () => void;
  onGoToStaff: () => void;
}

export function StudentDashboard({
  centres,
  centresLoading,
  activeStatuses,
  user,
  emailVerified,
  authLoading,
  studentName,
  busyCentreId,
  actionError,
  lastServedBanner,
  queueAlerts,
  soundEnabled,
  browserNotifStatus,
  onToggleSound,
  onEnableBrowserAlerts,
  onDismissAlert,
  onClearAlerts,
  onOpenAuthModal,
  onRefreshVerification,
  onSignOut,
  onStudentNameChange,
  onJoinQueue,
  onCancelTicket,
  onDismissBanner,
  onGoToStaff,
}: StudentDashboardProps) {
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const supportCtx = getNotificationSupportContext();

  const getCentreTicketStatus = (centreId: string): ComputedTicketStatus | null =>
    activeStatuses.find((s) => s.centre.id === centreId) ?? null;

  return (
    <div className="space-y-8">
      {/* Student Account Bar */}
      <div className="bg-white rounded-xl border border-zinc-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {authLoading ? (
          <div className="text-xs text-zinc-500">Checking sign-in status...</div>
        ) : user ? (
          <>
            <div className="text-xs sm:text-sm text-zinc-700">
              Signed in as{' '}
              <span className="font-semibold text-[#1E1035]">
                {user.displayName || user.email}
              </span>
              {user.email && (
                <span className="text-zinc-500"> · {user.email}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-[#1E1035] px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </>
        ) : (
          <>
            <div className="text-xs sm:text-sm text-zinc-600">
              Sign in with Email or Google to claim a ticket and track your live queue position across devices.
            </div>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          </>
        )}
      </div>

      {/* Email Verification Prompt for Unverified Email/Password Users */}
      {user && !emailVerified && (
        <div
          role="status"
          className="bg-white border border-violet-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <MailCheck className="w-5 h-5 text-[#6D28D9] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#1E1035]">
                Verify your email address to join queues
              </div>
              <p className="text-xs text-zinc-600">
                {verifyNotice ||
                  `We sent a verification link to ${user.email}. Click the link in your inbox, then press Refresh.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={verifyBusy}
              onClick={async () => {
                setVerifyBusy(true);
                setVerifyNotice(null);
                try {
                  const ok = await onRefreshVerification();
                  if (!ok) {
                    setVerifyNotice('Still waiting on verification. Click the link in your inbox first.');
                  }
                } finally {
                  setVerifyBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{verifyBusy ? 'Checking...' : "I've Verified — Refresh"}</span>
            </button>
            <button
              type="button"
              disabled={verifyBusy}
              onClick={async () => {
                setVerifyBusy(true);
                try {
                  await resendVerification(user);
                  setVerifyNotice(`Verification link re-sent to ${user.email}.`);
                } catch (err) {
                  setVerifyNotice(formatAuthError(err));
                } finally {
                  setVerifyBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <span>Resend Email</span>
            </button>
          </div>
        </div>
      )}

      {/* Action Error Alert */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-xl px-5 py-4 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Served Confirmation Banner */}
      {lastServedBanner && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-violet-200 rounded-xl px-6 py-4 shadow-sm"
        >
          <div className="flex items-start sm:items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-sm text-zinc-700">
              Ticket{' '}
              <span className="font-mono font-semibold text-[#1E1035]">
                {lastServedBanner.ticketNumber}
              </span>{' '}
              at <span className="font-semibold text-[#1E1035]">{lastServedBanner.centreName}</span>{' '}
              has been marked as served. Thank you for using QueueLess.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissBanner}
            aria-label="Dismiss notification"
            className="self-end sm:self-center inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-[#1E1035] px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Dismiss</span>
          </button>
        </div>
      )}

      {/* Queue Alert Preferences Bar */}
      <div className="bg-white rounded-xl border border-zinc-200 px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-zinc-600">
          <Bell className="w-4 h-4 text-[#6D28D9] shrink-0" />
          <span>
            Live countdown alerts start automatically from the{' '}
            <span className="font-semibold text-[#1E1035]">#{COUNTDOWN_THRESHOLD}th person</span>{' '}
            down to your turn.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'bg-violet-50 border-violet-200 text-[#6D28D9]'
                : 'bg-zinc-100 border-zinc-200 text-zinc-600 hover:text-[#1E1035]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundEnabled ? 'Sound On' : 'Sound Muted'}</span>
          </button>

          {browserNotifStatus === 'granted' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Browser Alerts On</span>
            </span>
          ) : browserNotifStatus === 'default' && !supportCtx.isInIframe ? (
            <button
              type="button"
              onClick={() => void onEnableBrowserAlerts()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Enable Browser Alerts</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-100 text-zinc-600">
              <span>
                {supportCtx.isIOSNonStandalone
                  ? 'iPhone: tap Share → Add to Home Screen for pop-ups'
                  : supportCtx.isInIframe
                    ? 'Open in standalone browser tab for pop-up alerts'
                    : browserNotifStatus === 'denied'
                      ? 'Pop-ups blocked in browser settings · In-app & sound active'
                      : 'In-app & sound alerts active'}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Live Position Shift Notifications Stack */}
      {queueAlerts.length > 0 && (
        <section aria-live="polite" aria-label="Queue position alerts" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1E1035]">Live Position Updates</span>
            {queueAlerts.length > 1 && (
              <button
                type="button"
                onClick={onClearAlerts}
                className="text-xs font-semibold text-zinc-500 hover:text-[#1E1035] cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="space-y-2">
            {queueAlerts.map((alert) => {
              const isCalledAlert = alert.kind === 'called';
              const isNextAlert = alert.kind === 'next';
              return (
                <div
                  key={alert.id}
                  className={`rounded-xl border px-5 py-3.5 flex items-start sm:items-center justify-between gap-4 shadow-xs ${
                    isCalledAlert
                      ? 'bg-[#1E1035] text-white border-[#6D28D9]'
                      : isNextAlert
                        ? 'bg-violet-50 text-[#1E1035] border-violet-300'
                        : 'bg-white text-[#1E1035] border-violet-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <BellRing
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isCalledAlert ? 'text-emerald-400' : 'text-[#6D28D9]'
                      }`}
                    />
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold leading-snug">{alert.title}</div>
                      <p
                        className={`text-xs ${
                          isCalledAlert ? 'text-purple-200/85' : 'text-zinc-600'
                        }`}
                      >
                        {alert.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDismissAlert(alert.id)}
                    aria-label="Dismiss position alert"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                      isCalledAlert
                        ? 'text-purple-200 hover:text-white hover:bg-white/10'
                        : 'text-zinc-400 hover:text-[#1E1035] hover:bg-zinc-100'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Tickets Summary Section */}
      {activeStatuses.length > 0 && (
        <section id="active-tickets" aria-labelledby="active-tickets-heading" className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2
              id="active-tickets-heading"
              className="text-lg font-bold tracking-tight text-[#1E1035]"
            >
              Your Active {activeStatuses.length === 1 ? 'Ticket' : 'Tickets'}
            </h2>
            <p className="text-xs text-zinc-500">
              Live position updates automatically as students are served
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {activeStatuses.map((statusItem) => {
              const isCalled = statusItem.status === 'called';
              const isBusy = busyCentreId === statusItem.centre.id;
              return (
                <div
                  key={statusItem.ticket.id}
                  className="bg-[#1E1035] text-white rounded-xl p-6 shadow-sm flex flex-col justify-between gap-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-violet-300 font-medium">
                        {isCalled ? (
                          <>
                            <BellRing className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Called to counter now</span>
                          </>
                        ) : (
                          <>
                            <TicketIcon className="w-3.5 h-3.5" />
                            <span>Active Queue Ticket</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{statusItem.ticket.studentName}</span>
                      </div>
                      <h3 className="text-xl font-bold text-white tracking-tight">
                        {statusItem.centre.name}
                      </h3>
                      <p className="text-xs text-purple-200/75">{statusItem.centre.location}</p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs text-purple-200/60">Ticket Number</div>
                      <div className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
                        {statusItem.ticket.ticketNumber}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
                    <div>
                      <div className="text-xs text-purple-200/60">Queue Position</div>
                      <div className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                        {isCalled ? 'Next' : `#${statusItem.queuePosition}`}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-purple-200/60">People Ahead</div>
                      <div className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                        {statusItem.peopleAhead}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-purple-200/60">Est. Wait Time</div>
                      <div className="mt-1 font-mono text-xl font-bold tabular-nums text-violet-300">
                        {isCalled ? 'Now' : formatWaitTime(statusItem.estimatedWaitMinutes)}
                      </div>
                    </div>
                  </div>

                  {/* 10-Person Countdown Strip */}
                  {isCalled || statusItem.queuePosition <= COUNTDOWN_THRESHOLD ? (
                    <div className="space-y-2 pt-3 border-t border-white/10">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-violet-200">
                          {isCalled
                            ? 'Called to counter now'
                            : statusItem.queuePosition === 1
                              ? 'Countdown: You are next (#1)'
                              : `10-person countdown active · #${statusItem.queuePosition} of ${COUNTDOWN_THRESHOLD}`}
                        </span>
                        <span className="font-mono tabular-nums text-violet-300">
                          {isCalled
                            ? 'Now'
                            : `${statusItem.peopleAhead} ${statusItem.peopleAhead === 1 ? 'person' : 'people'} ahead`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isCalled || statusItem.queuePosition === 1
                              ? 'bg-emerald-400'
                              : 'bg-violet-400'
                          } ${
                            isCalled
                              ? 'w-full'
                              : ({
                                  1: 'w-full',
                                  2: 'w-[90%]',
                                  3: 'w-[80%]',
                                  4: 'w-[70%]',
                                  5: 'w-[60%]',
                                  6: 'w-[50%]',
                                  7: 'w-[40%]',
                                  8: 'w-[30%]',
                                  9: 'w-[20%]',
                                  10: 'w-[10%]',
                                }[statusItem.queuePosition] ?? 'w-[10%]')
                          }`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-white/10 text-xs text-purple-200/70">
                      Countdown alerts will begin automatically at position #{COUNTDOWN_THRESHOLD} (
                      {statusItem.queuePosition - COUNTDOWN_THRESHOLD} spots away).
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-4 pt-2">
                    <span className="text-xs text-purple-200/75">
                      {isCalled
                        ? 'Please proceed to the service counter immediately.'
                        : `Avg. ${statusItem.centre.avgServiceTimeMinutes} min per student`}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onCancelTicket(statusItem.centre.id, statusItem.ticket.id)
                      }
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-white/10 hover:bg-red-600 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{isBusy ? 'Cancelling...' : 'Cancel Ticket'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Service Centres Section */}
      <section id="service-centres" aria-labelledby="centres-heading" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 id="centres-heading" className="text-xl font-bold tracking-tight text-[#1E1035]">
              Campus Service Centres
            </h2>
            <p className="text-sm text-zinc-600">
              Select a service centre below to join the queue remotely and get your ticket number.
            </p>
          </div>

          <div className="w-full md:w-72">
            <label
              htmlFor="student-name-input"
              className="block text-xs font-medium text-zinc-600 mb-1.5"
            >
              Display Name on Ticket (optional)
            </label>
            <input
              id="student-name-input"
              type="text"
              value={studentName}
              onChange={(e) => onStudentNameChange(e.target.value)}
              placeholder={user?.displayName || 'FUTMINNA Student'}
              maxLength={40}
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
            />
          </div>
        </div>

        {centresLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-xl border border-zinc-200/90 p-6 h-72 animate-pulse"
              />
            ))}
          </div>
        ) : centres.length === 0 ? (
          <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center space-y-3">
            <h3 className="text-base font-bold text-[#1E1035]">
              Campus queues are awaiting staff initialization
            </h3>
            <p className="text-sm text-zinc-600 max-w-md mx-auto">
              An authorized FUTMINNA staff member needs to sign in once on the Staff Dashboard to
              publish the Main Cafeteria, School Clinic, and ICT Centre queues.
            </p>
            <button
              type="button"
              onClick={onGoToStaff}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors cursor-pointer"
            >
              <span>Go to Staff Console</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {centres.map((centre) => {
              const Icon = getCentreIcon(centre.iconKey);
              const peopleWaiting = centre.waitingOrder.length;
              const estWaitForNewJoiner = calculateWaitMinutes(
                peopleWaiting,
                centre.avgServiceTimeMinutes
              );
              const myTicketStatus = getCentreTicketStatus(centre.id);
              const isBusy = busyCentreId === centre.id;

              return (
                <article
                  key={centre.id}
                  className="bg-white rounded-xl border border-zinc-200/90 shadow-sm p-6 flex flex-col justify-between gap-6 transition-shadow hover:shadow-md"
                >
                  <div className="space-y-4">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-lg bg-[#1E1035] text-white flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-[#1E1035] leading-snug">
                            {centre.name}
                          </h3>
                          <p className="text-xs text-zinc-500 mt-0.5">{centre.location}</p>
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-zinc-600 leading-relaxed">{centre.description}</p>

                    {/* Clean unboxed metadata */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                      <span>Open {centre.hours}</span>
                      <span aria-hidden="true">·</span>
                      <span>{centre.avgServiceTimeMinutes} min avg service</span>
                      {centre.nowServing && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-medium text-[#1E1035]">
                            Serving {centre.nowServing.ticketNumber}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Queue Metrics */}
                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-zinc-100">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                          <Users className="w-3.5 h-3.5 text-zinc-400" />
                          <span>People Waiting</span>
                        </div>
                        <div className="mt-1 font-mono text-2xl font-bold text-[#1E1035] tabular-nums">
                          {peopleWaiting}
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                          <Clock className="w-3.5 h-3.5 text-zinc-400" />
                          <span>Est. Wait Time</span>
                        </div>
                        <div className="mt-1 font-mono text-2xl font-bold text-[#6D28D9] tabular-nums">
                          {formatWaitTime(estWaitForNewJoiner)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Footer or Active Ticket Details */}
                  <div className="pt-4 border-t border-zinc-100">
                    {myTicketStatus ? (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs text-zinc-500">Your Ticket</div>
                            <div className="font-mono text-lg font-bold text-[#1E1035] tabular-nums">
                              {myTicketStatus.ticket.ticketNumber}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs text-zinc-500">
                              {myTicketStatus.status === 'called' ? 'Status' : 'Position / Ahead'}
                            </div>
                            <div className="font-mono text-sm font-semibold text-[#6D28D9] tabular-nums">
                              {myTicketStatus.status === 'called'
                                ? 'Now Serving'
                                : `#${myTicketStatus.queuePosition} · ${myTicketStatus.peopleAhead} ahead · ${formatWaitTime(
                                    myTicketStatus.estimatedWaitMinutes
                                  )}`}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void onCancelTicket(centre.id, myTicketStatus.ticket.id)
                          }
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                        >
                          <X className="w-4 h-4" />
                          <span>{isBusy ? 'Cancelling...' : 'Cancel Ticket'}</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onJoinQueue(centre.id)}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-50 rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]"
                      >
                        <span>
                          {isBusy
                            ? 'Joining...'
                            : user
                              ? 'Join Queue'
                              : 'Sign in & Join Queue'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
