import { calculateWaitMinutes, formatWaitTime } from './queue';
import { FirestoreCentreDoc, FirestoreTicketDoc } from './firestoreQueue';

export const COUNTDOWN_THRESHOLD = 10;

export type BrowserNotificationStatus = 'unsupported' | 'default' | 'granted' | 'denied';

export interface ComputedTicketStatus {
  ticket: FirestoreTicketDoc;
  centre: FirestoreCentreDoc;
  status: 'called' | 'waiting';
  queuePosition: number;
  peopleAhead: number;
  estimatedWaitMinutes: number;
}

export interface QueueAlertItem {
  id: string;
  ticketId: string;
  ticketNumber: string;
  centreName: string;
  title: string;
  message: string;
  kind: 'shift' | 'next' | 'called';
  position: number;
  timestamp: number;
}

export function computeActiveTicketStatuses(
  centres: FirestoreCentreDoc[],
  myTickets: FirestoreTicketDoc[]
): ComputedTicketStatus[] {
  const activeTicketsByCentre = new Map<string, FirestoreTicketDoc>();
  for (const ticket of myTickets) {
    if (ticket.status === 'waiting' || ticket.status === 'called') {
      activeTicketsByCentre.set(ticket.centreId, ticket);
    }
  }

  const activeStatuses: ComputedTicketStatus[] = [];
  for (const centre of centres) {
    const ticket = activeTicketsByCentre.get(centre.id);
    if (!ticket) continue;

    if (centre.nowServing?.ticketId === ticket.id || ticket.status === 'called') {
      activeStatuses.push({
        ticket,
        centre,
        status: 'called',
        queuePosition: 0,
        peopleAhead: 0,
        estimatedWaitMinutes: 0,
      });
      continue;
    }

    const index = centre.waitingOrder.findIndex((slot) => slot.ticketId === ticket.id);
    if (index !== -1) {
      activeStatuses.push({
        ticket,
        centre,
        status: 'waiting',
        queuePosition: index + 1,
        peopleAhead: index,
        estimatedWaitMinutes: calculateWaitMinutes(index, centre.avgServiceTimeMinutes),
      });
    }
  }

  return activeStatuses;
}

export interface NotificationSupportContext {
  isInIframe: boolean;
  isIOSNonStandalone: boolean;
}

export function getNotificationSupportContext(): NotificationSupportContext {
  try {
    if (typeof window === 'undefined') {
      return { isInIframe: false, isIOSNonStandalone: false };
    }
    let isInIframe = false;
    try {
      isInIframe = window.self !== window.top;
    } catch {
      isInIframe = true;
    }
    const ua = window.navigator.userAgent.toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    return {
      isInIframe,
      isIOSNonStandalone: isIOS && !isStandalone,
    };
  } catch {
    return { isInIframe: false, isIOSNonStandalone: false };
  }
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return null;
    }
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) {
      return existing;
    }
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export function getBrowserNotificationStatus(): BrowserNotificationStatus {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationStatus> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    if (Notification.permission === 'granted') {
      void registerNotificationServiceWorker();
      return 'granted';
    }
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      void registerNotificationServiceWorker();
    }
    return result;
  } catch {
    return getBrowserNotificationStatus();
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  tag: string
): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }
    if (Notification.permission !== 'granted') {
      return;
    }

    // Android Chrome requires ServiceWorkerRegistration.showNotification() instead of new Notification()
    if ('serviceWorker' in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration('/')) ||
        (await registerNotificationServiceWorker());
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          icon: '/icon.svg',
          badge: '/icon.svg',
        });
        return;
      }
    }

    new Notification(title, {
      body,
      tag,
      icon: '/icon.svg',
    });
  } catch {
    // Ignore restricted iframe / OS notification errors gracefully
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockAudioContext(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Audio unlock is optional
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  volume: number
) {
  const startTime = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
}

export function playQueueChime(kind: 'shift' | 'next' | 'called'): void {
  try {
    if (kind === 'next' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([120, 60, 120]);
    } else if (kind === 'called' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([180, 80, 180, 80, 220]);
    }

    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    if (kind === 'shift') {
      playTone(ctx, 587.33, 0, 0.22, 0.08);
    } else if (kind === 'next') {
      playTone(ctx, 659.25, 0, 0.2, 0.11);
      playTone(ctx, 880.0, 0.14, 0.28, 0.12);
    } else {
      playTone(ctx, 523.25, 0, 0.18, 0.12);
      playTone(ctx, 659.25, 0.13, 0.18, 0.12);
      playTone(ctx, 1046.5, 0.26, 0.36, 0.14);
    }
  } catch {
    // Ignore audio errors when browser blocks autoplay
  }
}

export function buildPositionShiftAlert(
  prev: { position: number; status: 'waiting' | 'called' },
  next: ComputedTicketStatus
): QueueAlertItem | null {
  const { ticket, centre, status, queuePosition, peopleAhead, estimatedWaitMinutes } = next;

  if (prev.status === 'waiting' && status === 'called') {
    return {
      id: `${ticket.id}_called_${Date.now()}`,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      centreName: centre.name,
      title: `It's your turn! Ticket ${ticket.ticketNumber}`,
      message: `You have been called to the counter at ${centre.name}. Please proceed now.`,
      kind: 'called',
      position: 0,
      timestamp: Date.now(),
    };
  }

  if (
    status === 'waiting' &&
    queuePosition < prev.position &&
    queuePosition <= COUNTDOWN_THRESHOLD
  ) {
    if (queuePosition === 1) {
      return {
        id: `${ticket.id}_pos1_${Date.now()}`,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        centreName: centre.name,
        title: `You're next (#1) — ${ticket.ticketNumber}`,
        message: `Moved up from #${prev.position} to #1 at ${centre.name}. Get ready to be called.`,
        kind: 'next',
        position: 1,
        timestamp: Date.now(),
      };
    }

    const enteredCountdown = prev.position > COUNTDOWN_THRESHOLD;
    return {
      id: `${ticket.id}_pos${queuePosition}_${Date.now()}`,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      centreName: centre.name,
      title: enteredCountdown
        ? `Countdown started (#${queuePosition}) — ${ticket.ticketNumber}`
        : `Queue moved to #${queuePosition} — ${ticket.ticketNumber}`,
      message: `Shifted from #${prev.position} to #${queuePosition} at ${centre.name} (${peopleAhead} ahead · est. ${formatWaitTime(
        estimatedWaitMinutes
      )}).`,
      kind: 'shift',
      position: queuePosition,
      timestamp: Date.now(),
    };
  }

  return null;
}
