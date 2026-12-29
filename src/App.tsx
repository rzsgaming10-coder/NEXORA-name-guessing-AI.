import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TopBar, AppView } from "./components/TopBar";
import { TitleScreen } from "./components/TitleScreen";
import { GameArena } from "./components/GameArena";
import { ResultScreen } from "./components/ResultScreen";
import { HistoryView } from "./components/HistoryView";
import { NameDatabaseView } from "./components/NameDatabaseView";
import {
  BUILT_IN_BD_NAMES,
  NameEntry,
  getAllNames,
  inferNameTraits,
  saveCustomName,
  saveCustomNamesBulk,
  updateCustomNames,
} from "./data/bdNamesIndex";
import {
  applyChoiceAnswer,
  applyDynamicLetterAnswer,
  applyYesNoAnswer,
  chooseNextStep,
  cleanEng,
  collectCandidatesForAI,
  createInitialEngineState,
  eliminateCandidate,
  extractHardConstraints,
  getAnswerLabel,
} from "./lib/guessingEngine";
import { soundEngine } from "./lib/audio";
import { UI_COPY } from "./lib/i18n";
import {
  clearGameHistory,
  loadGameHistory,
  saveGameRecord,
} from "./lib/storage";
import {
  AnswerValue,
  ChatTurn,
  EngineDecision,
  EngineState,
  GameRecord,
  GameState,
  Language,
} from "./types/game";

const TOTAL_SECONDS = 300; // 5 minutes
const MAX_HEARTS = 10; // 10 wrong guesses and NEXORA loses

interface UndoSnapshot {
  engineState: EngineState;
  chatHistory: ChatTurn[];
  aiQueue: string[];
}

export default function App() {
  const [language, setLanguage] = useState<Language>("bangla");
  const [activeView, setActiveView] = useState<AppView>("game");
  const [gameState, setGameState] = useState<GameState>("TITLE_MENU");
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [allNames, setAllNames] = useState<NameEntry[]>(() => getAllNames());
  const [remainingSeconds, setRemainingSeconds] = useState(TOTAL_SECONDS);
  const [engineState, setEngineState] = useState<EngineState>(
    () => createInitialEngineState(allNames).state
  );
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [finalElapsed, setFinalElapsed] = useState(0);
  const [learnedName, setLearnedName] = useState<string | null>(null);
  const [lastGuessedName, setLastGuessedName] = useState<string | undefined>(
    undefined
  );
  const [lastGuessedBangla, setLastGuessedBangla] = useState<
    string | undefined
  >(undefined);

  // Final-step AI guess queue — filled by 1 single Gemini call at the end!
  const [aiQueue, setAiQueue] = useState<string[]>([]);
  const [isFinalizingAI, setIsFinalizingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiExhausted, setAiExhausted] = useState(false);
  const [lostByHearts, setLostByHearts] = useState(false);
  const lastAiKeyRef = useRef<string>("");

  const [gameRecords, setGameRecords] = useState<GameRecord[]>(() =>
    loadGameHistory()
  );

  const remainingRef = useRef(remainingSeconds);
  remainingRef.current = remainingSeconds;

  const copy = UI_COPY[language];

  useEffect(() => {
    soundEngine.enabled = soundEnabled;
  }, [soundEnabled]);

  const decision: EngineDecision = useMemo(
    () => chooseNextStep(allNames, engineState, language),
    [allNames, engineState, language]
  );

  // Active guess: prefer top verified pick from AI queue (if any), else single exact local match
  const activeGuessName =
    aiQueue.length > 0
      ? aiQueue[0]
      : decision.action === "guess" && decision.guessedName
        ? decision.guessedName
        : null;

  const wrongGuesses = engineState.eliminatedNames.length;
  const remainingHearts = Math.max(0, MAX_HEARTS - wrongGuesses);

  const recordOutcome = useCallback(
    (
      outcome: "nexora_won" | "user_won" | "time_up",
      questionsAsked: number,
      elapsedSeconds: number,
      actualName?: string
    ) => {
      const record: GameRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: new Date().toISOString(),
        language,
        outcome,
        actualName,
        questionsAsked,
        elapsedSeconds,
      };
      setGameRecords(saveGameRecord(record));
    },
    [language]
  );

  useEffect(() => {
    if (gameState !== "PLAYING") return;

    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        const next = prev - 1;
        if (next <= 15 && next > 0) {
          soundEngine.tick();
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [gameState]);

  useEffect(() => {
    if (gameState === "PLAYING" && remainingSeconds === 0) {
      soundEngine.timeUp();
      setFinalElapsed(TOTAL_SECONDS);
      setGameState("TIME_UP");
      recordOutcome("time_up", engineState.questionCount, TOTAL_SECONDS);
    }
  }, [gameState, remainingSeconds, engineState.questionCount, recordOutcome]);

  // Single end-of-game Gemini call: sends ALL answers + the ENTIRE database
  // (all built-in + all bulk-imported Forebears names, NO category cutoff!)
  const triggerFinalAIGuess = useCallback(
    async (forceRetry = false) => {
      const constraints = extractHardConstraints(engineState);
      const { fullDatabase, customMatches } = collectCandidatesForAI(
        allNames,
        engineState
      );
      const key = JSON.stringify({
        c: constraints,
        total: fullDatabase.length,
        cm: customMatches.length,
      });
      if (!forceRetry && lastAiKeyRef.current === key) return;
      lastAiKeyRef.current = key;

      setIsFinalizingAI(true);
      setAiError(null);
      setAiExhausted(false);

      try {
        const res = await fetch("/api/nexora/final-guess", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            constraints,
            fullDatabase,
            customMatches,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "Could not finalize AI guess.");
        }

        const eliminatedSet = new Set(
          engineState.eliminatedNames.map((n) => cleanEng(n))
        );
        const candidates: string[] = Array.isArray(data?.candidates)
          ? data.candidates.filter(
              (nm: unknown): nm is string =>
                typeof nm === "string" && !eliminatedSet.has(cleanEng(nm))
            )
          : [];

        if (candidates.length === 0) {
          setAiExhausted(true);
          return;
        }

        setAiQueue(candidates);
        soundEngine.guessPrompt();
      } catch (err) {
        setAiError(
          err instanceof Error
            ? err.message
            : "Network error during final AI guess."
        );
      } finally {
        setIsFinalizingAI(false);
      }
    },
    [allNames, engineState]
  );

  useEffect(() => {
    if (
      gameState === "PLAYING" &&
      decision.action === "ready_for_ai" &&
      aiQueue.length === 0 &&
      !isFinalizingAI &&
      !aiError &&
      !aiExhausted
    ) {
      triggerFinalAIGuess(false);
    }
  }, [
    gameState,
    decision.action,
    aiQueue.length,
    isFinalizingAI,
    aiError,
    aiExhausted,
    triggerFinalAIGuess,
  ]);

  const startNewGame = useCallback(() => {
    soundEngine.newQuestion();
    const freshNames = getAllNames();
    setAllNames(freshNames);
    const { state } = createInitialEngineState(freshNames);
    setEngineState({ ...state, questionCount: 1 });
    setUndoStack([]);
    setChatHistory([]);
    setAiQueue([]);
    setIsFinalizingAI(false);
    setAiError(null);
    setAiExhausted(false);
    setLostByHearts(false);
    lastAiKeyRef.current = "";
    setRemainingSeconds(TOTAL_SECONDS);
    remainingRef.current = TOTAL_SECONDS;
    setFinalElapsed(0);
    setLearnedName(null);
    setLastGuessedName(undefined);
    setLastGuessedBangla(undefined);
    setActiveView("game");
    setGameState("PLAYING");
  }, []);

  const commitTurn = useCallback(
    (nextUpdated: EngineState, answerLabel: string) => {
      setUndoStack((prev) => [
        ...prev.slice(-20),
        { engineState, chatHistory, aiQueue },
      ]);
      setAiQueue([]);
      setAiError(null);
      setAiExhausted(false);
      lastAiKeyRef.current = "";

      const nextState: EngineState = {
        ...nextUpdated,
        questionCount: engineState.questionCount + 1,
      };
      const nextDecision = chooseNextStep(allNames, nextState, language);
      if (nextDecision.action === "guess") {
        soundEngine.guessPrompt();
      }
      setChatHistory((prev) => [
        ...prev,
        {
          role: "nexora",
          text: decision.message,
          timestamp: Date.now(),
        },
        {
          role: "user",
          text: answerLabel,
          timestamp: Date.now(),
        },
      ]);
      setEngineState(nextState);
    },
    [allNames, engineState, chatHistory, aiQueue, decision.message, language]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || isFinalizingAI) return;
    soundEngine.tap();
    const prevSnap = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setEngineState(prevSnap.engineState);
    setChatHistory(prevSnap.chatHistory);
    setAiQueue(prevSnap.aiQueue);
    setAiError(null);
    setAiExhausted(false);
    lastAiKeyRef.current = "";
  }, [undoStack, isFinalizingAI]);

  const handleChoiceAnswer = useCallback(
    (value: string, label: string) => {
      if (gameState !== "PLAYING" || !decision.questionId) return;
      soundEngine.tap();

      const updated =
        decision.questionId === "dyn_first_letter" ||
        decision.questionId === "dyn_second_letter" ||
        decision.questionId === "dyn_third_letter" ||
        decision.questionId === "dyn_last_letter" ||
        decision.questionId === "dyn_second_last_letter"
          ? applyDynamicLetterAnswer(
              allNames,
              engineState,
              decision.questionId,
              value
            )
          : applyChoiceAnswer(
              allNames,
              engineState,
              decision.questionId,
              value,
              label,
              language
            );

      commitTurn(updated, label);
    },
    [gameState, decision.questionId, allNames, engineState, language, commitTurn]
  );

  const handleYesNoAnswer = useCallback(
    (value: AnswerValue) => {
      if (gameState !== "PLAYING" || !decision.questionId) return;
      soundEngine.tap();

      const updated = applyYesNoAnswer(
        allNames,
        engineState,
        decision.questionId,
        value,
        language
      );
      commitTurn(updated, getAnswerLabel(value, language));
    },
    [gameState, decision.questionId, allNames, engineState, language, commitTurn]
  );

  const handleConfirmGuess = useCallback(
    (isCorrect: boolean, guessed: string) => {
      if (gameState !== "PLAYING" || !guessed) return;

      if (isCorrect) {
        soundEngine.victory();
        const elapsed = TOTAL_SECONDS - remainingRef.current;
        setFinalElapsed(elapsed);
        setLastGuessedName(guessed);
        setLastGuessedBangla(guessed);

        // Save newly discovered non-built-in names permanently in localStorage!
        const alreadyBuiltIn = BUILT_IN_BD_NAMES.some(
          (n) => cleanEng(n.name) === cleanEng(guessed)
        );
        if (!alreadyBuiltIn) {
          const entry = inferNameTraits(
            guessed,
            engineState.inferredGender,
            engineState.inferredOrigin
          );
          saveCustomName(entry);
          setAllNames(getAllNames());
        }
        setGameState("WON_BY_NEXORA");
        recordOutcome("nexora_won", engineState.questionCount, elapsed, guessed);
      } else {
        soundEngine.wrongGuess();
        setUndoStack((prev) => [
          ...prev.slice(-20),
          { engineState, chatHistory, aiQueue },
        ]);
        setAiError(null);
        setAiExhausted(false);

        const remainingQueue = aiQueue.filter(
          (nm) => cleanEng(nm) !== cleanEng(guessed)
        );
        setAiQueue(remainingQueue);
        if (remainingQueue.length === 0) {
          lastAiKeyRef.current = "";
        }

        const afterElim = eliminateCandidate(allNames, engineState, guessed);
        const nextState: EngineState = {
          ...afterElim,
          questionCount: engineState.questionCount + 1,
        };
        setChatHistory((prev) => [
          ...prev,
          {
            role: "nexora",
            text: `Is the name ${guessed}?`,
            timestamp: Date.now(),
            guessedName: guessed,
          },
          {
            role: "user",
            text: copy.confirmNo,
            timestamp: Date.now(),
          },
        ]);
        setEngineState(nextState);

        // 10 wrong guesses -> NEXORA loses all 10 hearts!
        if (afterElim.eliminatedNames.length >= MAX_HEARTS) {
          const elapsed = TOTAL_SECONDS - remainingRef.current;
          setFinalElapsed(elapsed);
          setLostByHearts(true);
          setGameState("WON_BY_USER");
          recordOutcome("user_won", nextState.questionCount, elapsed);
          return;
        }

        if (remainingQueue.length > 0) {
          soundEngine.guessPrompt();
        }
      }
    },
    [
      gameState,
      allNames,
      engineState,
      chatHistory,
      aiQueue,
      copy.confirmNo,
      recordOutcome,
    ]
  );

  const handleGiveUp = useCallback(() => {
    if (gameState !== "PLAYING") return;
    soundEngine.wrongGuess();
    const elapsed = TOTAL_SECONDS - remainingRef.current;
    setFinalElapsed(elapsed);
    setGameState("WON_BY_USER");
    recordOutcome("user_won", engineState.questionCount, elapsed);
  }, [gameState, engineState.questionCount, recordOutcome]);

  const handleRevealAndLearn = useCallback(
    (rawName: string) => {
      const clean = rawName.trim();
      if (!clean) return;
      soundEngine.victory();
      const entry = inferNameTraits(
        clean,
        engineState.inferredGender,
        engineState.inferredOrigin
      );
      saveCustomName(entry);
      setAllNames(getAllNames());
      setLearnedName(entry.name);

      setGameRecords((prev) => {
        if (prev.length === 0) return prev;
        const updated = [...prev];
        updated[0] = { ...updated[0], actualName: entry.name };
        try {
          localStorage.setItem(
            "nexora_game_history_v1",
            JSON.stringify(updated)
          );
        } catch {
          // ignore
        }
        return updated;
      });
    },
    [engineState.inferredGender, engineState.inferredOrigin]
  );

  const handleTeachAndFinish = useCallback(
    (rawName: string) => {
      const clean = rawName.trim();
      if (!clean) return;
      soundEngine.victory();
      const elapsed = TOTAL_SECONDS - remainingRef.current;
      const entry = inferNameTraits(
        clean,
        engineState.inferredGender,
        engineState.inferredOrigin
      );
      saveCustomName(entry);
      setAllNames(getAllNames());
      setLearnedName(entry.name);
      setFinalElapsed(elapsed);
      recordOutcome("user_won", engineState.questionCount, elapsed, entry.name);
      setGameState("WON_BY_USER");
    },
    [
      engineState.inferredGender,
      engineState.inferredOrigin,
      engineState.questionCount,
      recordOutcome,
    ]
  );

  const handleAddCustomName = useCallback((entry: NameEntry) => {
    soundEngine.tap();
    saveCustomName(entry);
    setAllNames(getAllNames());
  }, []);

  const handleBulkAddCustomNames = useCallback((entries: NameEntry[]) => {
    const added = saveCustomNamesBulk(entries);
    if (added > 0) {
      soundEngine.victory();
      setAllNames(getAllNames());
    }
    return added;
  }, []);

  const handleUpdateCustomNames = useCallback((entries: NameEntry[]) => {
    const changed = updateCustomNames(entries);
    if (changed > 0) {
      soundEngine.victory();
      setAllNames(getAllNames());
    }
    return changed;
  }, []);

  const handleSelectRules = () => {
    setActiveView("game");
    if (gameState !== "TITLE_MENU") {
      setGameState("TITLE_MENU");
      window.setTimeout(() => {
        document.getElementById("rules")?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      document.getElementById("rules")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleClearHistory = () => {
    clearGameHistory();
    setGameRecords([]);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900">
      <TopBar
        copy={copy}
        activeView={activeView}
        isPlaying={gameState === "PLAYING"}
        onSelectHome={() => {
          setActiveView("game");
          if (gameState !== "PLAYING") setGameState("TITLE_MENU");
        }}
        onSelectRules={handleSelectRules}
        onSelectDatabase={() => setActiveView("database")}
        onSelectHistory={() => setActiveView("history")}
        onPrimaryAction={startNewGame}
      />

      {activeView === "database" ? (
        <NameDatabaseView
          copy={copy}
          names={allNames}
          onBack={() => setActiveView("game")}
          onAddName={handleAddCustomName}
          onBulkAddNames={handleBulkAddCustomNames}
          onUpdateCustomNames={handleUpdateCustomNames}
        />
      ) : activeView === "history" ? (
        <HistoryView
          copy={copy}
          history={gameRecords}
          onBack={() => setActiveView("game")}
          onClear={handleClearHistory}
        />
      ) : gameState === "TITLE_MENU" ? (
        <TitleScreen
          copy={copy}
          language={language}
          soundEnabled={soundEnabled}
          totalNamesCount={allNames.length}
          history={gameRecords}
          onChangeLanguage={setLanguage}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
          onStart={startNewGame}
          onOpenDatabase={() => setActiveView("database")}
          onOpenHistory={() => setActiveView("history")}
        />
      ) : gameState === "PLAYING" ? (
        <GameArena
          copy={copy}
          language={language}
          remainingSeconds={remainingSeconds}
          totalSeconds={TOTAL_SECONDS}
          mood={decision.mood}
          decision={decision}
          clues={engineState.clues}
          history={chatHistory}
          eliminatedGuesses={engineState.eliminatedNames}
          questionCount={engineState.questionCount}
          remainingHearts={remainingHearts}
          maxHearts={MAX_HEARTS}
          canUndo={undoStack.length > 0}
          isFinalizingAI={isFinalizingAI}
          aiError={aiError}
          aiExhausted={aiExhausted}
          activeGuessName={activeGuessName}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
          onUndo={handleUndo}
          onRetryAI={() => triggerFinalAIGuess(true)}
          onChoiceAnswer={handleChoiceAnswer}
          onYesNoAnswer={handleYesNoAnswer}
          onConfirmGuess={handleConfirmGuess}
          onTeachAndFinish={handleTeachAndFinish}
          onGiveUp={handleGiveUp}
        />
      ) : (
        <ResultScreen
          copy={copy}
          gameState={gameState}
          guessedName={lastGuessedName}
          guessedBangla={lastGuessedBangla}
          elapsedSeconds={finalElapsed}
          questionsAsked={engineState.questionCount}
          remainingHearts={remainingHearts}
          maxHearts={MAX_HEARTS}
          lostByHearts={lostByHearts}
          learnedName={learnedName}
          onRevealAndLearn={handleRevealAndLearn}
          onPlayAgain={startNewGame}
        />
      )}
    </div>
  );
}
