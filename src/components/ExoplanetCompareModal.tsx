import { useEffect, useMemo } from 'react';
import { Crosshair, Plus, X } from 'lucide-react';
import { STAR_SYSTEMS } from '../data/systems';
import {
  COMPARISON_PRESETS,
  computeNormalizedBarScale,
  getAllCrossSystemPlanets,
  type CrossSystemPlanetEntry,
} from '../physics/comparison';

interface ExoplanetCompareModalProps {
  isOpen: boolean;
  selectedPlanetIds: string[];
  onClose: () => void;
  onChangeSelectedIds: (ids: string[]) => void;
  onFocusCrossSystemPlanet: (systemId: string, planetId: string) => void;
}

function formatPeriodCompact(days: number): string {
  if (days >= 730) return `${(days / 365.25).toFixed(2)} yr`;
  if (days >= 100) return `${days.toFixed(1)} d`;
  return `${days.toFixed(2)} d`;
}

function formatAuCompact(au: number): string {
  if (au < 0.1) return `${au.toFixed(4)} AU`;
  if (au < 1) return `${au.toFixed(3)} AU`;
  return `${au.toFixed(2)} AU`;
}

function MetricBarRow({
  label,
  unitNote,
  scaleNote,
  entries,
  values,
  formattedValues,
  barColor,
}: {
  label: string;
  unitNote: string;
  scaleNote?: string;
  entries: CrossSystemPlanetEntry[];
  values: number[];
  formattedValues: string[];
  barColor?: (entry: CrossSystemPlanetEntry) => string;
}) {
  const scale = computeNormalizedBarScale(values);

  return (
    <div className="py-3 border-b border-slate-800/80 last:border-b-0">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-semibold text-slate-200">{label}</span>
          <span className="text-[11px] font-mono text-slate-400">{unitNote}</span>
        </div>
        {(scale.useLogScale || scaleNote) && (
          <span className="text-[11px] font-mono text-slate-500">
            {scaleNote ?? 'Logarithmic scale'}
          </span>
        )}
      </div>
      <div
        className="grid gap-3"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, entries.length)}, minmax(0, 1fr))`,
        }}
      >
        {entries.map((entry, idx) => {
          const pct = Math.round((scale.ratios[idx] ?? 0.1) * 100);
          const color = barColor ? barColor(entry) : entry.planet.accentColor;
          return (
            <div key={entry.key} className="min-w-0">
              <div className="text-xs sm:text-sm font-mono tabular-nums font-semibold text-slate-100 truncate">
                {formattedValues[idx]}
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{ width: `${pct}%`, backgroundColor: color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ExoplanetCompareModal({
  isOpen,
  selectedPlanetIds,
  onClose,
  onChangeSelectedIds,
  onFocusCrossSystemPlanet,
}: ExoplanetCompareModalProps) {
  const allEntries = useMemo(() => getAllCrossSystemPlanets(STAR_SYSTEMS), []);

  const selectedEntries = useMemo(() => {
    return selectedPlanetIds
      .map((id) => allEntries.find((e) => e.planet.id === id))
      .filter((e): e is CrossSystemPlanetEntry => Boolean(e));
  }, [allEntries, selectedPlanetIds]);

  const availableToAdd = useMemo(() => {
    const picked = new Set(selectedPlanetIds);
    return allEntries.filter((e) => !picked.has(e.planet.id));
  }, [allEntries, selectedPlanetIds]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const radiusValues = selectedEntries.map((e) => e.planet.radiusEarth);
  const maxRadius = Math.max(1, ...radiusValues);
  const minRadius = Math.min(...radiusValues, 1);
  const useLogRadiusVisual = maxRadius / Math.max(0.1, minRadius) > 6;

  const getVisualDiameterPx = (rEarth: number): number => {
    const maxPx = 68;
    const minPx = 18;
    if (!useLogRadiusVisual) {
      return Math.max(minPx, Math.round((rEarth / maxRadius) * maxPx));
    }
    const logMin = Math.log10(Math.max(0.2, minRadius * 0.7));
    const logMax = Math.log10(maxRadius);
    const t = (Math.log10(rEarth) - logMin) / Math.max(1e-5, logMax - logMin);
    return Math.round(minPx + Math.max(0, Math.min(1, t)) * (maxPx - minPx));
  };

  const handleRemove = (planetId: string) => {
    if (selectedPlanetIds.length <= 1) return;
    onChangeSelectedIds(selectedPlanetIds.filter((id) => id !== planetId));
  };

  const handleAdd = (planetId: string) => {
    if (!planetId || selectedPlanetIds.includes(planetId)) return;
    if (selectedPlanetIds.length >= 4) {
      onChangeSelectedIds([...selectedPlanetIds.slice(1), planetId]);
    } else {
      onChangeSelectedIds([...selectedPlanetIds, planetId]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-modal-title"
        data-testid="compare-modal"
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl bg-[#0B101B] border border-slate-700/80 shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-slate-800/90 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 id="compare-modal-title" className="text-base sm:text-lg font-semibold text-slate-100">
              Cross-System Planetary Telemetry Comparison
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Compare planetary radii, masses, orbital periods, and equilibrium climates across star systems.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close telemetry comparison"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Presets & Add-World Toolbar */}
        <div className="px-4 py-2.5 sm:px-6 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[#0E1525]">
          <div className="flex items-center gap-1.5 overflow-x-auto orrery-scroll">
            {COMPARISON_PRESETS.map((preset) => {
              const isActive =
                preset.planetIds.length === selectedPlanetIds.length &&
                preset.planetIds.every((id) => selectedPlanetIds.includes(id));
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeSelectedIds(preset.planetIds)}
                  aria-pressed={isActive}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                    isActive
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 border border-transparent'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="compare-add-planet" className="sr-only">
              Add planet to comparison
            </label>
            <div className="relative flex items-center">
              <Plus className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <select
                id="compare-add-planet"
                aria-label="Add planet to comparison"
                value=""
                onChange={(e) => handleAdd(e.target.value)}
                className="pl-7 pr-7 py-1.5 rounded-md bg-[#0B101B] border border-slate-700/80 text-xs text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="" disabled>
                  Add world ({selectedEntries.length}/4)...
                </option>
                {STAR_SYSTEMS.map((sys) => {
                  const groupItems = availableToAdd.filter((item) => item.systemId === sys.id);
                  if (groupItems.length === 0) return null;
                  return (
                    <optgroup key={sys.id} label={sys.name}>
                      {groupItems.map((item) => (
                        <option key={item.key} value={item.planet.id}>
                          {item.planet.name} ({item.planet.radiusEarth.toFixed(2)} R⊕)
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* Scrollable Comparison Body */}
        <div className="overflow-y-auto px-4 py-4 sm:px-6 flex-1">
          {/* Top Column Headers + Relative Scale Silhouettes */}
          <div className="pb-4 border-b border-slate-800/90">
            <div className="flex items-baseline justify-between mb-3">
              <span className="text-xs font-semibold text-slate-200">
                Relative Planetary Scale
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                {useLogRadiusVisual ? 'Log-scaled silhouettes' : 'Proportional diameter (R⊕)'}
              </span>
            </div>

            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, selectedEntries.length)}, minmax(0, 1fr))`,
              }}
            >
              {selectedEntries.map((entry) => {
                const diam = getVisualDiameterPx(entry.planet.radiusEarth);
                const earthRefDiam = getVisualDiameterPx(1.0);
                return (
                  <div
                    key={entry.key}
                    className="rounded-lg bg-[#0E1525] border border-slate-800/90 p-3 flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-100 truncate">
                          {entry.planet.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {entry.systemName}
                        </div>
                      </div>
                      {selectedEntries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemove(entry.planet.id)}
                          aria-label={`Remove ${entry.planet.name} from comparison`}
                          className="p-1 rounded text-slate-500 hover:text-slate-100 hover:bg-slate-800 transition-colors shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* SVG Silhouette with Earth 1.0 R⊕ dotted ring reference */}
                    <div className="my-3 h-20 flex items-center justify-center">
                      <svg
                        width="84"
                        height="84"
                        viewBox="0 0 84 84"
                        aria-label={`${entry.planet.name} radius ${entry.planet.radiusEarth.toFixed(2)} Earth radii`}
                      >
                        <circle
                          cx="42"
                          cy="42"
                          r={earthRefDiam / 2}
                          fill="none"
                          stroke="rgba(148,163,184,0.3)"
                          strokeWidth="1"
                          strokeDasharray="2 2"
                        />
                        <circle
                          cx="42"
                          cy="42"
                          r={diam / 2}
                          fill={entry.planet.accentColor}
                          fillOpacity="0.28"
                          stroke={entry.planet.accentColor}
                          strokeWidth="1.75"
                        />
                      </svg>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                      <span
                        className={`text-[11px] font-medium truncate ${
                          entry.habitability === 'Inside HZ'
                            ? 'text-cyan-400'
                            : entry.habitability === 'Optimistic HZ'
                              ? 'text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {entry.habitability}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onFocusCrossSystemPlanet(entry.systemId, entry.planet.id)
                        }
                        aria-label={`Focus ${entry.planet.name} in 3D`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-amber-300 hover:bg-amber-500/15 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>Focus</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Comparative Side-by-Side Metric Bars */}
          <div className="mt-1">
            <MetricBarRow
              label="Planetary Radius"
              unitNote="Earth radii (R⊕)"
              entries={selectedEntries}
              values={selectedEntries.map((e) => e.planet.radiusEarth)}
              formattedValues={selectedEntries.map(
                (e) => `${e.planet.radiusEarth.toFixed(2)} R⊕`,
              )}
            />

            <MetricBarRow
              label="Planetary Mass"
              unitNote="Earth masses (M⊕)"
              entries={selectedEntries}
              values={selectedEntries.map((e) => e.planet.massEarth)}
              formattedValues={selectedEntries.map((e) =>
                e.planet.massEarth >= 10
                  ? `${e.planet.massEarth.toFixed(1)} M⊕`
                  : `${e.planet.massEarth.toFixed(2)} M⊕`,
              )}
            />

            <MetricBarRow
              label="Orbital Period"
              unitNote="Sidereal revolution"
              entries={selectedEntries}
              values={selectedEntries.map((e) => e.planet.elements.orbitalPeriodDays)}
              formattedValues={selectedEntries.map((e) =>
                formatPeriodCompact(e.planet.elements.orbitalPeriodDays),
              )}
            />

            <MetricBarRow
              label="Semi-Major Axis & Mean Speed"
              unitNote="AU · km/s"
              entries={selectedEntries}
              values={selectedEntries.map((e) => e.planet.elements.semiMajorAxisAu)}
              formattedValues={selectedEntries.map(
                (e) =>
                  `${formatAuCompact(e.planet.elements.semiMajorAxisAu)} · ${e.meanOrbitalSpeedKmS.toFixed(1)} km/s`,
              )}
            />

            <MetricBarRow
              label="Equilibrium Temperature"
              unitNote="Kelvin (°C)"
              entries={selectedEntries}
              values={selectedEntries.map((e) => e.planet.equilibriumTempK)}
              formattedValues={selectedEntries.map((e) => {
                const c = Math.round(e.planet.equilibriumTempK - 273.15);
                return `${e.planet.equilibriumTempK} K (${c >= 0 ? '+' : ''}${c} °C)`;
              })}
              barColor={(e) =>
                e.planet.equilibriumTempK > 350
                  ? '#F97316'
                  : e.planet.equilibriumTempK >= 210
                    ? '#38BDF8'
                    : '#818CF8'
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
