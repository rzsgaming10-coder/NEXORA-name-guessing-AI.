import { FormEvent, useState } from "react";
import { CheckCircle2, RotateCcw, Send } from "lucide-react";
import { UIStrings, formatTime } from "../lib/i18n";
import { GameState, RobotMood } from "../types/game";
import { RobotAvatar } from "./RobotAvatar";

interface ResultScreenProps {
  copy: UIStrings;
  gameState: Exclude<GameState, "TITLE_MENU" | "PLAYING">;
  guessedName?: string;
  guessedBangla?: string;
  elapsedSeconds: number;
  questionsAsked: number;
  remainingHearts: number;
  maxHearts: number;
  lostByHearts: boolean;
  learnedName: string | null;
  onRevealAndLearn: (name: string) => void;
  onPlayAgain: () => void;
}

export function ResultScreen({
  copy,
  gameState,
  guessedName,
  guessedBangla,
  elapsedSeconds,
  questionsAsked,
  remainingHearts,
  maxHearts,
  lostByHearts,
  learnedName,
  onRevealAndLearn,
  onPlayAgain,
}: ResultScreenProps) {
  const [nameInput, setNameInput] = useState("");

  const isNexoraWin = gameState === "WON_BY_NEXORA";
  const isTimeUp = gameState === "TIME_UP";

  const title = isNexoraWin
    ? copy.nexoraWonTitle
    : isTimeUp
      ? copy.timeUpTitle
      : copy.userWonTitle;

  const accentColor = isNexoraWin
    ? "text-emerald-700"
    : isTimeUp
      ? "text-rose-700"
      : "text-amber-700";

  const mood: RobotMood = learnedName
    ? "idle"
    : isNexoraWin
      ? "guessing"
      : "surprised";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    onRevealAndLearn(trimmed);
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 animate-nexora-pop">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
          <div className="mx-auto w-full max-w-[240px] md:col-span-5 md:max-w-none">
            <RobotAvatar mood={mood} floating={false} />
          </div>

          <div className="md:col-span-7">
            <p className={`text-sm font-semibold ${accentColor}`}>
              {isNexoraWin
                ? copy.outcomeNexora
                : isTimeUp
                  ? copy.outcomeTimeout
                  : copy.outcomeUser}
            </p>

            <h1 className="mt-2 text-balance text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {title}
            </h1>

            {lostByHearts && (
              <p className="mt-2 text-sm font-medium text-rose-600">
                NEXORA ran out of all {maxHearts} hearts!
              </p>
            )}

            {isNexoraWin && guessedName && (
              <div className="mt-3">
                <p className="font-display text-3xl font-bold text-amber-700">
                  {guessedName}
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-slate-600 tabular-nums">
              <span>
                {copy.timeUsedLabel}:{" "}
                <strong className="font-mono font-semibold text-slate-900">
                  {formatTime(elapsedSeconds)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                {copy.questionLabel}:{" "}
                <strong className="font-mono font-semibold text-slate-900">
                  {questionsAsked}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Hearts:{" "}
                <strong
                  className={`font-mono font-semibold ${
                    remainingHearts === 0 ? "text-rose-600" : "text-slate-900"
                  }`}
                >
                  {remainingHearts}/{maxHearts}
                </strong>
              </span>
            </div>

            {!isNexoraWin && !learnedName && (
              <form
                onSubmit={handleSubmit}
                className="mt-7 border-t border-slate-100 pt-6"
              >
                <label
                  htmlFor="reveal-name-input"
                  className="block text-sm font-medium text-slate-800"
                >
                  {copy.revealPromptLabel}
                </label>
                <div className="mt-3 flex flex-wrap items-center gap-3 sm:flex-nowrap">
                  <input
                    id="reveal-name-input"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder={copy.revealPlaceholder}
                    maxLength={60}
                    className="min-h-[48px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 sm:text-base"
                  />
                  <button
                    type="submit"
                    disabled={!nameInput.trim()}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-amber-400 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    <Send className="h-4 w-4" />
                    <span>{copy.revealButton}</span>
                  </button>
                </div>
              </form>
            )}

            {learnedName && (
              <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 animate-nexora-fade-up">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">{learnedName}</p>
                  <p className="mt-0.5 text-emerald-800">
                    {copy.learnedConfirmation}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-8">
              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-base font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{copy.playAgain}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
