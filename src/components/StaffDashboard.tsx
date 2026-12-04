import React, { useState } from 'react';
import {
  Utensils,
  Stethoscope,
  Laptop,
  UserCheck,
  BellRing,
  CheckCircle2,
  Users,
  Clock,
  Inbox,
} from 'lucide-react';
import {
  QueueState,
  SERVICE_CENTRES,
  SERVICE_CENTRE_MAP,
  ServiceCentreId,
  calculateWaitMinutes,
  formatTimeShort,
  formatWaitTime,
} from '../lib/queue';

interface StaffDashboardProps {
  state: QueueState;
  onCallNext: (centreId: ServiceCentreId) => void;
  onMarkAsServed: (centreId: ServiceCentreId) => void;
}

const CENTRE_ICONS: Record<ServiceCentreId, React.ComponentType<{ className?: string }>> = {
  cafeteria: Utensils,
  clinic: Stethoscope,
  ict: Laptop,
};

export function StaffDashboard({
  state,
  onCallNext,
  onMarkAsServed,
}: StaffDashboardProps) {
  const [selectedCentreId, setSelectedCentreId] = useState<ServiceCentreId>('cafeteria');

  const centre = SERVICE_CENTRE_MAP[selectedCentreId];
  const record = state.centres[selectedCentreId];
  const ActiveIcon = CENTRE_ICONS[selectedCentreId];

  const waitingList = record.waiting;
  const nowServing = record.nowServing;
  const canCallNext = waitingList.length > 0;
  const canMarkServed = nowServing !== null || waitingList.length > 0;

  return (
    <div className="space-y-8">
      {/* Centre Selector Strip */}
      <section aria-label="Select service centre queue" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#0B192C]">
              Staff Queue Console
            </h2>
            <p className="text-sm text-slate-600">
              Call the next student in line or mark active tickets as served to update wait times.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SERVICE_CENTRES.map((item) => {
            const Icon = CENTRE_ICONS[item.id];
            const itemRecord = state.centres[item.id];
            const isSelected = item.id === selectedCentreId;
            const totalEstWait = calculateWaitMinutes(
              itemRecord.waiting.length,
              item.avgServiceTimeMinutes
            );

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedCentreId(item.id)}
                className={`text-left rounded-xl p-5 border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                  isSelected
                    ? 'bg-[#0B192C] text-white border-[#0B192C] shadow-sm'
                    : 'bg-white text-[#0B192C] border-slate-200 hover:border-slate-300 shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-[#0B192C]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{item.name}</div>
                      <div
                        className={`text-xs truncate ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {itemRecord.nowServing
                          ? `Serving ${itemRecord.nowServing.ticketNumber}`
                          : 'Counter ready'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-xl font-bold tabular-nums">
                      {itemRecord.waiting.length}
                    </div>
                    <div
                      className={`text-xs tabular-nums ${
                        isSelected ? 'text-blue-300' : 'text-slate-500'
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
      </section>

      {/* Active Centre Management Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Now Serving & Primary Controls */}
        <section
          aria-labelledby="now-serving-heading"
          className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#0B192C] text-white flex items-center justify-center shrink-0">
                <ActiveIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 id="now-serving-heading" className="text-base font-bold text-[#0B192C]">
                  {centre.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {centre.avgServiceTimeMinutes} min avg service · {record.servedCount} served today
                </p>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <BellRing className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Now Serving at Counter</span>
            </div>

            {nowServing ? (
              <div className="pt-1 flex items-baseline justify-between gap-4">
                <div>
                  <div className="font-mono text-3xl font-bold text-[#0B192C] tabular-nums">
                    {nowServing.ticketNumber}
                  </div>
                  <div className="text-sm font-medium text-slate-700 mt-1">
                    {nowServing.studentName}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Joined at {formatTimeShort(nowServing.joinedAt)}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                  At Counter
                </span>
              </div>
            ) : (
              <div className="py-3">
                <div className="font-mono text-2xl font-bold text-slate-300 tabular-nums">
                  ---
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  {waitingList.length > 0
                    ? `No ticket called yet. Click Call Next to bring ${waitingList[0].ticketNumber} to the counter.`
                    : 'No students currently waiting in this queue.'}
                </p>
              </div>
            )}
          </div>

          {/* Primary Staff Actions */}
          <div className="pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onCallNext(selectedCentreId)}
              disabled={!canCallNext}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <UserCheck className="w-4 h-4" />
              <span>Call Next</span>
            </button>

            <button
              type="button"
              onClick={() => onMarkAsServed(selectedCentreId)}
              disabled={!canMarkServed}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#162D4C] disabled:bg-slate-200 disabled:text-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B192C]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Mark as Served</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <span>Waiting in Queue</span>
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#0B192C] tabular-nums">
                {waitingList.length}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Backlog Wait</span>
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#2563EB] tabular-nums">
                {formatWaitTime(
                  calculateWaitMinutes(waitingList.length, centre.avgServiceTimeMinutes)
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Active Queue Table */}
        <section
          aria-labelledby="active-queue-heading"
          className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-4">
            <div>
              <h3 id="active-queue-heading" className="text-base font-bold text-[#0B192C]">
                Active Queue — {centre.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                First-in, first-out order · Wait times update automatically
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-[#0B192C] tabular-nums whitespace-nowrap">
              {waitingList.length} {waitingList.length === 1 ? 'person' : 'people'}
            </span>
          </div>

          {waitingList.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2">
              <Inbox className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-[#0B192C]">Queue is currently empty</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Students who join the {centre.name} queue from the Student Dashboard will appear
                here in sequential order.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 bg-slate-50/70">
                    <th className="py-3 pl-6 pr-3 whitespace-nowrap">Pos</th>
                    <th className="py-3 px-3 whitespace-nowrap">Ticket</th>
                    <th className="py-3 px-3 whitespace-nowrap">Student</th>
                    <th className="py-3 px-3 whitespace-nowrap">Joined</th>
                    <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">Est. Wait</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {waitingList.map((ticket, index) => {
                    const position = index + 1;
                    const peopleAhead = index;
                    const estWait = calculateWaitMinutes(
                      peopleAhead,
                      centre.avgServiceTimeMinutes
                    );
                    const isMine = state.myTickets[selectedCentreId] === ticket.id;

                    return (
                      <tr
                        key={ticket.id}
                        className={`transition-colors ${
                          isMine ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3.5 pl-6 pr-3 font-mono font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                          #{position}
                        </td>
                        <td className="py-3.5 px-3 font-mono font-bold text-[#0B192C] tabular-nums whitespace-nowrap">
                          {ticket.ticketNumber}
                        </td>
                        <td className="py-3.5 px-3 text-slate-800 font-medium">
                          <span>{ticket.studentName}</span>
                          {isMine && (
                            <span className="ml-2 text-xs font-semibold text-[#2563EB]">
                              (Your ticket)
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatTimeShort(ticket.joinedAt)}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right font-mono font-semibold text-[#2563EB] tabular-nums whitespace-nowrap">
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
    </div>
  );
}
