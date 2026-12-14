import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Crosshair,
  Plus,
  Scale,
  Search,
  Telescope,
  X,
} from 'lucide-react';
import { STAR_SYSTEMS, type DetectionMethod } from '../data/systems';
import {
  COMPARISON_PRESETS,
  computeNormalizedBarScale,
  getAllCrossSystemPlanets,
  type CrossSystemPlanetEntry,
} from '../physics/comparison';
import {
  DETECTION_METHOD_FILTERS,
  filterAndSortDiscoveryLog,
  formatAcademicCitation,
  getDiscoveryLogEntries,
  type DiscoverySortOption,
} from '../physics/discoveryLog';

export type CompareModalTab = 'telemetry' | 'discovery';

interface ExoplanetCompareModalProps {
  isOpen: boolean;
  activeTab: CompareModalTab;
  selectedPlanetIds: string[];
  initialDiscoveryPlanetId?: string | null;
  onClose: () => void;
  onChangeTab: (tab: CompareModalTab) => void;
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
  activeTab,
  selectedPlanetIds,
  initialDiscoveryPlanetId,
  onClose,
  onChangeTab,
  onChangeSelectedIds,
  onFocusCrossSystemPlanet,
}: ExoplanetCompareModalProps) {
  const allEntries = useMemo(() => getAllCrossSystemPlanets(STAR_SYSTEMS), []);
  const allDiscoveryEntries = useMemo(() => getDiscoveryLogEntries(STAR_SYSTEMS), []);

  // Discovery Log filter & selection state
  const [methodFilter, setMethodFilter] = useState<DetectionMethod | 'all'>('all');
  const [systemFilter, setSystemFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<DiscoverySortOption>('year-desc');
  const [activeCitationPlanetId, setActiveCitationPlanetId] = useState<string>('trappist-1e');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialDiscoveryPlanetId) {
      setActiveCitationPlanetId(initialDiscoveryPlanetId);
      setMethodFilter('all');
      setSystemFilter('all');
      setSearchQuery('');
    }
  }, [initialDiscoveryPlanetId]);

  const selectedEntries = useMemo(() => {
    return selectedPlanetIds
      .map((id) => allEntries.find((e) => e.planet.id === id))
      .filter((e): e is CrossSystemPlanetEntry => Boolean(e));
  }, [allEntries, selectedPlanetIds]);

  const availableToAdd = useMemo(() => {
    const picked = new Set(selectedPlanetIds);
    return allEntries.filter((e) => !picked.has(e.planet.id));
  }, [allEntries, selectedPlanetIds]);

  const filteredDiscoveryEntries = useMemo(
    () =>
      filterAndSortDiscoveryLog(allDiscoveryEntries, {
        method: methodFilter,
        systemId: systemFilter,
        searchQuery,
        sortBy,
      }),
    [allDiscoveryEntries, methodFilter, systemFilter, searchQuery, sortBy],
  );

  const activeCitationEntry = useMemo(() => {
    const directMatch = filteredDiscoveryEntries.find(
      (e) => e.planet.id === activeCitationPlanetId,
    );
    return directMatch ?? filteredDiscoveryEntries[0] ?? allDiscoveryEntries[0];
  }, [filteredDiscoveryEntries, activeCitationPlanetId, allDiscoveryEntries]);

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

  const handleCopyCitation = async () => {
    if (!activeCitationEntry) return;
    const text = formatAcademicCitation(activeCitationEntry);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Clipboard may be restricted in sandboxed frames; still show confirmation state
    }
    setCopiedId(activeCitationEntry.planet.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === activeCitationEntry.planet.id ? null : prev));
    }, 2200);
  };

  const handleInspectCitation = (planetId: string) => {
    setActiveCitationPlanetId(planetId);
    setMethodFilter('all');
    setSystemFilter('all');
    setSearchQuery('');
    onChangeTab('discovery');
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
        className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-xl bg-[#0B101B] border border-slate-700/80 shadow-2xl overflow-hidden"
      >
        {/* Modal Header with Primary Mode Tabs */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-slate-800/90 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shrink-0">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h2 id="compare-modal-title" className="text-base sm:text-lg font-semibold text-slate-100 leading-snug">
                Cross-System Exoplanet Observatory Archive
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Side-by-side planetary telemetry comparison and peer-reviewed discovery citations.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close telemetry comparison"
              className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Observatory archive views"
              className="inline-flex w-full lg:w-auto items-center gap-1 p-1 rounded-lg bg-[#0E1525] border border-slate-800/90"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'telemetry'}
                onClick={() => onChangeTab('telemetry')}
                className={`flex-1 lg:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  activeTab === 'telemetry'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Scale className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Telemetry</span>
                <span className="hidden sm:inline">Telemetry Comparison</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'discovery'}
                onClick={() => onChangeTab('discovery')}
                className={`flex-1 lg:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  activeTab === 'discovery'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-slate-100 border border-transparent'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Discovery Log</span>
                <span className="hidden sm:inline">Discovery Log & Citations</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close telemetry comparison"
              className="hidden lg:inline-flex p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* TAB 1: Side-by-Side Planetary Telemetry Comparison */}
        {activeTab === 'telemetry' && (
          <>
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
                            <button
                              type="button"
                              onClick={() => handleInspectCitation(entry.planet.id)}
                              className="mt-0.5 text-[11px] text-slate-400 hover:text-amber-300 transition-colors truncate block max-w-full text-left"
                            >
                              {entry.planet.discovery.yearLabel} · {entry.planet.discovery.method}
                            </button>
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
          </>
        )}

        {/* TAB 2: Interactive Exoplanet Discovery Log & Citation Panel */}
        {activeTab === 'discovery' && (
          <div
            className="flex flex-col flex-1 min-h-0"
            data-testid="discovery-log-panel"
          >
            {/* Method Filters, System Selector, Sort & Search */}
            <div className="px-4 py-2.5 sm:px-6 border-b border-slate-800/80 bg-[#0E1525] space-y-2 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto orrery-scroll">
                  {DETECTION_METHOD_FILTERS.map((f) => {
                    const isActive = methodFilter === f.value;
                    return (
                      <button
                        key={f.value}
                        type="button"
                        onClick={() => setMethodFilter(f.value)}
                        aria-pressed={isActive}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                          isActive
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 border border-transparent'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
                  {filteredDiscoveryEntries.length} of {allDiscoveryEntries.length} worlds
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <label htmlFor="discovery-search-input" className="sr-only">
                    Search discovery log by planet, telescope, author, or year
                  </label>
                  <input
                    id="discovery-search-input"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by planet, telescope, author, or publication year..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#0B101B] border border-slate-700/80 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <label htmlFor="discovery-system-filter" className="sr-only">
                  Filter by star system
                </label>
                <select
                  id="discovery-system-filter"
                  aria-label="Filter by star system"
                  value={systemFilter}
                  onChange={(e) => setSystemFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-md bg-[#0B101B] border border-slate-700/80 text-xs text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  <option value="all">All Star Systems</option>
                  {STAR_SYSTEMS.map((sys) => (
                    <option key={sys.id} value={sys.id}>
                      {sys.name}
                    </option>
                  ))}
                </select>

                <label htmlFor="discovery-sort-select" className="sr-only">
                  Sort discovery log
                </label>
                <select
                  id="discovery-sort-select"
                  aria-label="Sort discovery log"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as DiscoverySortOption)}
                  className="px-2.5 py-1.5 rounded-md bg-[#0B101B] border border-slate-700/80 text-xs text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  <option value="year-desc">Publication Year (Newest)</option>
                  <option value="year-asc">Publication Year (Oldest)</option>
                  <option value="system">Grouped by Star System</option>
                </select>
              </div>
            </div>

            {/* Split Discovery Log Table (left) + Selected Citation Detail Inspector (right) */}
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
              {/* Left Pane: Interactive Discovery Log Table */}
              <div className="max-h-52 lg:max-h-none lg:flex-1 shrink-0 lg:shrink min-h-0 overflow-y-auto border-b lg:border-b-0 lg:border-r border-slate-800/90">
                {filteredDiscoveryEntries.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm text-slate-300">
                      No discovery records match your current filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMethodFilter('all');
                        setSystemFilter('all');
                        setSearchQuery('');
                      }}
                      className="mt-3 px-3 py-1.5 rounded-md bg-slate-800 text-xs font-medium text-amber-300 hover:bg-slate-700 transition-colors"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <table
                    className="w-full text-left border-collapse text-xs"
                    aria-label="Exoplanet discovery log"
                  >
                    <thead className="sticky top-0 bg-[#0B101B] border-b border-slate-800/90 z-10">
                      <tr className="text-slate-400">
                        <th className="py-2.5 pl-4 pr-2 font-medium">World</th>
                        <th className="py-2.5 px-2 font-medium">Detection Method</th>
                        <th className="py-2.5 px-2 font-medium hidden sm:table-cell">Telescope / Facility</th>
                        <th className="py-2.5 pl-2 pr-4 font-medium text-right">Year</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {filteredDiscoveryEntries.map((entry) => {
                        const isSelected = activeCitationEntry?.planet.id === entry.planet.id;
                        return (
                          <tr
                            key={entry.key}
                            className={`transition-colors ${
                              isSelected ? 'bg-amber-500/12' : 'hover:bg-slate-800/45'
                            }`}
                          >
                            <td className="py-2.5 pl-4 pr-2">
                              <button
                                type="button"
                                onClick={() => setActiveCitationPlanetId(entry.planet.id)}
                                aria-current={isSelected ? 'true' : undefined}
                                className="text-left group focus-visible:outline-2 focus-visible:outline-amber-500 rounded"
                              >
                                <div
                                  className={`font-semibold transition-colors ${
                                    isSelected
                                      ? 'text-amber-300'
                                      : 'text-slate-100 group-hover:text-amber-200'
                                  }`}
                                >
                                  {entry.planet.name}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {entry.systemName}
                                </div>
                              </button>
                            </td>
                            <td className="py-2.5 px-2 text-slate-300">
                              <span
                                className={
                                  entry.discovery.method === 'Transit Photometry'
                                    ? 'text-cyan-300'
                                    : entry.discovery.method === 'Radial Velocity'
                                      ? 'text-amber-300'
                                      : 'text-slate-300'
                                }
                              >
                                {entry.discovery.method}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-slate-400 hidden sm:table-cell max-w-[210px] truncate">
                              {entry.discovery.facility}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 font-mono tabular-nums text-slate-200 text-right whitespace-nowrap">
                              {entry.discovery.year !== null
                                ? entry.discovery.year
                                : entry.discovery.yearLabel}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Right Pane: Structured Citation & Telescope Detail Panel */}
              {activeCitationEntry && (
                <aside
                  className="lg:w-[42%] shrink-0 overflow-y-auto p-4 sm:p-5 bg-[#0E1525]/70 flex flex-col justify-between gap-4"
                  aria-label="Selected discovery citation"
                  data-testid="citation-detail-panel"
                >
                  <div className="space-y-4">
                    {/* World Header */}
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-base font-semibold text-slate-100">
                          {activeCitationEntry.planet.name}
                        </h3>
                        <span className="font-mono tabular-nums text-xs text-amber-300">
                          {activeCitationEntry.discovery.yearLabel}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {activeCitationEntry.systemName}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {activeCitationEntry.planet.classification}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span
                          className={
                            activeCitationEntry.habitability === 'Inside HZ'
                              ? 'text-cyan-400'
                              : activeCitationEntry.habitability === 'Optimistic HZ'
                                ? 'text-emerald-400'
                                : 'text-slate-400'
                          }
                        >
                          {activeCitationEntry.habitability}
                        </span>
                      </div>
                    </div>

                    {/* Detection Technique & Facility */}
                    <div className="pt-3 border-t border-slate-800/90 space-y-2.5">
                      <div>
                        <div className="text-[11px] font-medium text-slate-400">
                          Detection Method
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-cyan-300">
                          {activeCitationEntry.discovery.method}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                          <Telescope className="w-3.5 h-3.5 text-slate-400" />
                          <span>Observatory & Instrument Facility</span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-200 leading-relaxed">
                          {activeCitationEntry.discovery.facility}
                        </div>
                      </div>
                    </div>

                    {/* Peer-Reviewed Citation Record */}
                    <div className="pt-3 border-t border-slate-800/90 space-y-2">
                      <div className="text-[11px] font-medium text-slate-400">
                        Primary Reference Citation
                      </div>
                      <div className="rounded-lg bg-[#0B101B] border border-slate-800 p-3 space-y-1.5">
                        <div className="text-xs font-semibold text-slate-100 leading-snug">
                          {activeCitationEntry.discovery.title}
                        </div>
                        <div className="text-xs text-slate-300">
                          {activeCitationEntry.discovery.leadAuthors}{' '}
                          <span className="font-mono tabular-nums text-slate-400">
                            ({activeCitationEntry.discovery.yearLabel})
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 italic">
                          {activeCitationEntry.discovery.journal}
                        </div>
                        {(activeCitationEntry.discovery.doi ||
                          activeCitationEntry.discovery.bibcode) && (
                          <div className="pt-1.5 mt-1.5 border-t border-slate-800/80 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
                            {activeCitationEntry.discovery.doi && (
                              <span>DOI: {activeCitationEntry.discovery.doi}</span>
                            )}
                            {activeCitationEntry.discovery.bibcode && (
                              <span>ADS: {activeCitationEntry.discovery.bibcode}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Discovery Context Note */}
                    <div className="pt-3 border-t border-slate-800/90">
                      <div className="text-[11px] font-medium text-slate-400">
                        Detection Notes
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {activeCitationEntry.discovery.notes}
                      </p>
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="pt-3 border-t border-slate-800/90 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyCitation}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
                    >
                      {copiedId === activeCitationEntry.planet.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Citation Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-300" />
                          <span>Copy Citation</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onFocusCrossSystemPlanet(
                          activeCitationEntry.systemId,
                          activeCitationEntry.planet.id,
                        )
                      }
                      aria-label={`Focus ${activeCitationEntry.planet.name} in 3D`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-medium text-amber-300 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>Focus in 3D</span>
                    </button>

                    {!selectedPlanetIds.includes(activeCitationEntry.planet.id) ? (
                      <button
                        type="button"
                        onClick={() => {
                          handleAdd(activeCitationEntry.planet.id);
                          onChangeTab('telemetry');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Compare</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onChangeTab('telemetry')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-cyan-300 hover:bg-cyan-500/10 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500"
                      >
                        <span>View in Compare</span>
                      </button>
                    )}
                  </div>
                </aside>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
