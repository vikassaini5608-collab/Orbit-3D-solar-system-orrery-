import test from 'node:test';
import assert from 'node:assert/strict';
import {
  solveKeplerEquation,
  eccentricToTrueAnomaly,
  computeVisVivaSpeedKmS,
  computeOrbitalState,
  sampleOrbitCurvePoints,
  computeHabitableZoneAu,
  classifyHabitability,
  formatSimulationEpoch,
  formatTimeScale,
  simDaysToIsoDate,
  isoDateToSimDays,
  getAstronomicalSeasonEpochs,
  type OrbitalElements,
  type RadialScaleConfig,
} from './kepler';
import {
  getAllCrossSystemPlanets,
  computeNormalizedBarScale,
} from './comparison';
import {
  clampTrailFadeDurationSec,
  clampTrailLengthDeg,
  computeTrailAlpha,
  computeTrailFadeExponent,
  computeTrailSampleTimes,
} from './trails';
import {
  filterAndSortDiscoveryLog,
  formatAcademicCitation,
  getDiscoveryLogEntries,
} from './discoveryLog';

test('solveKeplerEquation satisfies M = E - e*sin(E) across eccentricities', () => {
  const eccentricities = [0, 0.0167, 0.2056, 0.5, 0.78];
  const anomalies = [0, 0.4, 1.2, Math.PI, 4.7, 6.1];

  for (const e of eccentricities) {
    for (const M of anomalies) {
      const E = solveKeplerEquation(M, e);
      const residual = Math.abs((E - e * Math.sin(E)) - M);
      assert.ok(residual < 1e-7, `Residual too large for e=${e}, M=${M}: ${residual}`);
    }
  }
});

test('eccentricToTrueAnomaly returns 0 at periapsis and PI at apoapsis', () => {
  assert.ok(Math.abs(eccentricToTrueAnomaly(0, 0.35)) < 1e-9);
  assert.ok(Math.abs(eccentricToTrueAnomaly(Math.PI, 0.35) - Math.PI) < 1e-9);
});

test('computeVisVivaSpeedKmS matches Earth and Mercury physical orbital velocities', () => {
  // Earth at 1 AU around 1 solar mass star ~ 29.78 km/s
  const earthSpeed = computeVisVivaSpeedKmS(1.0, 1.0, 1.0);
  assert.ok(earthSpeed > 29.5 && earthSpeed < 30.1, `Expected ~29.78 km/s, got ${earthSpeed}`);

  // Perihelion must be faster than aphelion for eccentric orbit (Mercury e=0.2056)
  const aMercury = 0.3871;
  const eMercury = 0.2056;
  const vPeri = computeVisVivaSpeedKmS(aMercury * (1 - eMercury), aMercury, 1.0);
  const vApo = computeVisVivaSpeedKmS(aMercury * (1 + eMercury), aMercury, 1.0);
  assert.ok(vPeri > 58 && vPeri < 60, `Expected Mercury perihelion ~59 km/s, got ${vPeri}`);
  assert.ok(vApo > 38 && vApo < 40, `Expected Mercury aphelion ~38.9 km/s, got ${vApo}`);
  assert.ok(vPeri > vApo);
});

test('computeOrbitalState produces inclined 3D coordinates and periodic return', () => {
  const elements: OrbitalElements = {
    semiMajorAxisAu: 1.0,
    eccentricity: 0.15,
    inclinationDeg: 12.0,
    longitudeAscendingNodeDeg: 45.0,
    argumentPeriapsisDeg: 30.0,
    meanAnomalyEpochDeg: 10.0,
    orbitalPeriodDays: 365.25,
  };
  const scale: RadialScaleConfig = {
    minSceneRadius: 6,
    maxSceneRadius: 60,
    minAu: 0.38,
    maxAu: 30.0,
    compressionPower: 0.4,
  };

  const t0 = computeOrbitalState(elements, 0, 1.0, scale);
  const tHalf = computeOrbitalState(elements, 365.25 / 2, 1.0, scale);
  const tFull = computeOrbitalState(elements, 365.25, 1.0, scale);

  // Returns to same position after 1 orbital period
  assert.ok(Math.abs(t0.physicalAu.x - tFull.physicalAu.x) < 1e-6);
  assert.ok(Math.abs(t0.physicalAu.y - tFull.physicalAu.y) < 1e-6);
  assert.ok(Math.abs(t0.physicalAu.z - tFull.physicalAu.z) < 1e-6);

  // Half-period position differs meaningfully and has non-zero Y inclination
  const distHalf = Math.hypot(
    t0.physicalAu.x - tHalf.physicalAu.x,
    t0.physicalAu.y - tHalf.physicalAu.y,
    t0.physicalAu.z - tHalf.physicalAu.z,
  );
  assert.ok(distHalf > 1.5);
  assert.ok(Math.abs(t0.physicalAu.y) > 0.01 || Math.abs(tHalf.physicalAu.y) > 0.01);

  const curve = sampleOrbitCurvePoints(elements, scale, 96);
  assert.equal(curve.length, 96);
});

test('computeHabitableZoneAu accurately brackets Earth and TRAPPIST-1 habitable worlds', () => {
  const solarHz = computeHabitableZoneAu(1.0, 5778);
  assert.equal(classifyHabitability(1.0, solarHz), 'Inside HZ');
  assert.equal(classifyHabitability(0.39, solarHz), 'Inner Hot');
  assert.equal(classifyHabitability(5.2, solarHz), 'Outer Cold');

  // TRAPPIST-1: L = 0.000553 L_sun, Teff = 2566 K; planet e is at 0.02925 AU
  const trappistHz = computeHabitableZoneAu(0.000553, 2566);
  assert.equal(classifyHabitability(0.02925, trappistHz), 'Inside HZ');
  assert.equal(classifyHabitability(0.01154, trappistHz), 'Inner Hot');
});

test('epoch and time-scale formatting produce clean strings', () => {
  assert.equal(formatSimulationEpoch(0), '2026 Jan 01');
  assert.equal(formatSimulationEpoch(31), '2026 Feb 01');
  assert.equal(formatTimeScale(0), 'Paused');
  assert.equal(formatTimeScale(1 / 24), '1.0 hr/s');
  assert.equal(formatTimeScale(15), '15 d/s');
  assert.equal(formatTimeScale(-365.25), '-1.00 yr/s');
});

test('calendar ISO date conversion round-trips accurately and rejects invalid dates', () => {
  assert.equal(simDaysToIsoDate(0), '2026-01-01');
  assert.equal(isoDateToSimDays('2026-01-01'), 0);
  assert.equal(isoDateToSimDays('2026-03-20'), 78);
  assert.equal(simDaysToIsoDate(78), '2026-03-20');
  // Leap year check (2028 has Feb 29)
  const leapDays = isoDateToSimDays('2028-02-29');
  assert.ok(leapDays !== null && leapDays > 700);
  assert.equal(simDaysToIsoDate(leapDays!), '2028-02-29');
  // Invalid calendar dates return null
  assert.equal(isoDateToSimDays('2026-02-30'), null);
  assert.equal(isoDateToSimDays('not-a-date'), null);
});

test('getAstronomicalSeasonEpochs returns all four equinox/solstice presets', () => {
  const seasons = getAstronomicalSeasonEpochs(2026);
  assert.equal(seasons.length, 4);
  assert.equal(seasons[0].id, 'vernal-equinox');
  assert.equal(seasons[0].isoDate, '2026-03-20');
  assert.equal(seasons[2].id, 'autumnal-equinox');
  assert.equal(seasons[2].isoDate, '2026-09-22');
  assert.ok(seasons[3].simDays > seasons[2].simDays && seasons[2].simDays > seasons[0].simDays);
});

test('cross-system planet catalog and comparative bar scaling handle wide dynamic ranges', () => {
  const all = getAllCrossSystemPlanets();
  assert.ok(all.length >= 20, `Expected >= 20 planets across 4 systems, got ${all.length}`);
  assert.ok(all.some((e) => e.planet.id === 'earth'));
  assert.ok(all.some((e) => e.planet.id === 'trappist-1e'));
  assert.ok(all.some((e) => e.planet.id === 'kepler-186f'));
  assert.ok(all.some((e) => e.planet.id === 'proxima-b'));

  // Similar radii stay linear
  const linear = computeNormalizedBarScale([1.0, 0.92, 1.17, 1.07]);
  assert.equal(linear.useLogScale, false);
  assert.equal(linear.ratios.length, 4);

  // Huge mass range (Jupiter 317.8 vs Earth 1.0) switches cleanly to logarithmic scale
  const log = computeNormalizedBarScale([1.0, 317.8, 0.055]);
  assert.equal(log.useLogScale, true);
  assert.ok(log.ratios[1] > log.ratios[0] && log.ratios[0] > log.ratios[2]);
  assert.ok(log.ratios[2] >= 0.08);
});

test('orbital history trail sampling respects arc length, playback direction, and fade duration', () => {
  // Forward playback: tail sits behind current simDays, head equals simDays
  const forward = computeTrailSampleTimes(100, 360, 90, 1, 16);
  assert.equal(forward.length, 17);
  assert.ok(Math.abs(forward[0] - 10) < 1e-6, `Expected tail at t=10, got ${forward[0]}`);
  assert.ok(Math.abs(forward[16] - 100) < 1e-6, `Expected head at t=100, got ${forward[16]}`);
  assert.ok(forward[8] > forward[0] && forward[8] < forward[16]);

  // Reverse playback flips trail wake to future-side of current motion
  const reverse = computeTrailSampleTimes(100, 360, 90, -1, 16);
  assert.ok(Math.abs(reverse[0] - 190) < 1e-6, `Expected reversed tail at t=190, got ${reverse[0]}`);
  assert.ok(Math.abs(reverse[16] - 100) < 1e-6);

  // Fade duration monotonicity: longer fade duration yields lower exponent and brighter midpoint
  const shortExp = computeTrailFadeExponent(0.5);
  const longExp = computeTrailFadeExponent(7.5);
  assert.ok(shortExp > longExp, `Short fade exponent (${shortExp}) should exceed long (${longExp})`);
  assert.ok(computeTrailAlpha(0.5, 7.5) > computeTrailAlpha(0.5, 0.5));
  assert.equal(computeTrailAlpha(0, 2.5), 0);

  // Clamping guards out-of-range inputs
  assert.equal(clampTrailLengthDeg(5), 30);
  assert.equal(clampTrailLengthDeg(999), 320);
  assert.equal(clampTrailFadeDurationSec(0.01), 0.5);
  assert.equal(clampTrailFadeDurationSec(50), 8.0);
});

test('discovery log filters by detection method, system, search query, and formats academic citations', () => {
  const entries = getDiscoveryLogEntries();
  assert.equal(entries.length, 23);

  // Every planet has non-empty facility, method, authors, and journal
  for (const e of entries) {
    assert.ok(e.discovery.facility.length > 3);
    assert.ok(e.discovery.leadAuthors.length > 3);
    assert.ok(e.discovery.journal.length > 3);
  }

  // Filter by Radial Velocity -> Proxima b, c, d (3 worlds), newest first -> 2022 Proxima d first
  const rvWorlds = filterAndSortDiscoveryLog(entries, {
    method: 'Radial Velocity',
    systemId: 'all',
    searchQuery: '',
    sortBy: 'year-desc',
  });
  assert.equal(rvWorlds.length, 3);
  assert.equal(rvWorlds[0].planet.id, 'proxima-d');
  assert.equal(rvWorlds[0].discovery.year, 2022);
  assert.equal(rvWorlds[2].planet.id, 'proxima-b');

  // Filter by telescope search query ("Spitzer")
  const spitzerHits = filterAndSortDiscoveryLog(entries, {
    method: 'all',
    systemId: 'all',
    searchQuery: 'Spitzer',
    sortBy: 'year-asc',
  });
  assert.ok(spitzerHits.length >= 4);
  assert.ok(spitzerHits.every((e) => e.systemId === 'trappist-1'));

  // Formatted academic citation includes authors, year, title, journal, and DOI
  const keplerF = entries.find((e) => e.planet.id === 'kepler-186f')!;
  const citation = formatAcademicCitation(keplerF);
  assert.ok(citation.includes('Quintana et al.'));
  assert.ok(citation.includes('2014'));
  assert.ok(citation.includes('10.1126/science.1249403'));
});


