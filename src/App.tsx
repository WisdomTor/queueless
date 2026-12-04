import { useEffect, useState } from 'react';
import { RotateCcw, GraduationCap, ShieldCheck } from 'lucide-react';
import {
  NewServiceCentreInput,
  QueueState,
  STORAGE_KEY,
  ServiceCentreId,
  addServiceCentre,
  callNextInQueue,
  cancelCentreTicket,
  createSeedState,
  joinCentreQueue,
  loadQueueState,
  markCurrentAsServed,
  saveQueueState,
} from './lib/queue';
import { LandingPage } from './components/LandingPage';
import { StudentDashboard } from './components/StudentDashboard';
import { StaffDashboard } from './components/StaffDashboard';

type AppView = 'landing' | 'student' | 'staff';

export default function App() {
  const [queueState, setQueueState] = useState<QueueState>(() => loadQueueState());
  const [activeView, setActiveView] = useState<AppView>('landing');
  const [studentName, setStudentName] = useState<string>('');

  // Persist every state change immediately to localStorage
  useEffect(() => {
    saveQueueState(queueState);
  }, [queueState]);

  // Sync changes seamlessly across browser tabs using the same queue data
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setQueueState(loadQueueState());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const navigateTo = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJoinQueue = (centreId: ServiceCentreId) => {
    setQueueState((prev) => joinCentreQueue(prev, centreId, studentName));
  };

  const handleCancelTicket = (centreId: ServiceCentreId, ticketId: string) => {
    setQueueState((prev) => cancelCentreTicket(prev, centreId, ticketId));
  };

  const handleCallNext = (centreId: ServiceCentreId) => {
    setQueueState((prev) => callNextInQueue(prev, centreId));
  };

  const handleMarkAsServed = (centreId: ServiceCentreId) => {
    setQueueState((prev) => markCurrentAsServed(prev, centreId));
  };

  const handleAddLocation = (
    input: NewServiceCentreInput
  ): { newCentreId?: ServiceCentreId; error?: string } => {
    const result = addServiceCentre(queueState, input);
    if (result.error) {
      return { error: result.error };
    }
    setQueueState(result.state);
    return { newCentreId: result.newCentreId };
  };

  const handleDismissBanner = () => {
    setQueueState((prev) => ({ ...prev, lastServedBanner: null }));
  };

  const handleResetDemo = () => {
    const seeded = createSeedState();
    setQueueState(seeded);
    saveQueueState(seeded);
  };

  const totalWaiting = Object.values(queueState.centres).reduce(
    (sum, record) => sum + record.waiting.length,
    0
  );

  const centreSummaryText =
    queueState.centresConfig.length <= 3
      ? queueState.centresConfig.map((c) => c.name).join(', ')
      : `${queueState.centresConfig.length} campus service centres`;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F6FA] text-[#1E1035]">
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
              onClick={() => navigateTo('staff')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'staff' ? 'text-white' : ''
              }`}
            >
              Staff Console
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {activeView === 'landing' ? (
              <button
                type="button"
                onClick={() => navigateTo('student')}
                className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
              >
                Join a Queue
              </button>
            ) : (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {activeView === 'landing' ? (
        <main className="flex-1">
          <LandingPage
            state={queueState}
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

              {/* Student / Staff Dashboard Switch */}
              <div
                role="tablist"
                aria-label="Dashboard View Switch"
                className="inline-flex items-center p-1 bg-[#130924] rounded-xl border border-white/10 self-start md:self-center shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeView === 'student'}
                  onClick={() => setActiveView('student')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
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
                  aria-selected={activeView === 'staff'}
                  onClick={() => setActiveView('staff')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ${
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
                state={queueState}
                studentName={studentName}
                onStudentNameChange={setStudentName}
                onJoinQueue={handleJoinQueue}
                onCancelTicket={handleCancelTicket}
                onDismissBanner={handleDismissBanner}
              />
            ) : (
              <StaffDashboard
                state={queueState}
                onCallNext={handleCallNext}
                onMarkAsServed={handleMarkAsServed}
                onAddLocation={handleAddLocation}
              />
            )}
          </main>
        </>
      )}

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
