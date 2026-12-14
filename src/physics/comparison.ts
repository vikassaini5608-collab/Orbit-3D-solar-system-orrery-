import { STAR_SYSTEMS, type PlanetSpec, type StarSystemSpec } from '../data/systems';
import {
  classifyHabitability,
  computeHabitableZoneAu,
  computeVisVivaSpeedKmS,
} from './kepler';

export interface CrossSystemPlanetEntry {
  key: string;
  systemId: string;
  systemName: string;
  starSpectralType: string;
  planet: PlanetSpec;
  meanOrbitalSpeedKmS: number;
  habitability: 'Inside HZ' | 'Optimistic HZ' | 'Inner Hot' | 'Outer Cold';
}

export interface ComparisonPreset {
  id: string;
  label: string;
  planetIds: string[];
}

export const COMPARISON_PRESETS: ComparisonPreset[] = [
  {
    id: 'habitable-worlds',
    label: 'Habitable Zone Worlds',
    planetIds: ['earth', 'trappist-1e', 'kepler-186f', 'proxima-b'],
  },
  {
    id: 'inner-rocky',
    label: 'Rocky Worlds',
    planetIds: ['mercury', 'mars', 'trappist-1b', 'proxima-d'],
  },
  {
    id: 'giants-and-super-earths',
    label: 'Giants & Super-Earths',
    planetIds: ['jupiter', 'saturn', 'neptune', 'proxima-c'],
  },
  {
    id: 'trappist-vs-earth',
    label: 'Earth vs TRAPPIST-1',
    planetIds: ['earth', 'trappist-1d', 'trappist-1e', 'trappist-1f'],
  },
];

/**
 * Flatten every planet across all star systems into a normalized catalog for side-by-side comparison.
 */
export function getAllCrossSystemPlanets(
  systems: StarSystemSpec[] = STAR_SYSTEMS,
): CrossSystemPlanetEntry[] {
  const entries: CrossSystemPlanetEntry[] = [];
  for (const sys of systems) {
    const hz = computeHabitableZoneAu(sys.star.luminositySolar, sys.star.effectiveTempK);
    for (const planet of sys.planets) {
      const meanSpeed = computeVisVivaSpeedKmS(
        planet.elements.semiMajorAxisAu,
        planet.elements.semiMajorAxisAu,
        sys.star.massSolar,
      );
      entries.push({
        key: `${sys.id}:${planet.id}`,
        systemId: sys.id,
        systemName: sys.name,
        starSpectralType: sys.star.spectralType,
        planet,
        meanOrbitalSpeedKmS: meanSpeed,
        habitability: classifyHabitability(planet.elements.semiMajorAxisAu, hz),
      });
    }
  }
  return entries;
}

export interface NormalizedBarScale {
  useLogScale: boolean;
  ratios: number[];
}

/**
 * Compute normalized bar fill ratios in [0.06, 1] across a set of positive numeric values.
 * Automatically switches to logarithmic scaling when max/min exceeds 15x so small terrestrial
 * worlds remain legible alongside gas giants or 165-year outer orbits.
 */
export function computeNormalizedBarScale(values: number[]): NormalizedBarScale {
  if (values.length === 0) {
    return { useLogScale: false, ratios: [] };
  }
  const safe = values.map((v) => Math.max(1e-6, v));
  const minVal = Math.min(...safe);
  const maxVal = Math.max(...safe);
  const useLogScale = maxVal / minVal > 15;

  if (!useLogScale) {
    return {
      useLogScale: false,
      ratios: safe.map((v) => Math.max(0.06, Math.min(1, v / maxVal))),
    };
  }

  const logMin = Math.log10(minVal * 0.5);
  const logMax = Math.log10(maxVal);
  const span = Math.max(1e-6, logMax - logMin);

  return {
    useLogScale: true,
    ratios: safe.map((v) => {
      const t = (Math.log10(v) - logMin) / span;
      return Math.max(0.08, Math.min(1, t));
    }),
  };
}
