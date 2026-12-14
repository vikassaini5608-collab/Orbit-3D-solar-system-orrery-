import type { PlanetSpec, StarSpec } from '../data/systems';
import type { HabitableZoneBounds } from '../physics/kepler';
import type { LiveBodyTelemetry } from '../three/OrreryEngine';
import { X, Compass, ChevronLeft, ChevronRight } from 'lucide-react';

interface OrbitalTelemetryCardProps {
  planet?: PlanetSpec;
  star: StarSpec;
  isStarFocused: boolean;
  telemetry: LiveBodyTelemetry | null;
  habitableZone: HabitableZoneBounds;
  onClose: () => void;
  onStepBody: (direction: -1 | 1) => void;
}

function formatPeriod(days: number): { value: string; unit: string } {
  if (days >= 730) {
    return { value: (days / 365.25).toFixed(2), unit: 'yr' };
  }
  if (days >= 100) {
    return { value: days.toFixed(1), unit: 'd' };
  }
  return { value: days.toFixed(2), unit: 'd' };
}

function formatDistanceAu(au: number): string {
  if (au < 0.1) return au.toFixed(4);
  if (au < 1) return au.toFixed(3);
  return au.toFixed(2);
}

/**
 * Compact inline SVG Keplerian ellipse diagram plotting live true anomaly around the focus.
 */
function OrbitPhaseDiagram({
  eccentricity,
  trueAnomalyDeg,
  accentColor,
}: {
  eccentricity: number;
  trueAnomalyDeg: number;
  accentColor: string;
}) {
  const cx = 42;
  const cy = 34;
  // Visually exaggerate small eccentricities slightly so ellipse geometry stays readable
  const visE = Math.min(0.68, eccentricity * 1.65);
  const rx = 28;
  const ry = rx * Math.sqrt(1 - visE * visE);
  const focusOffset = rx * visE;
  const starX = cx + focusOffset;
  const starY = cy;

  const nuRad = (trueAnomalyDeg * Math.PI) / 180;
  const rUnit = (1 - visE * visE) / (1 + visE * Math.cos(nuRad));
  const px = starX + rx * rUnit * Math.cos(nuRad);
  const py = starY - rx * rUnit * Math.sin(nuRad);

  return (
    <svg
      width="84"
      height="68"
      viewBox="0 0 84 68"
      className="shrink-0"
      aria-label={`Orbital phase diagram at ${trueAnomalyDeg.toFixed(0)} degrees true anomaly`}
    >
      {/* Major axis line */}
      <line
        x1={cx - rx - 4}
        y1={cy}
        x2={cx + rx + 4}
        y2={cy}
        stroke="rgba(148,163,184,0.2)"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      {/* Keplerian ellipse */}
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx}
        ry={ry}
        fill="none"
        stroke="rgba(148,163,184,0.45)"
        strokeWidth="1.25"
      />
      {/* Radius vector from focus to body */}
      <line
        x1={starX}
        y1={starY}
        x2={px}
        y2={py}
        stroke={accentColor}
        strokeOpacity="0.65"
        strokeWidth="1.25"
      />
      {/* Host star at focus */}
      <circle cx={starX} cy={starY} r="3.2" fill="#F59E0B" />
      {/* Instantaneous planet position */}
      <circle cx={px} cy={py} r="3.6" fill={accentColor} stroke="#0B101B" strokeWidth="1.2" />
    </svg>
  );
}

function MetricCell({
  label,
  value,
  unit,
  sub,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-medium text-slate-400 truncate">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
        <span className="text-sm sm:text-base font-semibold text-slate-100">{value}</span>
        {unit && <span className="text-[11px] text-slate-400">{unit}</span>}
      </div>
      {sub && <div className="text-[11px] font-mono tabular-nums text-slate-500 truncate">{sub}</div>}
    </div>
  );
}

export function OrbitalTelemetryCard({
  planet,
  star,
  isStarFocused,
  telemetry,
  habitableZone,
  onClose,
  onStepBody,
}: OrbitalTelemetryCardProps) {
  if (!isStarFocused && !planet) return null;

  if (isStarFocused) {
    return (
      <section
        aria-label={`Astrophysical telemetry for ${star.name}`}
        data-testid="telemetry-card"
        className="border-b border-slate-800/90 px-4 py-3 sm:px-5 sm:py-3.5"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-100">
                {star.name}
              </h2>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span className="text-amber-400 font-medium">{star.spectralType}</span>
                <span aria-hidden="true">·</span>
                <span>Host Star</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {star.distanceLy < 0.01 ? '0.00 ly' : `${star.distanceLy.toFixed(1)} ly`}
                </span>
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-400 line-clamp-1 max-w-3xl">
              {star.description}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onStepBody(-1)}
              aria-label="Previous body"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onStepBody(1)}
              aria-label="Next body"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Return to system overview"
              className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 rounded-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Overview</span>
            </button>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-800/70 grid grid-cols-3 sm:grid-cols-6 gap-3">
          <MetricCell
            label="Effective Temp"
            value={star.effectiveTempK.toLocaleString()}
            unit="K"
          />
          <MetricCell
            label="Stellar Mass"
            value={star.massSolar.toFixed(3)}
            unit="M☉"
          />
          <MetricCell
            label="Stellar Radius"
            value={star.radiusSolar.toFixed(3)}
            unit="R☉"
          />
          <MetricCell
            label="Luminosity"
            value={
              star.luminositySolar >= 0.1
                ? star.luminositySolar.toFixed(3)
                : star.luminositySolar.toExponential(2)
            }
            unit="L☉"
          />
          <MetricCell
            label="Conservative HZ"
            value={`${formatDistanceAu(habitableZone.innerConservativeAu)}–${formatDistanceAu(habitableZone.outerConservativeAu)}`}
            unit="AU"
          />
          <MetricCell
            label="Estimated Age"
            value={star.ageGyr.toFixed(1)}
            unit="Gyr"
          />
        </div>
      </section>
    );
  }

  if (!planet) return null;

  const periodFmt = formatPeriod(planet.elements.orbitalPeriodDays);
  const liveDistAu = telemetry?.radiusAu ?? planet.elements.semiMajorAxisAu;
  const liveVelKmS = telemetry?.velocityKmS ?? 0;
  const liveTrueAnomaly = telemetry?.trueAnomalyDeg ?? 0;
  const habitability = telemetry?.habitability;
  const tempC = Math.round(planet.equilibriumTempK - 273.15);

  return (
    <section
      aria-label={`Orbital telemetry for ${planet.name}`}
      data-testid="telemetry-card"
      className="border-b border-slate-800/90 px-4 py-3 sm:px-5 sm:py-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="hidden sm:block">
            <OrbitPhaseDiagram
              eccentricity={planet.elements.eccentricity}
              trueAnomalyDeg={liveTrueAnomaly}
              accentColor={planet.accentColor}
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="text-base sm:text-lg font-semibold tracking-tight text-slate-100">
                {planet.name}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                <span>{planet.classification}</span>
                {habitability && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        habitability === 'Inside HZ'
                          ? 'text-cyan-400 font-medium'
                          : habitability === 'Optimistic HZ'
                            ? 'text-emerald-400 font-medium'
                            : 'text-slate-400'
                      }
                    >
                      {habitability}
                    </span>
                  </>
                )}
                {planet.tidallyLocked && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Tidally Locked</span>
                  </>
                )}
                {planet.discoveryYear && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Discovered {planet.discoveryYear}</span>
                  </>
                )}
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-400 line-clamp-1 max-w-2xl">
              {planet.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onStepBody(-1)}
            aria-label="Previous body"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onStepBody(1)}
            aria-label="Next body"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close telemetry card and return to overview"
            className="ml-1 p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-800/70 grid grid-cols-3 sm:grid-cols-6 gap-x-4 gap-y-2.5">
        <MetricCell
          label="Heliocentric Dist"
          value={formatDistanceAu(liveDistAu)}
          unit="AU"
          sub={`a = ${formatDistanceAu(planet.elements.semiMajorAxisAu)} AU`}
        />
        <MetricCell
          label="Orbital Velocity"
          value={liveVelKmS.toFixed(2)}
          unit="km/s"
          sub={`e = ${planet.elements.eccentricity.toFixed(4)}`}
        />
        <MetricCell
          label="Orbital Period"
          value={periodFmt.value}
          unit={periodFmt.unit}
          sub={`i = ${planet.elements.inclinationDeg.toFixed(2)}°`}
        />
        <MetricCell
          label="True Anomaly"
          value={liveTrueAnomaly.toFixed(1)}
          unit="°"
          sub={`Tilt ${planet.axialTiltDeg.toFixed(1)}°`}
        />
        <MetricCell
          label="Equilibrium Temp"
          value={String(planet.equilibriumTempK)}
          unit="K"
          sub={`${tempC >= 0 ? '+' : ''}${tempC} °C`}
        />
        <MetricCell
          label="Radius & Mass"
          value={planet.radiusEarth.toFixed(2)}
          unit="R⊕"
          sub={`${planet.massEarth >= 10 ? planet.massEarth.toFixed(1) : planet.massEarth.toFixed(2)} M⊕`}
        />
      </div>
    </section>
  );
}
