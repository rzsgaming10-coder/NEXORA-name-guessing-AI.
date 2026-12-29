import { ArrowLeft, Trash2 } from "lucide-react";
import { UIStrings, formatTime } from "../lib/i18n";
import { GameRecord } from "../types/game";

interface HistoryViewProps {
  copy: UIStrings;
  history: GameRecord[];
  onBack: () => void;
  onClear: () => void;
}

export function HistoryView({
  copy,
  history,
  onBack,
  onClear,
}: HistoryViewProps) {
  const nexoraWins = history.filter((r) => r.outcome === "nexora_won");
  const bestTime =
    nexoraWins.length > 0
      ? Math.min(...nexoraWins.map((r) => r.elapsedSeconds))
      : null;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-slate-600 cursor-pointer transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            aria-label={copy.navHome}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {copy.navHistory}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">{copy.noHistoryNote}</p>
          </div>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 cursor-pointer transition-colors hover:border-rose-300 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <Trash2 className="h-4 w-4" />
            <span>{copy.clearLabel}</span>
          </button>
        )}
      </div>

      {/* Summary metrics */}
      <div className="mt-8 grid grid-cols-3 gap-6 border-b border-slate-200 pb-8">
        <div>
          <p className="text-xs font-medium text-slate-500">{copy.statsPlayed}</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums sm:text-3xl">
            {history.length}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">{copy.statsGuessed}</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums sm:text-3xl">
            {nexoraWins.length}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">{copy.statsBestTime}</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums sm:text-3xl">
            {bestTime !== null ? formatTime(bestTime) : "--:--"}
          </p>
        </div>
      </div>

      {history.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-500">
          {copy.historyEmpty}
        </p>
      ) : (
        <div className="divide-y divide-slate-200">
          {history.map((record) => {
            const outcomeLabel =
              record.outcome === "nexora_won"
                ? copy.outcomeNexora
                : record.outcome === "time_up"
                  ? copy.outcomeTimeout
                  : copy.outcomeUser;
            const outcomeColor =
              record.outcome === "nexora_won"
                ? "text-emerald-700"
                : record.outcome === "time_up"
                  ? "text-rose-700"
                  : "text-amber-700";

            return (
              <div
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`font-semibold ${outcomeColor}`}>
                      {outcomeLabel}
                    </span>
                    {record.actualName && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-slate-900">
                          {record.actualName}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(record.date).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                    {" · "}
                    <span className="capitalize">{record.language}</span>
                  </p>
                </div>

                <div className="flex items-center gap-4 text-sm text-slate-600 tabular-nums">
                  <span>
                    {record.questionsAsked} {copy.questionLabel.toLowerCase()}
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatTime(record.elapsedSeconds)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
