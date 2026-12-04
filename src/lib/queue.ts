export type ServiceCentreId = string;

export type CentreIconKey =
  | 'utensils'
  | 'stethoscope'
  | 'laptop'
  | 'book'
  | 'building'
  | 'briefcase'
  | 'credit-card'
  | 'help-circle';

export interface ServiceCentreConfig {
  id: ServiceCentreId;
  name: string;
  ticketPrefix: string;
  avgServiceTimeMinutes: number;
  location: string;
  hours: string;
  description: string;
  iconKey: CentreIconKey;
}

export interface NewServiceCentreInput {
  name: string;
  ticketPrefix: string;
  avgServiceTimeMinutes: number;
  location: string;
  hours: string;
  description: string;
  iconKey: CentreIconKey;
}

export interface Ticket {
  id: string;
  ticketNumber: string;
  centreId: ServiceCentreId;
  studentName: string;
  joinedAt: string;
}

export interface CentreQueueRecord {
  waiting: Ticket[];
  nowServing: Ticket | null;
  nextSequence: number;
  servedCount: number;
}

export interface QueueState {
  centresConfig: ServiceCentreConfig[];
  centres: Record<ServiceCentreId, CentreQueueRecord>;
  myTickets: Record<ServiceCentreId, string | undefined>;
  lastServedBanner: {
    centreId: ServiceCentreId;
    ticketNumber: string;
    centreName: string;
  } | null;
}

/**
 * Explicit FIFO Queue data structure backing each campus service centre.
 */
export class Queue<T> {
  private items: T[];

  constructor(initialItems: T[] = []) {
    this.items = [...initialItems];
  }

  enqueue(item: T): void {
    this.items.push(item);
  }

  dequeue(): T | undefined {
    return this.items.shift();
  }

  peek(): T | undefined {
    return this.items[0];
  }

  removeWhere(predicate: (item: T) => boolean): T | undefined {
    const index = this.items.findIndex(predicate);
    if (index === -1) {
      return undefined;
    }
    const [removed] = this.items.splice(index, 1);
    return removed;
  }

  findIndex(predicate: (item: T) => boolean): number {
    return this.items.findIndex(predicate);
  }

  size(): number {
    return this.items.length;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  toArray(): T[] {
    return [...this.items];
  }
}

export const DEFAULT_SERVICE_CENTRES: ServiceCentreConfig[] = [
  {
    id: 'cafeteria',
    name: 'Main Cafeteria',
    ticketPrefix: 'CAF',
    avgServiceTimeMinutes: 3,
    location: 'Student Union, Ground Floor',
    hours: '07:30 – 20:00',
    description: 'Hot meals, express lunch counter, and meal-plan pickup.',
    iconKey: 'utensils',
  },
  {
    id: 'clinic',
    name: 'School Clinic',
    ticketPrefix: 'CLN',
    avgServiceTimeMinutes: 8,
    location: 'Health & Wellness Wing',
    hours: '08:00 – 18:00',
    description: 'General consultations, nurse triage, and medical clearances.',
    iconKey: 'stethoscope',
  },
  {
    id: 'ict',
    name: 'ICT Centre',
    ticketPrefix: 'ICT',
    avgServiceTimeMinutes: 5,
    location: 'Academic Commons, Room 204',
    hours: '08:30 – 17:30',
    description: 'Campus Wi-Fi access, student ID cards, and portal support.',
    iconKey: 'laptop',
  },
];

export const STORAGE_KEY = 'queueless_campus_queue_v1';

export function getCentreConfig(
  state: QueueState,
  centreId: ServiceCentreId
): ServiceCentreConfig | undefined {
  return state.centresConfig.find((c) => c.id === centreId);
}

export function calculateWaitMinutes(peopleAhead: number, avgServiceTimeMinutes: number): number {
  return Math.max(0, peopleAhead) * avgServiceTimeMinutes;
}

export function formatWaitTime(minutes: number): string {
  if (minutes <= 0) {
    return '0 min';
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function formatTimeShort(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

export function createSeedState(): QueueState {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const cafeteriaQueue = new Queue<Ticket>([
    {
      id: 'seed-caf-101',
      ticketNumber: 'CAF-101',
      centreId: 'cafeteria',
      studentName: 'Amara Okafor',
      joinedAt: minsAgo(11),
    },
    {
      id: 'seed-caf-102',
      ticketNumber: 'CAF-102',
      centreId: 'cafeteria',
      studentName: 'Liam Chen',
      joinedAt: minsAgo(8),
    },
    {
      id: 'seed-caf-103',
      ticketNumber: 'CAF-103',
      centreId: 'cafeteria',
      studentName: 'Sofia Martinez',
      joinedAt: minsAgo(5),
    },
    {
      id: 'seed-caf-104',
      ticketNumber: 'CAF-104',
      centreId: 'cafeteria',
      studentName: 'Noah Mensah',
      joinedAt: minsAgo(2),
    },
  ]);

  const clinicQueue = new Queue<Ticket>([
    {
      id: 'seed-cln-101',
      ticketNumber: 'CLN-101',
      centreId: 'clinic',
      studentName: 'Maya Patel',
      joinedAt: minsAgo(14),
    },
    {
      id: 'seed-cln-102',
      ticketNumber: 'CLN-102',
      centreId: 'clinic',
      studentName: 'Ethan Brooks',
      joinedAt: minsAgo(6),
    },
  ]);

  const ictQueue = new Queue<Ticket>([
    {
      id: 'seed-ict-101',
      ticketNumber: 'ICT-101',
      centreId: 'ict',
      studentName: 'Chloe Dubois',
      joinedAt: minsAgo(10),
    },
    {
      id: 'seed-ict-102',
      ticketNumber: 'ICT-102',
      centreId: 'ict',
      studentName: 'Daniel Kim',
      joinedAt: minsAgo(7),
    },
    {
      id: 'seed-ict-103',
      ticketNumber: 'ICT-103',
      centreId: 'ict',
      studentName: 'Zara Al-Mansoor',
      joinedAt: minsAgo(3),
    },
  ]);

  return {
    centresConfig: DEFAULT_SERVICE_CENTRES.map((c) => ({ ...c })),
    centres: {
      cafeteria: {
        waiting: cafeteriaQueue.toArray(),
        nowServing: null,
        nextSequence: 105,
        servedCount: 14,
      },
      clinic: {
        waiting: clinicQueue.toArray(),
        nowServing: null,
        nextSequence: 103,
        servedCount: 7,
      },
      ict: {
        waiting: ictQueue.toArray(),
        nowServing: null,
        nextSequence: 104,
        servedCount: 9,
      },
    },
    myTickets: {},
    lastServedBanner: null,
  };
}

function isValidCentreRecord(record: unknown): record is CentreQueueRecord {
  if (!record || typeof record !== 'object') return false;
  const r = record as CentreQueueRecord;
  return (
    Array.isArray(r.waiting) &&
    typeof r.nextSequence === 'number' &&
    typeof r.servedCount === 'number' &&
    (r.nowServing === null ||
      (typeof r.nowServing === 'object' && typeof r.nowServing.ticketNumber === 'string'))
  );
}

function isValidCentreConfig(item: unknown): item is ServiceCentreConfig {
  if (!item || typeof item !== 'object') return false;
  const c = item as ServiceCentreConfig;
  return (
    typeof c.id === 'string' &&
    c.id.length > 0 &&
    typeof c.name === 'string' &&
    c.name.length > 0 &&
    typeof c.ticketPrefix === 'string' &&
    c.ticketPrefix.length > 0 &&
    typeof c.avgServiceTimeMinutes === 'number' &&
    c.avgServiceTimeMinutes > 0
  );
}

export function loadQueueState(): QueueState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedState();
      saveQueueState(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<QueueState>;
    const centresConfig =
      Array.isArray(parsed.centresConfig) &&
      parsed.centresConfig.length > 0 &&
      parsed.centresConfig.every(isValidCentreConfig)
        ? parsed.centresConfig.map((c) => ({
            ...c,
            iconKey: c.iconKey ?? 'building',
            location: c.location ?? 'Main Campus',
            hours: c.hours ?? '08:00 – 17:00',
            description: c.description ?? 'Campus student support service desk.',
          }))
        : DEFAULT_SERVICE_CENTRES.map((c) => ({ ...c }));

    if (parsed.centres && typeof parsed.centres === 'object') {
      const normalizedCentres: Record<ServiceCentreId, CentreQueueRecord> = {};
      let allValid = true;
      for (const cfg of centresConfig) {
        const rec = parsed.centres[cfg.id];
        if (isValidCentreRecord(rec)) {
          normalizedCentres[cfg.id] = rec;
        } else {
          allValid = false;
          break;
        }
      }
      if (allValid) {
        return {
          centresConfig,
          centres: normalizedCentres,
          myTickets: parsed.myTickets ?? {},
          lastServedBanner: parsed.lastServedBanner ?? null,
        };
      }
    }
  } catch {
    // Fallback to clean seed state if storage is unreadable or corrupted
  }
  const seeded = createSeedState();
  saveQueueState(seeded);
  return seeded;
}

export function saveQueueState(state: QueueState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function suggestTicketPrefix(name: string): string {
  const letters = name.replace(/[^a-zA-Z\s]/g, '').trim().toUpperCase();
  if (!letters) return 'LOC';
  const words = letters.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    return words
      .slice(0, 3)
      .map((w) => w[0])
      .join('');
  }
  if (words.length === 2) {
    return (words[0].slice(0, 2) + words[1][0]).slice(0, 3);
  }
  return words[0].slice(0, 3).padEnd(2, 'X');
}

export function addServiceCentre(
  state: QueueState,
  input: NewServiceCentreInput
): { state: QueueState; newCentreId?: ServiceCentreId; error?: string } {
  const name = input.name.trim();
  const ticketPrefix = input.ticketPrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const location = input.location.trim();
  const hours = input.hours.trim() || '08:00 – 17:00';
  const description = input.description.trim() || 'Campus student service desk.';
  const avgServiceTimeMinutes = Math.round(Number(input.avgServiceTimeMinutes));

  if (name.length < 2) {
    return { state, error: 'Please enter a location name (at least 2 characters).' };
  }

  if (state.centresConfig.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    return { state, error: `A service centre named "${name}" already exists.` };
  }

  if (ticketPrefix.length < 2 || ticketPrefix.length > 5) {
    return { state, error: 'Ticket prefix must be 2 to 5 letters or numbers (e.g., LIB).' };
  }

  if (state.centresConfig.some((c) => c.ticketPrefix.toUpperCase() === ticketPrefix)) {
    return {
      state,
      error: `Ticket prefix "${ticketPrefix}" is already used by another service centre.`,
    };
  }

  if (!Number.isFinite(avgServiceTimeMinutes) || avgServiceTimeMinutes < 1 || avgServiceTimeMinutes > 120) {
    return { state, error: 'Average service time must be between 1 and 120 minutes.' };
  }

  if (location.length < 2) {
    return { state, error: 'Please specify the campus building or room location.' };
  }

  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'centre';
  let id = baseSlug;
  let counter = 2;
  while (state.centres[id]) {
    id = `${baseSlug}-${counter}`;
    counter += 1;
  }

  const newConfig: ServiceCentreConfig = {
    id,
    name,
    ticketPrefix,
    avgServiceTimeMinutes,
    location,
    hours,
    description,
    iconKey: input.iconKey,
  };

  const emptyQueue = new Queue<Ticket>();

  return {
    newCentreId: id,
    state: {
      ...state,
      centresConfig: [...state.centresConfig, newConfig],
      centres: {
        ...state.centres,
        [id]: {
          waiting: emptyQueue.toArray(),
          nowServing: null,
          nextSequence: 101,
          servedCount: 0,
        },
      },
    },
  };
}

export function joinCentreQueue(
  state: QueueState,
  centreId: ServiceCentreId,
  studentName: string
): QueueState {
  const centreConfig = getCentreConfig(state, centreId);
  const record = state.centres[centreId];
  if (!centreConfig || !record) {
    return state;
  }

  // Prevent duplicate active ticket at the same centre for the current student
  const existingTicketId = state.myTickets[centreId];
  if (existingTicketId) {
    const stillWaiting = record.waiting.some((t) => t.id === existingTicketId);
    const isServing = record.nowServing?.id === existingTicketId;
    if (stillWaiting || isServing) {
      return state;
    }
  }

  const queue = new Queue<Ticket>(record.waiting);
  const ticketNumber = `${centreConfig.ticketPrefix}-${record.nextSequence}`;
  const cleanName = studentName.trim() || 'Demo Student';

  const newTicket: Ticket = {
    id: `${centreId}-${record.nextSequence}-${Date.now()}`,
    ticketNumber,
    centreId,
    studentName: cleanName,
    joinedAt: new Date().toISOString(),
  };

  queue.enqueue(newTicket);

  return {
    ...state,
    centres: {
      ...state.centres,
      [centreId]: {
        ...record,
        waiting: queue.toArray(),
        nextSequence: record.nextSequence + 1,
      },
    },
    myTickets: {
      ...state.myTickets,
      [centreId]: newTicket.id,
    },
    lastServedBanner:
      state.lastServedBanner?.centreId === centreId ? null : state.lastServedBanner,
  };
}

export function cancelCentreTicket(
  state: QueueState,
  centreId: ServiceCentreId,
  ticketId: string
): QueueState {
  const record = state.centres[centreId];
  if (!record) return state;

  const queue = new Queue<Ticket>(record.waiting);
  const removedFromWaiting = queue.removeWhere((t) => t.id === ticketId);

  let nextNowServing = record.nowServing;
  if (!removedFromWaiting && record.nowServing?.id === ticketId) {
    nextNowServing = null;
  }

  const nextMyTickets = { ...state.myTickets };
  if (nextMyTickets[centreId] === ticketId) {
    delete nextMyTickets[centreId];
  }

  return {
    ...state,
    centres: {
      ...state.centres,
      [centreId]: {
        ...record,
        waiting: queue.toArray(),
        nowServing: nextNowServing,
      },
    },
    myTickets: nextMyTickets,
  };
}

export function callNextInQueue(state: QueueState, centreId: ServiceCentreId): QueueState {
  const record = state.centres[centreId];
  const centreConfig = getCentreConfig(state, centreId);
  if (!record || !centreConfig) return state;

  const queue = new Queue<Ticket>(record.waiting);
  if (queue.isEmpty()) {
    return state;
  }

  const previousServing = record.nowServing;
  const nextTicket = queue.dequeue() ?? null;
  const wasPreviousMine = previousServing && state.myTickets[centreId] === previousServing.id;

  const nextMyTickets = { ...state.myTickets };
  let nextBanner = state.lastServedBanner;

  if (wasPreviousMine && previousServing) {
    delete nextMyTickets[centreId];
    nextBanner = {
      centreId,
      ticketNumber: previousServing.ticketNumber,
      centreName: centreConfig.name,
    };
  }

  return {
    ...state,
    centres: {
      ...state.centres,
      [centreId]: {
        ...record,
        waiting: queue.toArray(),
        nowServing: nextTicket,
        servedCount: previousServing ? record.servedCount + 1 : record.servedCount,
      },
    },
    myTickets: nextMyTickets,
    lastServedBanner: nextBanner,
  };
}

export function markCurrentAsServed(state: QueueState, centreId: ServiceCentreId): QueueState {
  const record = state.centres[centreId];
  const centreConfig = getCentreConfig(state, centreId);
  if (!record || !centreConfig) return state;

  const queue = new Queue<Ticket>(record.waiting);

  let servedTicket: Ticket | undefined = record.nowServing ?? undefined;
  let nextNowServing = record.nowServing;

  if (servedTicket) {
    nextNowServing = null;
  } else {
    servedTicket = queue.dequeue();
  }

  if (!servedTicket) {
    return state;
  }

  const nextMyTickets = { ...state.myTickets };
  let nextBanner = state.lastServedBanner;

  if (nextMyTickets[centreId] === servedTicket.id) {
    delete nextMyTickets[centreId];
    nextBanner = {
      centreId,
      ticketNumber: servedTicket.ticketNumber,
      centreName: centreConfig.name,
    };
  }

  return {
    ...state,
    centres: {
      ...state.centres,
      [centreId]: {
        ...record,
        waiting: queue.toArray(),
        nowServing: nextNowServing,
        servedCount: record.servedCount + 1,
      },
    },
    myTickets: nextMyTickets,
    lastServedBanner: nextBanner,
  };
}

export interface StudentTicketStatus {
  ticket: Ticket;
  centre: ServiceCentreConfig;
  status: 'called' | 'waiting';
  queuePosition: number;
  peopleAhead: number;
  estimatedWaitMinutes: number;
}

export function getStudentTicketStatus(
  state: QueueState,
  centreId: ServiceCentreId
): StudentTicketStatus | null {
  const ticketId = state.myTickets[centreId];
  if (!ticketId) {
    return null;
  }
  const centre = getCentreConfig(state, centreId);
  const record = state.centres[centreId];
  if (!centre || !record) {
    return null;
  }

  if (record.nowServing && record.nowServing.id === ticketId) {
    return {
      ticket: record.nowServing,
      centre,
      status: 'called',
      queuePosition: 0,
      peopleAhead: 0,
      estimatedWaitMinutes: 0,
    };
  }

  const queue = new Queue<Ticket>(record.waiting);
  const index = queue.findIndex((t) => t.id === ticketId);
  if (index === -1) {
    return null;
  }

  const ticket = record.waiting[index];
  return {
    ticket,
    centre,
    status: 'waiting',
    queuePosition: index + 1,
    peopleAhead: index,
    estimatedWaitMinutes: calculateWaitMinutes(index, centre.avgServiceTimeMinutes),
  };
}
