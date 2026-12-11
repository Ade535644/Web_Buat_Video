// ============================================================
// Local Persistence Engine — IndexedDB (Recordings) + localStorage (Presets)
// Zero login, zero backend required.
// ============================================================

import type { ScaleName } from './audioEngine';

// ── IndexedDB Recordings Store ─────────────────────────────────────────────

const DB_NAME = 'vidistudio-db';
const DB_VERSION = 1;
const STORE_RECORDINGS = 'recordings';

export interface StoredRecording {
  id: string;
  simulationId: string;
  simulationName: string;
  durationSec: number;
  createdAt: number;
  mimeType: string;
  sizeBytes: number;
  thumbnailDataUrl: string;
  blob: Blob;
}

export type NewRecordingInput = Omit<
  StoredRecording,
  'id' | 'createdAt' | 'sizeBytes'
> & {
  id?: string;
  createdAt?: number;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_RECORDINGS)) {
        const store = db.createObjectStore(STORE_RECORDINGS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Captures a scaled 9:16 JPEG snapshot from the live simulation canvas.
 */
export function captureCanvasThumbnail(
  canvas: HTMLCanvasElement,
  targetWidth = 360,
): string {
  try {
    const aspect = canvas.height / Math.max(1, canvas.width);
    const w = targetWidth;
    const h = Math.round(targetWidth * aspect);
    const thumb = document.createElement('canvas');
    thumb.width = w;
    thumb.height = h;
    const tCtx = thumb.getContext('2d');
    if (!tCtx) return '';
    tCtx.drawImage(canvas, 0, 0, w, h);
    return thumb.toDataURL('image/jpeg', 0.82);
  } catch {
    return '';
  }
}

export async function saveRecording(input: NewRecordingInput): Promise<StoredRecording> {
  const db = await openDatabase();
  const record: StoredRecording = {
    id: input.id ?? generateId('rec'),
    simulationId: input.simulationId,
    simulationName: input.simulationName,
    durationSec: input.durationSec,
    createdAt: input.createdAt ?? Date.now(),
    mimeType: input.mimeType,
    sizeBytes: input.blob.size,
    thumbnailDataUrl: input.thumbnailDataUrl,
    blob: input.blob,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save recording'));
    };
  });
}

export async function listRecordings(): Promise<StoredRecording[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readonly');
    const req = tx.objectStore(STORE_RECORDINGS).getAll();
    req.onsuccess = () => {
      const items = (req.result as StoredRecording[]) ?? [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      db.close();
      resolve(items);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to list recordings'));
    };
  });
}

export async function deleteRecording(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete recording'));
    };
  });
}

export async function clearAllRecordings(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear recordings'));
    };
  });
}

// ── localStorage Custom Simulation Presets ─────────────────────────────────

const PRESETS_KEY = 'vidistudio-presets-v1';

export interface PresetSettings {
  gravity: number;
  speed: number;
  bounciness: number;
  objectCount: number;
  polygonSides: 3 | 6 | 8;
  participantsText: string;
  shrinkSpeed: number;
  bgColor: string;
  paletteName: string;
  hookTitle: string;
  scale: ScaleName;
  volume: number;
}

export interface SimulationPreset {
  id: string;
  name: string;
  simulationId: string;
  createdAt: number;
  settings: PresetSettings;
}

function readAllPresets(): SimulationPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SimulationPreset[]) : [];
  } catch {
    return [];
  }
}

function writeAllPresets(presets: SimulationPreset[]): void {
  localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
}

export function listPresets(simulationId?: string): SimulationPreset[] {
  const all = readAllPresets().sort((a, b) => b.createdAt - a.createdAt);
  if (!simulationId) return all;
  return all.filter(p => p.simulationId === simulationId);
}

export function savePreset(input: {
  name: string;
  simulationId: string;
  settings: PresetSettings;
}): SimulationPreset {
  const all = readAllPresets();
  const preset: SimulationPreset = {
    id: generateId('preset'),
    name: input.name.trim() || `Preset ${all.length + 1}`,
    simulationId: input.simulationId,
    createdAt: Date.now(),
    settings: { ...input.settings },
  };
  writeAllPresets([preset, ...all]);
  return preset;
}

export function deletePreset(id: string): void {
  const next = readAllPresets().filter(p => p.id !== id);
  writeAllPresets(next);
}
