import React from 'react';
import {
  Utensils,
  Stethoscope,
  Laptop,
  Users,
  Clock,
  Ticket as TicketIcon,
  ArrowRight,
  X,
  CheckCircle2,
  BellRing,
} from 'lucide-react';
import {
  QueueState,
  SERVICE_CENTRES,
  ServiceCentreId,
  calculateWaitMinutes,
  formatWaitTime,
  getStudentTicketStatus,
} from '../lib/queue';

interface StudentDashboardProps {
  state: QueueState;
  studentName: string;
  onStudentNameChange: (name: string) => void;
  onJoinQueue: (centreId: ServiceCentreId) => void;
  onCancelTicket: (centreId: ServiceCentreId, ticketId: string) => void;
  onDismissBanner: () => void;
}

const CENTRE_ICONS: Record<ServiceCentreId, React.ComponentType<{ className?: string }>> = {
  cafeteria: Utensils,
  clinic: Stethoscope,
  ict: Laptop,
};

export function StudentDashboard({
  state,
  studentName,
  onStudentNameChange,
  onJoinQueue,
  onCancelTicket,
  onDismissBanner,
}: StudentDashboardProps) {
  const activeStatuses = SERVICE_CENTRES.map((centre) =>
    getStudentTicketStatus(state, centre.id)
  ).filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="space-y-8">
      {/* Served Confirmation Banner */}
      {state.lastServedBanner && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-blue-200 rounded-xl px-6 py-4 shadow-sm"
        >
          <div className="flex items-start sm:items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-sm text-slate-700">
              Ticket{' '}
              <span className="font-mono font-semibold text-[#0B192C]">
                {state.lastServedBanner.ticketNumber}
              </span>{' '}
              at <span className="font-semibold text-[#0B192C]">{state.lastServedBanner.centreName}</span>{' '}
              has been marked as served. Thank you for using QueueLess.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissBanner}
            aria-label="Dismiss notification"
            className="self-end sm:self-center inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B192C] px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Dismiss</span>
          </button>
        </div>
      )}

      {/* Active Tickets Summary Section (shown when student holds 1+ tickets) */}
      {activeStatuses.length > 0 && (
        <section id="active-tickets" aria-labelledby="active-tickets-heading" className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2
              id="active-tickets-heading"
              className="text-lg font-bold tracking-tight text-[#0B192C]"
            >
              Your Active {activeStatuses.length === 1 ? 'Ticket' : 'Tickets'}
            </h2>
            <p className="text-xs text-slate-500">
              Live position updates automatically as students are served
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {activeStatuses.map((statusItem) => {
              const isCalled = statusItem.status === 'called';
              return (
                <div
                  key={statusItem.ticket.id}
                  className="bg-[#0B192C] text-white rounded-xl p-6 shadow-sm flex flex-col justify-between gap-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-blue-300 font-medium">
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
                      <p className="text-xs text-slate-300">{statusItem.centre.location}</p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xs text-slate-400">Ticket Number</div>
                      <div className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
                        {statusItem.ticket.ticketNumber}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
                    <div>
                      <div className="text-xs text-slate-400">Queue Position</div>
                      <div className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                        {isCalled ? 'Next' : `#${statusItem.queuePosition}`}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">People Ahead</div>
                      <div className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                        {statusItem.peopleAhead}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Est. Wait Time</div>
                      <div className="mt-1 font-mono text-xl font-bold tabular-nums text-blue-300">
                        {isCalled ? 'Now' : formatWaitTime(statusItem.estimatedWaitMinutes)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-2">
                    <span className="text-xs text-slate-300">
                      {isCalled
                        ? 'Please proceed to the service counter immediately.'
                        : `Avg. ${statusItem.centre.avgServiceTimeMinutes} min per student`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onCancelTicket(statusItem.centre.id, statusItem.ticket.id)
                      }
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-white/10 hover:bg-red-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel Ticket</span>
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
            <h2 id="centres-heading" className="text-xl font-bold tracking-tight text-[#0B192C]">
              Campus Service Centres
            </h2>
            <p className="text-sm text-slate-600">
              Select a service centre below to join the queue remotely and get your ticket number.
            </p>
          </div>

          <div className="w-full md:w-72">
            <label
              htmlFor="student-name-input"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Student Name (optional for demo)
            </label>
            <input
              id="student-name-input"
              type="text"
              value={studentName}
              onChange={(e) => onStudentNameChange(e.target.value)}
              placeholder="Demo Student"
              maxLength={40}
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-slate-200 rounded-lg text-[#0B192C] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SERVICE_CENTRES.map((centre) => {
            const Icon = CENTRE_ICONS[centre.id];
            const record = state.centres[centre.id];
            const peopleWaiting = record.waiting.length;
            const estWaitForNewJoiner = calculateWaitMinutes(
              peopleWaiting,
              centre.avgServiceTimeMinutes
            );
            const myTicketStatus = getStudentTicketStatus(state, centre.id);

            return (
              <article
                key={centre.id}
                className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 flex flex-col justify-between gap-6 transition-shadow hover:shadow-md"
              >
                <div className="space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-lg bg-[#0B192C] text-white flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#0B192C] leading-snug">
                          {centre.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{centre.location}</p>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">{centre.description}</p>

                  {/* Clean unboxed metadata */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>Open {centre.hours}</span>
                    <span aria-hidden="true">·</span>
                    <span>{centre.avgServiceTimeMinutes} min avg service</span>
                    {record.nowServing && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-medium text-[#0B192C]">
                          Serving {record.nowServing.ticketNumber}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Queue Metrics */}
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>People Waiting</span>
                      </div>
                      <div className="mt-1 font-mono text-2xl font-bold text-[#0B192C] tabular-nums">
                        {peopleWaiting}
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Est. Wait Time</span>
                      </div>
                      <div className="mt-1 font-mono text-2xl font-bold text-[#2563EB] tabular-nums">
                        {formatWaitTime(estWaitForNewJoiner)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Footer or Active Ticket Details */}
                <div className="pt-4 border-t border-slate-100">
                  {myTicketStatus ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs text-slate-500">Your Ticket</div>
                          <div className="font-mono text-lg font-bold text-[#0B192C] tabular-nums">
                            {myTicketStatus.ticket.ticketNumber}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-slate-500">
                            {myTicketStatus.status === 'called' ? 'Status' : 'Position / Ahead'}
                          </div>
                          <div className="font-mono text-sm font-semibold text-[#2563EB] tabular-nums">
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
                        onClick={() => onCancelTicket(centre.id, myTicketStatus.ticket.id)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                      >
                        <X className="w-4 h-4" />
                        <span>Cancel Ticket</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJoinQueue(centre.id)}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    >
                      <span>Join Queue</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
