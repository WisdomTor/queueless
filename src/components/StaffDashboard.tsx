import React, { useState } from 'react';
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
} from 'lucide-react';
import {
  CentreIconKey,
  NewServiceCentreInput,
  QueueState,
  ServiceCentreId,
  calculateWaitMinutes,
  formatTimeShort,
  formatWaitTime,
  getCentreConfig,
  suggestTicketPrefix,
} from '../lib/queue';
import { CENTRE_ICON_OPTIONS, getCentreIcon } from '../lib/centreIcons';

interface StaffDashboardProps {
  state: QueueState;
  onCallNext: (centreId: ServiceCentreId) => void;
  onMarkAsServed: (centreId: ServiceCentreId) => void;
  onAddLocation: (input: NewServiceCentreInput) => { newCentreId?: ServiceCentreId; error?: string };
}

type StaffSubView = 'queues' | 'add-location';

export function StaffDashboard({
  state,
  onCallNext,
  onMarkAsServed,
  onAddLocation,
}: StaffDashboardProps) {
  const [subView, setSubView] = useState<StaffSubView>('queues');
  const [selectedCentreId, setSelectedCentreId] = useState<ServiceCentreId>(
    state.centresConfig[0]?.id ?? 'cafeteria'
  );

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

  const activeCentreId = state.centres[selectedCentreId]
    ? selectedCentreId
    : state.centresConfig[0]?.id ?? '';

  const centre = getCentreConfig(state, activeCentreId);
  const record = state.centres[activeCentreId];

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

  const handleSubmitLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const result = onAddLocation({
      name,
      ticketPrefix,
      avgServiceTimeMinutes: Number(avgServiceTimeMinutes),
      location,
      hours,
      description,
      iconKey,
    });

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

  const PreviewIcon = getCentreIcon(iconKey);
  const previewName = name.trim() || 'New Service Centre';
  const previewPrefix = ticketPrefix.trim() || 'LOC';
  const previewAvg = Math.max(1, Math.round(Number(avgServiceTimeMinutes) || 5));

  if (subView === 'add-location') {
    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#0B192C]">
              Add Campus Location
            </h2>
            <p className="text-sm text-slate-600">
              Staff-only setup. New locations immediately get their own queue and appear for students.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setSubView('queues');
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-[#0B192C] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Queues</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Card */}
          <form
            onSubmit={handleSubmitLocation}
            className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5"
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
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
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
                  className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-slate-200 rounded-lg text-[#0B192C] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="location-prefix"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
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
                  className="w-full px-3.5 py-2.5 min-h-[42px] text-sm font-mono uppercase bg-white border border-slate-200 rounded-lg text-[#0B192C] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="location-building"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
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
                  className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-slate-200 rounded-lg text-[#0B192C] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="location-avg-time"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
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
                    className="w-full px-3.5 py-2.5 min-h-[42px] text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-[#0B192C] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="location-hours"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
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
                    className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-slate-200 rounded-lg text-[#0B192C] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="location-description"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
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
                className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-slate-200 rounded-lg text-[#0B192C] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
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
                          ? 'bg-[#0B192C] text-white border-[#0B192C]'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <OptionIcon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setSubView('queues');
                }}
                className="px-4 py-2.5 min-h-[44px] text-sm font-semibold text-slate-600 hover:text-[#0B192C] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                <Plus className="w-4 h-4" />
                <span>Create Location</span>
              </button>
            </div>
          </form>

          {/* Right Column: Live Card Preview & Existing Prefixes */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="text-xs font-semibold text-slate-500">Student Card Preview</div>
              <div className="pt-3 border-t border-slate-100 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-lg bg-[#0B192C] text-white flex items-center justify-center shrink-0">
                    <PreviewIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-bold text-[#0B192C] truncate">
                      {previewName}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {location.trim() || 'Campus Building / Room'}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-600">
                  {description.trim() || 'Campus student service desk.'}
                </p>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>Open {hours.trim() || '08:00 – 17:00'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{previewAvg} min avg service</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#0B192C]">
                    First ticket {previewPrefix}-101
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
              <div className="text-xs font-semibold text-slate-500">
                Active Locations ({state.centresConfig.length})
              </div>
              <div className="divide-y divide-slate-100">
                {state.centresConfig.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-[#0B192C] truncate">{item.name}</span>
                    <span className="font-mono text-xs font-semibold text-slate-500 whitespace-nowrap">
                      {item.ticketPrefix} · {item.avgServiceTimeMinutes}m avg
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!centre || !record) {
    return null;
  }

  const ActiveIcon = getCentreIcon(centre.iconKey);
  const waitingList = record.waiting;
  const nowServing = record.nowServing;
  const canCallNext = waitingList.length > 0;
  const canMarkServed = nowServing !== null || waitingList.length > 0;

  return (
    <div className="space-y-8">
      {/* Centre Selector Strip */}
      <section aria-label="Select service centre queue" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#0B192C]">
              Staff Queue Console
            </h2>
            <p className="text-sm text-slate-600">
              Call the next student in line, mark tickets as served, or add a new campus location.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setSubView('add-location');
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Location</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {state.centresConfig.map((item) => {
            const Icon = getCentreIcon(item.iconKey);
            const itemRecord = state.centres[item.id];
            if (!itemRecord) return null;
            const isSelected = item.id === activeCentreId;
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
              onClick={() => onCallNext(activeCentreId)}
              disabled={!canCallNext}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <UserCheck className="w-4 h-4" />
              <span>Call Next</span>
            </button>

            <button
              type="button"
              onClick={() => onMarkAsServed(activeCentreId)}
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
                    const isMine = state.myTickets[activeCentreId] === ticket.id;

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
