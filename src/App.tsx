import { useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { GraduationCap, MapPin, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { NewServiceCentreInput, ServiceCentreId } from './lib/queue';
import {
  FirestoreCentreDoc,
  FirestoreTicketDoc,
  callNextFirestore,
  cancelTicketFirestore,
  checkUserIsStaff,
  createCentreFirestore,
  deleteCentreFirestore,
  joinCentreQueueFirestore,
  markAsServedFirestore,
  seedDemoFirestore,
  subscribeToCentres,
  subscribeToMyTickets,
} from './lib/firestoreQueue';
import { LandingPage } from './components/LandingPage';
import { StudentDashboard } from './components/StudentDashboard';
import { StaffDashboard } from './components/StaffDashboard';
import { CampusMapAIView } from './components/CampusMapAIView';
import { AuthModal } from './components/AuthPanel';
import { refreshAuthUser } from './lib/authHelpers';
import {
  BrowserNotificationStatus,
  COUNTDOWN_THRESHOLD,
  QueueAlertItem,
  buildPositionShiftAlert,
  computeActiveTicketStatuses,
  getBrowserNotificationStatus,
  playQueueChime,
  registerNotificationServiceWorker,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
  unlockAudioContext,
} from './lib/notifications';

const DEFAULT_PAGE_TITLE = "QueueLess — Your time matters. Don't stand in line.";

type AppView = 'landing' | 'student' | 'staff' | 'map';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('landing');

  // Firebase Auth & Staff RBAC state
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [isStaff, setIsStaff] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [staffCheckLoading, setStaffCheckLoading] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingJoinCentreId, setPendingJoinCentreId] = useState<ServiceCentreId | null>(null);

  // Live Firestore collections
  const [centres, setCentres] = useState<FirestoreCentreDoc[]>([]);
  const [centresLoading, setCentresLoading] = useState(true);
  const [myTickets, setMyTickets] = useState<FirestoreTicketDoc[]>([]);

  // UI feedback states
  const [studentName, setStudentName] = useState('');
  const [busyCentreId, setBusyCentreId] = useState<string | null>(null);
  const [busyStaffAction, setBusyStaffAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastServedBanner, setLastServedBanner] = useState<{
    centreId: ServiceCentreId;
    ticketNumber: string;
    centreName: string;
  } | null>(null);
  const [queueAlerts, setQueueAlerts] = useState<QueueAlertItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('queueless_sound_alerts') !== 'false';
    } catch {
      return true;
    }
  });
  const [browserNotifStatus, setBrowserNotifStatus] = useState<BrowserNotificationStatus>(() =>
    getBrowserNotificationStatus()
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const prevTicketStatusRef = useRef<Map<string, string>>(new Map());
  const prevActivePosRef = useRef<Map<string, { position: number; status: 'waiting' | 'called' }>>(
    new Map()
  );
  const autoSeededRef = useRef(false);

  const activeStatuses = useMemo(
    () => computeActiveTicketStatuses(centres, myTickets),
    [centres, myTickets]
  );

  // 1. Subscribe to Firebase Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthLoading(false);
      setActionError(null);

      if (nextUser) {
        setStaffCheckLoading(true);
        const role = await checkUserIsStaff(nextUser);
        setIsStaff(role.isStaff);
        setIsAdmin(role.isAdmin);
        setStaffCheckLoading(false);
      } else {
        setIsStaff(false);
        setIsAdmin(false);
        setMyTickets([]);
        setQueueAlerts([]);
        prevTicketStatusRef.current.clear();
        prevActivePosRef.current.clear();
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Subscribe to public non-PII service centres
  useEffect(() => {
    const unsubscribe = subscribeToCentres(
      (data) => {
        setCentres(data);
        setCentresLoading(false);
      },
      () => {
        setCentresLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // 3. Subscribe to signed-in student's own tickets
  useEffect(() => {
    if (!user || !emailVerified) {
      setMyTickets([]);
      return;
    }
    const unsubscribe = subscribeToMyTickets(user.uid, (tickets) => {
      // Detect if an active ticket owned by this user just transitioned to 'served'
      for (const t of tickets) {
        const prevStatus = prevTicketStatusRef.current.get(t.id);
        if (
          (prevStatus === 'waiting' || prevStatus === 'called') &&
          t.status === 'served'
        ) {
          const matchedCentre = centres.find((c) => c.id === t.centreId);
          setLastServedBanner({
            centreId: t.centreId,
            ticketNumber: t.ticketNumber,
            centreName: matchedCentre?.name ?? t.centreId,
          });
        }
        prevTicketStatusRef.current.set(t.id, t.status);
      }
      setMyTickets(tickets);
    });
    return () => unsubscribe();
  }, [user, emailVerified, centres]);

  // 3.5 Detect position shifts inside the 10-person countdown and fire live alerts
  useEffect(() => {
    const activeIds = new Set(activeStatuses.map((s) => s.ticket.id));
    const newAlerts: QueueAlertItem[] = [];

    for (const item of activeStatuses) {
      const prev = prevActivePosRef.current.get(item.ticket.id);
      if (prev) {
        const alert = buildPositionShiftAlert(prev, item);
        if (alert) {
          newAlerts.push(alert);
        }
      }
      prevActivePosRef.current.set(item.ticket.id, {
        position: item.queuePosition,
        status: item.status,
      });
    }

    for (const oldId of Array.from(prevActivePosRef.current.keys())) {
      if (!activeIds.has(oldId)) {
        prevActivePosRef.current.delete(oldId);
      }
    }

    if (newAlerts.length > 0) {
      setQueueAlerts((prev) => {
        const filtered = prev.filter((a) => activeIds.has(a.ticketId));
        return [...newAlerts, ...filtered].slice(0, 4);
      });

      const priorityAlert =
        newAlerts.find((a) => a.kind === 'called') ??
        newAlerts.find((a) => a.kind === 'next') ??
        newAlerts[0];

      if (soundEnabled) {
        playQueueChime(priorityAlert.kind);
      }

      for (const alert of newAlerts) {
        void sendBrowserNotification(alert.title, alert.message, `queueless-${alert.ticketId}`);
      }
    } else {
      setQueueAlerts((prev) => {
        const filtered = prev.filter((a) => activeIds.has(a.ticketId));
        return filtered.length === prev.length ? prev : filtered;
      });
    }
  }, [activeStatuses, soundEnabled]);

  useEffect(() => {
    void registerNotificationServiceWorker();
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  // 3.6 Update browser tab title for countdown tickets (<= 10) or called tickets
  useEffect(() => {
    const called = activeStatuses.find((s) => s.status === 'called');
    if (called) {
      document.title = `(Your Turn!) ${called.ticket.ticketNumber} · QueueLess`;
      return;
    }
    const closestCountdown = activeStatuses
      .filter((s) => s.status === 'waiting' && s.queuePosition <= COUNTDOWN_THRESHOLD)
      .sort((a, b) => a.queuePosition - b.queuePosition)[0];

    if (closestCountdown) {
      document.title =
        closestCountdown.queuePosition === 1
          ? `(#1 Next!) ${closestCountdown.centre.name} · QueueLess`
          : `(#${closestCountdown.queuePosition}) ${closestCountdown.centre.name} · QueueLess`;
      return;
    }

    document.title = DEFAULT_PAGE_TITLE;
  }, [activeStatuses]);

  useEffect(() => {
    return () => {
      document.title = DEFAULT_PAGE_TITLE;
    };
  }, []);

  // 4. Auto-seed initial demo data once when authorized staff signs into an empty database
  useEffect(() => {
    if (
      !centresLoading &&
      centres.length === 0 &&
      user &&
      isStaff &&
      !autoSeededRef.current
    ) {
      autoSeededRef.current = true;
      void seedDemoFirestore(user, []);
    }
  }, [centresLoading, centres.length, user, isStaff]);

  const navigateTo = (view: AppView) => {
    setActiveView(view);
    setActionError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRefreshVerification = async (): Promise<boolean> => {
    if (!user) return false;
    const refreshed = await refreshAuthUser(user);
    const verified = Boolean(refreshed.emailVerified);
    setEmailVerified(verified);
    if (verified) {
      setStaffCheckLoading(true);
      const role = await checkUserIsStaff(refreshed);
      setIsStaff(role.isStaff);
      setIsAdmin(role.isAdmin);
      setStaffCheckLoading(false);
      setActionError(null);
    }
    return verified;
  };

  const handleSignIn = async (): Promise<User | null> => {
    setActionError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setActionError(msg);
      }
      return null;
    }
  };

  const handleSignOut = async () => {
    setActionError(null);
    setPendingJoinCentreId(null);
    await signOut(auth);
  };

  const executeJoinQueue = async (centreId: ServiceCentreId, activeUser: User) => {
    setBusyCentreId(centreId);
    try {
      await joinCentreQueueFirestore(centreId, activeUser, studentName);
      if (lastServedBanner?.centreId === centreId) {
        setLastServedBanner(null);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not join queue. Please try again.'
      );
    } finally {
      setBusyCentreId(null);
    }
  };

  const handleToggleSound = () => {
    unlockAudioContext();
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('queueless_sound_alerts', String(next));
      } catch {
        // Ignore storage errors
      }
      if (next) {
        playQueueChime('shift');
      }
      return next;
    });
  };

  const handleEnableBrowserAlerts = async () => {
    unlockAudioContext();
    const status = await requestBrowserNotificationPermission();
    setBrowserNotifStatus(status);
    if (status === 'granted') {
      await sendBrowserNotification(
        'QueueLess Alerts Enabled',
        'You will be notified of position shifts starting from #10 down to your turn.',
        'queueless-alerts-enabled'
      );
    }
  };

  const handleJoinQueue = async (centreId: ServiceCentreId) => {
    setActionError(null);
    unlockAudioContext();
    if (!user) {
      setPendingJoinCentreId(centreId);
      setAuthModalOpen(true);
      return;
    }
    if (!emailVerified) {
      setActionError('Please verify your email address above before joining a queue.');
      return;
    }
    if (getBrowserNotificationStatus() === 'default') {
      void handleEnableBrowserAlerts();
    }
    await executeJoinQueue(centreId, user);
  };

  const handleCancelTicket = async (centreId: ServiceCentreId, ticketId: string) => {
    setActionError(null);
    setBusyCentreId(centreId);
    try {
      await cancelTicketFirestore(centreId, ticketId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not cancel ticket. Please try again.'
      );
    } finally {
      setBusyCentreId(null);
    }
  };

  const handleCallNext = async (centreId: ServiceCentreId) => {
    setBusyStaffAction(true);
    try {
      await callNextFirestore(centreId);
    } finally {
      setBusyStaffAction(false);
    }
  };

  const handleMarkAsServed = async (centreId: ServiceCentreId) => {
    setBusyStaffAction(true);
    try {
      await markAsServedFirestore(centreId);
    } finally {
      setBusyStaffAction(false);
    }
  };

  const handleAddLocation = async (
    input: NewServiceCentreInput
  ): Promise<{ newCentreId?: ServiceCentreId; error?: string }> => {
    return createCentreFirestore(centres, input);
  };

  const handleDeleteLocation = async (centre: FirestoreCentreDoc) => {
    if (!isAdmin) return;
    setBusyStaffAction(true);
    try {
      await deleteCentreFirestore(centre);
    } finally {
      setBusyStaffAction(false);
    }
  };

  const handleSeedDemo = async () => {
    if (!user || !isStaff) return;
    setBusyStaffAction(true);
    try {
      await seedDemoFirestore(
        user,
        centres.map((c) => c.id)
      );
    } finally {
      setBusyStaffAction(false);
    }
  };

  const totalWaiting = centres.reduce(
    (sum, centre) => sum + centre.waitingOrder.length,
    0
  );

  const centreSummaryText =
    centres.length === 0
      ? 'Main Cafeteria, School Clinic, ICT Centre'
      : centres.length <= 3
        ? centres.map((c) => c.name).join(', ')
        : `${centres.length} campus service centres`;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F6FA] text-[#1E1035]">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="bg-[#1E1035] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('landing');
            }}
            className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            QueueLess
          </a>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-purple-200/80"
          >
            <button
              type="button"
              onClick={() => navigateTo('landing')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'landing' ? 'text-white' : ''
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => navigateTo('student')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'student' ? 'text-white' : ''
              }`}
            >
              Student Portal
            </button>
            <button
              type="button"
              onClick={() => navigateTo('map')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'map' ? 'text-white' : ''
              }`}
            >
              Campus Map &amp; AI
            </button>
            <button
              type="button"
              onClick={() => navigateTo('staff')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'staff' ? 'text-white' : ''
              }`}
            >
              Staff Console
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {activeView === 'landing' && (
              <button
                type="button"
                onClick={() => navigateTo('map')}
                className="md:hidden inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-purple-100 bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Map &amp; AI</span>
              </button>
            )}
            {activeView === 'landing' ? (
              <button
                type="button"
                onClick={() => navigateTo('student')}
                className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
              >
                Join a Queue
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center px-3.5 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {activeView === 'landing' ? (
        <main className="flex-1">
          <LandingPage
            centres={centres}
            centresLoading={centresLoading}
            onEnterStudent={() => navigateTo('student')}
            onEnterStaff={() => navigateTo('staff')}
          />
        </main>
      ) : (
        <>
          {/* Deep Plum Workspace Header & View Switcher */}
          <div className="bg-[#2B184B] text-white border-b border-purple-950/20">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-2xl">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                  Your time matters. Don&apos;t stand in line.
                </h1>
                <p className="text-sm text-purple-100/80">
                  FUTMINNA queue management across {centreSummaryText}
                  <span className="mx-2 text-purple-300/50" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-violet-300 tabular-nums">
                    {totalWaiting} {totalWaiting === 1 ? 'student' : 'students'} waiting campus-wide
                  </span>
                </p>
              </div>

              {/* Student / Campus Map & AI / Staff Dashboard Switch */}
              <div
                role="tablist"
                aria-label="Dashboard View Switch"
                className="inline-flex flex-wrap items-center p-1 bg-[#130924] rounded-xl border border-white/10 self-start md:self-center shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'student'}
                  onClick={() => navigateTo('student')}
                  className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2.5 min-h-[40px] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
                    activeView === 'student'
                      ? 'bg-[#6D28D9] text-white shadow-xs'
                      : 'text-purple-200/80 hover:text-white'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Student Dashboard</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'map'}
                  onClick={() => navigateTo('map')}
                  className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2.5 min-h-[40px] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
                    activeView === 'map'
                      ? 'bg-[#6D28D9] text-white shadow-xs'
                      : 'text-purple-200/80 hover:text-white'
                  }`}
                >
                  <MapPin className="w-4 h-4" />
                  <span>Campus Map &amp; AI</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'staff'}
                  onClick={() => navigateTo('staff')}
                  className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2.5 min-h-[40px] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
                    activeView === 'staff'
                      ? 'bg-[#6D28D9] text-white shadow-xs'
                      : 'text-purple-200/80 hover:text-white'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Staff Dashboard</span>
                </button>
              </div>
            </div>
          </div>

          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {activeView === 'student' ? (
              <StudentDashboard
                centres={centres}
                centresLoading={centresLoading}
                activeStatuses={activeStatuses}
                user={user}
                emailVerified={emailVerified}
                authLoading={authLoading}
                studentName={studentName}
                busyCentreId={busyCentreId}
                actionError={actionError}
                lastServedBanner={lastServedBanner}
                queueAlerts={queueAlerts}
                soundEnabled={soundEnabled}
                browserNotifStatus={browserNotifStatus}
                onToggleSound={handleToggleSound}
                onEnableBrowserAlerts={handleEnableBrowserAlerts}
                onDismissAlert={(alertId) =>
                  setQueueAlerts((prev) => prev.filter((a) => a.id !== alertId))
                }
                onClearAlerts={() => setQueueAlerts([])}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onRefreshVerification={handleRefreshVerification}
                onSignOut={handleSignOut}
                onStudentNameChange={setStudentName}
                onJoinQueue={handleJoinQueue}
                onCancelTicket={handleCancelTicket}
                onDismissBanner={() => setLastServedBanner(null)}
                onGoToStaff={() => navigateTo('staff')}
              />
            ) : activeView === 'map' ? (
              <CampusMapAIView
                centres={centres}
                onJoinQueue={async (centreId) => {
                  await handleJoinQueue(centreId);
                  navigateTo('student');
                }}
                onOpenStudentPortal={() => navigateTo('student')}
              />
            ) : (
              <StaffDashboard
                centres={centres}
                centresLoading={centresLoading}
                user={user}
                emailVerified={emailVerified}
                authLoading={authLoading}
                isStaff={isStaff}
                isAdmin={isAdmin}
                staffCheckLoading={staffCheckLoading}
                busyAction={busyStaffAction}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onRefreshVerification={handleRefreshVerification}
                onBackToStudent={() => navigateTo('student')}
                onCallNext={handleCallNext}
                onMarkAsServed={handleMarkAsServed}
                onAddLocation={handleAddLocation}
                onDeleteLocation={handleDeleteLocation}
                onSeedDemo={handleSeedDemo}
              />
            )}
          </main>
        </>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingJoinCentreId(null);
        }}
        onGoogleSignIn={handleSignIn}
        onAuthSuccess={(signedInUser) => {
          const targetCentre = pendingJoinCentreId;
          setPendingJoinCentreId(null);
          if (targetCentre && signedInUser.emailVerified) {
            void executeJoinQueue(targetCentre, signedInUser);
          }
        }}
      />

      {/* Quiet Footer */}
      <footer className="border-t border-zinc-200 bg-white mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <span>QueueLess · Federal University of Technology, Minna (FUTMINNA)</span>
          <span>Your time matters. Don&apos;t stand in line.</span>
        </div>
      </footer>
    </div>
  );
}
