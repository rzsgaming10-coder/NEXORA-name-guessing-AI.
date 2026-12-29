import { ArrowRight, BookOpen, History, Volume2, VolumeX } from "lucide-react";
import { UIStrings, formatTime } from "../lib/i18n";
import { GameRecord, Language } from "../types/game";
import { RobotAvatar } from "./RobotAvatar";

interface TitleScreenProps {
  copy: UIStrings;
  language: Language;
  soundEnabled: boolean;
  totalNamesCount: number;
  history: GameRecord[];
  onChangeLanguage: (lang: Language) => void;
  onToggleSound: () => void;
  onStart: () => void;
  onOpenDatabase: () => void;
  onOpenHistory: () => void;
}

const LANGUAGES: Array<{ id: Language; label: string }> = [
  { id: "bangla", label: "বাংলা" },
  { id: "banglish", label: "Banglish" },
  { id: "english", label: "English" },
];

export function TitleScreen({
  copy,
  language,
  soundEnabled,
  totalNamesCount,
  history,
  onChangeLanguage,
  onToggleSound,
  onStart,
  onOpenDatabase,
  onOpenHistory,
}: TitleScreenProps) {
  const nexoraWins = history.filter((r) => r.outcome === "nexora_won");
  const bestTime =
    nexoraWins.length > 0
      ? Math.min(...nexoraWins.map((r) => r.elapsedSeconds))
      : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7 animate-nexora-fade-up">
          <p className="text-sm font-medium text-amber-700">
            {copy.heroTagline} ·{" "}
            <span className="tabular-nums font-semibold">
              {totalNamesCount.toLocaleString()} {copy.namesCountLabel}
            </span>{" "}
            · <span className="tabular-nums font-semibold">10 Hearts</span>
          </p>

          <h1 className="mt-3 max-w-xl text-balance text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.5rem]">
            {copy.heroTitle}
          </h1>

          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg">
            {copy.heroSubtitle}
          </p>

          {/* Language Selector + Sound */}
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-500">
                {copy.languageLabel}
              </span>
              <div
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
                role="tablist"
                aria-label={copy.languageLabel}
              >
                {LANGUAGES.map((item) => {
                  const active = language === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onChangeLanguage(item.id)}
                      className={`min-h-[40px] rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                        active
                          ? "bg-amber-500 text-slate-950 font-semibold"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? copy.soundOn : copy.soundOff}
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 cursor-pointer transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-amber-600" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
              <span className="whitespace-nowrap">
                {soundEnabled ? copy.soundOn : copy.soundOff}
              </span>
            </button>
          </div>

          {/* Primary Action */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStart}
              className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-7 py-3 text-base font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 hover:bg-amber-400 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <span>{copy.startButton}</span>
              <ArrowRight className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={onOpenDatabase}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <BookOpen className="h-4 w-4 text-amber-600" />
              <span>{copy.navDatabase}</span>
            </button>

            {history.length > 0 && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex min-h-[44px] items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 underline-offset-4 cursor-pointer transition-colors hover:text-slate-950 hover:underline sm:hidden"
              >
                <History className="h-4 w-4" />
                <span>{copy.navHistory}</span>
              </button>
            )}
          </div>

          {/* Quiet Unboxed Stats */}
          {history.length > 0 && (
            <div className="mt-7 flex flex-wrap items-center gap-2 text-sm text-slate-600 tabular-nums">
              <span>
                {copy.statsPlayed}:{" "}
                <strong className="font-semibold text-slate-900">
                  {history.length}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                {copy.statsGuessed}:{" "}
                <strong className="font-semibold text-slate-900">
                  {nexoraWins.length}
                </strong>
              </span>
              {bestTime !== null && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>
                    {copy.statsBestTime}:{" "}
                    <strong className="font-semibold text-amber-700">
                      {formatTime(bestTime)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="mx-auto w-full max-w-sm lg:col-span-5 lg:max-w-md">
          <RobotAvatar mood="idle" className="w-full" />
        </div>
      </section>

      {/* How to Play — Editorial Numbered Grid */}
      <section
        id="rules"
        className="mt-16 border-t border-slate-200 pt-10 sm:mt-20 sm:pt-12"
      >
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
          {copy.howToPlayTitle}
        </h2>

        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-amber-600 tabular-nums">
                01.
              </span>
              {copy.step1Title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              {copy.step1Desc}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-amber-600 tabular-nums">
                02.
              </span>
              {copy.step2Title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              {copy.step2Desc}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold text-slate-900">
              <span className="mr-2 font-mono text-sm font-semibold text-amber-600 tabular-nums">
                03.
              </span>
              {copy.step3Title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              {copy.step3Desc}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
