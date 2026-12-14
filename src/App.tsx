import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStarSystemById, STAR_SYSTEMS } from './data/systems';
import { computeHabitableZoneAu, type HabitableZoneBounds } from './physics/kepler';
import {
  OrreryEngine,
  type EngineDisplayOptions,
  type EngineTelemetrySnapshot,
  type LiveBodyTelemetry,
} from './three/OrreryEngine';
import { TopBar } from './components/TopBar';
import { ControlDock } from './components/ControlDock';
import { ExoplanetCompareModal, type CompareModalTab } from './components/ExoplanetCompareModal';
import { COMPARISON_PRESETS } from './physics/comparison';
import { DEFAULT_TRAIL_SETTINGS } from './physics/trails';

export default function App() {
  const [systemId, setSystemId] = useState<string>(STAR_SYSTEMS[0].id);
  const system = useMemo(() => getStarSystemById(systemId), [systemId]);

  const [focusedBodyId, setFocusedBodyId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [daysPerSec, setDaysPerSec] = useState<number>(STAR_SYSTEMS[0].defaultDaysPerSec);
  const [simDays, setSimDays] = useState<number>(0);
  const [focusedTelemetry, setFocusedTelemetry] = useState<LiveBodyTelemetry | null>(null);
  const [habitableZone, setHabitableZone] = useState<HabitableZoneBounds>(() =>
    computeHabitableZoneAu(
      STAR_SYSTEMS[0].star.luminositySolar,
      STAR_SYSTEMS[0].star.effectiveTempK,
    ),
  );
  const [displayOptions, setDisplayOptions] = useState<EngineDisplayOptions>({
    showOrbits: true,
    showHabitableZone: true,
    showLabels: true,
    wideScale: false,
    bloomEnabled: true,
    showTrails: DEFAULT_TRAIL_SETTINGS.enabled,
    trailLengthDeg: DEFAULT_TRAIL_SETTINGS.lengthDeg,
    trailFadeDurationSec: DEFAULT_TRAIL_SETTINGS.fadeDurationSec,
  });
  const [isHudCollapsed, setIsHudCollapsed] = useState<boolean>(false);
  const [showCatalogTable, setShowCatalogTable] = useState<boolean>(false);
  const [compareModalOpen, setCompareModalOpen] = useState<boolean>(false);
  const [compareModalTab, setCompareModalTab] = useState<CompareModalTab>('telemetry');
  const [discoveryFocusPlanetId, setDiscoveryFocusPlanetId] = useState<string | null>(null);
  const [comparePlanetIds, setComparePlanetIds] = useState<string[]>(
    COMPARISON_PRESETS[0].planetIds,
  );
  const [webglLost, setWebglLost] = useState<boolean>(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OrreryEngine | null>(null);
  const labelElementsRef = useRef<Map<string, HTMLElement>>(new Map());

  const callbacksRef = useRef({
    onSelectBody: (id: string | null) => {
      setFocusedBodyId(id);
      if (id) setIsHudCollapsed(false);
    },
    onTelemetryTick: (snap: EngineTelemetrySnapshot) => {
      setSimDays(snap.simDays);
      setFocusedTelemetry(snap.focusedTelemetry);
      setHabitableZone(snap.habitableZone);
    },
    onWebGLContextLost: () => {
      setWebglLost(true);
    },
  });

  // Mount Three.js WebGLRenderer once in dedicated empty ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      const engine = new OrreryEngine(mount, STAR_SYSTEMS[0], labelElementsRef.current, {
        onSelectBody: (id) => callbacksRef.current.onSelectBody(id),
        onTelemetryTick: (snap) => callbacksRef.current.onTelemetryTick(snap),
        onWebGLContextLost: () => callbacksRef.current.onWebGLContextLost(),
      });
      engineRef.current = engine;
    } catch {
      setWebglLost(true);
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectSystem = useCallback((nextId: string) => {
    const nextSys = getStarSystemById(nextId);
    setSystemId(nextSys.id);
    setFocusedBodyId(null);
    setFocusedTelemetry(null);
    setSimDays(0);
    setDaysPerSec(nextSys.defaultDaysPerSec);
    setIsPlaying(true);
    setShowCatalogTable(false);
    engineRef.current?.setPlaying(true);
    engineRef.current?.setSystem(nextSys);
  }, []);

  const handleFocusBody = useCallback((bodyId: string | null) => {
    setFocusedBodyId(bodyId);
    engineRef.current?.focusBody(bodyId);
  }, []);

  const handleStepBody = useCallback(
    (direction: -1 | 1) => {
      const ids = [system.star.id, ...system.planets.map((p) => p.id)];
      const curIndex = focusedBodyId ? ids.indexOf(focusedBodyId) : -1;
      const nextIndex =
        curIndex === -1
          ? 0
          : (curIndex + direction + ids.length) % ids.length;
      handleFocusBody(ids[nextIndex]);
    },
    [system, focusedBodyId, handleFocusBody],
  );

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      engineRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleSetDaysPerSec = useCallback((nextRate: number) => {
    setDaysPerSec(nextRate);
    engineRef.current?.setDaysPerSec(nextRate);
  }, []);

  const handleFlipDirection = useCallback(() => {
    setDaysPerSec((prev) => {
      const next = prev === 0 ? -system.defaultDaysPerSec : -prev;
      engineRef.current?.setDaysPerSec(next);
      return next;
    });
  }, [system]);

  const handleResetEpoch = useCallback(() => {
    setSimDays(0);
    engineRef.current?.resetEpoch();
  }, []);

  const handleJumpToSimDays = useCallback((days: number) => {
    setSimDays(days);
    engineRef.current?.setSimDays(days);
  }, []);

  const handleFocusCrossSystemPlanet = useCallback(
    (targetSystemId: string, targetPlanetId: string) => {
      setCompareModalOpen(false);
      setIsHudCollapsed(false);
      if (targetSystemId === systemId) {
        handleFocusBody(targetPlanetId);
        return;
      }
      const nextSys = getStarSystemById(targetSystemId);
      setSystemId(nextSys.id);
      setFocusedBodyId(targetPlanetId);
      setSimDays(0);
      setDaysPerSec(nextSys.defaultDaysPerSec);
      setIsPlaying(true);
      setShowCatalogTable(false);
      engineRef.current?.setPlaying(true);
      engineRef.current?.setSystem(nextSys, targetPlanetId);
    },
    [systemId, handleFocusBody],
  );

  const handleChangeDisplay = useCallback((patch: Partial<EngineDisplayOptions>) => {
    setDisplayOptions((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setDisplayOptions(patch);
      return next;
    });
  }, []);

  // Global keyboard shortcuts (Space = play/pause, H = collapse HUD, Escape = overview, [ / ] = cycle bodies)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'h' || e.key === 'H') {
        setIsHudCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        handleFocusBody(null);
        setShowCatalogTable(false);
      } else if (e.key === '[') {
        handleStepBody(-1);
      } else if (e.key === ']') {
        handleStepBody(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleFocusBody, handleStepBody]);

  const bindLabelRef = useCallback((id: string) => {
    return (el: HTMLButtonElement | null) => {
      if (el) {
        labelElementsRef.current.set(id, el);
      } else {
        labelElementsRef.current.delete(id);
      }
    };
  }, []);

  const handleOpenCompare = useCallback(() => {
    setCompareModalTab('telemetry');
    setCompareModalOpen(true);
  }, []);

  const handleOpenDiscoveryLog = useCallback((planetId?: string) => {
    if (planetId) {
      setDiscoveryFocusPlanetId(planetId);
    }
    setCompareModalTab('discovery');
    setCompareModalOpen(true);
  }, []);

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#060910]"
      data-system={system.id}
      data-focused-body={focusedBodyId ?? 'overview'}
      data-playing={isPlaying ? 'true' : 'false'}
      data-hud-collapsed={isHudCollapsed ? 'true' : 'false'}
      data-trails-enabled={displayOptions.showTrails ? 'true' : 'false'}
      data-trail-length={String(displayOptions.trailLengthDeg)}
      data-trail-fade={displayOptions.trailFadeDurationSec.toFixed(1)}
    >
      {/* Isolated Full-Bleed WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Graceful WebGL Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060910] p-6">
          <div className="max-w-md rounded-xl border border-slate-800 bg-[#0B101B] p-6 text-center">
            <h1 className="text-lg font-semibold text-slate-100">WebGL Viewport Unavailable</h1>
            <p className="mt-2 text-sm text-slate-400">
              Hardware or software WebGL rendering was interrupted. Reload the page to restore the 3D orbital Orrery.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
            >
              Reload Observatory
            </button>
          </div>
        </div>
      )}

      {/* Projected 3D Celestial Labels (imperatively positioned at 60fps without React re-renders) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden={!displayOptions.showLabels}>
        <button
          key={system.star.id}
          ref={bindLabelRef(system.star.id)}
          type="button"
          onClick={() => handleFocusBody(system.star.id)}
          style={{ opacity: 0, willChange: 'transform, opacity' }}
          className={`fixed top-0 left-0 px-1.5 py-0.5 text-[11px] font-medium tracking-wide rounded transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
            focusedBodyId === system.star.id
              ? 'text-amber-300 bg-[#0B101B]/90 border border-amber-500/45'
              : 'text-amber-200/90 hover:text-amber-200 bg-[#060910]/65'
          }`}
        >
          {system.star.name}
        </button>

        {system.planets.map((p) => (
          <button
            key={p.id}
            ref={bindLabelRef(p.id)}
            type="button"
            onClick={() => handleFocusBody(p.id)}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className={`fixed top-0 left-0 px-1.5 py-0.5 text-[11px] font-medium tracking-wide rounded transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-500 ${
              focusedBodyId === p.id
                ? 'text-slate-50 bg-[#0B101B]/90 border border-amber-500/45'
                : 'text-slate-300 hover:text-white bg-[#060910]/65'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Minimal Top Bar with Calendar Date Picker & Equinox Jumps */}
      <TopBar
        activeSystem={system}
        simDays={simDays}
        daysPerSec={daysPerSec}
        isPlaying={isPlaying}
        onSelectSystem={handleSelectSystem}
        onJumpToSimDays={handleJumpToSimDays}
      />

      {/* Unified Collapsible Bottom Control Dock & Telemetry Card */}
      <ControlDock
        system={system}
        focusedBodyId={focusedBodyId}
        telemetry={focusedTelemetry}
        habitableZone={habitableZone}
        simDays={simDays}
        isPlaying={isPlaying}
        daysPerSec={daysPerSec}
        displayOptions={displayOptions}
        isCollapsed={isHudCollapsed}
        showCatalogTable={showCatalogTable}
        onToggleCollapse={() => setIsHudCollapsed((prev) => !prev)}
        onToggleCatalogTable={() => setShowCatalogTable((prev) => !prev)}
        onOpenCompare={handleOpenCompare}
        onOpenDiscoveryLog={handleOpenDiscoveryLog}
        onFocusBody={handleFocusBody}
        onStepBody={handleStepBody}
        onTogglePlay={handleTogglePlay}
        onSetDaysPerSec={handleSetDaysPerSec}
        onFlipDirection={handleFlipDirection}
        onResetEpoch={handleResetEpoch}
        onChangeDisplay={handleChangeDisplay}
      />

      {/* Cross-System Exoplanet Telemetry Comparison & Discovery Log Modal */}
      <ExoplanetCompareModal
        isOpen={compareModalOpen}
        activeTab={compareModalTab}
        selectedPlanetIds={comparePlanetIds}
        initialDiscoveryPlanetId={discoveryFocusPlanetId}
        onClose={() => setCompareModalOpen(false)}
        onChangeTab={setCompareModalTab}
        onChangeSelectedIds={setComparePlanetIds}
        onFocusCrossSystemPlanet={handleFocusCrossSystemPlanet}
      />
    </main>
  );
}
