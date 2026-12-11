import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Video,
  Clock,
  Film,
  HardDrive,
  Play,
  Download,
  Trash2,
  X,
  Sparkles,
} from 'lucide-react';
import {
  listRecordings,
  deleteRecording,
  clearAllRecordings,
  type StoredRecording,
} from '../engines/storageEngine';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatTotalDuration(totalSec: number): string {
  if (totalSec === 0) return '0s';
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function triggerBlobDownload(rec: StoredRecording): void {
  const ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm';
  const url = URL.createObjectURL(rec.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vidistudio-${rec.simulationId}-${rec.createdAt}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const RecordingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [recordings, setRecordings] = useState<StoredRecording[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewRec, setPreviewRec] = useState<StoredRecording | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  const loadRecordings = useCallback(async () => {
    setLoading(true);
    try {
      const items = await listRecordings();
      setRecordings(items);
    } catch {
      setRecordings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecordings();
  }, [loadRecordings]);

  // Manage object URL lifecycle for modal video player
  useEffect(() => {
    if (!previewRec) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(previewRec.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [previewRec]);

  // Close modal on Escape
  useEffect(() => {
    if (!previewRec) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewRec(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewRec]);

  const handleDelete = useCallback(async (id: string) => {
    await deleteRecording(id);
    setRecordings(prev => prev.filter(r => r.id !== id));
    setPreviewRec(curr => (curr?.id === id ? null : curr));
  }, []);

  const handleClearAll = useCallback(async () => {
    await clearAllRecordings();
    setRecordings([]);
    setPreviewRec(null);
  }, []);

  const stats = useMemo(() => {
    const totalDuration = recordings.reduce((sum, r) => sum + r.durationSec, 0);
    const totalBytes = recordings.reduce((sum, r) => sum + r.sizeBytes, 0);
    return {
      count: recordings.length,
      durationLabel: formatTotalDuration(totalDuration),
      storageLabel: formatBytes(totalBytes),
    };
  }, [recordings]);

  return (
    <main id="recordings-page" className="max-w-screen-xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white/90 flex items-center gap-2 mb-1">
            <Video size={22} className="text-violet-400" />
            My Recordings
          </h1>
          <p className="text-sm text-white/40">
            Stored locally in your browser&apos;s IndexedDB — 100% watermark-free and available across refreshes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {recordings.length > 0 && (
            <button
              id="recordings-clear-all"
              onClick={() => void handleClearAll()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold
                         bg-red-500/10 border border-red-500/25 text-red-300
                         hover:bg-red-500/20 transition-all"
            >
              <Trash2 size={13} />
              Clear All
            </button>
          )}
          <button
            id="recordings-open-studio"
            onClick={() => navigate('/studio/ring-escape')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold
                       bg-gradient-to-r from-violet-500 to-cyan-500 text-white
                       hover:from-violet-400 hover:to-cyan-400
                       shadow-[0_0_20px_rgba(124,58,237,0.3)]
                       transition-all duration-200"
          >
            <Sparkles size={15} />
            New Recording
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
        {[
          { label: 'Total Recordings', value: String(stats.count), icon: <Film size={16} className="text-violet-400" /> },
          { label: 'Total Duration', value: stats.durationLabel, icon: <Clock size={16} className="text-cyan-400" /> },
          { label: 'IndexedDB Storage', value: stats.storageLabel, icon: <HardDrive size={16} className="text-amber-400" /> },
        ].map(stat => (
          <div
            key={stat.label}
            className="p-4 rounded-2xl border border-white/[0.07] bg-white/[0.03]
                       flex items-center gap-3"
          >
            <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
              {stat.icon}
            </div>
            <div>
              <p className="text-lg font-bold text-white/90 tabular-nums">{stat.value}</p>
              <p className="text-xs text-white/40">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="py-20 text-center text-sm text-white/40">
          Loading local recordings...
        </div>
      ) : recordings.length === 0 ? (
        <div
          id="recordings-empty"
          className="flex flex-col items-center justify-center py-20 px-4 text-center
                     rounded-3xl border border-dashed border-white/10 bg-white/[0.02]"
        >
          <div className="w-14 h-14 rounded-2xl bg-violet-500/10 border border-violet-500/25
                          flex items-center justify-center mb-4">
            <Film size={24} className="text-violet-400" />
          </div>
          <h2 className="text-base font-semibold text-white/85 mb-1">No recordings saved yet</h2>
          <p className="text-xs text-white/40 max-w-sm mb-5 leading-relaxed">
            Open any simulation in the Studio and hit <strong className="text-white/70">Record &amp; Export</strong>.
            Finished 9:16 videos automatically appear here for instant replay and re-download.
          </p>
          <button
            onClick={() => navigate('/')}
            className="px-4 py-2 rounded-xl text-xs font-semibold
                       bg-white/10 border border-white/15 text-white hover:bg-white/15 transition-all"
          >
            Browse Studio Hub
          </button>
        </div>
      ) : (
        <div
          id="recordings-gallery"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
        >
          {recordings.map(rec => (
            <article
              key={rec.id}
              id={`recording-card-${rec.id}`}
              className="group rounded-2xl overflow-hidden border border-white/[0.08]
                         bg-white/[0.03] hover:border-violet-500/40 hover:bg-white/[0.05]
                         transition-all duration-200 flex flex-col"
            >
              {/* 9:16 Thumbnail Preview */}
              <div
                onClick={() => setPreviewRec(rec)}
                className="relative aspect-[9/16] max-h-80 w-full bg-[#07090E] overflow-hidden cursor-pointer"
              >
                {rec.thumbnailDataUrl ? (
                  <img
                    src={rec.thumbnailDataUrl}
                    alt={`${rec.simulationName} preview`}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-violet-900/50 to-cyan-900/40 flex items-center justify-center">
                    <Film size={32} className="text-white/30" />
                  </div>
                )}

                {/* Gradient overlay & Play button */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20
                                flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/25
                                  flex items-center justify-center text-white
                                  group-hover:scale-110 group-hover:bg-violet-600/80 transition-all">
                    <Play size={18} className="fill-white ml-0.5" />
                  </div>
                </div>

                {/* Duration badge */}
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold
                                 bg-black/70 backdrop-blur-sm border border-white/15 text-white">
                  {formatDuration(rec.durationSec)}
                </span>

                {/* Simulation badge */}
                <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg text-[11px] font-semibold
                                 bg-black/70 backdrop-blur-sm border border-white/15 text-white/90">
                  {rec.simulationName}
                </span>
              </div>

              {/* Metadata + Actions */}
              <div className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white/75 truncate">
                    {formatDate(rec.createdAt)}
                  </p>
                  <p className="text-[11px] text-white/35 mt-0.5 tabular-nums">
                    {formatBytes(rec.sizeBytes)} · {rec.mimeType.includes('mp4') ? 'MP4' : 'WebM'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    id={`recording-play-${rec.id}`}
                    onClick={() => setPreviewRec(rec)}
                    title="Preview video"
                    className="p-2 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300
                               hover:bg-violet-500/25 transition-colors"
                  >
                    <Play size={13} />
                  </button>
                  <button
                    id={`recording-download-${rec.id}`}
                    onClick={() => triggerBlobDownload(rec)}
                    title="Download video"
                    className="p-2 rounded-lg bg-white/5 border border-white/10 text-white/60
                               hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <Download size={13} />
                  </button>
                  <button
                    id={`recording-delete-${rec.id}`}
                    onClick={() => void handleDelete(rec.id)}
                    title="Delete recording"
                    className="p-2 rounded-lg bg-red-500/10 border border-red-500/25 text-red-400
                               hover:bg-red-500/20 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* ── 9:16 Modal Video Player ── */}
      {previewRec && previewUrl && (
        <div
          id="recording-modal"
          onClick={() => setPreviewRec(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="relative bg-[#0B0D13] border border-white/15 rounded-3xl p-4 shadow-2xl
                       flex flex-col items-center max-h-[92vh] w-full max-w-md"
          >
            {/* Modal Header */}
            <div className="w-full flex items-center justify-between mb-3 px-1">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-white truncate">{previewRec.simulationName}</h2>
                <p className="text-[11px] text-white/40">
                  {formatDate(previewRec.createdAt)} · {formatDuration(previewRec.durationSec)} · {formatBytes(previewRec.sizeBytes)}
                </p>
              </div>
              <button
                id="recording-modal-close"
                onClick={() => setPreviewRec(null)}
                className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-white/60
                           hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Vertical 9:16 Video Player */}
            <div className="w-full flex justify-center bg-black rounded-2xl overflow-hidden border border-white/10">
              <video
                id="recording-modal-video"
                src={previewUrl}
                controls
                autoPlay
                loop
                playsInline
                className="max-h-[66vh] aspect-[9/16] object-contain bg-black"
              />
            </div>

            {/* Modal Footer Actions */}
            <div className="w-full flex items-center gap-2 mt-3">
              <button
                id="recording-modal-download"
                onClick={() => triggerBlobDownload(previewRec)}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold
                           bg-gradient-to-r from-violet-500 to-cyan-500 text-white
                           hover:from-violet-400 hover:to-cyan-400 transition-all"
              >
                <Download size={14} />
                Re-Download Video
              </button>
              <button
                id="recording-modal-delete"
                onClick={() => void handleDelete(previewRec.id)}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold
                           bg-red-500/15 border border-red-500/30 text-red-300
                           hover:bg-red-500/25 transition-all"
              >
                <Trash2 size={14} />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default RecordingsPage;
