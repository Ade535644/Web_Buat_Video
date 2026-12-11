// ============================================================
// Canvas Video Recorder Hook
// Combines canvas.captureStream(60) + Web Audio MediaStreamTrack
// into a single MediaRecorder → watermark-free download + IndexedDB save
// ============================================================

import { useState, useRef, useCallback, useEffect } from 'react';
import type { RefObject } from 'react';
import type { AudioEngine } from '../engines/audioEngine';
import {
  captureCanvasThumbnail,
  saveRecording,
  type StoredRecording,
} from '../engines/storageEngine';

export type AutoStopDuration = 'Manual' | '15s' | '30s' | '45s' | '60s';

export const AUTO_STOP_OPTIONS: AutoStopDuration[] = [
  'Manual', '15s', '30s', '45s', '60s',
];

const DURATION_MAP: Record<AutoStopDuration, number | null> = {
  Manual: null,
  '15s': 15,
  '30s': 30,
  '45s': 45,
  '60s': 60,
};

function detectMimeType(): string {
  const candidates = [
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const t of candidates) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return '';
}

export interface RecorderMetadata {
  simulationId: string;
  simulationName: string;
  onSaved?: (recording: StoredRecording) => void;
}

export interface RecorderState {
  isRecording: boolean;
  duration: number;             // seconds elapsed
  autoStop: AutoStopDuration;
  setAutoStop: (d: AutoStopDuration) => void;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
}

export function useCanvasRecorder(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  audioEngine: AudioEngine,
  metadata?: RecorderMetadata,
): RecorderState {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [autoStop, setAutoStop] = useState<AutoStopDuration>('Manual');

  const recorderRef   = useRef<MediaRecorder | null>(null);
  const chunksRef     = useRef<BlobPart[]>([]);
  const timerRef      = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoTimerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoStopRef   = useRef(autoStop);
  const startMsRef    = useRef(0);
  const thumbRef      = useRef('');
  const metadataRef   = useRef(metadata);

  useEffect(() => { autoStopRef.current = autoStop; }, [autoStop]);
  useEffect(() => { metadataRef.current = metadata; }, [metadata]);

  const cleanup = useCallback(() => {
    if (timerRef.current)    { clearInterval(timerRef.current);  timerRef.current   = null; }
    if (autoTimerRef.current){ clearTimeout(autoTimerRef.current); autoTimerRef.current = null; }
  }, []);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    // Refresh thumbnail right before stopping if canvas is live
    if (canvasRef.current) {
      const snap = captureCanvasThumbnail(canvasRef.current);
      if (snap) thumbRef.current = snap;
    }
    rec.stop();
    cleanup();
  }, [canvasRef, cleanup]);

  const startRecording = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    await audioEngine.init();
    await audioEngine.resume();

    const mimeType = detectMimeType();

    // Capture an initial thumbnail snapshot right when recording begins
    thumbRef.current = captureCanvasThumbnail(canvas);

    // Build combined MediaStream: video + audio
    const videoStream = canvas.captureStream(60);
    const audioTrack  = audioEngine.getAudioTrack();
    const combined = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...(audioTrack ? [audioTrack] : []),
    ]);

    const options: MediaRecorderOptions = {
      videoBitsPerSecond: 8_000_000,
      audioBitsPerSecond: 192_000,
    };
    if (mimeType) options.mimeType = mimeType;

    const recorder = new MediaRecorder(combined, options);
    recorderRef.current = recorder;
    chunksRef.current   = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const effective = mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type: effective });
      const elapsedSec = Math.max(1, Math.round((Date.now() - startMsRef.current) / 1000));
      const meta = metadataRef.current;
      const simId = meta?.simulationId ?? 'simulation';
      const simName = meta?.simulationName ?? 'Simulation';

      // Trigger watermark-free local download
      const url = URL.createObjectURL(blob);
      const a   = document.createElement('a');
      const ext = effective.includes('mp4') ? 'mp4' : 'webm';
      a.href     = url;
      a.download = `vidistudio-${simId}-${Date.now()}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      // Persist recording blob + thumbnail into IndexedDB
      if (blob.size > 0) {
        void saveRecording({
          simulationId: simId,
          simulationName: simName,
          durationSec: elapsedSec,
          mimeType: effective,
          thumbnailDataUrl: thumbRef.current,
          blob,
        }).then(saved => {
          meta?.onSaved?.(saved);
        }).catch(() => {
          // Ignore storage quota errors silently so export remains uninterrupted
        });
      }

      setIsRecording(false);
      setDuration(0);
      cleanup();
    };

    startMsRef.current = Date.now();
    recorder.start(100);
    setIsRecording(true);
    setDuration(0);

    // Live timer
    timerRef.current = setInterval(() => setDuration(d => d + 1), 1000);

    // Auto-stop
    const stopSeconds = DURATION_MAP[autoStopRef.current];
    if (stopSeconds) {
      autoTimerRef.current = setTimeout(() => {
        if (canvasRef.current) {
          const snap = captureCanvasThumbnail(canvasRef.current);
          if (snap) thumbRef.current = snap;
        }
        recorderRef.current?.stop();
        cleanup();
      }, stopSeconds * 1000);
    }
  }, [canvasRef, audioEngine, isRecording, cleanup]);

  useEffect(() => {
    return () => {
      cleanup();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, [cleanup]);

  return { isRecording, duration, autoStop, setAutoStop, startRecording, stopRecording };
}
