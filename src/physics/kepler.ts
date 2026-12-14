export interface OrbitalElements {
  /** Semi-major axis in Astronomical Units (AU) */
  semiMajorAxisAu: number;
  /** Orbital eccentricity (0 = circular, < 1 = elliptical) */
  eccentricity: number;
  /** Orbital inclination to reference plane in degrees */
  inclinationDeg: number;
  /** Longitude of ascending node in degrees */
  longitudeAscendingNodeDeg: number;
  /** Argument of periapsis in degrees */
  argumentPeriapsisDeg: number;
  /** Mean anomaly at J2000 / reference epoch in degrees */
  meanAnomalyEpochDeg: number;
  /** Sidereal orbital period in Earth days */
  orbitalPeriodDays: number;
}

export interface OrbitalState3D {
  /** True physical heliocentric position in AU (Y-up ecliptic frame) */
  physicalAu: { x: number; y: number; z: number };
  /** Scene-scaled Orrery position in Three.js world units */
  scenePos: { x: number; y: number; z: number };
  /** Instantaneous radial distance from host star in AU */
  radiusAu: number;
  /** Instantaneous orbital speed in km/s via vis-viva equation */
  velocityKmS: number;
  /** True anomaly in degrees [0, 360) */
  trueAnomalyDeg: number;
  /** Eccentric anomaly in radians */
  eccentricAnomalyRad: number;
  /** Mean anomaly in degrees [0, 360) */
  meanAnomalyDeg: number;
  /** Normalized orbital phase [0, 1) */
  orbitalPhase: number;
}

export interface RadialScaleConfig {
  /** Minimum display radius in scene units (outside star surface) */
  minSceneRadius: number;
  /** Maximum display radius in scene units */
  maxSceneRadius: number;
  /** Minimum AU in this system */
  minAu: number;
  /** Maximum AU in this system */
  maxAu: number;
  /** Power exponent for non-linear compression (0.38 = balanced Orrery, 0.72 = wide) */
  compressionPower: number;
}

export interface HabitableZoneBounds {
  innerConservativeAu: number;
  outerConservativeAu: number;
  innerOptimisticAu: number;
  outerOptimisticAu: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;

/**
 * Standard gravitational parameter of the Sun in (AU * (km/s)^2):
 * GM_sun = 1.3271244e11 km^3/s^2, 1 AU = 1.495978707e8 km
 * GM_sun / AU = 887.1279 km^2/s^2
 */
export const SOLAR_GM_AU_KMS2 = 887.1279;

/**
 * Normalize an angle in radians to [0, 2*PI).
 */
export function normalizeRadians(rad: number): number {
  const m = rad % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

/**
 * Normalize an angle in degrees to [0, 360).
 */
export function normalizeDegrees(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/**
 * Solve Kepler's Equation M = E - e * sin(E) for eccentric anomaly E (radians)
 * using Newton-Raphson iteration with Halley-safe initial guess.
 */
export function solveKeplerEquation(meanAnomalyRad: number, eccentricity: number): number {
  const M = normalizeRadians(meanAnomalyRad);
  const e = Math.max(0, Math.min(0.99, eccentricity));

  if (e < 1e-7) {
    return M;
  }

  // Good initial guess across low and high eccentricities
  let E = e < 0.8 ? M + e * Math.sin(M) : Math.PI;

  for (let i = 0; i < 12; i++) {
    const f = E - e * Math.sin(E) - M;
    const fPrime = 1 - e * Math.cos(E);
    const delta = f / fPrime;
    E -= delta;
    if (Math.abs(delta) < 1e-10) {
      break;
    }
  }

  return normalizeRadians(E);
}

/**
 * Convert eccentric anomaly E to true anomaly nu (radians in [0, 2*PI)).
 */
export function eccentricToTrueAnomaly(E: number, eccentricity: number): number {
  const sinHalfE = Math.sin(E / 2);
  const cosHalfE = Math.cos(E / 2);
  const sqrtFactor = Math.sqrt((1 + eccentricity) / Math.max(1e-9, 1 - eccentricity));
  const nu = 2 * Math.atan2(sqrtFactor * sinHalfE, cosHalfE);
  return normalizeRadians(nu);
}

/**
 * Map a physical radial distance in AU to a visually clear 3D Orrery scene radius
 * using monotonic power-law compression while preserving exact angular geometry.
 */
export function mapAuToSceneRadius(radiusAu: number, scale: RadialScaleConfig): number {
  if (radiusAu <= 0) return 0;
  const safeMin = Math.max(1e-5, scale.minAu);
  const safeMax = Math.max(safeMin * 1.1, scale.maxAu);
  const p = scale.compressionPower;

  const minPow = Math.pow(safeMin, p);
  const maxPow = Math.pow(safeMax, p);
  const rPow = Math.pow(Math.max(1e-6, radiusAu), p);

  const t = (rPow - minPow) / Math.max(1e-9, maxPow - minPow);
  const mapped = scale.minSceneRadius + t * (scale.maxSceneRadius - scale.minSceneRadius);
  return Math.max(scale.minSceneRadius * 0.55, mapped);
}

/**
 * Compute instantaneous orbital speed (km/s) via the vis-viva equation:
 * v = sqrt(G * M_star * (2/r - 1/a))
 */
export function computeVisVivaSpeedKmS(
  radiusAu: number,
  semiMajorAxisAu: number,
  starMassSolar: number,
): number {
  const mu = SOLAR_GM_AU_KMS2 * Math.max(0.01, starMassSolar);
  const term = 2 / Math.max(1e-7, radiusAu) - 1 / Math.max(1e-7, semiMajorAxisAu);
  return Math.sqrt(Math.max(0, mu * term));
}

/**
 * Compute the 3D orbital state (physical AU and scaled scene coordinates) for a body
 * at elapsed simulation time `simDays` relative to epoch.
 *
 * Coordinate convention (Three.js right-handed Y-up):
 * - X-Z plane is the ecliptic / system reference plane
 * - +Y is ecliptic north
 */
export function computeOrbitalState(
  elements: OrbitalElements,
  simDays: number,
  starMassSolar: number,
  scale: RadialScaleConfig,
): OrbitalState3D {
  const period = Math.max(1e-4, elements.orbitalPeriodDays);
  const meanMotionRadPerDay = TWO_PI / period;
  const M0 = elements.meanAnomalyEpochDeg * DEG_TO_RAD;
  const M = normalizeRadians(M0 + meanMotionRadPerDay * simDays);

  const e = elements.eccentricity;
  const a = elements.semiMajorAxisAu;
  const E = solveKeplerEquation(M, e);
  const nu = eccentricToTrueAnomaly(E, e);

  // Instantaneous radial distance in AU
  const r = a * (1 - e * Math.cos(E));

  // Position in perifocal frame (orbital plane)
  const xOrb = r * Math.cos(nu);
  const zOrb = r * Math.sin(nu);

  // Rotate by argument of periapsis (omega), inclination (i), and ascending node (Omega)
  const omega = elements.argumentPeriapsisDeg * DEG_TO_RAD;
  const inc = elements.inclinationDeg * DEG_TO_RAD;
  const Omega = elements.longitudeAscendingNodeDeg * DEG_TO_RAD;

  const cosO = Math.cos(Omega);
  const sinO = Math.sin(Omega);
  const cosw = Math.cos(omega);
  const sinw = Math.sin(omega);
  const cosi = Math.cos(inc);
  const sini = Math.sin(inc);

  // Standard 3D orbital transformation mapped to Y-up (X = East, Z = -North_ecliptic, Y = Up)
  const px = (cosO * cosw - sinO * sinw * cosi) * xOrb + (-cosO * sinw - sinO * cosw * cosi) * zOrb;
  const pz = -(sinO * cosw + cosO * sinw * cosi) * xOrb - (-sinO * sinw + cosO * cosw * cosi) * zOrb;
  const py = (sinw * sini) * xOrb + (cosw * sini) * zOrb;

  const sceneR = mapAuToSceneRadius(r, scale);
  const scaleFactor = r > 1e-8 ? sceneR / r : 1;

  const velocityKmS = computeVisVivaSpeedKmS(r, a, starMassSolar);

  return {
    physicalAu: { x: px, y: py, z: pz },
    scenePos: { x: px * scaleFactor, y: py * scaleFactor, z: pz * scaleFactor },
    radiusAu: r,
    velocityKmS,
    trueAnomalyDeg: normalizeDegrees(nu * RAD_TO_DEG),
    eccentricAnomalyRad: E,
    meanAnomalyDeg: normalizeDegrees(M * RAD_TO_DEG),
    orbitalPhase: M / TWO_PI,
  };
}

/**
 * Sample closed 3D elliptical orbit curve points in scene space for rendering LineLoop.
 */
export function sampleOrbitCurvePoints(
  elements: OrbitalElements,
  scale: RadialScaleConfig,
  segments = 160,
): Array<{ x: number; y: number; z: number }> {
  const points: Array<{ x: number; y: number; z: number }> = [];
  const e = elements.eccentricity;
  const a = elements.semiMajorAxisAu;
  const omega = elements.argumentPeriapsisDeg * DEG_TO_RAD;
  const inc = elements.inclinationDeg * DEG_TO_RAD;
  const Omega = elements.longitudeAscendingNodeDeg * DEG_TO_RAD;

  const cosO = Math.cos(Omega);
  const sinO = Math.sin(Omega);
  const cosw = Math.cos(omega);
  const sinw = Math.sin(omega);
  const cosi = Math.cos(inc);
  const sini = Math.sin(inc);

  for (let idx = 0; idx < segments; idx++) {
    const nu = (idx / segments) * TWO_PI;
    const r = (a * (1 - e * e)) / (1 + e * Math.cos(nu));
    const xOrb = r * Math.cos(nu);
    const zOrb = r * Math.sin(nu);

    const px = (cosO * cosw - sinO * sinw * cosi) * xOrb + (-cosO * sinw - sinO * cosw * cosi) * zOrb;
    const pz = -(sinO * cosw + cosO * sinw * cosi) * xOrb - (-sinO * sinw + cosO * cosw * cosi) * zOrb;
    const py = (sinw * sini) * xOrb + (cosw * sini) * zOrb;

    const sceneR = mapAuToSceneRadius(r, scale);
    const factor = r > 1e-8 ? sceneR / r : 1;

    points.push({
      x: px * factor,
      y: py * factor,
      z: pz * factor,
    });
  }

  return points;
}

/**
 * Compute conservative and optimistic circumstellar Habitable Zone bounds (AU)
 * using Kopparapu et al. (2013/2014) stellar flux scaling approximations.
 */
export function computeHabitableZoneAu(
  luminositySolar: number,
  effectiveTempK: number,
): HabitableZoneBounds {
  const tStar = Math.max(2400, Math.min(7200, effectiveTempK)) - 5780;
  // Effective stellar flux thresholds (S_eff)
  const sRecentVenus = 1.776 + 2.136e-4 * tStar + 2.533e-8 * tStar * tStar;
  const sRunawayGreenhouse = 1.107 + 1.332e-4 * tStar + 1.580e-8 * tStar * tStar;
  const sMaxGreenhouse = 0.356 + 6.171e-5 * tStar + 1.698e-9 * tStar * tStar;
  const sEarlyMars = 0.320 + 5.547e-5 * tStar + 1.526e-9 * tStar * tStar;

  const L = Math.max(1e-6, luminositySolar);

  return {
    innerOptimisticAu: Math.sqrt(L / Math.max(0.1, sRecentVenus)),
    innerConservativeAu: Math.sqrt(L / Math.max(0.1, sRunawayGreenhouse)),
    outerConservativeAu: Math.sqrt(L / Math.max(0.05, sMaxGreenhouse)),
    outerOptimisticAu: Math.sqrt(L / Math.max(0.05, sEarlyMars)),
  };
}

/**
 * Classify a planet's semi-major axis against the host star's habitable zone.
 */
export function classifyHabitability(
  semiMajorAxisAu: number,
  hz: HabitableZoneBounds,
): 'Inside HZ' | 'Optimistic HZ' | 'Inner Hot' | 'Outer Cold' {
  if (semiMajorAxisAu >= hz.innerConservativeAu && semiMajorAxisAu <= hz.outerConservativeAu) {
    return 'Inside HZ';
  }
  if (semiMajorAxisAu >= hz.innerOptimisticAu && semiMajorAxisAu <= hz.outerOptimisticAu) {
    return 'Optimistic HZ';
  }
  if (semiMajorAxisAu < hz.innerOptimisticAu) {
    return 'Inner Hot';
  }
  return 'Outer Cold';
}

export const BASE_EPOCH_MS = Date.UTC(2026, 0, 1);

export interface SeasonEpochPreset {
  id: string;
  label: string;
  shortDate: string;
  isoDate: string;
  simDays: number;
}

/**
 * Format elapsed simulation days from J2026 epoch into a clean calendar date string.
 */
export function formatSimulationEpoch(simDays: number, baseEpochMs = BASE_EPOCH_MS): string {
  const ms = baseEpochMs + simDays * 86_400_000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) {
    return `T +${simDays.toFixed(1)} d`;
  }
  const year = d.getUTCFullYear();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[d.getUTCMonth()];
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year} ${month} ${day}`;
}

/**
 * Convert simulation days since BASE_EPOCH_MS into an ISO YYYY-MM-DD date string (UTC).
 */
export function simDaysToIsoDate(simDays: number, baseEpochMs = BASE_EPOCH_MS): string {
  const ms = baseEpochMs + Math.round(simDays) * 86_400_000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) {
    return '2026-01-01';
  }
  const year = String(Math.max(1900, Math.min(2200, d.getUTCFullYear()))).padStart(4, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse an ISO YYYY-MM-DD date string into simulation days offset from BASE_EPOCH_MS.
 * Returns null if the string is invalid or malformed.
 */
export function isoDateToSimDays(isoDate: string, baseEpochMs = BASE_EPOCH_MS): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const targetMs = Date.UTC(year, month - 1, day);
  const check = new Date(targetMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return (targetMs - baseEpochMs) / 86_400_000;
}

/**
 * Return astronomical equinox and solstice jump presets for a given calendar year.
 */
export function getAstronomicalSeasonEpochs(year: number): SeasonEpochPreset[] {
  const clampedYear = Math.max(1900, Math.min(2200, Math.round(year)));
  const yStr = String(clampedYear).padStart(4, '0');
  const defs = [
    { id: 'vernal-equinox', label: 'Vernal Equinox', shortDate: `Mar 20`, isoDate: `${yStr}-03-20` },
    { id: 'june-solstice', label: 'June Solstice', shortDate: `Jun 21`, isoDate: `${yStr}-06-21` },
    { id: 'autumnal-equinox', label: 'Autumnal Equinox', shortDate: `Sep 22`, isoDate: `${yStr}-09-22` },
    { id: 'december-solstice', label: 'December Solstice', shortDate: `Dec 21`, isoDate: `${yStr}-12-21` },
  ];
  return defs.map((item) => ({
    ...item,
    simDays: isoDateToSimDays(item.isoDate) ?? 0,
  }));
}

/**
 * Format time-scale rate (days per real second) into crisp human-readable units.
 */
export function formatTimeScale(daysPerSec: number): string {
  const abs = Math.abs(daysPerSec);
  const sign = daysPerSec < 0 ? '-' : '';
  if (abs < 1e-4) return 'Paused';
  if (abs < 1 / 24) {
    const mins = abs * 1440;
    return `${sign}${mins.toFixed(0)} min/s`;
  }
  if (abs < 1) {
    const hours = abs * 24;
    return `${sign}${hours >= 10 ? hours.toFixed(0) : hours.toFixed(1)} hr/s`;
  }
  if (abs < 365.25) {
    return `${sign}${abs >= 10 ? abs.toFixed(0) : abs.toFixed(1)} d/s`;
  }
  const years = abs / 365.25;
  return `${sign}${years >= 10 ? years.toFixed(1) : years.toFixed(2)} yr/s`;
}
