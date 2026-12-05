import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type Content, type GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const PRIMARY_MODEL_ID = 'gemini-4-hydrogen';
const FALLBACK_MODEL_ID = 'gemini-3.1-flash-lite';

interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

interface CentreSummaryInput {
  id: string;
  name: string;
  location: string;
  hours: string;
  waitingCount: number;
  estWaitMinutes: number;
  avgServiceTimeMinutes: number;
  nowServing?: string | null;
  description?: string;
}

interface SelectedPlaceInput {
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
}

interface ChatRequestBody {
  message?: string;
  history?: ChatHistoryTurn[];
  userLocation?: { lat: number; lng: number } | null;
  centresSummary?: CentreSummaryInput[];
  selectedPlace?: SelectedPlaceInput | null;
}

export interface GroundingSourceItem {
  title: string;
  uri: string;
  placeId?: string;
  snippets?: string[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(
  centresSummary: CentreSummaryInput[],
  selectedPlace?: SelectedPlaceInput | null
): string {
  const queueLines =
    centresSummary.length > 0
      ? centresSummary
          .map(
            (c) =>
              `- ${c.name} (${c.location}, hours: ${c.hours}): ${c.waitingCount} waiting, est. ${c.estWaitMinutes} min wait (~${c.avgServiceTimeMinutes} min/student${
                c.nowServing ? `, now serving ${c.nowServing}` : ''
              }).${c.description ? ` Services: ${c.description}` : ''}`
          )
          .join('\n')
      : '- No live service centres synced yet.';

  const selectedPlaceLine = selectedPlace
    ? `\nCurrently selected map destination: ${selectedPlace.name}${
        selectedPlace.address ? ` (${selectedPlace.address})` : ''
      }.`
    : '';

  return [
    'You are the QueueLess Campus & Map Assistant for the Federal University of Technology, Minna (FUTMINNA), serving both Gidan Kwano Campus and Bosso Campus in Minna, Niger State, Nigeria.',
    'Help students navigate campus buildings, nearby Minna landmarks, study/food/medical/ICT stops, and decide which QueueLess service centre to visit based on live queue lengths.',
    '',
    'Live QueueLess Service Centres right now:',
    queueLines,
    selectedPlaceLine,
    '',
    'Rules:',
    '1. Always use the live queue numbers above when answering about wait times, crowds, or which centre is fastest right now.',
    '2. When Google Maps grounding is active, use it for real-world places, directions, landmarks, campus gates, banks, eateries, or nearby spots around FUTMINNA / Minna.',
    '3. Keep responses concise, structured with short bullet points or brief paragraphs, and practical for students on mobile or desktop.',
    '4. Never invent exact street addresses or GPS coordinates that were not grounded by Google Maps or provided above.',
  ].join('\n');
}

function needsMapsGrounding(message: string): boolean {
  const lower = message.toLowerCase();
  const mapKeywords = [
    'where',
    'nearby',
    'near',
    'around',
    'direction',
    'directions',
    'route',
    'walk',
    'drive',
    'distance',
    'how far',
    'how do i get',
    'how to get',
    'map',
    'location',
    'address',
    'gate',
    'bank',
    'atm',
    'food',
    'eat',
    'eatery',
    'restaurant',
    'study',
    'library',
    'hostel',
    'bosso',
    'gidan kwano',
    'minna',
    'landmark',
    'spot',
    'place',
  ];
  return mapKeywords.some((kw) => lower.includes(kw));
}

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('"code":429') ||
    raw.includes(' 429') ||
    raw.includes('exceeded your current quota')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractRetryDelayMs(err: unknown): number {
  const raw = err instanceof Error ? err.message : String(err);
  const match = raw.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (match) {
    const secs = Number(match[1]);
    if (Number.isFinite(secs) && secs > 0 && secs <= 2.5) {
      return Math.ceil(secs * 1000);
    }
  }
  return 0;
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: rawMessage };
  }
  if (isRateLimitError(err)) {
    return {
      status: 429,
      message:
        'Gemini API free-tier quota is currently exhausted (429). Please wait a moment and try again, or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('403')
  ) {
    return {
      status: 403,
      message: 'Gemini API key permission denied or invalid. Please check your key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: rawMessage || 'Failed to get response from campus AI assistant.',
  };
}

function extractGroundingSources(response: GenerateContentResponse): GroundingSourceItem[] {
  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seenUris: Record<string, boolean> = {};
  const sources: GroundingSourceItem[] = [];

  for (const chunk of rawChunks) {
    const mapsChunk = chunk.maps;
    if (mapsChunk?.uri) {
      const uri = mapsChunk.uri;
      if (!seenUris[uri]) {
        seenUris[uri] = true;
        const reviewSnippets = (mapsChunk.placeAnswerSources?.reviewSnippets ?? [])
          .map((s) => s.title)
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
        sources.push({
          title: mapsChunk.title || 'Google Maps Place',
          uri,
          placeId: mapsChunk.placeId,
          ...(reviewSnippets.length > 0 ? { snippets: reviewSnippets.slice(0, 2) } : {}),
        });
      }
    } else if (chunk.web?.uri) {
      const uri = chunk.web.uri;
      if (!seenUris[uri]) {
        seenUris[uri] = true;
        sources.push({
          title: chunk.web.title || 'Reference Link',
          uri,
        });
      }
    }
  }
  return sources;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string,
  useMaps: boolean,
  userLocation: { lat: number; lng: number } | null
): Promise<{ response: GenerateContentResponse; groundingFallbackNotice: boolean }> {
  const callModel = async (model: string, withMapsTool: boolean) => {
    return ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        ...(withMapsTool
          ? {
              tools: [{ googleMaps: {} }],
              ...(userLocation
                ? {
                    toolConfig: {
                      retrievalConfig: {
                        latLng: {
                          latitude: userLocation.lat,
                          longitude: userLocation.lng,
                        },
                      },
                    },
                  }
                : {}),
            }
          : {}),
      },
    });
  };

  // Attempt 1: Primary model (with Maps grounding if location-related)
  try {
    const response = await callModel(PRIMARY_MODEL_ID, useMaps);
    return { response, groundingFallbackNotice: false };
  } catch (err) {
    if (!isRateLimitError(err)) throw err;

    const retryMs = extractRetryDelayMs(err);
    if (retryMs > 0) {
      await sleep(retryMs);
    }

    // Attempt 2: If Maps grounding hit 429, try lighter model with Maps grounding first
    if (useMaps) {
      try {
        const response = await callModel(FALLBACK_MODEL_ID, true);
        return { response, groundingFallbackNotice: false };
      } catch (err2) {
        if (!isRateLimitError(err2)) throw err2;
      }

      // Attempt 3: Standard primary model without Maps grounding (uses live QueueLess context)
      try {
        const response = await callModel(PRIMARY_MODEL_ID, false);
        return { response, groundingFallbackNotice: true };
      } catch (err3) {
        if (!isRateLimitError(err3)) throw err3;
      }
    }

    // Attempt 4: Lighter model without Maps grounding
    await sleep(400);
    const response = await callModel(FALLBACK_MODEL_ID, false);
    return { response, groundingFallbackNotice: useMaps };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/maps-config', (_req: Request, res: Response) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      '';
    res.json({ apiKey });
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as ChatRequestBody;
      const message = typeof body.message === 'string' ? body.message.trim() : '';

      if (!message) {
        res.status(400).json({ error: 'Please enter a question for the campus assistant.' });
        return;
      }

      const historyTurns = Array.isArray(body.history)
        ? body.history
            .filter(
              (item): item is ChatHistoryTurn =>
                Boolean(item) &&
                (item.role === 'user' || item.role === 'model') &&
                typeof item.text === 'string' &&
                item.text.trim().length > 0
            )
            .slice(-8)
        : [];

      const centresSummary = Array.isArray(body.centresSummary) ? body.centresSummary : [];
      const userLocation =
        body.userLocation &&
        typeof body.userLocation.lat === 'number' &&
        typeof body.userLocation.lng === 'number' &&
        Number.isFinite(body.userLocation.lat) &&
        Number.isFinite(body.userLocation.lng)
          ? body.userLocation
          : null;

      const contents: Content[] = [
        ...historyTurns.map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        })),
        {
          role: 'user',
          parts: [{ text: message }],
        },
      ];

      const ai = getGeminiClient();
      const systemInstruction = buildSystemInstruction(centresSummary, body.selectedPlace);
      const useMaps = needsMapsGrounding(message);

      const { response, groundingFallbackNotice } = await generateWithFallback(
        ai,
        contents,
        systemInstruction,
        useMaps,
        userLocation
      );

      const replyText = response.text ?? '';
      const sources = extractGroundingSources(response);

      res.json({
        reply: replyText,
        sources,
        groundingFallbackNotice,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      if (status === 429) {
        console.warn('[/api/ai/chat] Rate/quota limit reached (429):', message);
      } else {
        console.error('[/api/ai/chat] Error:', err);
      }
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QueueLess server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
