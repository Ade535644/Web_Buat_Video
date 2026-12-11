// ============================================================
// Audio Synth Engine — Web Audio API
// Dual routing: speakers + MediaStreamDestination (for recording)
// ============================================================

export type ScaleName =
  | 'C Major Pentatonic'
  | 'A Minor'
  | 'Cyberpunk Synth'
  | 'Lo-Fi Chill';

export const SCALE_NAMES: ScaleName[] = [
  'C Major Pentatonic',
  'A Minor',
  'Cyberpunk Synth',
  'Lo-Fi Chill',
];

/** Frequency arrays (Hz) for each scale — 10 notes each */
const SCALES: Record<ScaleName, number[]> = {
  'C Major Pentatonic': [
    261.63, 293.66, 329.63, 392.0, 440.0,
    523.25, 587.33, 659.25, 783.99, 880.0,
  ],
  'A Minor': [
    220.0, 246.94, 261.63, 293.66, 329.63,
    349.23, 392.0, 440.0, 493.88, 523.25,
  ],
  'Cyberpunk Synth': [
    130.81, 155.56, 185.0, 207.65, 233.08,
    261.63, 311.13, 369.99, 415.3, 466.16,
  ],
  'Lo-Fi Chill': [
    196.0, 220.0, 246.94, 261.63, 293.66,
    329.63, 349.23, 392.0, 440.0, 493.88,
  ],
};

const NOTE_THROTTLE_SEC = 0.055; // max ~18 notes/sec

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mediaStreamDest: MediaStreamAudioDestinationNode | null = null;

  private _initialized = false;
  private _volume = 0.65;
  private _muted = false;
  private _scale: ScaleName = 'C Major Pentatonic';
  private _noteIndex = 0;
  private _lastNoteTime = 0;

  // ── Lifecycle ──────────────────────────────────────────────

  async init(): Promise<void> {
    if (this._initialized) return;
    this.ctx = new AudioContext({ sampleRate: 44100 });
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this._volume;
    this.mediaStreamDest = this.ctx.createMediaStreamDestination();

    // Dual routing: speakers + MediaStream destination
    this.masterGain.connect(this.ctx.destination);
    this.masterGain.connect(this.mediaStreamDest);
    this._initialized = true;
  }

  async resume(): Promise<void> {
    if (this.ctx?.state === 'suspended') await this.ctx.resume();
  }

  suspend(): void {
    this.ctx?.suspend();
  }

  destroy(): void {
    this.ctx?.close();
    this.ctx = null;
    this.masterGain = null;
    this.mediaStreamDest = null;
    this._initialized = false;
  }

  get initialized(): boolean { return this._initialized; }
  get volume(): number { return this._volume; }
  get muted(): boolean { return this._muted; }
  get scale(): ScaleName { return this._scale; }

  // ── Audio routing ─────────────────────────────────────────

  /** Returns the audio track to mix into the recorded MediaStream */
  getAudioTrack(): MediaStreamTrack | null {
    return this.mediaStreamDest?.stream.getAudioTracks()[0] ?? null;
  }

  // ── Controls ──────────────────────────────────────────────

  setVolume(v: number): void {
    this._volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && !this._muted) {
      this.masterGain.gain.setTargetAtTime(this._volume, this.ctx!.currentTime, 0.02);
    }
  }

  setMute(muted: boolean): void {
    this._muted = muted;
    if (this.masterGain && this.ctx) {
      const target = muted ? 0 : this._volume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
  }

  setScale(name: ScaleName): void {
    this._scale = name;
    this._noteIndex = 0;
  }

  // ── Voices ────────────────────────────────────────────────

  /**
   * Marimba-like voice: sine fundamental + detuned triangle overtone
   * Attack 5ms, decay to 25% at 100ms, full release by 650ms
   */
  playNote(noteIdx?: number): void {
    if (!this.ctx || !this.masterGain) return;
    if (this._muted) return;

    const now = this.ctx.currentTime;
    if (now - this._lastNoteTime < NOTE_THROTTLE_SEC) return;
    this._lastNoteTime = now;

    if (this.ctx.state === 'suspended') void this.ctx.resume();

    const scale = SCALES[this._scale];
    const idx =
      noteIdx !== undefined
        ? Math.abs(noteIdx) % scale.length
        : this._noteIndex++ % scale.length;
    const freq = scale[idx];

    // Fundamental (sine)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = freq;

    // Overtone (triangle, slight detune for warmth)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = freq * 2.015;

    // Mix overtone at 25% level
    const blendGain = this.ctx.createGain();
    blendGain.gain.value = 0.25;

    // ADSR envelope
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(0.5, now + 0.005);  // attack
    env.gain.exponentialRampToValueAtTime(0.12, now + 0.1); // decay
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.65); // release

    osc1.connect(env);
    osc2.connect(blendGain);
    blendGain.connect(env);
    env.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.7);
    osc2.stop(now + 0.7);
  }

  /**
   * Bass impact: sine pitched from 85Hz → 38Hz with punchy envelope
   */
  playBass(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this._muted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.65, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}
