import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Rewind,
  Scale,
  Sparkles,
  Sun,
  Table2,
  Maximize2,
} from 'lucide-react';
import type { StarSystemSpec } from '../data/systems';
import {
  classifyHabitability,
  formatSimulationEpoch,
  formatTimeScale,
  type HabitableZoneBounds,
} from '../physics/kepler';
import type { EngineDisplayOptions, LiveBodyTelemetry } from '../three/OrreryEngine';
import { OrbitalTelemetryCard } from './OrbitalTelemetryCard';

interface ControlDockProps {
  system: StarSystemSpec;
  focusedBodyId: string | null;
  telemetry: LiveBodyTelemetry | null;
  habitableZone: HabitableZoneBounds;
  simDays: number;
  isPlaying: boolean;
  daysPerSec: number;
  displayOptions: EngineDisplayOptions;
  isCollapsed: boolean;
  showCatalogTable: boolean;
  onToggleCollapse: () => void;
  onToggleCatalogTable: () => void;
  onOpenCompare: () => void;
  onFocusBody: (bodyId: string | null) => void;
  onStepBody: (direction: -1 | 1) => void;
  onTogglePlay: () => void;
  onSetDaysPerSec: (daysPerSec: number) => void;
  onFlipDirection: () => void;
  onResetEpoch: () => void;
  onChangeDisplay: (patch: Partial<EngineDisplayOptions>) => void;
}

/**
 * Logarithmic slider mapping for wide dynamic range of orbital time scales.
 * Maps slider [0..100] to [minRate..maxRate] tailored to the active star system.
 */
function sliderToRate(sliderVal: number, minRate: number, maxRate: number): number {
  const t = Math.max(0, Math.min(1, sliderVal / 100));
  return minRate * Math.pow(maxRate / minRate, t);
}

function rateToSlider(absRate: number, minRate: number, maxRate: number): number {
  const clamped = Math.max(minRate, Math.min(maxRate, absRate));
  const t = Math.log(clamped / minRate) / Math.log(maxRate / minRate);
  return Math.round(t * 100);
}

export function ControlDock({
  system,
  focusedBodyId,
  telemetry,
  habitableZone,
  simDays,
  isPlaying,
  daysPerSec,
  displayOptions,
  isCollapsed,
  showCatalogTable,
  onToggleCollapse,
  onToggleCatalogTable,
  onOpenCompare,
  onFocusBody,
  onStepBody,
  onTogglePlay,
  onSetDaysPerSec,
  onFlipDirection,
  onResetEpoch,
  onChangeDisplay,
}: ControlDockProps) {
  const minRate = system.speedPresets[0].daysPerSec;
  const maxRate = system.speedPresets[system.speedPresets.length - 1].daysPerSec;
  const direction = daysPerSec < 0 ? -1 : 1;
  const absRate = Math.abs(daysPerSec) || minRate;
  const sliderVal = rateToSlider(absRate, minRate, maxRate);

  const isStarFocused = focusedBodyId === system.star.id;
  const focusedPlanet = system.planets.find((p) => p.id === focusedBodyId);

  return (
    <div
      className="fixed bottom-4 left-1/2 z-20 w-[min(1160px,96vw)] -translate-x-1/2 flex flex-col items-center pointer-events-none"
      data-testid="control-dock"
    >
      {/* Collapse / Expand Drawer Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!isCollapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0C111C]/95 border border-slate-700/70 text-[11px] font-medium text-slate-300 hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
      >
        {isCollapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Dock Panel */}
      {!isCollapsed && (
        <div className="pointer-events-auto w-full rounded-xl bg-[#0B101B]/95 border border-slate-700/70 shadow-2xl overflow-hidden">
          {/* Expandable Orbital Catalog Comparison Table */}
          {showCatalogTable && (
            <div
              className="border-b border-slate-800/90 max-h-52 overflow-y-auto px-4 py-3"
              aria-label="System orbital telemetry table"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold text-slate-200">
                  {system.name} Orbital Catalog
                  <span className="ml-2 font-normal text-slate-400">
                    {system.constellation}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onToggleCatalogTable}
                  className="text-xs text-slate-400 hover:text-slate-100 px-2 py-0.5 rounded transition-colors"
                >
                  Close
                </button>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-1.5 pr-3 font-medium">Body</th>
                    <th className="py-1.5 px-2 font-medium">Semi-Major Axis</th>
                    <th className="py-1.5 px-2 font-medium">Period</th>
                    <th className="py-1.5 px-2 font-medium">Eccentricity</th>
                    <th className="py-1.5 px-2 font-medium hidden sm:table-cell">Temp</th>
                    <th className="py-1.5 pl-2 font-medium">Zone</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums divide-y divide-slate-800/50">
                  {system.planets.map((p) => {
                    const zone = classifyHabitability(p.elements.semiMajorAxisAu, habitableZone);
                    const isSelected = focusedBodyId === p.id;
                    return (
                      <tr
                        key={p.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-amber-500/10' : 'hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-1.5 pr-3 font-sans">
                          <button
                            type="button"
                            onClick={() => onFocusBody(p.id)}
                            className="inline-flex items-center gap-2 text-slate-200 hover:text-amber-300 font-medium"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: p.accentColor }}
                              aria-hidden="true"
                            />
                            <span>{p.name}</span>
                          </button>
                        </td>
                        <td className="py-1.5 px-2 text-slate-300">
                          {p.elements.semiMajorAxisAu < 0.1
                            ? p.elements.semiMajorAxisAu.toFixed(4)
                            : p.elements.semiMajorAxisAu.toFixed(2)}{' '}
                          AU
                        </td>
                        <td className="py-1.5 px-2 text-slate-300">
                          {p.elements.orbitalPeriodDays >= 730
                            ? `${(p.elements.orbitalPeriodDays / 365.25).toFixed(1)} yr`
                            : `${p.elements.orbitalPeriodDays.toFixed(1)} d`}
                        </td>
                        <td className="py-1.5 px-2 text-slate-400">
                          {p.elements.eccentricity.toFixed(4)}
                        </td>
                        <td className="py-1.5 px-2 text-slate-400 hidden sm:table-cell">
                          {p.equilibriumTempK} K
                        </td>
                        <td
                          className={`py-1.5 pl-2 font-sans ${
                            zone === 'Inside HZ'
                              ? 'text-cyan-400'
                              : zone === 'Optimistic HZ'
                                ? 'text-emerald-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {zone}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Contextual Orbital Telemetry Card (when a planet or star is focused) */}
          {(focusedPlanet || isStarFocused) && (
            <OrbitalTelemetryCard
              planet={focusedPlanet}
              star={system.star}
              isStarFocused={isStarFocused}
              telemetry={telemetry}
              habitableZone={habitableZone}
              onClose={() => onFocusBody(null)}
              onStepBody={onStepBody}
            />
          )}

          {/* Row 1: Body Focus Strip */}
          <div className="px-3 py-2 border-b border-slate-800/80 flex items-center gap-1 overflow-x-auto orrery-scroll">
            <button
              type="button"
              onClick={() => onFocusBody(null)}
              aria-pressed={focusedBodyId === null}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                focusedBodyId === null
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>

            <span className="h-4 w-px bg-slate-800 mx-0.5 shrink-0" aria-hidden="true" />

            {/* Star focus button */}
            <button
              type="button"
              onClick={() => onFocusBody(system.star.id)}
              aria-pressed={isStarFocused}
              className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                isStarFocused
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: system.star.coronaColor }}
                aria-hidden="true"
              />
              <span>{system.star.name}</span>
            </button>

            {/* Planet focus buttons */}
            {system.planets.map((p) => {
              const active = focusedBodyId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onFocusBody(p.id)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                    active
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: p.accentColor }}
                    aria-hidden="true"
                  />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>

          {/* Row 2: Time-Scale Playback & Display Controls */}
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {/* Playback Transport + Speed Scrubber */}
            <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap min-w-0">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={onFlipDirection}
                aria-label={direction < 0 ? 'Switch to forward time' : 'Reverse time direction'}
                aria-pressed={direction < 0}
                title="Reverse time direction"
                className={`inline-flex items-center justify-center w-8 h-8 rounded-md border transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  direction < 0
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'border-slate-800 text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                }`}
              >
                <Rewind className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onResetEpoch}
                aria-label="Reset simulation epoch"
                title="Reset simulation epoch"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-slate-800 text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              {/* Logarithmic time-scale slider */}
              <div className="flex items-center gap-2 pl-1 shrink-0">
                <label htmlFor="time-scale-slider" className="sr-only">
                  Time-scale playback speed
                </label>
                <input
                  id="time-scale-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={sliderVal}
                  onChange={(e) => {
                    const nextAbs = sliderToRate(Number(e.target.value), minRate, maxRate);
                    onSetDaysPerSec(nextAbs * direction);
                  }}
                  className="orrery-slider w-24 sm:w-28"
                />
                <span className="font-mono tabular-nums text-[11px] text-amber-300 w-14 text-right shrink-0">
                  {formatTimeScale(daysPerSec)}
                </span>
              </div>

              {/* Speed Presets */}
              <div className="hidden xl:flex items-center gap-0.5 pl-1 shrink-0">
                {system.speedPresets.map((preset) => {
                  const isMatch =
                    Math.abs(Math.abs(daysPerSec) - preset.daysPerSec) / preset.daysPerSec < 0.08;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onSetDaysPerSec(preset.daysPerSec * direction)}
                      className={`px-1.5 py-1 rounded text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                        isMatch
                          ? 'bg-slate-700/90 text-amber-300'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile compact epoch readout */}
            <div className="md:hidden text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
              {formatSimulationEpoch(simDays)}
            </div>

            {/* Right Display Layer Toggles */}
            <div className="flex items-center gap-1 flex-wrap sm:flex-nowrap shrink-0">
              <button
                type="button"
                onClick={() => onChangeDisplay({ showOrbits: !displayOptions.showOrbits })}
                aria-pressed={displayOptions.showOrbits}
                aria-label="Toggle orbital paths"
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  displayOptions.showOrbits
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Orbit className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Orbits</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeDisplay({ showHabitableZone: !displayOptions.showHabitableZone })
                }
                aria-pressed={displayOptions.showHabitableZone}
                aria-label="Toggle habitable zone band"
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  displayOptions.showHabitableZone
                    ? 'bg-cyan-500/18 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">HZ Band</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeDisplay({ showLabels: !displayOptions.showLabels })}
                aria-pressed={displayOptions.showLabels}
                aria-label="Toggle planet labels"
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  displayOptions.showLabels
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Labels</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeDisplay({ wideScale: !displayOptions.wideScale })}
                aria-pressed={displayOptions.wideScale}
                aria-label="Toggle wide radial spacing"
                title="Toggle wide radial spacing"
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  displayOptions.wideScale
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Wide</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeDisplay({ bloomEnabled: !displayOptions.bloomEnabled })}
                aria-pressed={displayOptions.bloomEnabled}
                aria-label="Toggle star and atmosphere bloom"
                title="Toggle post-processing bloom"
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  displayOptions.bloomEnabled
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Bloom</span>
              </button>

              <button
                type="button"
                onClick={onToggleCatalogTable}
                aria-pressed={showCatalogTable}
                aria-label="Toggle orbital catalog table"
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  showCatalogTable
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Catalog</span>
              </button>

              <button
                type="button"
                onClick={onOpenCompare}
                aria-label="Compare exoplanets across star systems"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-amber-500/18 text-amber-300 hover:bg-amber-500/28 border border-amber-500/35 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Compare</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
