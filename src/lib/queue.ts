export type ServiceCentreId = 'cafeteria' | 'clinic' | 'ict';

export interface ServiceCentreConfig {
  id: ServiceCentreId;
  name: string;
  ticketPrefix: string;
  avgServiceTimeMinutes: number;
  location: string;
  hours: string;
  description: string;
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
  centres: Record<ServiceCentreId, CentreQueueRecord>;
  myTickets: Partial<Record<ServiceCentreId, string>>;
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

export const SERVICE_CENTRES: ServiceCentreConfig[] = [
  {
    id: 'cafeteria',
    name: 'Main Cafeteria',
    ticketPrefix: 'CAF',
    avgServiceTimeMinutes: 3,
    location: 'Student Union, Ground Floor',
    hours: '07:30 – 20:00',
    description: 'Hot meals, express lunch counter, and meal-plan pickup.',
  },
  {
    id: 'clinic',
    name: 'School Clinic',
    ticketPrefix: 'CLN',
    avgServiceTimeMinutes: 8,
    location: 'Health & Wellness Wing',
    hours: '08:00 – 18:00',
    description: 'General consultations, nurse triage, and medical clearances.',
  },
  {
    id: 'ict',
    name: 'ICT Centre',
    ticketPrefix: 'ICT',
    avgServiceTimeMinutes: 5,
    location: 'Academic Commons, Room 204',
    hours: '08:30 – 17:30',
    description: 'Campus Wi-Fi access, student ID cards, and portal support.',
  },
];

export const SERVICE_CENTRE_MAP: Record<ServiceCentreId, ServiceCentreConfig> = {
  cafeteria: SERVICE_CENTRES[0],
  clinic: SERVICE_CENTRES[1],
  ict: SERVICE_CENTRES[2],
};

export const STORAGE_KEY = 'queueless_campus_queue_v1';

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
    (r.nowServing === null || (typeof r.nowServing === 'object' && typeof r.nowServing.ticketNumber === 'string'))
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
    const parsed = JSON.parse(raw) as QueueState;
    if (
      parsed &&
      parsed.centres &&
      isValidCentreRecord(parsed.centres.cafeteria) &&
      isValidCentreRecord(parsed.centres.clinic) &&
      isValidCentreRecord(parsed.centres.ict)
    ) {
      return {
        centres: parsed.centres,
        myTickets: parsed.myTickets ?? {},
        lastServedBanner: parsed.lastServedBanner ?? null,
      };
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

export function joinCentreQueue(
  state: QueueState,
  centreId: ServiceCentreId,
  studentName: string
): QueueState {
  const centreConfig = SERVICE_CENTRE_MAP[centreId];
  const record = state.centres[centreId];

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
      centreName: SERVICE_CENTRE_MAP[centreId].name,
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
  const queue = new Queue<Ticket>(record.waiting);

  let servedTicket: Ticket | undefined = record.nowServing ?? undefined;
  let nextNowServing = record.nowServing;

  if (servedTicket) {
    nextNowServing = null;
  } else {
    // If no student was explicitly called first, serve the front student in queue directly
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
      centreName: SERVICE_CENTRE_MAP[centreId].name,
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
  const centre = SERVICE_CENTRE_MAP[centreId];
  const record = state.centres[centreId];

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
