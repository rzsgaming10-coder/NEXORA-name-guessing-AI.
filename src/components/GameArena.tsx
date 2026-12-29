import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Flag,
  Heart,
  Loader2,
  Plus,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { UIStrings, formatTime } from "../lib/i18n";
import { getAnswerLabel } from "../lib/guessingEngine";
import {
  AnswerValue,
  ChatTurn,
  Clue,
  EngineDecision,
  Language,
  RobotMood,
} from "../types/game";
import { RobotAvatar } from "./RobotAvatar";

interface GameArenaProps {
  copy: UIStrings;
  language: Language;
  remainingSeconds: number;
  totalSeconds: number;
  mood: RobotMood;
  decision: EngineDecision;
  clues: Clue[];
  history: ChatTurn[];
  eliminatedGuesses: string[];
  questionCount: number;
  remainingHearts: number;
  maxHearts: number;
  canUndo: boolean;
  isFinalizingAI: boolean;
  aiError: string | null;
  aiExhausted: boolean;
  activeGuessName: string | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onUndo: () => void;
  onRetryAI: () => void;
  onChoiceAnswer: (value: string, label: string) => void;
  onYesNoAnswer: (value: AnswerValue) => void;
  onConfirmGuess: (isCorrect: boolean, guessedName: string) => void;
  onTeachAndFinish: (name: string) => void;
  onGiveUp: () => void;
}

const YES_NO_CHOICES: Array<{
  value: AnswerValue;
  className: string;
}> = [
  {
    value: "yes",
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 hover:border-emerald-300",
  },
  {
    value: "no",
    className:
      "border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100 hover:border-rose-300",
  },
  {
    value: "probably_yes",
    className:
      "border-slate-200 bg-white text-slate-800 hover:bg-emerald-50/70 hover:border-emerald-200",
  },
  {
    value: "probably_no",
    className:
      "border-slate-200 bg-white text-slate-800 hover:bg-rose-50/70 hover:border-rose-200",
  },
  {
    value: "unknown",
    className:
      "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:border-slate-300",
  },
];

export function GameArena({
  copy,
  language,
  remainingSeconds,
  totalSeconds,
  mood,
  decision,
  clues,
  history,
  eliminatedGuesses,
  questionCount,
  remainingHearts,
  maxHearts,
  canUndo,
  isFinalizingAI,
  aiError,
  aiExhausted,
  activeGuessName,
  soundEnabled,
  onToggleSound,
  onUndo,
  onRetryAI,
  onChoiceAnswer,
  onYesNoAnswer,
  onConfirmGuess,
  onTeachAndFinish,
  onGiveUp,
}: GameArenaProps) {
  const logEndRef = useRef<HTMLDivElement>(null);
  const [teachInput, setTeachInput] = useState("");

  const pct = Math.max(0, Math.min(100, (remainingSeconds / totalSeconds) * 100));
  const isLowTime = remainingSeconds <= 60;
  const isCriticalTime = remainingSeconds <= 20;
  const isLowHearts = remainingHearts <= 3;

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [history.length]);

  const handleTeachSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = teachInput.trim();
    if (!cleaned) return;
    setTeachInput("");
    onTeachAndFinish(cleaned);
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Unobtrusive Top Game Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Clock
              className={`h-5 w-5 shrink-0 ${
                isCriticalTime ? "text-rose-600" : "text-amber-600"
              }`}
            />
            <div className="flex items-baseline gap-2.5">
              <span
                className={`font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
                  isCriticalTime
                    ? "text-rose-600"
                    : isLowTime
                      ? "text-amber-700"
                      : "text-slate-900"
                }`}
              >
                {formatTime(remainingSeconds)}
              </span>
              <span className="text-xs font-medium text-slate-500">
                {copy.timeRemaining}
                {isLowTime ? ` · ${copy.timeLowTag}` : ""}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600 tabular-nums">
            <span>
              {copy.questionLabel}{" "}
              <strong className="font-semibold text-slate-900">
                {Math.max(1, questionCount)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              {copy.confidenceLabel}{" "}
              <strong className="font-semibold text-amber-700">
                {activeGuessName ? Math.max(decision.confidence, 80) : decision.confidence}%
              </strong>
            </span>

            {canUndo && (
              <button
                type="button"
                onClick={onUndo}
                disabled={isFinalizingAI}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Undo</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? copy.soundOn : copy.soundOff}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 cursor-pointer transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-amber-600" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={onGiveUp}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Flag className="h-3.5 w-3.5" />
              <span>{copy.giveUpButton}</span>
            </button>
          </div>
        </div>

        {/* 10 Hearts Life Strip */}
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3"
          aria-label={`${remainingHearts} of ${maxHearts} hearts remaining`}
        >
          <div className="flex items-center gap-1" role="list" aria-label="Hearts">
            {Array.from({ length: maxHearts }).map((_, idx) => {
              const alive = idx < remainingHearts;
              return (
                <Heart
                  key={idx}
                  role="listitem"
                  aria-hidden="true"
                  className={`h-4 w-4 transition-all duration-200 sm:h-[18px] sm:w-[18px] ${
                    alive
                      ? isLowHearts
                        ? "fill-rose-600 text-rose-600 scale-105"
                        : "fill-rose-500 text-rose-500"
                      : "fill-slate-100 text-slate-300 scale-90"
                  }`}
                />
              );
            })}
          </div>
          <span
            className={`text-xs font-medium tabular-nums ${
              isLowHearts ? "text-rose-600 font-semibold" : "text-slate-500"
            }`}
          >
            {remainingHearts}/{maxHearts} Hearts left
          </span>
        </div>

        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={copy.timeRemaining}
        >
          <div
            className={`h-full rounded-full transition-transform duration-1000 ease-linear origin-left ${
              isCriticalTime ? "bg-rose-500" : "bg-amber-500"
            }`}
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
      </div>

      {/* Main Two-Column Arena */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <aside className="flex flex-col gap-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <RobotAvatar
              mood={isFinalizingAI ? "thinking" : activeGuessName ? "guessing" : mood}
              floating={true}
              className="mx-auto w-full max-w-[260px] lg:max-w-none"
            />
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-display text-base font-semibold text-slate-900">
                  NEXORA
                </p>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {decision.remainingLikelyCount} {copy.possibleNamesLabel}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {isFinalizingAI
                  ? "Checking all answers and your full database..."
                  : decision.reasoningHint}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              {copy.clueBoardTitle}
            </h2>

            {clues.length > 0 ? (
              <dl className="mt-3 divide-y divide-slate-100 text-sm">
                {clues.map((clue, idx) => (
                  <div
                    key={`${clue.label}-${idx}`}
                    className="flex items-baseline justify-between gap-3 py-2"
                  >
                    <dt className="text-slate-500 shrink-0">{clue.label}</dt>
                    <dd className="text-right font-medium text-slate-900">
                      {clue.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2.5 text-sm leading-relaxed text-slate-500">
                {copy.noCluesYet}
              </p>
            )}

            {eliminatedGuesses.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-medium text-slate-500">
                  {copy.eliminatedTitle}
                </h3>
                <p className="mt-2 text-sm text-rose-600 line-through decoration-rose-400">
                  {eliminatedGuesses.join(", ")}
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Right Column */}
        <section className="flex flex-col gap-6 lg:col-span-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            {isFinalizingAI ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-amber-600" />
                <p className="text-lg font-semibold text-slate-900">
                  {decision.message}
                </p>
                <p className="text-sm text-slate-500">
                  Verifying every clue against your saved names and spelling rules.
                </p>
              </div>
            ) : activeGuessName ? (
              <div
                key={`guess-${activeGuessName}`}
                className="animate-nexora-pop"
              >
                <p className="text-sm font-semibold text-amber-700">
                  {copy.guessBadge}
                </p>
                <p className="mt-2 text-lg leading-relaxed text-slate-700">
                  {language === "english"
                    ? `I'm ready to guess — is the name ${activeGuessName}?`
                    : `সব উত্তর মিলিয়ে আমার ধারণা — নামটি কি ${activeGuessName}?`}
                </p>

                <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 px-6 py-8 text-center">
                  <p className="text-sm font-medium text-slate-600">
                    {copy.guessPromptTitle}
                  </p>
                  <p className="mt-2 font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
                    {activeGuessName}
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onConfirmGuess(true, activeGuessName)}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-base font-semibold text-white cursor-pointer transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <Check className="h-5 w-5" />
                    <span>{copy.confirmYes}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirmGuess(false, activeGuessName)}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-800 cursor-pointer transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    <X className="h-5 w-5" />
                    <span>{copy.confirmNo}</span>
                  </button>
                </div>
              </div>
            ) : decision.action === "ready_for_ai" && (aiError || aiExhausted) ? (
              <div className="flex flex-col items-start gap-5 animate-nexora-fade-up">
                <div>
                  <h2 className="text-2xl font-semibold leading-snug text-slate-900">
                    {aiError
                      ? "Final AI check could not finish"
                      : language === "english"
                        ? "No more verified matches found!"
                        : "সবগুলো শর্তের সাথে মিলে এমন আর কোনো নাম পাওয়া যায়নি!"}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {aiError
                      ? aiError
                      : "Undo your last answer if something was mis-tapped, ask AI again, or save the English name below."}
                  </p>
                </div>

                <form
                  onSubmit={handleTeachSubmit}
                  className="flex w-full flex-col gap-3 sm:flex-row"
                >
                  <input
                    type="text"
                    value={teachInput}
                    onChange={(e) => setTeachInput(e.target.value)}
                    placeholder="Type the English name (e.g. Shafin)"
                    className="min-h-[48px] flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 whitespace-nowrap cursor-pointer transition-colors hover:bg-amber-400"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Save Name</span>
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onRetryAI}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-950 cursor-pointer hover:bg-amber-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Retry AI Guess</span>
                  </button>
                  {canUndo && (
                    <button
                      type="button"
                      onClick={onUndo}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 cursor-pointer hover:bg-slate-50"
                    >
                      <Undo2 className="h-4 w-4" />
                      <span>Undo</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div
                key={`q-${decision.questionId || questionCount}`}
                className="animate-nexora-fade-up"
              >
                <p className="text-xs font-medium text-slate-500 tabular-nums">
                  {copy.questionLabel} {Math.max(1, questionCount)}
                </p>
                <h2 className="mt-2 text-2xl font-semibold leading-snug tracking-tight text-slate-900 sm:text-[1.75rem]">
                  {decision.message}
                </h2>

                {decision.kind === "choice" &&
                decision.options &&
                decision.options.length > 0 ? (
                  <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {decision.options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onChoiceAnswer(opt.value, opt.label[language])
                        }
                        className="flex min-h-[52px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50/80 px-5 py-3 text-center text-sm font-semibold text-slate-900 cursor-pointer transition-all duration-150 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-950 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:text-base"
                      >
                        {opt.label[language]}
                      </button>
                    ))}
                  </div>
                ) : decision.questionId ? (
                  <div className="mt-7 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {YES_NO_CHOICES.map((choice) => (
                      <button
                        key={choice.value}
                        type="button"
                        onClick={() => onYesNoAnswer(choice.value)}
                        className={`flex min-h-[50px] items-center justify-center rounded-xl border px-5 py-3 text-center text-sm font-semibold cursor-pointer transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:text-base ${
                          choice.value === "unknown" ? "sm:col-span-2" : ""
                        } ${choice.className}`}
                      >
                        {getAnswerLabel(choice.value, language)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="mt-7">
                    <button
                      type="button"
                      onClick={onGiveUp}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-slate-950 cursor-pointer transition-colors hover:bg-amber-400"
                    >
                      <Flag className="h-4 w-4" />
                      <span>{copy.giveUpButton}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {history.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 className="text-sm font-semibold text-slate-900">
                {copy.conversationTitle}
              </h3>
              <div className="nexora-scroll mt-4 max-h-60 space-y-2.5 overflow-y-auto pr-1">
                {history.map((turn, idx) => (
                  <div
                    key={`${turn.role}-${idx}`}
                    className={`flex ${
                      turn.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-4 py-2 text-sm leading-relaxed ${
                        turn.role === "user"
                          ? "bg-amber-100 text-slate-900 font-medium"
                          : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      <span className="mr-2 text-[11px] font-semibold text-slate-500">
                        {turn.role === "nexora" ? "NEXORA:" : copy.youLabel}
                      </span>
                      <span>{turn.text}</span>
                    </div>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
