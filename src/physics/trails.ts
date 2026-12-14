/**
 * Pure analytical calculations for 3D Keplerian orbital history trails.
 * Decoupled from Three.js for deterministic unit testing.
 */

export interface TrailSettings {
  enabled: boolean;
  /** Angular arc length behind the planet in degrees (30..320) */
  lengthDeg: number;
  /** Visual fade persistence duration in seconds (0.5..8.0) */
  fadeDurationSec: number;
}

export interface TrailPreset {
  id: string;
  label: string;
  lengthDeg: number;
  fadeDurationSec: number;
}

export const DEFAULT_TRAIL_SETTINGS: TrailSettings = {
  enabled: true,
  lengthDeg: 135,
  fadeDurationSec: 2.5,
};

export const TRAIL_PRESETS: TrailPreset[] = [
  { id: 'short', label: 'Short', lengthDeg: 55, fadeDurationSec: 1.0 },
  { id: 'medium', label: 'Medium', lengthDeg: 135, fadeDurationSec: 2.5 },
  { id: 'long', label: 'Long', lengthDeg: 235, fadeDurationSec: 4.5 },
  { id: 'sweep', label: 'Full Sweep', lengthDeg: 320, fadeDurationSec: 7.0 },
];

export const TRAIL_MIN_DEG = 30;
export const TRAIL_MAX_DEG = 320;
export const TRAIL_MIN_FADE_SEC = 0.5;
export const TRAIL_MAX_FADE_SEC = 8.0;

export function clampTrailLengthDeg(deg: number): number {
  if (!Number.isFinite(deg)) return DEFAULT_TRAIL_SETTINGS.lengthDeg;
  return Math.max(TRAIL_MIN_DEG, Math.min(TRAIL_MAX_DEG, Math.round(deg)));
}

export function clampTrailFadeDurationSec(sec: number): number {
  if (!Number.isFinite(sec)) return DEFAULT_TRAIL_SETTINGS.fadeDurationSec;
  return Math.max(TRAIL_MIN_FADE_SEC, Math.min(TRAIL_MAX_FADE_SEC, Math.round(sec * 10) / 10));
}

/**
 * Convert user-facing fade duration (0.5s .. 8.0s) into a fragment shader falloff exponent.
 * Shorter fade durations produce a steeper decay near the planet; longer durations keep
 * the orbital wake luminous further back along the arc.
 */
export function computeTrailFadeExponent(fadeDurationSec: number): number {
  const clamped = clampTrailFadeDurationSec(fadeDurationSec);
  const t =
    (clamped - TRAIL_MIN_FADE_SEC) /
    Math.max(1e-5, TRAIL_MAX_FADE_SEC - TRAIL_MIN_FADE_SEC);
  // Smooth inverse curve: 0.5s -> 3.4 (sharp fade), 2.5s -> 1.75, 8.0s -> 0.55 (long persistent glow)
  return 0.55 + Math.pow(1 - t, 1.45) * 2.85;
}

/**
 * Compute historical simulation timestamps from tail (index 0) to current head (index = segments).
 * Respects playback direction so reversing time flips the wake behind the direction of travel.
 */
export function computeTrailSampleTimes(
  simDays: number,
  orbitalPeriodDays: number,
  lengthDeg: number,
  directionSign: 1 | -1,
  segments: number,
): number[] {
  const count = Math.max(2, Math.floor(segments));
  const clampedDeg = clampTrailLengthDeg(lengthDeg);
  const arcFraction = clampedDeg / 360;
  const spanDays = Math.max(1e-5, orbitalPeriodDays) * arcFraction;
  const dir = directionSign < 0 ? -1 : 1;

  const times: number[] = new Array(count + 1);
  for (let i = 0; i <= count; i++) {
    const progress = i / count; // 0 = oldest tail, 1 = current planet head
    const ageFraction = 1 - progress;
    times[i] = simDays - dir * ageFraction * spanDays;
  }
  return times;
}

/**
 * Compute per-vertex opacity for a normalized progress position in [0, 1] (0 = tail, 1 = head).
 */
export function computeTrailAlpha(
  normalizedProgress: number,
  fadeDurationSec: number,
  baseOpacity = 0.85,
): number {
  const p = Math.max(0, Math.min(1, normalizedProgress));
  const exponent = computeTrailFadeExponent(fadeDurationSec);
  const tailSoft = Math.min(1, p / 0.08);
  return Math.max(0, Math.min(1, Math.pow(p, exponent) * tailSoft * baseOpacity));
}
