import { ArrowRight, Clock, Users } from 'lucide-react';
import {
  DEFAULT_SERVICE_CENTRES,
  calculateWaitMinutes,
  formatWaitTime,
} from '../lib/queue';
import { FirestoreCentreDoc } from '../lib/firestoreQueue';
import { getCentreIcon } from '../lib/centreIcons';

interface LandingPageProps {
  centres: FirestoreCentreDoc[];
  centresLoading: boolean;
  onEnterStudent: () => void;
  onEnterStaff: () => void;
}

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Check live campus queues',
    description:
      'See how many students are waiting and the estimated wait time at each FUTMINNA service centre before leaving your hostel or lecture hall.',
  },
  {
    number: '02',
    title: 'Claim a sequential ticket',
    description:
      'Sign in once and join the line remotely with a single click. Receive a unique ticket number and track your exact position in real time.',
  },
  {
    number: '03',
    title: 'Arrive right on time',
    description:
      'Queue positions and wait times recalculate automatically as staff serve students. Cancel your ticket anytime if your plans change.',
  },
];

export function LandingPage({
  centres,
  centresLoading,
  onEnterStudent,
  onEnterStaff,
}: LandingPageProps) {
  const displayCentres =
    centres.length > 0
      ? centres
      : DEFAULT_SERVICE_CENTRES.map((c) => ({
          ...c,
          waitingOrder: [],
          nowServing: null,
          nextSequence: 101,
          servedCount: 0,
          lastActionType: 'init' as const,
          lastActionTicketId: '',
        }));

  const totalWaiting = displayCentres.reduce(
    (sum, item) => sum + item.waitingOrder.length,
    0
  );

  return (
    <div className="space-y-16 pb-8">
      {/* Hero Section */}
      <section className="bg-[#2B184B] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs sm:text-sm font-medium text-violet-300">
                Federal University of Technology, Minna (FUTMINNA)
                <span className="mx-2 text-purple-300/50" aria-hidden="true">
                  ·
                </span>
                Bosso &amp; Gidan Kwano
              </p>

              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.1] text-balance">
                Your time matters. Don&apos;t stand in line.
              </h1>

              <p className="text-base sm:text-lg text-purple-100/85 leading-relaxed max-w-xl">
                QueueLess lets FUTMINNA students join queues remotely at campus service centres,
                track live wait times, and walk in when it is their turn.
              </p>

              <div className="flex flex-wrap items-center gap-5 pt-2">
                <button
                  type="button"
                  onClick={onEnterStudent}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
                >
                  <span>Join a Queue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onEnterStaff}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-purple-200 hover:text-white py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
                >
                  <span>Staff Console</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Right Live Campus Snapshot */}
            <div className="lg:col-span-5">
              <div className="bg-white text-[#1E1035] rounded-xl border border-zinc-200 shadow-sm p-6 space-y-5">
                <div className="flex items-baseline justify-between gap-4 border-b border-zinc-100 pb-4">
                  <div>
                    <h2 className="text-sm font-bold text-[#1E1035]">
                      Live FUTMINNA Queues
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Real-time campus waiting snapshot
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#6D28D9] tabular-nums whitespace-nowrap">
                    {centresLoading ? 'Syncing...' : `${totalWaiting} waiting`}
                  </span>
                </div>

                {centresLoading ? (
                  <div className="space-y-3 py-1" aria-busy="true">
                    {[1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className="h-12 rounded-lg bg-zinc-100 animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {displayCentres.map((centre) => {
                      const Icon = getCentreIcon(centre.iconKey);
                      const count = centre.waitingOrder.length;
                      const estWait = calculateWaitMinutes(count, centre.avgServiceTimeMinutes);

                      return (
                        <div
                          key={centre.id}
                          className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-zinc-100 text-[#1E1035] flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#1E1035] truncate">
                                {centre.name}
                              </div>
                              <div className="text-xs text-zinc-500 truncate">
                                {centre.location}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono text-sm font-bold text-[#1E1035] tabular-nums">
                              {count} in line
                            </div>
                            <div className="font-mono text-xs text-[#6D28D9] tabular-nums">
                              {formatWaitTime(estWait)} wait
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-4 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={onEnterStudent}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Open Student Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-heading"
        className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="max-w-2xl space-y-2">
          <h2
            id="how-it-works-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1035]"
          >
            Built for busy campus days
          </h2>
          <p className="text-sm sm:text-base text-zinc-600">
            Pick a FUTMINNA service centre, take a ticket from your phone, and spend your break
            studying or resting instead of queuing.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.number}
              className="bg-white rounded-xl border border-zinc-200/90 p-6 space-y-3"
            >
              <div className="font-mono text-sm font-bold text-[#6D28D9] tabular-nums">
                {step.number}.
              </div>
              <h3 className="text-base font-bold text-[#1E1035]">{step.title}</h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{step.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Service Centres */}
      <section
        id="campus-centres"
        aria-labelledby="campus-centres-heading"
        className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2
              id="campus-centres-heading"
              className="text-2xl font-bold tracking-tight text-[#1E1035]"
            >
              FUTMINNA Service Centres
            </h2>
            <p className="text-sm text-zinc-600">
              Each centre operates an independent first-in, first-out queue.
            </p>
          </div>
          <button
            type="button"
            onClick={onEnterStudent}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] hover:text-[#5B21B6] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <span>Join a queue now</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayCentres.map((centre) => {
            const Icon = getCentreIcon(centre.iconKey);
            const waiting = centre.waitingOrder.length;
            const estWait = calculateWaitMinutes(waiting, centre.avgServiceTimeMinutes);

            return (
              <div
                key={centre.id}
                className="bg-white rounded-xl border border-zinc-200/90 p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#1E1035] text-white flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#1E1035]">{centre.name}</h3>
                      <p className="text-xs text-zinc-500">{centre.location}</p>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-600 leading-relaxed">{centre.description}</p>
                </div>

                <div className="pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600">
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <Users className="w-3.5 h-3.5 text-zinc-400" />
                    {waiting} waiting
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#6D28D9] tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
                    {formatWaitTime(estWait)} est.
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Closing CTA */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-xl border border-zinc-200 p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1E1035]">
              Ready to skip the line at FUTMINNA?
            </h2>
            <p className="text-sm text-zinc-600">
              Open the Student Dashboard to get your ticket, or sign in to the Staff Console to
              manage queues and add new campus locations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onEnterStudent}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Student Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onEnterStaff}
              className="inline-flex items-center justify-center px-5 py-3 min-h-[44px] text-sm font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Staff Dashboard</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
