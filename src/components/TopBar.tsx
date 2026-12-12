import type { InspectorTab } from '../types/visualizer';

interface TopBarProps {
  activeTab: InspectorTab;
  onSelectTab: (tab: InspectorTab) => void;
  onExportClick: () => void;
  isExporting: boolean;
}

const NAV_ITEMS: { id: Exclude<InspectorTab, 'export'>; label: string }[] = [
  { id: 'media', label: 'Media' },
  { id: 'effects', label: 'Efek Bass' },
  { id: 'spectrum', label: 'Spektrum' },
  { id: 'lyrics', label: 'Lirik' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onExportClick,
  isExporting,
}: TopBarProps) {
  const isExportTab = activeTab === 'export';

  return (
    <header className="h-14 px-5 border-b border-white/[0.08] bg-[#0B0C0F] flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single-line brand wordmark */}
      <span className="font-display text-[15px] font-semibold tracking-tight text-zinc-100 whitespace-nowrap shrink-0">
        Photo Audio Spectrum Visualizer
      </span>

      {/* Zone 2: Single source of navigation links (no duplicate sidebar tabs on desktop) */}
      <nav
        aria-label="Menu editor"
        className="hidden md:flex items-center gap-7 text-sm font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative py-4 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-sky-400 ${
                active ? 'text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-sky-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary Export MP4 action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onExportClick}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0C0F] ${
            isExportTab
              ? 'bg-sky-300 text-zinc-950 ring-1 ring-sky-200'
              : 'bg-sky-400 hover:bg-sky-300 active:bg-sky-500 text-zinc-950'
          }`}
        >
          {isExporting ? 'Mengekspor MP4...' : 'Export MP4'}
        </button>
      </div>
    </header>
  );
}
