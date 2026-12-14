import {
  STAR_SYSTEMS,
  type DetectionMethod,
  type DiscoveryRecord,
  type PlanetSpec,
  type StarSystemSpec,
} from '../data/systems';
import { classifyHabitability, computeHabitableZoneAu } from './kepler';

export interface DiscoveryLogEntry {
  key: string;
  systemId: string;
  systemName: string;
  constellation: string;
  starSpectralType: string;
  planet: PlanetSpec;
  discovery: DiscoveryRecord;
  habitability: 'Inside HZ' | 'Optimistic HZ' | 'Inner Hot' | 'Outer Cold';
}

export type DiscoverySortOption = 'year-desc' | 'year-asc' | 'system';

export interface DiscoveryFilterOptions {
  method: DetectionMethod | 'all';
  systemId: string | 'all';
  searchQuery: string;
  sortBy: DiscoverySortOption;
}

export const DETECTION_METHOD_FILTERS: Array<{ value: DetectionMethod | 'all'; label: string }> = [
  { value: 'all', label: 'All Methods' },
  { value: 'Transit Photometry', label: 'Transit Photometry' },
  { value: 'Radial Velocity', label: 'Radial Velocity' },
  { value: 'Telescopic Observation', label: 'Telescopic' },
  { value: 'Mathematical Prediction', label: 'Mathematical' },
  { value: 'Classical Observation', label: 'Classical' },
];

/**
 * Flatten every planet across all star systems into a structured discovery & citation log.
 */
export function getDiscoveryLogEntries(
  systems: StarSystemSpec[] = STAR_SYSTEMS,
): DiscoveryLogEntry[] {
  const entries: DiscoveryLogEntry[] = [];
  for (const sys of systems) {
    const hz = computeHabitableZoneAu(sys.star.luminositySolar, sys.star.effectiveTempK);
    for (const planet of sys.planets) {
      entries.push({
        key: `${sys.id}:${planet.id}`,
        systemId: sys.id,
        systemName: sys.name,
        constellation: sys.constellation,
        starSpectralType: sys.star.spectralType,
        planet,
        discovery: planet.discovery,
        habitability: classifyHabitability(planet.elements.semiMajorAxisAu, hz),
      });
    }
  }
  return entries;
}

/**
 * Filter and sort discovery log entries by detection method, host system, search term, and chronology.
 */
export function filterAndSortDiscoveryLog(
  entries: DiscoveryLogEntry[],
  options: DiscoveryFilterOptions,
): DiscoveryLogEntry[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = entries.filter((entry) => {
    if (options.method !== 'all' && entry.discovery.method !== options.method) {
      return false;
    }
    if (options.systemId !== 'all' && entry.systemId !== options.systemId) {
      return false;
    }
    if (query.length > 0) {
      const haystack = [
        entry.planet.name,
        entry.systemName,
        entry.discovery.method,
        entry.discovery.facility,
        entry.discovery.leadAuthors,
        entry.discovery.journal,
        entry.discovery.title,
        entry.discovery.yearLabel,
        entry.discovery.doi ?? '',
        entry.discovery.bibcode ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const sorted = [...filtered];
  if (options.sortBy === 'year-desc') {
    sorted.sort((a, b) => {
      const ya = a.discovery.year ?? -4000;
      const yb = b.discovery.year ?? -4000;
      if (yb !== ya) return yb - ya;
      return a.planet.name.localeCompare(b.planet.name);
    });
  } else if (options.sortBy === 'year-asc') {
    sorted.sort((a, b) => {
      const ya = a.discovery.year ?? -4000;
      const yb = b.discovery.year ?? -4000;
      if (ya !== yb) return ya - yb;
      return a.planet.name.localeCompare(b.planet.name);
    });
  }
  return sorted;
}

/**
 * Format an astrophysical citation string suitable for academic reference or clipboard export.
 */
export function formatAcademicCitation(entry: DiscoveryLogEntry): string {
  const { discovery } = entry;
  const yearPart = discovery.year !== null ? `(${discovery.year})` : `(${discovery.yearLabel})`;
  const parts = [
    `${discovery.leadAuthors} ${yearPart}.`,
    `"${discovery.title}."`,
    `${discovery.journal}.`,
  ];
  if (discovery.doi) {
    parts.push(`https://doi.org/${discovery.doi}`);
  } else if (discovery.bibcode) {
    parts.push(`ADS Bibcode: ${discovery.bibcode}`);
  }
  return parts.join(' ');
}
