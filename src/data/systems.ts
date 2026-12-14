import type { OrbitalElements, RadialScaleConfig } from '../physics/kepler';

export type PlanetSurfaceType =
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'lava'
  | 'temperate-ocean'
  | 'eyeball-ice'
  | 'arid-rock'
  | 'ice-dwarf';

export interface MoonSpec {
  id: string;
  name: string;
  radiusScene: number;
  orbitRadiusScene: number;
  orbitalPeriodDays: number;
  inclinationDeg: number;
  color: string;
  initialAngleRad: number;
}

export interface RingSpec {
  innerFactor: number;
  outerFactor: number;
  colorInner: string;
  colorOuter: string;
  opacity: number;
  cassiniGap?: boolean;
}

export interface PlanetSpec {
  id: string;
  name: string;
  classification: string;
  description: string;
  elements: OrbitalElements;
  /** Physical equatorial radius in Earth radii */
  radiusEarth: number;
  /** Physical mass in Earth masses */
  massEarth: number;
  /** Equilibrium / mean surface temperature in Kelvin */
  equilibriumTempK: number;
  /** Axial tilt (obliquity) in degrees */
  axialTiltDeg: number;
  /** Sidereal rotation period in Earth hours (negative = retrograde) */
  rotationPeriodHours: number;
  /** Visual radius in Three.js Orrery units */
  sceneRadius: number;
  surfaceType: PlanetSurfaceType;
  accentColor: string;
  atmosphereColor?: string;
  atmosphereOpacity?: number;
  hasClouds?: boolean;
  rings?: RingSpec;
  moons?: MoonSpec[];
  tidallyLocked?: boolean;
  discoveryYear?: string;
}

export interface StarSpec {
  id: string;
  name: string;
  spectralType: string;
  description: string;
  massSolar: number;
  radiusSolar: number;
  luminositySolar: number;
  effectiveTempK: number;
  distanceLy: number;
  ageGyr: number;
  sceneRadius: number;
  coreColor: string;
  coronaColor: string;
  lightColor: string;
}

export interface BeltSpec {
  name: string;
  innerAu: number;
  outerAu: number;
  count: number;
  colorBase: string;
  colorAlt: string;
  verticalSpread: number;
}

export interface StarSystemSpec {
  id: string;
  name: string;
  shortLabel: string;
  constellation: string;
  summary: string;
  defaultDaysPerSec: number;
  /** Speed presets tailored to the orbital periods of the system */
  speedPresets: Array<{ label: string; daysPerSec: number }>;
  scaleConfig: RadialScaleConfig;
  wideScaleConfig: RadialScaleConfig;
  defaultCameraPos: [number, number, number];
  star: StarSpec;
  planets: PlanetSpec[];
  belt?: BeltSpec;
}

export const STAR_SYSTEMS: StarSystemSpec[] = [
  {
    id: 'solar-system',
    name: 'Solar System',
    shortLabel: 'Solar System',
    constellation: 'Local Interstellar Cloud',
    summary: 'Eight major planets orbiting a G2V main-sequence star with a main silicate asteroid belt.',
    defaultDaysPerSec: 12,
    speedPresets: [
      { label: '1 hr/s', daysPerSec: 1 / 24 },
      { label: '1 d/s', daysPerSec: 1 },
      { label: '15 d/s', daysPerSec: 15 },
      { label: '90 d/s', daysPerSec: 90 },
      { label: '1 yr/s', daysPerSec: 365.25 },
    ],
    scaleConfig: {
      minSceneRadius: 8.5,
      maxSceneRadius: 68,
      minAu: 0.387,
      maxAu: 30.07,
      compressionPower: 0.42,
    },
    wideScaleConfig: {
      minSceneRadius: 7.2,
      maxSceneRadius: 94,
      minAu: 0.387,
      maxAu: 30.07,
      compressionPower: 0.65,
    },
    defaultCameraPos: [0, 42, 74],
    star: {
      id: 'sun',
      name: 'Sun',
      spectralType: 'G2V Yellow Dwarf',
      description: 'Main-sequence yellow dwarf containing 99.86% of the Solar System mass, driving planetary climates and heliospheric plasma.',
      massSolar: 1.0,
      radiusSolar: 1.0,
      luminositySolar: 1.0,
      effectiveTempK: 5778,
      distanceLy: 0.0000158,
      ageGyr: 4.6,
      sceneRadius: 4.2,
      coreColor: '#FFF2C6',
      coronaColor: '#F59E0B',
      lightColor: '#FFF5E0',
    },
    belt: {
      name: 'Main Asteroid Belt',
      innerAu: 2.15,
      outerAu: 3.25,
      count: 420,
      colorBase: '#8A8177',
      colorAlt: '#5C5752',
      verticalSpread: 1.35,
    },
    planets: [
      {
        id: 'mercury',
        name: 'Mercury',
        classification: 'Terrestrial',
        description: 'Airless, cratered innermost world locked in a 3:2 spin-orbit resonance with the highest eccentricity of the eight planets.',
        elements: {
          semiMajorAxisAu: 0.3871,
          eccentricity: 0.2056,
          inclinationDeg: 7.0,
          longitudeAscendingNodeDeg: 48.33,
          argumentPeriapsisDeg: 29.12,
          meanAnomalyEpochDeg: 174.79,
          orbitalPeriodDays: 87.969,
        },
        radiusEarth: 0.383,
        massEarth: 0.055,
        equilibriumTempK: 440,
        axialTiltDeg: 0.03,
        rotationPeriodHours: 1407.6,
        sceneRadius: 0.62,
        surfaceType: 'mercury',
        accentColor: '#A8A29E',
      },
      {
        id: 'venus',
        name: 'Venus',
        classification: 'Terrestrial',
        description: 'Shrouded in super-rotating sulfuric acid clouds over a basaltic surface under a runaway carbon-dioxide greenhouse.',
        elements: {
          semiMajorAxisAu: 0.7233,
          eccentricity: 0.0068,
          inclinationDeg: 3.39,
          longitudeAscendingNodeDeg: 76.68,
          argumentPeriapsisDeg: 54.88,
          meanAnomalyEpochDeg: 50.12,
          orbitalPeriodDays: 224.701,
        },
        radiusEarth: 0.949,
        massEarth: 0.815,
        equilibriumTempK: 737,
        axialTiltDeg: 177.36,
        rotationPeriodHours: -5832.5,
        sceneRadius: 0.96,
        surfaceType: 'venus',
        accentColor: '#E7B96E',
        atmosphereColor: '#F3C77C',
        atmosphereOpacity: 0.34,
        hasClouds: true,
      },
      {
        id: 'earth',
        name: 'Earth',
        classification: 'Temperate Terrestrial',
        description: 'Ocean-bearing silicate planet with active plate tectonics, a nitrogen-oxygen atmosphere, and a stabilizing large moon.',
        elements: {
          semiMajorAxisAu: 1.0,
          eccentricity: 0.0167,
          inclinationDeg: 0.0,
          longitudeAscendingNodeDeg: 0.0,
          argumentPeriapsisDeg: 102.94,
          meanAnomalyEpochDeg: 357.53,
          orbitalPeriodDays: 365.256,
        },
        radiusEarth: 1.0,
        massEarth: 1.0,
        equilibriumTempK: 288,
        axialTiltDeg: 23.44,
        rotationPeriodHours: 23.93,
        sceneRadius: 1.05,
        surfaceType: 'earth',
        accentColor: '#38BDF8',
        atmosphereColor: '#4BA8FF',
        atmosphereOpacity: 0.38,
        hasClouds: true,
        moons: [
          {
            id: 'moon',
            name: 'Moon',
            radiusScene: 0.24,
            orbitRadiusScene: 2.3,
            orbitalPeriodDays: 27.32,
            inclinationDeg: 5.14,
            color: '#B8B6B0',
            initialAngleRad: 0.8,
          },
        ],
      },
      {
        id: 'mars',
        name: 'Mars',
        classification: 'Arid Terrestrial',
        description: 'Iron-oxide desert world featuring Olympus Mons, Valles Marineris, and seasonal carbon-dioxide polar caps.',
        elements: {
          semiMajorAxisAu: 1.5237,
          eccentricity: 0.0934,
          inclinationDeg: 1.85,
          longitudeAscendingNodeDeg: 49.56,
          argumentPeriapsisDeg: 286.5,
          meanAnomalyEpochDeg: 19.37,
          orbitalPeriodDays: 686.98,
        },
        radiusEarth: 0.532,
        massEarth: 0.107,
        equilibriumTempK: 210,
        axialTiltDeg: 25.19,
        rotationPeriodHours: 24.62,
        sceneRadius: 0.78,
        surfaceType: 'mars',
        accentColor: '#E07A5F',
        atmosphereColor: '#D97B59',
        atmosphereOpacity: 0.18,
      },
      {
        id: 'jupiter',
        name: 'Jupiter',
        classification: 'Gas Giant',
        description: 'Most massive planet in the Solar System, sculpted by high-speed zonal ammonia jet streams and four Galilean moons.',
        elements: {
          semiMajorAxisAu: 5.2044,
          eccentricity: 0.0489,
          inclinationDeg: 1.304,
          longitudeAscendingNodeDeg: 100.46,
          argumentPeriapsisDeg: 273.87,
          meanAnomalyEpochDeg: 20.02,
          orbitalPeriodDays: 4332.59,
        },
        radiusEarth: 11.21,
        massEarth: 317.8,
        equilibriumTempK: 165,
        axialTiltDeg: 3.13,
        rotationPeriodHours: 9.93,
        sceneRadius: 2.45,
        surfaceType: 'jupiter',
        accentColor: '#D8A373',
        atmosphereColor: '#E0B48A',
        atmosphereOpacity: 0.16,
        moons: [
          { id: 'io', name: 'Io', radiusScene: 0.19, orbitRadiusScene: 3.6, orbitalPeriodDays: 1.77, inclinationDeg: 0.05, color: '#E2C667', initialAngleRad: 0.4 },
          { id: 'europa', name: 'Europa', radiusScene: 0.17, orbitRadiusScene: 4.3, orbitalPeriodDays: 3.55, inclinationDeg: 0.47, color: '#D9CFC1', initialAngleRad: 2.1 },
          { id: 'ganymede', name: 'Ganymede', radiusScene: 0.25, orbitRadiusScene: 5.2, orbitalPeriodDays: 7.15, inclinationDeg: 0.2, color: '#9D9386', initialAngleRad: 3.8 },
          { id: 'callisto', name: 'Callisto', radiusScene: 0.22, orbitRadiusScene: 6.2, orbitalPeriodDays: 16.69, inclinationDeg: 0.19, color: '#78716A', initialAngleRad: 5.2 },
        ],
      },
      {
        id: 'saturn',
        name: 'Saturn',
        classification: 'Ringed Gas Giant',
        description: 'Adorned by an expansive water-ice ring system bisected by the Cassini Division and orbited by hazy Titan.',
        elements: {
          semiMajorAxisAu: 9.5826,
          eccentricity: 0.0565,
          inclinationDeg: 2.485,
          longitudeAscendingNodeDeg: 113.67,
          argumentPeriapsisDeg: 339.39,
          meanAnomalyEpochDeg: 317.02,
          orbitalPeriodDays: 10759.22,
        },
        radiusEarth: 9.45,
        massEarth: 95.16,
        equilibriumTempK: 134,
        axialTiltDeg: 26.73,
        rotationPeriodHours: 10.7,
        sceneRadius: 2.08,
        surfaceType: 'saturn',
        accentColor: '#E5CA8E',
        atmosphereColor: '#E8D5A7',
        atmosphereOpacity: 0.15,
        rings: {
          innerFactor: 1.32,
          outerFactor: 2.48,
          colorInner: '#C9B38C',
          colorOuter: '#9A8A70',
          opacity: 0.88,
          cassiniGap: true,
        },
        moons: [
          { id: 'titan', name: 'Titan', radiusScene: 0.26, orbitRadiusScene: 6.2, orbitalPeriodDays: 15.95, inclinationDeg: 0.35, color: '#DDA24E', initialAngleRad: 1.2 },
        ],
      },
      {
        id: 'uranus',
        name: 'Uranus',
        classification: 'Ice Giant',
        description: 'Methane-tinted ice giant rolling nearly sideways on a 97.8-degree axial obliquity with narrow charcoal-ice rings.',
        elements: {
          semiMajorAxisAu: 19.191,
          eccentricity: 0.0472,
          inclinationDeg: 0.773,
          longitudeAscendingNodeDeg: 74.0,
          argumentPeriapsisDeg: 96.99,
          meanAnomalyEpochDeg: 142.24,
          orbitalPeriodDays: 30688.5,
        },
        radiusEarth: 4.01,
        massEarth: 14.54,
        equilibriumTempK: 76,
        axialTiltDeg: 97.77,
        rotationPeriodHours: -17.24,
        sceneRadius: 1.48,
        surfaceType: 'uranus',
        accentColor: '#7DD3FC',
        atmosphereColor: '#8BE0F7',
        atmosphereOpacity: 0.24,
        rings: {
          innerFactor: 1.48,
          outerFactor: 1.92,
          colorInner: '#8AB5C9',
          colorOuter: '#618294',
          opacity: 0.42,
        },
      },
      {
        id: 'neptune',
        name: 'Neptune',
        classification: 'Ice Giant',
        description: 'Supersonic-wind outer ice giant with deep cobalt methane absorption bands and retrograde captured moon Triton.',
        elements: {
          semiMajorAxisAu: 30.07,
          eccentricity: 0.0086,
          inclinationDeg: 1.77,
          longitudeAscendingNodeDeg: 131.78,
          argumentPeriapsisDeg: 273.19,
          meanAnomalyEpochDeg: 256.23,
          orbitalPeriodDays: 60182.0,
        },
        radiusEarth: 3.88,
        massEarth: 17.15,
        equilibriumTempK: 72,
        axialTiltDeg: 28.32,
        rotationPeriodHours: 16.11,
        sceneRadius: 1.42,
        surfaceType: 'neptune',
        accentColor: '#60A5FA',
        atmosphereColor: '#4F8BFF',
        atmosphereOpacity: 0.28,
        moons: [
          { id: 'triton', name: 'Triton', radiusScene: 0.2, orbitRadiusScene: 3.2, orbitalPeriodDays: -5.88, inclinationDeg: 23.0, color: '#C5B8B4', initialAngleRad: 4.1 },
        ],
      },
    ],
  },
  {
    id: 'trappist-1',
    name: 'TRAPPIST-1',
    shortLabel: 'TRAPPIST-1',
    constellation: 'Aquarius · 40.7 ly',
    summary: 'Seven Earth-sized terrestrial exoplanets packed in a resonant Laplace chain around an ultra-cool M8V red dwarf.',
    defaultDaysPerSec: 0.45,
    speedPresets: [
      { label: '30 min/s', daysPerSec: 0.5 / 24 },
      { label: '4 hr/s', daysPerSec: 4 / 24 },
      { label: '12 hr/s', daysPerSec: 0.5 },
      { label: '2 d/s', daysPerSec: 2 },
      { label: '10 d/s', daysPerSec: 10 },
    ],
    scaleConfig: {
      minSceneRadius: 8.5,
      maxSceneRadius: 52,
      minAu: 0.01154,
      maxAu: 0.06189,
      compressionPower: 0.78,
    },
    wideScaleConfig: {
      minSceneRadius: 8.0,
      maxSceneRadius: 72,
      minAu: 0.01154,
      maxAu: 0.06189,
      compressionPower: 1.0,
    },
    defaultCameraPos: [0, 34, 58],
    star: {
      id: 'trappist-1-star',
      name: 'TRAPPIST-1',
      spectralType: 'M8V Ultra-Cool Dwarf',
      description: 'Jupiter-sized red dwarf star 40.7 light-years away hosting the largest known compact chain of temperate terrestrial worlds.',
      massSolar: 0.0898,
      radiusSolar: 0.1192,
      luminositySolar: 0.000553,
      effectiveTempK: 2566,
      distanceLy: 40.66,
      ageGyr: 7.6,
      sceneRadius: 3.5,
      coreColor: '#FF9A62',
      coronaColor: '#DC3B1F',
      lightColor: '#FFB385',
    },
    planets: [
      {
        id: 'trappist-1b',
        name: 'TRAPPIST-1 b',
        classification: 'Hot Terrestrial',
        description: 'Bare dark basaltic world receiving four times Earth insolation; JWST thermal data suggests little to no atmosphere.',
        elements: {
          semiMajorAxisAu: 0.01154,
          eccentricity: 0.0062,
          inclinationDeg: 0.35,
          longitudeAscendingNodeDeg: 14,
          argumentPeriapsisDeg: 40,
          meanAnomalyEpochDeg: 25,
          orbitalPeriodDays: 1.51087,
        },
        radiusEarth: 1.116,
        massEarth: 1.374,
        equilibriumTempK: 400,
        axialTiltDeg: 0.1,
        rotationPeriodHours: 36.26,
        sceneRadius: 1.12,
        surfaceType: 'lava',
        accentColor: '#F97316',
        tidallyLocked: true,
        discoveryYear: '2016',
      },
      {
        id: 'trappist-1c',
        name: 'TRAPPIST-1 c',
        classification: 'Warm Rocky',
        description: 'Dense rocky exoplanet likely dominated by silicate crust with at most a tenuous oxygen-bearing exosphere.',
        elements: {
          semiMajorAxisAu: 0.0158,
          eccentricity: 0.0065,
          inclinationDeg: 0.22,
          longitudeAscendingNodeDeg: 68,
          argumentPeriapsisDeg: 120,
          meanAnomalyEpochDeg: 112,
          orbitalPeriodDays: 2.42193,
        },
        radiusEarth: 1.097,
        massEarth: 1.308,
        equilibriumTempK: 342,
        axialTiltDeg: 0.1,
        rotationPeriodHours: 58.13,
        sceneRadius: 1.09,
        surfaceType: 'arid-rock',
        accentColor: '#D99B66',
        atmosphereColor: '#E4A876',
        atmosphereOpacity: 0.14,
        tidallyLocked: true,
        discoveryYear: '2016',
      },
      {
        id: 'trappist-1d',
        name: 'TRAPPIST-1 d',
        classification: 'Sub-Earth',
        description: 'Low-mass world straddling the inner edge of the optimistic habitable zone, potentially hosting volatile twilight seas.',
        elements: {
          semiMajorAxisAu: 0.02227,
          eccentricity: 0.0084,
          inclinationDeg: 0.18,
          longitudeAscendingNodeDeg: 132,
          argumentPeriapsisDeg: 215,
          meanAnomalyEpochDeg: 198,
          orbitalPeriodDays: 4.04921,
        },
        radiusEarth: 0.788,
        massEarth: 0.388,
        equilibriumTempK: 288,
        axialTiltDeg: 0.1,
        rotationPeriodHours: 97.18,
        sceneRadius: 0.86,
        surfaceType: 'venus',
        accentColor: '#EAB308',
        atmosphereColor: '#F2C96B',
        atmosphereOpacity: 0.24,
        tidallyLocked: true,
        discoveryYear: '2016',
      },
      {
        id: 'trappist-1e',
        name: 'TRAPPIST-1 e',
        classification: 'Temperate Habitable',
        description: 'Prime astrobiology candidate sitting squarely inside the conservative habitable zone with iron-rich Earth-like density.',
        elements: {
          semiMajorAxisAu: 0.02925,
          eccentricity: 0.0051,
          inclinationDeg: 0.15,
          longitudeAscendingNodeDeg: 205,
          argumentPeriapsisDeg: 85,
          meanAnomalyEpochDeg: 286,
          orbitalPeriodDays: 6.10101,
        },
        radiusEarth: 0.92,
        massEarth: 0.692,
        equilibriumTempK: 251,
        axialTiltDeg: 0.1,
        rotationPeriodHours: 146.42,
        sceneRadius: 1.0,
        surfaceType: 'temperate-ocean',
        accentColor: '#38BDF8',
        atmosphereColor: '#5CC5FF',
        atmosphereOpacity: 0.38,
        hasClouds: true,
        tidallyLocked: true,
        discoveryYear: '2017',
      },
      {
        id: 'trappist-1f',
        name: 'TRAPPIST-1 f',
        classification: 'Ocean-Ice Candidate',
        description: 'Volatile-rich world in the habitable zone capable of sustaining a sub-stellar open ocean ringed by glacial ice sheets.',
        elements: {
          semiMajorAxisAu: 0.03849,
          eccentricity: 0.0101,
          inclinationDeg: 0.26,
          longitudeAscendingNodeDeg: 290,
          argumentPeriapsisDeg: 165,
          meanAnomalyEpochDeg: 45,
          orbitalPeriodDays: 9.20754,
        },
        radiusEarth: 1.045,
        massEarth: 1.039,
        equilibriumTempK: 219,
        axialTiltDeg: 0.1,
        rotationPeriodHours: 220.98,
        sceneRadius: 1.06,
        surfaceType: 'eyeball-ice',
        accentColor: '#67E8F9',
        atmosphereColor: '#7BE2F5',
        atmosphereOpacity: 0.3,
        hasClouds: true,
        tidallyLocked: true,
        discoveryYear: '2017',
      },
      {
        id: 'trappist-1g',
        name: 'TRAPPIST-1 g',
        classification: 'Super-Earth HZ',
        description: 'Largest planet in the TRAPPIST-1 system near the outer habitable boundary, likely wrapped in a dense greenhouse envelope.',
        elements: {
          semiMajorAxisAu: 0.04683,
          eccentricity: 0.0021,
          inclinationDeg: 0.28,
          longitudeAscendingNodeDeg: 45,
          argumentPeriapsisDeg: 310,
          meanAnomalyEpochDeg: 165,
          orbitalPeriodDays: 12.35244,
        },
        radiusEarth: 1.129,
        massEarth: 1.321,
        equilibriumTempK: 199,
        axialTiltDeg: 0.1,
        rotationPeriodHours: 296.46,
        sceneRadius: 1.16,
        surfaceType: 'eyeball-ice',
        accentColor: '#93C5FD',
        atmosphereColor: '#8FBDF7',
        atmosphereOpacity: 0.28,
        tidallyLocked: true,
        discoveryYear: '2017',
      },
      {
        id: 'trappist-1h',
        name: 'TRAPPIST-1 h',
        classification: 'Cryogenic Terrestrial',
        description: 'Small frozen outer world completing a 3:2 orbital resonance with TRAPPIST-1 g far beyond the frost line.',
        elements: {
          semiMajorAxisAu: 0.06189,
          eccentricity: 0.0057,
          inclinationDeg: 0.36,
          longitudeAscendingNodeDeg: 180,
          argumentPeriapsisDeg: 22,
          meanAnomalyEpochDeg: 320,
          orbitalPeriodDays: 18.76795,
        },
        radiusEarth: 0.755,
        massEarth: 0.326,
        equilibriumTempK: 173,
        axialTiltDeg: 0.1,
        rotationPeriodHours: 450.43,
        sceneRadius: 0.84,
        surfaceType: 'ice-dwarf',
        accentColor: '#CBD5E1',
        tidallyLocked: true,
        discoveryYear: '2017',
      },
    ],
  },
  {
    id: 'kepler-186',
    name: 'Kepler-186',
    shortLabel: 'Kepler-186',
    constellation: 'Cygnus · 582 ly',
    summary: 'M1V red dwarf system featuring four compact inner worlds and Kepler-186f, the first validated Earth-size habitable-zone exoplanet.',
    defaultDaysPerSec: 2.0,
    speedPresets: [
      { label: '2 hr/s', daysPerSec: 2 / 24 },
      { label: '1 d/s', daysPerSec: 1 },
      { label: '5 d/s', daysPerSec: 5 },
      { label: '20 d/s', daysPerSec: 20 },
      { label: '60 d/s', daysPerSec: 60 },
    ],
    scaleConfig: {
      minSceneRadius: 9.0,
      maxSceneRadius: 56,
      minAu: 0.0343,
      maxAu: 0.432,
      compressionPower: 0.56,
    },
    wideScaleConfig: {
      minSceneRadius: 8.0,
      maxSceneRadius: 76,
      minAu: 0.0343,
      maxAu: 0.432,
      compressionPower: 0.85,
    },
    defaultCameraPos: [0, 36, 62],
    star: {
      id: 'kepler-186-star',
      name: 'Kepler-186',
      spectralType: 'M1V Red Dwarf',
      description: 'Half-solar-mass red dwarf in Cygnus with roughly 5.5% of the Sun luminosity and a remarkably calm flare profile.',
      massSolar: 0.544,
      radiusSolar: 0.523,
      luminositySolar: 0.055,
      effectiveTempK: 3755,
      distanceLy: 582,
      ageGyr: 4.0,
      sceneRadius: 3.8,
      coreColor: '#FFBA7A',
      coronaColor: '#EA580C',
      lightColor: '#FFD1A6',
    },
    planets: [
      {
        id: 'kepler-186b',
        name: 'Kepler-186 b',
        classification: 'Hot Terrestrial',
        description: 'Scorched rocky inner planet orbiting every 3.89 days in intense red-dwarf irradiation.',
        elements: {
          semiMajorAxisAu: 0.0343,
          eccentricity: 0.01,
          inclinationDeg: 0.65,
          longitudeAscendingNodeDeg: 22,
          argumentPeriapsisDeg: 80,
          meanAnomalyEpochDeg: 18,
          orbitalPeriodDays: 3.8868,
        },
        radiusEarth: 1.07,
        massEarth: 1.24,
        equilibriumTempK: 579,
        axialTiltDeg: 0.2,
        rotationPeriodHours: 93.3,
        sceneRadius: 1.02,
        surfaceType: 'lava',
        accentColor: '#FB923C',
        tidallyLocked: true,
        discoveryYear: '2014',
      },
      {
        id: 'kepler-186c',
        name: 'Kepler-186 c',
        classification: 'Super-Earth',
        description: 'Heavily irradiated silicate super-Earth locked in a near-2:1 period ratio with Kepler-186 b.',
        elements: {
          semiMajorAxisAu: 0.0451,
          eccentricity: 0.01,
          inclinationDeg: 0.48,
          longitudeAscendingNodeDeg: 95,
          argumentPeriapsisDeg: 190,
          meanAnomalyEpochDeg: 135,
          orbitalPeriodDays: 7.2673,
        },
        radiusEarth: 1.25,
        massEarth: 2.1,
        equilibriumTempK: 470,
        axialTiltDeg: 0.2,
        rotationPeriodHours: 174.4,
        sceneRadius: 1.18,
        surfaceType: 'arid-rock',
        accentColor: '#E59866',
        tidallyLocked: true,
        discoveryYear: '2014',
      },
      {
        id: 'kepler-186d',
        name: 'Kepler-186 d',
        classification: 'Super-Earth',
        description: 'Largest planet in the Kepler-186 system, potentially bordering the transition from rocky core to volatile sub-Neptune.',
        elements: {
          semiMajorAxisAu: 0.0781,
          eccentricity: 0.02,
          inclinationDeg: 0.32,
          longitudeAscendingNodeDeg: 165,
          argumentPeriapsisDeg: 45,
          meanAnomalyEpochDeg: 250,
          orbitalPeriodDays: 13.343,
        },
        radiusEarth: 1.4,
        massEarth: 2.58,
        equilibriumTempK: 382,
        axialTiltDeg: 0.4,
        rotationPeriodHours: 320.2,
        sceneRadius: 1.32,
        surfaceType: 'venus',
        accentColor: '#F59E0B',
        atmosphereColor: '#F5B553',
        atmosphereOpacity: 0.26,
        tidallyLocked: true,
        discoveryYear: '2014',
      },
      {
        id: 'kepler-186e',
        name: 'Kepler-186 e',
        classification: 'Warm Super-Earth',
        description: 'Fourth compact inner world orbiting just interior to the gap preceding Kepler-186 f.',
        elements: {
          semiMajorAxisAu: 0.11,
          eccentricity: 0.02,
          inclinationDeg: 0.25,
          longitudeAscendingNodeDeg: 245,
          argumentPeriapsisDeg: 260,
          meanAnomalyEpochDeg: 35,
          orbitalPeriodDays: 22.4077,
        },
        radiusEarth: 1.27,
        massEarth: 2.15,
        equilibriumTempK: 322,
        axialTiltDeg: 0.5,
        rotationPeriodHours: 537.8,
        sceneRadius: 1.2,
        surfaceType: 'mars',
        accentColor: '#D97757',
        atmosphereColor: '#E0896C',
        atmosphereOpacity: 0.18,
        tidallyLocked: true,
        discoveryYear: '2014',
      },
      {
        id: 'kepler-186f',
        name: 'Kepler-186 f',
        classification: 'Habitable Earth-Analog',
        description: 'Landmark 1.17-Earth-radius exoplanet orbiting near the outer conservative habitable zone with a 130-day year.',
        elements: {
          semiMajorAxisAu: 0.432,
          eccentricity: 0.04,
          inclinationDeg: 0.9,
          longitudeAscendingNodeDeg: 312,
          argumentPeriapsisDeg: 118,
          meanAnomalyEpochDeg: 310,
          orbitalPeriodDays: 129.944,
        },
        radiusEarth: 1.17,
        massEarth: 1.44,
        equilibriumTempK: 188,
        axialTiltDeg: 2.0,
        rotationPeriodHours: 72.0,
        sceneRadius: 1.14,
        surfaceType: 'temperate-ocean',
        accentColor: '#38BDF8',
        atmosphereColor: '#56C0FA',
        atmosphereOpacity: 0.35,
        hasClouds: true,
        discoveryYear: '2014',
      },
    ],
  },
  {
    id: 'proxima-centauri',
    name: 'Proxima Centauri',
    shortLabel: 'Proxima Centauri',
    constellation: 'Centaurus · 4.24 ly',
    summary: 'The closest known star to our Sun, hosting sub-Earth Proxima d, temperate habitable-zone world Proxima b, and wide cold super-Earth Proxima c.',
    defaultDaysPerSec: 1.5,
    speedPresets: [
      { label: '2 hr/s', daysPerSec: 2 / 24 },
      { label: '1 d/s', daysPerSec: 1 },
      { label: '5 d/s', daysPerSec: 5 },
      { label: '30 d/s', daysPerSec: 30 },
      { label: '180 d/s', daysPerSec: 180 },
    ],
    scaleConfig: {
      minSceneRadius: 10.5,
      maxSceneRadius: 54,
      minAu: 0.02885,
      maxAu: 1.489,
      compressionPower: 0.42,
    },
    wideScaleConfig: {
      minSceneRadius: 9.0,
      maxSceneRadius: 78,
      minAu: 0.02885,
      maxAu: 1.489,
      compressionPower: 0.68,
    },
    defaultCameraPos: [0, 34, 60],
    star: {
      id: 'proxima-star',
      name: 'Proxima Centauri',
      spectralType: 'M5.5Ve Flare Dwarf',
      description: 'Nearest stellar neighbor to the Solar System at 4.24 light-years; a low-mass convective red dwarf prone to magnetic superflares.',
      massSolar: 0.1221,
      radiusSolar: 0.1542,
      luminositySolar: 0.00155,
      effectiveTempK: 3042,
      distanceLy: 4.2465,
      ageGyr: 4.85,
      sceneRadius: 3.6,
      coreColor: '#FFA46B',
      coronaColor: '#E13D23',
      lightColor: '#FFBA90',
    },
    belt: {
      name: 'Cold Dust Belt',
      innerAu: 0.35,
      outerAu: 0.65,
      count: 240,
      colorBase: '#7E8799',
      colorAlt: '#566073',
      verticalSpread: 1.0,
    },
    planets: [
      {
        id: 'proxima-d',
        name: 'Proxima d',
        classification: 'Sub-Earth',
        description: 'One of the lightest exoplanets ever measured by radial velocity (~0.26 Earth masses), skimming close inside the habitable zone.',
        elements: {
          semiMajorAxisAu: 0.02885,
          eccentricity: 0.04,
          inclinationDeg: 1.2,
          longitudeAscendingNodeDeg: 40,
          argumentPeriapsisDeg: 110,
          meanAnomalyEpochDeg: 65,
          orbitalPeriodDays: 5.122,
        },
        radiusEarth: 0.81,
        massEarth: 0.26,
        equilibriumTempK: 360,
        axialTiltDeg: 0.2,
        rotationPeriodHours: 122.9,
        sceneRadius: 0.86,
        surfaceType: 'mercury',
        accentColor: '#C0846C',
        tidallyLocked: true,
        discoveryYear: '2022',
      },
      {
        id: 'proxima-b',
        name: 'Proxima b',
        classification: 'Nearest Habitable Exoplanet',
        description: 'Temperate Earth-mass exoplanet just 4.24 light-years away, receiving 65% of Earth stellar flux on an 11.2-day orbit.',
        elements: {
          semiMajorAxisAu: 0.04856,
          eccentricity: 0.02,
          inclinationDeg: 0.8,
          longitudeAscendingNodeDeg: 155,
          argumentPeriapsisDeg: 310,
          meanAnomalyEpochDeg: 220,
          orbitalPeriodDays: 11.186,
        },
        radiusEarth: 1.07,
        massEarth: 1.07,
        equilibriumTempK: 234,
        axialTiltDeg: 0.3,
        rotationPeriodHours: 268.5,
        sceneRadius: 1.12,
        surfaceType: 'temperate-ocean',
        accentColor: '#38BDF8',
        atmosphereColor: '#5CC3FA',
        atmosphereOpacity: 0.38,
        hasClouds: true,
        tidallyLocked: true,
        discoveryYear: '2016',
      },
      {
        id: 'proxima-c',
        name: 'Proxima c',
        classification: 'Cold Super-Earth / Mini-Neptune',
        description: 'Wide-orbiting 7-Earth-mass candidate world at 1.49 AU, potentially encircled by an extensive icy dust ring system.',
        elements: {
          semiMajorAxisAu: 1.489,
          eccentricity: 0.04,
          inclinationDeg: 4.5,
          longitudeAscendingNodeDeg: 278,
          argumentPeriapsisDeg: 48,
          meanAnomalyEpochDeg: 335,
          orbitalPeriodDays: 1928.0,
        },
        radiusEarth: 2.4,
        massEarth: 7.0,
        equilibriumTempK: 39,
        axialTiltDeg: 18.0,
        rotationPeriodHours: 19.5,
        sceneRadius: 1.72,
        surfaceType: 'neptune',
        accentColor: '#818CF8',
        atmosphereColor: '#7EA5F8',
        atmosphereOpacity: 0.25,
        rings: {
          innerFactor: 1.45,
          outerFactor: 2.3,
          colorInner: '#8F9BB8',
          colorOuter: '#5D6885',
          opacity: 0.62,
        },
        discoveryYear: '2020',
      },
    ],
  },
];

export function getStarSystemById(id: string): StarSystemSpec {
  return STAR_SYSTEMS.find((s) => s.id === id) ?? STAR_SYSTEMS[0];
}
