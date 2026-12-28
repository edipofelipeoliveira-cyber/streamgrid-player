import type { SfxVolumeLevel } from '../types/media';

export type SfxKind =
  | 'focus'
  | 'nav'
  | 'select'
  | 'back'
  | 'toggleOn'
  | 'toggleOff'
  | 'kidsEnter'
  | 'kidsExit'
  | 'error';

/**
 * VISTUNO Tactile UI SFX Engine (Zero-latency Web Audio API synthesizer)
 * Inspired by Apple TV (tvOS), PlayStation 5, and Nintendo Switch:
 * warm, soft low-pass filtered organic tones — never harsh 8-bit beeps.
 * 100% offline-ready (Web & Android APK), zero copyright/CORS issues.
 */

let audioCtx: AudioContext | null = null;
let sfxEnabled = true;
let sfxMasterGain = 0.22; // medium
let lastFocusTs = 0;
let lastAnyTs = 0;

const VOLUME_MAP: Record<SfxVolumeLevel, number> = {
  soft: 0.11,
  medium: 0.22,
  crisp: 0.36,
};

export function configureSfx(enabled: boolean, volume: SfxVolumeLevel): void {
  sfxEnabled = enabled;
  sfxMasterGain = VOLUME_MAP[volume] ?? VOLUME_MAP.medium;
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  opts: {
    freqStart: number;
    freqEnd?: number;
    type?: OscillatorType;
    duration: number;
    delay?: number;
    gain: number;
    cutoffHz?: number;
  }
): void {
  const now = ctx.currentTime + (opts.delay || 0);
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();

  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freqStart, now);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + opts.duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(opts.cutoffHz || 1800, now);
  filter.Q.setValueAtTime(0.7, now);

  const peak = Math.max(0.0001, opts.gain * sfxMasterGain);
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(peak, now + Math.min(0.012, opts.duration * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + opts.duration + 0.02);
}

export function playSfx(kind: SfxKind, force = false): void {
  if (!force && !sfxEnabled) return;

  const nowMs = performance.now();
  if (kind === 'focus') {
    if (nowMs - lastFocusTs < 48) return;
    lastFocusTs = nowMs;
  } else if (kind !== 'kidsEnter' && kind !== 'kidsExit' && !force) {
    if (nowMs - lastAnyTs < 35) return;
    lastAnyTs = nowMs;
  }

  const ctx = getContext();
  if (!ctx) return;

  switch (kind) {
    case 'focus':
      // Soft wooden/glass tick (tvOS / PS5 card glide)
      playTone(ctx, {
        freqStart: 540,
        freqEnd: 330,
        type: 'triangle',
        duration: 0.032,
        gain: 0.36,
        cutoffHz: 1150,
      });
      break;

    case 'nav':
      // Subtle airy double-step for menu/tab transitions
      playTone(ctx, {
        freqStart: 420,
        freqEnd: 520,
        type: 'sine',
        duration: 0.065,
        gain: 0.42,
        cutoffHz: 1600,
      });
      playTone(ctx, {
        freqStart: 630,
        freqEnd: 690,
        type: 'sine',
        duration: 0.075,
        delay: 0.035,
        gain: 0.24,
        cutoffHz: 1900,
      });
      break;

    case 'select':
      // Crisp, warm crystalline confirm
      playTone(ctx, {
        freqStart: 587.33, // D5
        freqEnd: 659.25, // E5
        type: 'sine',
        duration: 0.085,
        gain: 0.48,
        cutoffHz: 2200,
      });
      playTone(ctx, {
        freqStart: 880, // A5 harmonic
        type: 'triangle',
        duration: 0.095,
        delay: 0.02,
        gain: 0.22,
        cutoffHz: 2400,
      });
      break;

    case 'back':
      // Gentle downward hush for back/close
      playTone(ctx, {
        freqStart: 420,
        freqEnd: 265,
        type: 'sine',
        duration: 0.085,
        gain: 0.42,
        cutoffHz: 1200,
      });
      break;

    case 'toggleOn':
      playTone(ctx, {
        freqStart: 493.88,
        freqEnd: 659.25,
        type: 'sine',
        duration: 0.065,
        gain: 0.45,
        cutoffHz: 2000,
      });
      break;

    case 'toggleOff':
      playTone(ctx, {
        freqStart: 523.25,
        freqEnd: 369.99,
        type: 'sine',
        duration: 0.065,
        gain: 0.38,
        cutoffHz: 1400,
      });
      break;

    case 'kidsEnter':
      // Warm, cheerful magical harp/chime pentatonic rise (C5 -> E5 -> G5 -> C6)
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        playTone(ctx, {
          freqStart: freq,
          type: 'sine',
          duration: 0.38,
          delay: i * 0.095,
          gain: 0.46 - i * 0.04,
          cutoffHz: 2800,
        });
        playTone(ctx, {
          freqStart: freq * 2,
          type: 'triangle',
          duration: 0.24,
          delay: i * 0.095 + 0.01,
          gain: 0.12,
          cutoffHz: 3200,
        });
      });
      break;

    case 'kidsExit':
      // Calm cinema return cadence (G4 -> E4 -> C4)
      [493.88, 392.0, 329.63].forEach((freq, i) => {
        playTone(ctx, {
          freqStart: freq,
          type: 'sine',
          duration: 0.26,
          delay: i * 0.085,
          gain: 0.38,
          cutoffHz: 1700,
        });
      });
      break;

    case 'error':
      playTone(ctx, {
        freqStart: 220,
        freqEnd: 175,
        type: 'triangle',
        duration: 0.11,
        gain: 0.45,
        cutoffHz: 900,
      });
      playTone(ctx, {
        freqStart: 185,
        freqEnd: 145,
        type: 'triangle',
        duration: 0.13,
        delay: 0.12,
        gain: 0.42,
        cutoffHz: 850,
      });
      break;
  }
}
