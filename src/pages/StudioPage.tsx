import React, {
  useState, useEffect, useRef, useCallback, useMemo,
} from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Play, Pause, RotateCcw, Circle, StopCircle,
  Eye, EyeOff, Volume2, VolumeX, ChevronRight, Layers,
  Sliders, Palette, Music2, Clapperboard, Info,
  Bookmark, Check, Film, Trash2,
} from 'lucide-react';
import { simulations } from '../data/simulations';
import { AudioEngine, SCALE_NAMES, type ScaleName } from '../engines/audioEngine';
import {
  listPresets,
  savePreset,
  deletePreset,
  type SimulationPreset,
} from '../engines/storageEngine';
import { createSimulation, getDefaultObjectCount } from '../simulations';
import { DEFAULT_PARTICIPANTS, parseParticipantNames } from '../simulations/LineArena';
import type { SimulationEngine, SimulationParams } from '../simulations/types';
import { useCanvasRecorder, AUTO_STOP_OPTIONS, type AutoStopDuration } from '../hooks/useCanvasRecorder';
import { NEON_PALETTES } from '../data/palettes';

// ── Neon Palettes imported from src/data/palettes.ts ─────────────────────

// ── Safe-Zone Overlay ──────────────────────────────────────────────────────

const SAFE_ZONES = {
  TikTok:  { topPct: 12, bottomPct: 25, color: '#FF4D00' },
  Shorts:  { topPct: 15, bottomPct: 20, color: '#FF0000' },
  Reels:   { topPct: 10, bottomPct: 22, color: '#E1306C' },
};

type SafeZoneMode = keyof typeof SAFE_ZONES;

interface SafeZoneOverlayProps {
  mode: SafeZoneMode;
}

const SafeZoneOverlay: React.FC<SafeZoneOverlayProps> = ({ mode }) => {
  const zone = SAFE_ZONES[mode];
  const topH    = `${zone.topPct}%`;
  const bottomH = `${zone.bottomPct}%`;
  const col     = zone.color;

  return (
    <div className="absolute inset-0 pointer-events-none z-10" aria-label="Safe zone guide">
      {/* Top danger zone */}
      <div
        className="absolute left-0 right-0 top-0 flex items-end justify-center"
        style={{ height: topH, background: `${col}22`, borderBottom: `2px dashed ${col}99` }}
      >
        <span className="mb-1 text-[10px] font-bold tracking-widest uppercase"
          style={{ color: col, textShadow: '0 1px 4px #000' }}>
          {mode} — UI Zone
        </span>
      </div>

      {/* Bottom danger zone */}
      <div
        className="absolute left-0 right-0 bottom-0 flex items-start justify-center"
        style={{ height: bottomH, background: `${col}22`, borderTop: `2px dashed ${col}99` }}
      >
        <span className="mt-1 text-[10px] font-bold tracking-widest uppercase"
          style={{ color: col, textShadow: '0 1px 4px #000' }}>
          Captions / Buttons
        </span>
      </div>

      {/* Safe-zone corner labels */}
      <div className="absolute left-2 flex flex-col gap-0.5 text-[9px] font-semibold"
        style={{ top: topH, color: col }}>
        ✓ SAFE ZONE
      </div>
    </div>
  );
};

// ── Reusable Slider ────────────────────────────────────────────────────────

interface SliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  accentColor?: string;
  onChange: (v: number) => void;
}

const CtrlSlider: React.FC<SliderProps> = ({
  id, label, value, min, max, step, unit = '', onChange,
}) => (
  <div className="flex flex-col gap-1">
    <div className="flex justify-between items-center">
      <label htmlFor={id} className="text-xs text-white/50 font-medium">{label}</label>
      <span className="text-xs text-white/70 font-mono tabular-nums">
        {Number.isInteger(step) ? Math.round(value) : value.toFixed(2)}{unit}
      </span>
    </div>
    <input
      id={id}
      type="range"
      min={min} max={max} step={step}
      value={value}
      onChange={e => onChange(Number(e.target.value))}
      className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-violet-500
                 bg-white/10"
    />
  </div>
);

// ── Section Header ─────────────────────────────────────────────────────────

const SectionHeader: React.FC<{ icon: React.ReactNode; title: string }> = ({ icon, title }) => (
  <div className="flex items-center gap-2 mb-3 mt-5 first:mt-0">
    <span className="text-violet-400 opacity-80">{icon}</span>
    <span className="text-[11px] font-bold uppercase tracking-widest text-white/40">{title}</span>
    <div className="flex-1 h-px bg-white/[0.06]" />
  </div>
);

// ── Format duration ────────────────────────────────────────────────────────

function fmtDuration(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

// ── Main StudioPage ────────────────────────────────────────────────────────

const StudioPage: React.FC = () => {
  const { simulationId = 'ring-escape' } = useParams<{ simulationId: string }>();
  const navigate = useNavigate();

  const sim = useMemo(() => simulations.find(s => s.id === simulationId), [simulationId]);

  // ── Engine refs ──────────────────────────────────────────────────────────
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef    = useRef<SimulationEngine | null>(null);
  const rafRef       = useRef<number | null>(null);
  const audioEngine  = useRef(new AudioEngine());
  const isPlayingRef = useRef(true);

  // ── Canvas display size (responsive 9:16) ────────────────────────────────
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(([entry]) => {
      const { width: cW, height: cH } = entry.contentRect;
      // Fit 9:16 inside container
      let w = cH * (9 / 16);
      let h = cH;
      if (w > cW) { w = cW; h = cW * (16 / 9); }
      setCanvasSize({ w: Math.floor(w), h: Math.floor(h) });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // ── Playback state ────────────────────────────────────────────────────────
  const [isPlaying, setIsPlaying] = useState(true);

  // ── Physics params ────────────────────────────────────────────────────────
  const [gravity,          setGravity]          = useState(0.6);
  const [speed,            setSpeed]            = useState(1.0);
  const [bounciness,       setBounciness]       = useState(0.85);
  const [objectCount,      setObjectCount]      = useState(() => getDefaultObjectCount(simulationId));
  const [polygonSides,     setPolygonSides]     = useState<3 | 6 | 8>(6);
  const [participantsText, setParticipantsText] = useState(DEFAULT_PARTICIPANTS);
  const [shrinkSpeed,      setShrinkSpeed]      = useState(1.0);

  // ── Visual params ─────────────────────────────────────────────────────────
  const [bgColor,      setBgColor]      = useState('#0B0D13');
  const [paletteName,  setPaletteName]  = useState('Neon');
  const [hookTitle,    setHookTitle]    = useState('');
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [szMode,       setSzMode]       = useState<SafeZoneMode>('TikTok');

  // ── Audio params ──────────────────────────────────────────────────────────
  const [scale,  setScale]  = useState<ScaleName>('C Major Pentatonic');
  const [volume, setVolume] = useState(0.65);
  const [muted,  setMuted]  = useState(false);

  // ── Presets & Recording Saved Toast ───────────────────────────────────────
  const [presets, setPresets] = useState<SimulationPreset[]>(() => listPresets(simulationId));
  const [presetName, setPresetName] = useState('');
  const [presetSaved, setPresetSaved] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setPresets(listPresets(simulationId));
  }, [simulationId]);

  // Derived palette array
  const activePalette = useMemo(
    () => sim?.accentColor
      ? [sim.accentColor, ...(NEON_PALETTES[paletteName] ?? NEON_PALETTES['Neon']).slice(1)]
      : (NEON_PALETTES[paletteName] ?? NEON_PALETTES['Neon']),
    [paletteName, sim],
  );

  // ── Recorder ─────────────────────────────────────────────────────────────
  const handleRecordingSaved = useCallback(() => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 5000);
  }, []);

  const recorderMeta = useMemo(
    () => ({
      simulationId,
      simulationName: sim?.title ?? simulationId,
      onSaved: handleRecordingSaved,
    }),
    [simulationId, sim?.title, handleRecordingSaved],
  );

  const { isRecording, duration, autoStop, setAutoStop, startRecording, stopRecording } =
    useCanvasRecorder(canvasRef, audioEngine.current, recorderMeta);

  // ── Render helper for paused updates ──────────────────────────────────────
  const renderOnce = useCallback(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx) engine.render(ctx);
  }, []);

  // ── Unlock Web Audio on first user interaction ────────────────────────────
  const unlockAudio = useCallback(() => {
    void audioEngine.current.init().then(() => audioEngine.current.resume());
  }, []);

  // ── Engine lifecycle (re-init when simulationId changes) ──────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const defaultCount =
      simulationId === 'line-arena'
        ? Math.max(2, Math.min(30, parseParticipantNames(participantsText).length))
        : getDefaultObjectCount(simulationId);
    setObjectCount(defaultCount);

    const params: SimulationParams = {
      gravity,
      speed,
      bounciness,
      objectCount: defaultCount,
      bgColor,
      palette: activePalette,
      hookTitle,
      polygonSides,
      participantsText,
      shrinkSpeed,
    };

    const engine = createSimulation(simulationId);
    engine.init(canvas, params, {
      onNote: (idx) => audioEngine.current.playNote(idx),
      onBass: () => audioEngine.current.playBass(),
    });
    engineRef.current = engine;
    engine.render(ctx);

    let lastTs = performance.now();
    const loop = (ts: number) => {
      const rawDt = ts - lastTs;
      lastTs = ts;
      if (isPlayingRef.current) {
        const dt = Math.min(rawDt / 16.667, 3);
        engine.update(dt);
        engine.render(ctx);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulationId]);

  // ── Param hot-reload ──────────────────────────────────────────────────────
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.onParamChange({
      gravity,
      speed,
      bounciness,
      objectCount,
      bgColor,
      palette: activePalette,
      hookTitle,
      polygonSides,
      participantsText,
      shrinkSpeed,
    });
    if (!isPlayingRef.current) renderOnce();
  }, [gravity, speed, bounciness, objectCount, bgColor, activePalette, hookTitle, polygonSides, participantsText, shrinkSpeed, renderOnce]);

  // ── Play / Pause ──────────────────────────────────────────────────────────
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // ── Audio settings sync ───────────────────────────────────────────────────
  useEffect(() => { audioEngine.current.setVolume(volume); }, [volume]);
  useEffect(() => { audioEngine.current.setMute(muted);    }, [muted]);
  useEffect(() => { audioEngine.current.setScale(scale);   }, [scale]);

  // Cleanup audio on unmount
  useEffect(() => () => { audioEngine.current.destroy(); }, []);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleReset = useCallback(() => {
    engineRef.current?.reset();
    if (!isPlayingRef.current) renderOnce();
  }, [renderOnce]);

  const handleRecordToggle = useCallback(async () => {
    if (isRecording) {
      stopRecording();
    } else {
      await audioEngine.current.init();
      await audioEngine.current.resume();
      await startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  const objectCountLabel = useMemo(() => {
    if (simulationId === 'ring-escape') return 'Ring Count';
    if (simulationId === 'neon-ball-doubler') return 'Starting Balls';
    if (simulationId === 'rhythm-polygon') return 'Ball Count';
    if (simulationId === 'line-arena') return 'Participants';
    if (simulationId === 'beat-press') return 'Blocks Per Beat';
    if (simulationId === 'ribbon-loop') return 'Ribbon Strands';
    return 'Object Count';
  }, [simulationId]);

  const handleParticipantsChange = useCallback((value: string) => {
    setParticipantsText(value);
    const count = Math.max(2, Math.min(30, parseParticipantNames(value).length));
    setObjectCount(count);
  }, []);

  const handleSavePreset = useCallback(() => {
    const defaultLabel = `${sim?.title ?? simulationId} · ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
    savePreset({
      name: presetName.trim() || defaultLabel,
      simulationId,
      settings: {
        gravity,
        speed,
        bounciness,
        objectCount,
        polygonSides,
        participantsText,
        shrinkSpeed,
        bgColor,
        paletteName,
        hookTitle,
        scale,
        volume,
      },
    });
    setPresets(listPresets(simulationId));
    setPresetName('');
    setPresetSaved(true);
    setTimeout(() => setPresetSaved(false), 1800);
  }, [
    sim?.title,
    simulationId,
    presetName,
    gravity,
    speed,
    bounciness,
    objectCount,
    polygonSides,
    participantsText,
    shrinkSpeed,
    bgColor,
    paletteName,
    hookTitle,
    scale,
    volume,
  ]);

  const handleLoadPreset = useCallback((preset: SimulationPreset) => {
    const s = preset.settings;
    setGravity(s.gravity);
    setSpeed(s.speed);
    setBounciness(s.bounciness);
    setObjectCount(s.objectCount);
    setPolygonSides(s.polygonSides);
    setParticipantsText(s.participantsText);
    setShrinkSpeed(s.shrinkSpeed);
    setBgColor(s.bgColor);
    setPaletteName(s.paletteName);
    setHookTitle(s.hookTitle);
    setScale(s.scale);
    setVolume(s.volume);
  }, []);

  const handleDeletePreset = useCallback(
    (id: string) => {
      deletePreset(id);
      setPresets(listPresets(simulationId));
    },
    [simulationId],
  );

  // ── JSX ───────────────────────────────────────────────────────────────────
  return (
    <div
      id="studio-workspace"
      onPointerDown={unlockAudio}
      className="h-screen flex flex-col bg-[#07090E] text-white overflow-hidden select-none"
    >
      {/* ── Top bar ── */}
      <div className="flex-shrink-0 h-11 flex items-center px-3 gap-3
                      border-b border-white/[0.06] bg-[#0B0D13]/90 backdrop-blur-xl">
        {/* Back */}
        <button
          id="studio-back"
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 text-xs text-white/40 hover:text-white/80
                     transition-colors group px-2 py-1 rounded-lg hover:bg-white/5"
        >
          <ArrowLeft size={13} className="group-hover:-translate-x-0.5 transition-transform" />
          Hub
        </button>

        <span className="text-white/10">|</span>

        {/* Sim info */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {sim && (
            <>
              <div
                className="w-5 h-5 rounded-md flex-shrink-0 bg-gradient-to-br"
                style={{ background: `linear-gradient(135deg, ${activePalette[0]}, ${activePalette[1]})` }}
              />
              <span className="text-sm font-semibold text-white/85 truncate">{sim.title}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10
                               text-white/40 font-medium flex-shrink-0">
                {sim.category}
              </span>
            </>
          )}
        </div>

        {/* Saved notice */}
        {savedNotice && (
          <button
            id="studio-saved-notice"
            onClick={() => navigate('/recordings')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold
                       bg-emerald-500/15 border border-emerald-500/35 text-emerald-300
                       hover:bg-emerald-500/25 transition-all"
          >
            <Check size={12} />
            Saved to Recordings
          </button>
        )}

        {/* My Recordings shortcut */}
        <button
          id="studio-recordings-link"
          onClick={() => navigate('/recordings')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium
                     bg-white/5 border border-white/10 text-white/50 hover:text-white/85
                     hover:border-white/20 transition-all"
        >
          <Film size={12} />
          Recordings
        </button>

        {/* Safe zone toggle */}
        <button
          id="safe-zone-toggle"
          onClick={() => setShowSafeZone(v => !v)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium
                      border transition-all duration-200
                      ${showSafeZone
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-white/5 border-white/10 text-white/40 hover:text-white/70'
                      }`}
        >
          {showSafeZone ? <Eye size={12} /> : <EyeOff size={12} />}
          Safe Zone
        </button>

        {/* Platform pills (only when safe zone shown) */}
        {showSafeZone && (
          <div className="flex gap-1">
            {(['TikTok', 'Shorts', 'Reels'] as SafeZoneMode[]).map(m => (
              <button
                key={m}
                onClick={() => setSzMode(m)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all
                            ${szMode === m
                              ? 'bg-amber-500/25 text-amber-300'
                              : 'text-white/30 hover:text-white/60'
                            }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}

        {/* Recording indicator */}
        {isRecording && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg
                          bg-red-500/15 border border-red-500/30 text-red-400">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
            <span className="text-xs font-mono font-semibold">{fmtDuration(duration)}</span>
          </div>
        )}
      </div>

      {/* ── 3-Column Layout ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── LEFT SIDEBAR: Simulation Switcher ── */}
        <aside
          id="studio-left-sidebar"
          className="w-52 flex-shrink-0 flex flex-col border-r border-white/[0.06]
                     bg-[#0B0D13]/60 overflow-hidden"
        >
          <div className="px-3 py-2.5 border-b border-white/[0.06]">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase
                            tracking-widest text-white/30">
              <Layers size={11} />
              Simulations
            </div>
          </div>
          <div className="flex-1 overflow-y-auto py-1">
            {simulations.map(s => {
              const active = s.id === simulationId;
              return (
                <button
                  key={s.id}
                  id={`sim-switch-${s.id}`}
                  onClick={() => navigate(`/studio/${s.id}`)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-left
                              transition-all duration-150 group
                              ${active
                                ? 'bg-violet-500/10 border-r-2 border-violet-500'
                                : 'hover:bg-white/[0.04] border-r-2 border-transparent'
                              }`}
                >
                  {/* Gradient dot */}
                  <div
                    className="w-6 h-6 rounded-lg flex-shrink-0 shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${s.accentColor}, ${s.accentColor}66)`,
                      boxShadow: active ? `0 0 8px ${s.accentColor}66` : 'none',
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`text-xs font-semibold truncate
                                    ${active ? 'text-white' : 'text-white/55 group-hover:text-white/80'}`}>
                      {s.title}
                    </div>
                    <div className="text-[10px] text-white/25 truncate">{s.category}</div>
                  </div>
                  {active && <ChevronRight size={11} className="text-violet-400 flex-shrink-0" />}
                </button>
              );
            })}
          </div>
        </aside>

        {/* ── CENTER: Canvas Viewport ── */}
        <div
          ref={containerRef}
          id="canvas-viewport"
          className="flex-1 flex items-center justify-center bg-black/40 overflow-hidden"
        >
          {/* 9:16 canvas container */}
          <div
            id="canvas-container"
            className="relative overflow-hidden rounded-lg shadow-2xl
                       shadow-black/60 ring-1 ring-white/10"
            style={{
              width:  canvasSize.w || undefined,
              height: canvasSize.h || undefined,
            }}
          >
            <canvas
              ref={canvasRef}
              id="sim-canvas"
              style={{
                width:  canvasSize.w,
                height: canvasSize.h,
                imageRendering: 'auto',
                display: 'block',
              }}
            />
            {/* Safe Zone Overlay — HTML only, never touches canvas ctx */}
            {showSafeZone && canvasSize.w > 0 && (
              <SafeZoneOverlay mode={szMode} />
            )}
          </div>
        </div>

        {/* ── RIGHT SIDEBAR: Controls ── */}
        <aside
          id="studio-right-sidebar"
          className="w-72 flex-shrink-0 flex flex-col border-l border-white/[0.06]
                     bg-[#0B0D13]/80 overflow-hidden"
        >
          {/* Scrollable controls */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">

            {/* ── PRESETS ── */}
            <SectionHeader icon={<Bookmark size={12} />} title="Presets" />
            <div className="space-y-2.5 mb-2">
              <div className="flex gap-1.5">
                <input
                  id="preset-name-input"
                  type="text"
                  value={presetName}
                  onChange={e => setPresetName(e.target.value)}
                  placeholder="Preset name (optional)..."
                  maxLength={32}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10
                             text-xs text-white placeholder-white/25 focus:outline-none
                             focus:border-violet-500/50 transition-colors"
                />
                <button
                  id="save-preset-btn"
                  onClick={handleSavePreset}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold
                              border transition-all flex-shrink-0
                              ${presetSaved
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                : 'bg-violet-500/20 border-violet-500/40 text-violet-200 hover:bg-violet-500/30'
                              }`}
                >
                  {presetSaved ? <Check size={12} /> : <Bookmark size={12} />}
                  {presetSaved ? 'Saved' : 'Save Preset'}
                </button>
              </div>

              {presets.length > 0 && (
                <div id="preset-list" className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {presets.map(preset => (
                    <div
                      key={preset.id}
                      className="flex items-center gap-1 rounded-xl bg-white/[0.04] border border-white/[0.08]
                                 hover:border-violet-500/35 transition-colors group"
                    >
                      <button
                        id={`preset-load-${preset.id}`}
                        onClick={() => handleLoadPreset(preset)}
                        className="flex-1 min-w-0 text-left px-2.5 py-1.5"
                      >
                        <p className="text-xs font-semibold text-white/80 group-hover:text-white truncate">
                          {preset.name}
                        </p>
                        <p className="text-[10px] text-white/30 truncate">
                          {preset.settings.paletteName} · {preset.settings.objectCount} objs · {preset.settings.speed.toFixed(1)}x
                        </p>
                      </button>
                      <button
                        id={`preset-delete-${preset.id}`}
                        onClick={() => handleDeletePreset(preset.id)}
                        title="Delete preset"
                        className="p-1.5 mr-1 rounded-lg text-white/25 hover:text-red-400
                                   hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ── PHYSICS ── */}
            <SectionHeader icon={<Sliders size={12} />} title="Physics" />
            <div className="space-y-3">
              <CtrlSlider id="ctrl-gravity"    label="Gravity"          value={gravity}     min={0}   max={2}  step={0.05} onChange={setGravity} />
              <CtrlSlider id="ctrl-speed"      label="Speed"            value={speed}       min={0.2} max={3}  step={0.05} onChange={setSpeed} />
              <CtrlSlider id="ctrl-bounciness" label="Bounciness"       value={bounciness}  min={0}   max={1}  step={0.01} onChange={setBounciness} />
              <CtrlSlider id="ctrl-count"      label={objectCountLabel} value={objectCount} min={1}   max={30} step={1}    onChange={setObjectCount} />

              {simulationId === 'line-arena' && (
                <div className="space-y-3 pt-1">
                  <CtrlSlider
                    id="ctrl-shrink-speed"
                    label="Ring Shrink Speed"
                    value={shrinkSpeed}
                    min={0.2}
                    max={3}
                    step={0.05}
                    unit="x"
                    onChange={setShrinkSpeed}
                  />
                  <div>
                    <label
                      htmlFor="ctrl-participants"
                      className="text-xs text-white/50 font-medium block mb-1.5"
                    >
                      Participant Names{' '}
                      <span className="text-white/25">(one per line or comma)</span>
                    </label>
                    <textarea
                      id="ctrl-participants"
                      rows={4}
                      value={participantsText}
                      onChange={e => handleParticipantsChange(e.target.value)}
                      placeholder={'Nova\nCyber\nBlaze\nVortex'}
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs
                                 text-white placeholder-white/25 focus:outline-none
                                 focus:border-violet-500/50 transition-colors resize-y leading-relaxed"
                    />
                  </div>
                </div>
              )}

              {simulationId === 'rhythm-polygon' && (
                <div>
                  <span className="text-xs text-white/50 font-medium block mb-1.5">
                    Polygon Shape
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { sides: 3 as const, label: 'Triangle' },
                      { sides: 6 as const, label: 'Hexagon' },
                      { sides: 8 as const, label: 'Octagon' },
                    ]).map(({ sides, label }) => (
                      <button
                        key={sides}
                        id={`poly-sides-${sides}`}
                        onClick={() => setPolygonSides(sides)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-all
                                    ${polygonSides === sides
                                      ? 'bg-violet-500/20 border-violet-500/50 text-violet-300'
                                      : 'bg-white/5 border-white/10 text-white/40 hover:text-white/75'
                                    }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ── VISUAL ── */}
            <SectionHeader icon={<Palette size={12} />} title="Visual" />
            <div className="space-y-3">
              {/* BG Color */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-white/50 font-medium">Background</span>
                <div className="flex items-center gap-2">
                  <input
                    id="ctrl-bg-color"
                    type="color"
                    value={bgColor}
                    onChange={e => setBgColor(e.target.value)}
                    className="w-7 h-7 rounded-lg cursor-pointer border border-white/10 bg-transparent p-0.5"
                  />
                  <span className="text-xs text-white/30 font-mono">{bgColor}</span>
                </div>
              </div>

              {/* Neon Palette */}
              <div>
                <span className="text-xs text-white/50 font-medium block mb-2">Neon Palette</span>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(NEON_PALETTES).map(([name, colors]) => (
                    <button
                      key={name}
                      id={`palette-${name.toLowerCase()}`}
                      onClick={() => setPaletteName(name)}
                      title={name}
                      className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold
                                  border transition-all duration-150
                                  ${paletteName === name
                                    ? 'border-white/30 bg-white/10 text-white'
                                    : 'border-white/[0.07] text-white/40 hover:text-white/70 hover:border-white/20'
                                  }`}
                    >
                      {colors.slice(0, 3).map(c => (
                        <span key={c} className="w-2.5 h-2.5 rounded-full" style={{ background: c }} />
                      ))}
                      {name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hook Title */}
              <div>
                <label htmlFor="ctrl-hook-title"
                       className="text-xs text-white/50 font-medium block mb-1.5">
                  Hook Title <span className="text-white/25">(drawn on canvas)</span>
                </label>
                <input
                  id="ctrl-hook-title"
                  type="text"
                  value={hookTitle}
                  onChange={e => setHookTitle(e.target.value)}
                  placeholder="e.g. Watch Until The End! 👀"
                  maxLength={60}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs
                             text-white placeholder-white/25 focus:outline-none
                             focus:border-violet-500/50 transition-colors"
                />
              </div>
            </div>

            {/* ── AUDIO ── */}
            <SectionHeader icon={<Music2 size={12} />} title="Audio" />
            <div className="space-y-3">
              {/* Musical scale */}
              <div>
                <label htmlFor="ctrl-scale"
                       className="text-xs text-white/50 font-medium block mb-1.5">
                  Musical Scale
                </label>
                <select
                  id="ctrl-scale"
                  value={scale}
                  onChange={e => setScale(e.target.value as ScaleName)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs
                             text-white/80 focus:outline-none focus:border-violet-500/50
                             transition-colors appearance-none cursor-pointer"
                >
                  {SCALE_NAMES.map(n => (
                    <option key={n} value={n} className="bg-[#0B0D13]">{n}</option>
                  ))}
                </select>
              </div>

              {/* Volume + mute */}
              <div className="flex items-center gap-2">
                <button
                  id="ctrl-mute"
                  onClick={() => setMuted(m => !m)}
                  className={`flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center
                              border transition-all
                              ${muted
                                ? 'bg-red-500/15 border-red-500/40 text-red-400'
                                : 'bg-white/5 border-white/10 text-white/50 hover:text-white/80'
                              }`}
                >
                  {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                </button>
                <div className="flex-1">
                  <CtrlSlider
                    id="ctrl-volume" label="Volume" value={volume}
                    min={0} max={1} step={0.01}
                    onChange={v => { setVolume(v); if (muted && v > 0) setMuted(false); }}
                  />
                </div>
              </div>

              <div className="flex items-start gap-1.5 p-2.5 rounded-xl bg-violet-500/[0.07]
                              border border-violet-500/15">
                <Info size={11} className="text-violet-400 mt-0.5 flex-shrink-0" />
                <p className="text-[10px] text-white/35 leading-relaxed">
                  Audio is routed to both speakers and the recording stream.
                  Exported videos include synchronized sound.
                </p>
              </div>
            </div>

            {/* ── EXPORT ── */}
            <SectionHeader icon={<Clapperboard size={12} />} title="Export" />
            <div className="space-y-3">
              {/* Auto-Stop */}
              <div>
                <span className="text-xs text-white/50 font-medium block mb-2">Auto-Stop Duration</span>
                <div className="flex flex-wrap gap-1.5">
                  {AUTO_STOP_OPTIONS.map(opt => (
                    <button
                      key={opt}
                      id={`autostop-${opt}`}
                      onClick={() => setAutoStop(opt as AutoStopDuration)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all
                                  ${autoStop === opt
                                    ? 'bg-violet-500/20 border-violet-500/50 text-violet-300'
                                    : 'bg-white/5 border-white/10 text-white/40 hover:text-white/70'
                                  }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* 9:16 info badge */}
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl
                              bg-white/[0.03] border border-white/[0.07]">
                <div className="w-5 h-9 rounded-sm border-2 border-white/20 flex-shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-white/60">9:16 Vertical Video</p>
                  <p className="text-[10px] text-white/30">1080 × 1920 · 60fps · 8 Mbps</p>
                </div>
              </div>
            </div>

            {/* Spacer at bottom */}
            <div className="h-4" />
          </div>

          {/* ── Sticky Playback + Record Bar ── */}
          <div className="flex-shrink-0 p-3 border-t border-white/[0.06] space-y-2">
            {/* Play/Pause + Reset */}
            <div className="flex gap-2">
              <button
                id="studio-play-pause"
                onClick={() => setIsPlaying(p => !p)}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl
                           text-sm font-semibold transition-all duration-200
                           bg-white/5 border border-white/10 text-white/60
                           hover:bg-white/10 hover:border-white/20 hover:text-white"
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                id="studio-reset"
                onClick={handleReset}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl
                           text-sm font-semibold transition-all duration-200
                           bg-white/5 border border-white/10 text-white/50
                           hover:bg-white/10 hover:border-white/20 hover:text-white/80"
              >
                <RotateCcw size={14} />
              </button>
            </div>

            {/* Record & Export */}
            <button
              id="studio-record-btn"
              onClick={handleRecordToggle}
              className={`w-full flex items-center justify-center gap-2.5 py-3 rounded-xl
                          text-sm font-bold transition-all duration-300
                          ${isRecording
                            ? `bg-red-500/20 border border-red-500/50 text-red-300
                               shadow-[0_0_20px_rgba(239,68,68,0.3)]
                               hover:bg-red-500/30`
                            : `bg-gradient-to-r from-red-500 to-rose-500 text-white
                               shadow-[0_0_20px_rgba(239,68,68,0.4)]
                               hover:from-red-400 hover:to-rose-400
                               hover:shadow-[0_0_28px_rgba(239,68,68,0.6)]`
                          }`}
            >
              {isRecording ? (
                <>
                  <StopCircle size={16} className="animate-pulse" />
                  Stop · {fmtDuration(duration)}
                </>
              ) : (
                <>
                  <Circle size={14} className="fill-white" />
                  Record &amp; Export
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default StudioPage;
