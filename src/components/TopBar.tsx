import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { STAR_SYSTEMS, type StarSystemSpec } from '../data/systems';
import {
  formatTimeScale,
  getAstronomicalSeasonEpochs,
  isoDateToSimDays,
  simDaysToIsoDate,
} from '../physics/kepler';

interface TopBarProps {
  activeSystem: StarSystemSpec;
  simDays: number;
  daysPerSec: number;
  isPlaying: boolean;
  onSelectSystem: (systemId: string) => void;
  onJumpToSimDays: (days: number) => void;
}

export function TopBar({
  activeSystem,
  simDays,
  daysPerSec,
  isPlaying,
  onSelectSystem,
  onJumpToSimDays,
}: TopBarProps) {
  const currentIso = simDaysToIsoDate(simDays);
  const currentYear = Number(currentIso.slice(0, 4)) || 2026;
  const seasonPresets = getAstronomicalSeasonEpochs(currentYear);

  const [isEditingDate, setIsEditingDate] = useState(false);
  const [draftDate, setDraftDate] = useState(currentIso);
  const [seasonMenuOpen, setSeasonMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isEditingDate) {
      setDraftDate(currentIso);
    }
  }, [currentIso, isEditingDate]);

  useEffect(() => {
    if (!seasonMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setSeasonMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSeasonMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [seasonMenuOpen]);

  const handleDateChange = (nextIso: string) => {
    setDraftDate(nextIso);
    const parsedDays = isoDateToSimDays(nextIso);
    if (parsedDays !== null) {
      onJumpToSimDays(parsedDays);
    }
  };

  return (
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 px-3 py-2.5 sm:px-6 sm:py-3">
      {/* Zone 1: Single-line brand wordmark */}
      <div className="pointer-events-auto flex items-center shrink-0">
        <span className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap">
          Helios Orrery
        </span>
      </div>

      {/* Zone 2: System Selector Tabs */}
      <nav
        aria-label="Star systems"
        className="pointer-events-auto order-3 sm:order-2 w-full sm:w-auto flex items-center gap-1 rounded-lg bg-[#0C111C]/95 border border-slate-800/90 p-1 overflow-x-auto orrery-scroll"
      >
        {STAR_SYSTEMS.map((sys) => {
          const isActive = sys.id === activeSystem.id;
          return (
            <button
              key={sys.id}
              type="button"
              onClick={() => onSelectSystem(sys.id)}
              aria-pressed={isActive}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                isActive
                  ? 'bg-amber-500/18 text-amber-300 border border-amber-500/35'
                  : 'text-slate-400 hover:text-slate-100 border border-transparent'
              }`}
            >
              {sys.shortLabel}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Interactive Calendar Epoch Picker & Equinox Jump */}
      <div
        ref={popoverRef}
        className="pointer-events-auto order-2 sm:order-3 relative flex items-center gap-1.5 bg-[#0C111C]/95 border border-slate-800/90 rounded-lg px-2 py-1 shrink-0"
        aria-label="Simulation clock and epoch picker"
      >
        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" aria-hidden="true" />
        <label htmlFor="orrery-epoch-date" className="sr-only">
          Jump to calendar date
        </label>
        <input
          id="orrery-epoch-date"
          data-testid="sim-epoch-input"
          type="date"
          min="1900-01-01"
          max="2200-12-31"
          value={isEditingDate ? draftDate : currentIso}
          onFocus={() => {
            setIsEditingDate(true);
            setDraftDate(currentIso);
          }}
          onBlur={() => setIsEditingDate(false)}
          onChange={(e) => handleDateChange(e.target.value)}
          className="bg-transparent text-xs font-mono tabular-nums text-slate-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 rounded px-1 py-0.5 [color-scheme:dark] cursor-pointer"
        />

        <button
          type="button"
          onClick={() => setSeasonMenuOpen((prev) => !prev)}
          aria-expanded={seasonMenuOpen}
          aria-haspopup="menu"
          aria-label="Jump to equinox or solstice"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-slate-300 hover:text-amber-300 hover:bg-slate-800/80 rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <span>Equinoxes</span>
          <ChevronDown className="w-3 h-3" />
        </button>

        <span className="hidden lg:inline text-slate-700" aria-hidden="true">
          ·
        </span>
        <span
          className={`hidden lg:inline text-xs font-mono tabular-nums whitespace-nowrap ${
            isPlaying ? 'text-amber-400' : 'text-slate-500'
          }`}
          data-testid="sim-rate"
        >
          {isPlaying ? formatTimeScale(daysPerSec) : 'Paused'}
        </span>

        {/* Equinox & Solstice Jump Popover */}
        {seasonMenuOpen && (
          <div
            role="menu"
            aria-label={`Equinox and solstice epochs for ${currentYear}`}
            className="absolute right-0 top-full mt-2 w-56 rounded-lg bg-[#0B101B] border border-slate-700/80 shadow-2xl py-1.5 z-40"
          >
            <div className="px-3 py-1 text-[11px] font-medium text-slate-400 border-b border-slate-800/80">
              {currentYear} Astronomical Seasons
            </div>
            {seasonPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  onJumpToSimDays(preset.simDays);
                  setSeasonMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs text-slate-200 hover:bg-slate-800/80 hover:text-amber-300 transition-colors"
              >
                <span>{preset.label}</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  {preset.shortDate}
                </span>
              </button>
            ))}
            <div className="mt-1 pt-1 border-t border-slate-800/80">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onJumpToSimDays(0);
                  setSeasonMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white transition-colors"
              >
                <span>Reference Epoch</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  2026 Jan 01
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
