import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BOOTSTRAP_ADMIN_EMAIL, OperationType, db, handleFirestoreError } from '../firebase';
import {
  CentreIconKey,
  DEFAULT_SERVICE_CENTRES,
  NewServiceCentreInput,
  Queue,
  ServiceCentreId,
} from './queue';

export interface QueueSlot {
  ticketId: string;
  ticketNumber: string;
}

export interface FirestoreCentreDoc {
  id: ServiceCentreId;
  name: string;
  ticketPrefix: string;
  avgServiceTimeMinutes: number;
  location: string;
  hours: string;
  description: string;
  iconKey: CentreIconKey;
  waitingOrder: QueueSlot[];
  nowServing: QueueSlot | null;
  nextSequence: number;
  servedCount: number;
  lastActionType: 'init' | 'join' | 'cancel' | 'call_next' | 'serve';
  lastActionTicketId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FirestoreTicketDoc {
  id: string;
  ticketNumber: string;
  centreId: ServiceCentreId;
  ownerUid: string;
  studentName: string;
  status: 'waiting' | 'called' | 'served' | 'cancelled';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StaffMemberDoc {
  email: string;
  displayName: string;
  addedByUid: string;
  createdAt?: Timestamp;
}

export function timestampToIso(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') {
    return new Date().toISOString();
  }
  return ts.toDate().toISOString();
}

export function subscribeToCentres(
  onData: (centres: FirestoreCentreDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'centres';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items: FirestoreCentreDoc[] = snapshot.docs.map((d) => d.data() as FirestoreCentreDoc);
      // Sort default centres first in consistent order, then alphabetically by name
      const defaultOrder = new Map(DEFAULT_SERVICE_CENTRES.map((c, idx) => [c.id, idx]));
      items.sort((a, b) => {
        const orderA = defaultOrder.get(a.id) ?? 999;
        const orderB = defaultOrder.get(b.id) ?? 999;
        if (orderA !== orderB) return orderA - orderB;
        return a.name.localeCompare(b.name);
      });
      onData(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeToMyTickets(
  uid: string,
  onData: (tickets: FirestoreTicketDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'tickets';
  const q = query(collection(db, path), where('ownerUid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as FirestoreTicketDoc);
      onData(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
  );
}

export async function checkUserIsStaff(user: User | null): Promise<{ isStaff: boolean; isAdmin: boolean }> {
  if (!user || !user.email || !user.emailVerified) {
    return { isStaff: false, isAdmin: false };
  }
  const emailLower = user.email.toLowerCase();
  if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
    return { isStaff: true, isAdmin: true };
  }
  const path = `staff_members/${emailLower}`;
  try {
    const snap = await getDoc(doc(db, 'staff_members', emailLower));
    return { isStaff: snap.exists(), isAdmin: false };
  } catch {
    // Non-staff users or read failures resolve safely to false
    return { isStaff: false, isAdmin: false };
  }
}

export function subscribeToStaffMembers(
  onData: (members: StaffMemberDoc[]) => void
): () => void {
  const path = 'staff_members';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as StaffMemberDoc);
      items.sort((a, b) => a.email.localeCompare(b.email));
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function addStaffMember(
  emailInput: string,
  displayNameInput: string,
  adminUser: User
): Promise<{ error?: string }> {
  const email = emailInput.trim().toLowerCase();
  const displayName = displayNameInput.trim() || email.split('@')[0];

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Please enter a valid email address.' };
  }
  if (email === BOOTSTRAP_ADMIN_EMAIL) {
    return { error: 'This account is already the primary administrator.' };
  }

  const path = `staff_members/${email}`;
  try {
    await setDoc(doc(db, 'staff_members', email), {
      email,
      displayName: displayName.slice(0, 80),
      addedByUid: adminUser.uid,
      createdAt: serverTimestamp(),
    });
    return {};
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeStaffMember(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const path = `staff_members/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, 'staff_members', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchTicketDetailsMap(
  ticketIds: string[]
): Promise<Record<string, FirestoreTicketDoc>> {
  const uniqueIds = Array.from(new Set(ticketIds)).filter(Boolean);
  const result: Record<string, FirestoreTicketDoc> = {};
  await Promise.all(
    uniqueIds.map(async (id) => {
      const path = `tickets/${id}`;
      try {
        const snap = await getDoc(doc(db, 'tickets', id));
        if (snap.exists()) {
          result[id] = snap.data() as FirestoreTicketDoc;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }
    })
  );
  return result;
}

export async function joinCentreQueueFirestore(
  centreId: ServiceCentreId,
  user: User,
  studentName: string
): Promise<string> {
  const centreRef = doc(db, 'centres', centreId);
  const cleanName = (studentName.trim() || user.displayName || 'FUTMINNA Student').slice(0, 60);

  try {
    return await runTransaction(db, async (tx) => {
      const centreSnap = await tx.get(centreRef);
      if (!centreSnap.exists()) {
        throw new Error('Selected service centre does not exist.');
      }
      const centre = centreSnap.data() as FirestoreCentreDoc;
      if (centre.waitingOrder.length >= 100) {
        throw new Error('This queue has reached maximum capacity (100).');
      }

      const seq = centre.nextSequence;
      const ticketNumber = `${centre.ticketPrefix}-${seq}`;
      const ticketId = `${centreId}_${seq}_${Date.now()}`;
      const ticketRef = doc(db, 'tickets', ticketId);

      const queue = new Queue<QueueSlot>(centre.waitingOrder);
      queue.enqueue({ ticketId, ticketNumber });

      tx.set(ticketRef, {
        id: ticketId,
        ticketNumber,
        centreId,
        ownerUid: user.uid,
        studentName: cleanName,
        status: 'waiting',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(centreRef, {
        waitingOrder: queue.toArray(),
        nextSequence: seq + 1,
        lastActionType: 'join',
        lastActionTicketId: ticketId,
        updatedAt: serverTimestamp(),
      });

      return ticketId;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `centres/${centreId}`);
  }
}

export async function cancelTicketFirestore(
  centreId: ServiceCentreId,
  ticketId: string
): Promise<void> {
  const centreRef = doc(db, 'centres', centreId);
  const ticketRef = doc(db, 'tickets', ticketId);

  try {
    await runTransaction(db, async (tx) => {
      const [centreSnap, ticketSnap] = await Promise.all([
        tx.get(centreRef),
        tx.get(ticketRef),
      ]);
      if (!centreSnap.exists() || !ticketSnap.exists()) {
        return;
      }

      const centre = centreSnap.data() as FirestoreCentreDoc;
      const ticket = ticketSnap.data() as FirestoreTicketDoc;
      if (ticket.status !== 'waiting' && ticket.status !== 'called') {
        return;
      }

      const queue = new Queue<QueueSlot>(centre.waitingOrder);
      queue.removeWhere((slot) => slot.ticketId === ticketId);

      const nextNowServing =
        centre.nowServing?.ticketId === ticketId ? null : centre.nowServing;

      tx.update(ticketRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      tx.update(centreRef, {
        waitingOrder: queue.toArray(),
        nowServing: nextNowServing,
        lastActionType: 'cancel',
        lastActionTicketId: ticketId,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tickets/${ticketId}`);
  }
}

export async function callNextFirestore(centreId: ServiceCentreId): Promise<void> {
  const centreRef = doc(db, 'centres', centreId);

  try {
    await runTransaction(db, async (tx) => {
      const centreSnap = await tx.get(centreRef);
      if (!centreSnap.exists()) return;
      const centre = centreSnap.data() as FirestoreCentreDoc;

      const queue = new Queue<QueueSlot>(centre.waitingOrder);
      const nextSlot = queue.dequeue();
      if (!nextSlot) return;

      const prevServing = centre.nowServing;

      if (prevServing) {
        const prevRef = doc(db, 'tickets', prevServing.ticketId);
        const prevSnap = await tx.get(prevRef);
        if (prevSnap.exists() && (prevSnap.data() as FirestoreTicketDoc).status === 'called') {
          tx.update(prevRef, {
            status: 'served',
            updatedAt: serverTimestamp(),
          });
        }
      }

      const nextRef = doc(db, 'tickets', nextSlot.ticketId);
      const nextSnap = await tx.get(nextRef);
      if (nextSnap.exists()) {
        tx.update(nextRef, {
          status: 'called',
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(centreRef, {
        waitingOrder: queue.toArray(),
        nowServing: nextSlot,
        servedCount: prevServing ? centre.servedCount + 1 : centre.servedCount,
        lastActionType: 'call_next',
        lastActionTicketId: nextSlot.ticketId,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `centres/${centreId}`);
  }
}

export async function markAsServedFirestore(centreId: ServiceCentreId): Promise<void> {
  const centreRef = doc(db, 'centres', centreId);

  try {
    await runTransaction(db, async (tx) => {
      const centreSnap = await tx.get(centreRef);
      if (!centreSnap.exists()) return;
      const centre = centreSnap.data() as FirestoreCentreDoc;

      const queue = new Queue<QueueSlot>(centre.waitingOrder);
      let servedSlot: QueueSlot | undefined = centre.nowServing ?? undefined;
      let nextNowServing = centre.nowServing;

      if (servedSlot) {
        nextNowServing = null;
      } else {
        servedSlot = queue.dequeue();
      }

      if (!servedSlot) return;

      const servedRef = doc(db, 'tickets', servedSlot.ticketId);
      const servedSnap = await tx.get(servedRef);
      if (servedSnap.exists()) {
        const currentStatus = (servedSnap.data() as FirestoreTicketDoc).status;
        if (currentStatus === 'waiting' || currentStatus === 'called') {
          tx.update(servedRef, {
            status: 'served',
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(centreRef, {
        waitingOrder: queue.toArray(),
        nowServing: nextNowServing,
        servedCount: centre.servedCount + 1,
        lastActionType: 'serve',
        lastActionTicketId: servedSlot.ticketId,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `centres/${centreId}`);
  }
}

export async function createCentreFirestore(
  existingCentres: FirestoreCentreDoc[],
  input: NewServiceCentreInput
): Promise<{ newCentreId?: ServiceCentreId; error?: string }> {
  const name = input.name.trim();
  const ticketPrefix = input.ticketPrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const location = input.location.trim();
  const hours = (input.hours.trim() || '08:00 – 17:00').slice(0, 40);
  const description = (input.description.trim() || 'Campus student service desk.').slice(0, 160);
  const avgServiceTimeMinutes = Math.round(Number(input.avgServiceTimeMinutes));

  if (name.length < 2 || name.length > 60) {
    return { error: 'Please enter a location name between 2 and 60 characters.' };
  }
  if (existingCentres.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    return { error: `A service centre named "${name}" already exists.` };
  }
  if (ticketPrefix.length < 2 || ticketPrefix.length > 5) {
    return { error: 'Ticket prefix must be 2 to 5 letters or numbers (e.g., LIB).' };
  }
  if (existingCentres.some((c) => c.ticketPrefix.toUpperCase() === ticketPrefix)) {
    return { error: `Ticket prefix "${ticketPrefix}" is already used by another location.` };
  }
  if (
    !Number.isFinite(avgServiceTimeMinutes) ||
    avgServiceTimeMinutes < 1 ||
    avgServiceTimeMinutes > 120
  ) {
    return { error: 'Average service time must be between 1 and 120 minutes.' };
  }
  if (location.length < 2 || location.length > 80) {
    return { error: 'Please specify the campus building or room location (2–80 chars).' };
  }

  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'centre';
  let id = baseSlug;
  let counter = 2;
  const existingIds = new Set(existingCentres.map((c) => c.id));
  while (existingIds.has(id)) {
    id = `${baseSlug}-${counter}`;
    counter += 1;
  }

  const path = `centres/${id}`;
  try {
    await setDoc(doc(db, 'centres', id), {
      id,
      name,
      ticketPrefix,
      avgServiceTimeMinutes,
      location,
      hours,
      description,
      iconKey: input.iconKey,
      waitingOrder: [],
      nowServing: null,
      nextSequence: 101,
      servedCount: 0,
      lastActionType: 'init',
      lastActionTicketId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { newCentreId: id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCentreFirestore(centre: FirestoreCentreDoc): Promise<void> {
  const path = `centres/${centre.id}`;
  const batch = writeBatch(db);

  const ticketIds = new Set<string>(centre.waitingOrder.map((slot) => slot.ticketId));
  if (centre.nowServing?.ticketId) {
    ticketIds.add(centre.nowServing.ticketId);
  }
  for (const ticketId of ticketIds) {
    if (ticketId) {
      batch.delete(doc(db, 'tickets', ticketId));
    }
  }
  batch.delete(doc(db, 'centres', centre.id));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDemoFirestore(
  staffUser: User,
  existingCentreIds: string[] = []
): Promise<void> {
  const batch = writeBatch(db);
  const ts = Date.now();
  const seedTickets: {
    id: string;
    ticketNumber: string;
    centreId: string;
    studentName: string;
  }[] = [
    { id: `seed_${ts}_caf_101`, ticketNumber: 'CAF-101', centreId: 'cafeteria', studentName: 'Amara Okafor' },
    { id: `seed_${ts}_caf_102`, ticketNumber: 'CAF-102', centreId: 'cafeteria', studentName: 'Liam Chen' },
    { id: `seed_${ts}_caf_103`, ticketNumber: 'CAF-103', centreId: 'cafeteria', studentName: 'Sofia Martinez' },
    { id: `seed_${ts}_caf_104`, ticketNumber: 'CAF-104', centreId: 'cafeteria', studentName: 'Noah Mensah' },
    { id: `seed_${ts}_cln_101`, ticketNumber: 'CLN-101', centreId: 'clinic', studentName: 'Maya Patel' },
    { id: `seed_${ts}_cln_102`, ticketNumber: 'CLN-102', centreId: 'clinic', studentName: 'Ethan Brooks' },
    { id: `seed_${ts}_ict_101`, ticketNumber: 'ICT-101', centreId: 'ict', studentName: 'Chloe Dubois' },
    { id: `seed_${ts}_ict_102`, ticketNumber: 'ICT-102', centreId: 'ict', studentName: 'Daniel Kim' },
    { id: `seed_${ts}_ict_103`, ticketNumber: 'ICT-103', centreId: 'ict', studentName: 'Zara Al-Mansoor' },
  ];

  const grouped: Record<string, QueueSlot[]> = {
    cafeteria: [],
    clinic: [],
    ict: [],
  };

  for (const t of seedTickets) {
    grouped[t.centreId].push({ ticketId: t.id, ticketNumber: t.ticketNumber });
    batch.set(doc(db, 'tickets', t.id), {
      id: t.id,
      ticketNumber: t.ticketNumber,
      centreId: t.centreId,
      ownerUid: `demo_${staffUser.uid}`,
      studentName: t.studentName,
      status: 'waiting',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const nextSeqMap: Record<string, number> = { cafeteria: 105, clinic: 103, ict: 104 };
  const servedMap: Record<string, number> = { cafeteria: 14, clinic: 7, ict: 9 };
  const existingSet = new Set(existingCentreIds);

  for (const cfg of DEFAULT_SERVICE_CENTRES) {
    const centreRef = doc(db, 'centres', cfg.id);
    if (existingSet.has(cfg.id)) {
      batch.update(centreRef, {
        waitingOrder: grouped[cfg.id],
        nowServing: null,
        nextSequence: nextSeqMap[cfg.id],
        servedCount: servedMap[cfg.id],
        lastActionType: 'init',
        lastActionTicketId: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(centreRef, {
        id: cfg.id,
        name: cfg.name,
        ticketPrefix: cfg.ticketPrefix,
        avgServiceTimeMinutes: cfg.avgServiceTimeMinutes,
        location: cfg.location,
        hours: cfg.hours,
        description: cfg.description,
        iconKey: cfg.iconKey,
        waitingOrder: grouped[cfg.id],
        nowServing: null,
        nextSequence: nextSeqMap[cfg.id],
        servedCount: servedMap[cfg.id],
        lastActionType: 'init',
        lastActionTicketId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'centres');
  }
}
