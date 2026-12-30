import { LogIn, LogOut } from "lucide-react";
import { UIStrings } from "../lib/i18n";

export type AppView = "game" | "database" | "history";

export interface TopBarUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface TopBarProps {
  copy: UIStrings;
  activeView: AppView;
  isPlaying: boolean;
  user: TopBarUser | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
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
  user,
  authLoading,
  onSignIn,
  onSignOut,
  onSelectHome,
  onSelectRules,
  onSelectDatabase,
  onSelectHistory,
  onPrimaryAction,
}: TopBarProps) {
  const shortName = user?.displayName?.split(/\s+/)[0] || user?.email?.split("@")[0] || "Account";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-6 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onSelectHome}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm"
        >
          NEXORA
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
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

        <div className="flex items-center gap-2.5 shrink-0">
          {!authLoading &&
            (user ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 pl-2 pr-1.5 py-1">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    className="h-6 w-6 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-xs font-semibold text-amber-900">
                    {shortName.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-medium text-slate-700 max-w-[96px] truncate">
                  {shortName}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 cursor-pointer transition-colors hover:bg-slate-200/70 hover:text-slate-900"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign in</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            {isPlaying ? copy.headerRestart : copy.startButton}
          </button>
        </div>
      </div>
    </header>
  );
}
