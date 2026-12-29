import { UIStrings } from "../lib/i18n";

export type AppView = "game" | "database" | "history";

interface TopBarProps {
  copy: UIStrings;
  activeView: AppView;
  isPlaying: boolean;
  onSelectHome: () => void;
  onSelectRules: () => void;
  onSelectDatabase: () => void;
  onSelectHistory: () => void;
  onPrimaryAction: () => void;
}

export function TopBar({
  copy,
  activeView,
  isPlaying,
  onSelectHome,
  onSelectRules,
  onSelectDatabase,
  onSelectHistory,
  onPrimaryAction,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onSelectHome}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm"
        >
          NEXORA
        </button>

        <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={onSelectHome}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm ${
              activeView === "game" ? "text-slate-950 font-semibold" : ""
            }`}
          >
            {copy.navHome}
          </button>
          <button
            type="button"
            onClick={onSelectRules}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm"
          >
            {copy.navRules}
          </button>
          <button
            type="button"
            onClick={onSelectDatabase}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm ${
              activeView === "database" ? "text-slate-950 font-semibold" : ""
            }`}
          >
            {copy.navDatabase}
          </button>
          <button
            type="button"
            onClick={onSelectHistory}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm ${
              activeView === "history" ? "text-slate-950 font-semibold" : ""
            }`}
          >
            {copy.navHistory}
          </button>
        </nav>

        <button
          type="button"
          onClick={onPrimaryAction}
          className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
        >
          {isPlaying ? copy.headerRestart : copy.startButton}
        </button>
      </div>
    </header>
  );
}
