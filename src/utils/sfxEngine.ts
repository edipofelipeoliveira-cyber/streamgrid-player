import type { SfxProfileId, SfxVolumeLevel } from '../types/media';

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
 * 4 curated acoustic profiles for Smart TV & Desktop:
 *  - vistuno : Warm organic wood/glass micro-ticks (tvOS / PS5 inspired)
 *  - cinema  : Deep velvet low-frequency home-theater sub-bass pulses
 *  - crystal : Airy, bright high-harmonic studio chimes & glass pings
 *  - retro   : Snappy mechanical clicks & clean nostalgic set-top tones
 * 100% offline-ready (Web & Android APK), zero external audio latency.
 */

let audioCtx: AudioContext | null = null;
let sfxEnabled = true;
let sfxMasterGain = 0.22; // medium
let sfxProfile: SfxProfileId = 'vistuno';
let lastFocusTs = 0;
let lastAnyTs = 0;

const VOLUME_MAP: Record<SfxVolumeLevel, number> = {
  soft: 0.11,
  medium: 0.22,
  crisp: 0.36,
};

export function configureSfx(
  enabled: boolean,
  volume: SfxVolumeLevel,
  profile: SfxProfileId = sfxProfile
): void {
  sfxEnabled = enabled;
  sfxMasterGain = VOLUME_MAP[volume] ?? VOLUME_MAP.medium;
  sfxProfile = profile;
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

function playProfileSfx(ctx: AudioContext, kind: SfxKind, profile: SfxProfileId): void {
  if (kind === 'kidsEnter') {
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
    return;
  }

  if (kind === 'kidsExit') {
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
    return;
  }

  if (kind === 'error') {
    playTone(ctx, { freqStart: 220, freqEnd: 175, type: 'triangle', duration: 0.11, gain: 0.45, cutoffHz: 900 });
    playTone(ctx, {
      freqStart: 185,
      freqEnd: 145,
      type: 'triangle',
      duration: 0.13,
      delay: 0.12,
      gain: 0.42,
      cutoffHz: 850,
    });
    return;
  }

  // PROFILE 2: CINEMA OLED (Deep velvet home-theater resonance)
  if (profile === 'cinema') {
    switch (kind) {
      case 'focus':
        playTone(ctx, { freqStart: 195, freqEnd: 120, type: 'sine', duration: 0.042, gain: 0.52, cutoffHz: 520 });
        break;
      case 'nav':
        playTone(ctx, { freqStart: 220, freqEnd: 293.66, type: 'sine', duration: 0.1, gain: 0.48, cutoffHz: 780 });
        playTone(ctx, { freqStart: 146.83, type: 'triangle', duration: 0.12, delay: 0.02, gain: 0.26, cutoffHz: 460 });
        break;
      case 'select':
        playTone(ctx, { freqStart: 261.63, freqEnd: 329.63, type: 'sine', duration: 0.13, gain: 0.55, cutoffHz: 920 });
        playTone(ctx, { freqStart: 130.81, type: 'sine', duration: 0.16, gain: 0.35, cutoffHz: 380 });
        break;
      case 'back':
        playTone(ctx, { freqStart: 240, freqEnd: 140, type: 'sine', duration: 0.11, gain: 0.48, cutoffHz: 560 });
        break;
      case 'toggleOn':
        playTone(ctx, { freqStart: 246.94, freqEnd: 329.63, type: 'sine', duration: 0.09, gain: 0.5, cutoffHz: 840 });
        break;
      case 'toggleOff':
        playTone(ctx, { freqStart: 293.66, freqEnd: 196, type: 'sine', duration: 0.09, gain: 0.44, cutoffHz: 680 });
        break;
    }
    return;
  }

  // PROFILE 3: CRISTAL STUDIO (Bright, airy harmonic glass chimes)
  if (profile === 'crystal') {
    switch (kind) {
      case 'focus':
        playTone(ctx, { freqStart: 1180, freqEnd: 920, type: 'sine', duration: 0.028, gain: 0.24, cutoffHz: 3400 });
        break;
      case 'nav':
        playTone(ctx, { freqStart: 880, freqEnd: 1046.5, type: 'sine', duration: 0.08, gain: 0.3, cutoffHz: 3600 });
        playTone(ctx, { freqStart: 1318.5, type: 'sine', duration: 0.11, delay: 0.035, gain: 0.18, cutoffHz: 4200 });
        break;
      case 'select':
        playTone(ctx, { freqStart: 1046.5, type: 'sine', duration: 0.11, gain: 0.32, cutoffHz: 4200 });
        playTone(ctx, { freqStart: 1567.98, type: 'sine', duration: 0.14, delay: 0.028, gain: 0.22, cutoffHz: 4800 });
        break;
      case 'back':
        playTone(ctx, { freqStart: 987.77, freqEnd: 659.25, type: 'sine', duration: 0.095, gain: 0.28, cutoffHz: 2800 });
        break;
      case 'toggleOn':
        playTone(ctx, { freqStart: 783.99, freqEnd: 1174.66, type: 'sine', duration: 0.085, gain: 0.32, cutoffHz: 3800 });
        break;
      case 'toggleOff':
        playTone(ctx, { freqStart: 1046.5, freqEnd: 698.46, type: 'sine', duration: 0.085, gain: 0.26, cutoffHz: 2600 });
        break;
    }
    return;
  }

  // PROFILE 4: TV RETRÔ (Snappy mechanical click & clean soft synth)
  if (profile === 'retro') {
    switch (kind) {
      case 'focus':
        playTone(ctx, { freqStart: 680, freqEnd: 460, type: 'square', duration: 0.022, gain: 0.22, cutoffHz: 1450 });
        break;
      case 'nav':
        playTone(ctx, { freqStart: 523.25, type: 'triangle', duration: 0.045, gain: 0.38, cutoffHz: 2100 });
        playTone(ctx, { freqStart: 783.99, type: 'triangle', duration: 0.055, delay: 0.042, gain: 0.32, cutoffHz: 2400 });
        break;
      case 'select':
        playTone(ctx, { freqStart: 587.33, type: 'square', duration: 0.04, gain: 0.24, cutoffHz: 1800 });
        playTone(ctx, { freqStart: 880, type: 'triangle', duration: 0.085, delay: 0.04, gain: 0.38, cutoffHz: 2600 });
        break;
      case 'back':
        playTone(ctx, { freqStart: 440, type: 'triangle', duration: 0.045, gain: 0.34, cutoffHz: 1500 });
        playTone(ctx, { freqStart: 329.63, type: 'triangle', duration: 0.065, delay: 0.042, gain: 0.3, cutoffHz: 1200 });
        break;
      case 'toggleOn':
        playTone(ctx, { freqStart: 440, type: 'square', duration: 0.038, gain: 0.22, cutoffHz: 1700 });
        playTone(ctx, { freqStart: 659.25, type: 'square', duration: 0.055, delay: 0.038, gain: 0.22, cutoffHz: 1900 });
        break;
      case 'toggleOff':
        playTone(ctx, { freqStart: 659.25, type: 'square', duration: 0.038, gain: 0.2, cutoffHz: 1500 });
        playTone(ctx, { freqStart: 440, type: 'square', duration: 0.055, delay: 0.038, gain: 0.18, cutoffHz: 1300 });
        break;
    }
    return;
  }

  // PROFILE 1: VISTUNO CLÁSSICO (Default warm organic wood/glass)
  switch (kind) {
    case 'focus':
      playTone(ctx, { freqStart: 540, freqEnd: 330, type: 'triangle', duration: 0.032, gain: 0.36, cutoffHz: 1150 });
      break;
    case 'nav':
      playTone(ctx, { freqStart: 420, freqEnd: 520, type: 'sine', duration: 0.065, gain: 0.42, cutoffHz: 1600 });
      playTone(ctx, { freqStart: 630, freqEnd: 690, type: 'sine', duration: 0.075, delay: 0.035, gain: 0.24, cutoffHz: 1900 });
      break;
    case 'select':
      playTone(ctx, { freqStart: 587.33, freqEnd: 659.25, type: 'sine', duration: 0.085, gain: 0.48, cutoffHz: 2200 });
      playTone(ctx, { freqStart: 880, type: 'triangle', duration: 0.095, delay: 0.02, gain: 0.22, cutoffHz: 2400 });
      break;
    case 'back':
      playTone(ctx, { freqStart: 420, freqEnd: 265, type: 'sine', duration: 0.085, gain: 0.42, cutoffHz: 1200 });
      break;
    case 'toggleOn':
      playTone(ctx, { freqStart: 493.88, freqEnd: 659.25, type: 'sine', duration: 0.065, gain: 0.45, cutoffHz: 2000 });
      break;
    case 'toggleOff':
      playTone(ctx, { freqStart: 523.25, freqEnd: 369.99, type: 'sine', duration: 0.065, gain: 0.38, cutoffHz: 1400 });
      break;
  }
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

  playProfileSfx(ctx, kind, sfxProfile);
}
