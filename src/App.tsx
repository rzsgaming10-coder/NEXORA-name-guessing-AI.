import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { TopBar, AppView, TopBarUser } from "./components/TopBar";
import { TitleScreen } from "./components/TitleScreen";
import { GameArena } from "./components/GameArena";
import { ResultScreen } from "./components/ResultScreen";
import { HistoryView } from "./components/HistoryView";
import { NameDatabaseView } from "./components/NameDatabaseView";
import {
  BUILT_IN_BD_NAMES,
  NameEntry,
  inferNameTraits,
} from "./data/bdNamesIndex";
import {
  auth,
  authFetch,
  logOut,
  signInWithGoogle,
} from "./lib/firebase";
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

  const [allNames, setAllNames] = useState<NameEntry[]>(BUILT_IN_BD_NAMES);
  const [authUser, setAuthUser] = useState<TopBarUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(TOTAL_SECONDS);
  const [engineState, setEngineState] = useState<EngineState>(
    () => createInitialEngineState(BUILT_IN_BD_NAMES).state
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

  const refreshGlobalNames = useCallback(async () => {
    try {
      const res = await fetch("/api/names");
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data?.names) && data.names.length > 0) {
        setAllNames(data.names as NameEntry[]);
      }
    } catch {
      // Keep current list in memory if offline
    }
  }, []);

  useEffect(() => {
    void refreshGlobalNames();
  }, [refreshGlobalNames]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthLoading(false);
      if (!user) {
        setAuthUser(null);
        setGameRecords(loadGameHistory());
        return;
      }

      setAuthUser({
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
      });

      try {
        await authFetch("/api/users/sync", { method: "POST" });
        const histRes = await authFetch("/api/history");
        if (histRes.ok) {
          const histData = await histRes.json().catch(() => ({}));
          if (Array.isArray(histData?.records)) {
            setGameRecords(histData.records as GameRecord[]);
          }
        }
      } catch (err) {
        console.error("Account sync error:", err);
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = useCallback(async () => {
    setSyncError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code || "")
          : "";
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        return;
      }
      if (code === "auth/unauthorized-domain") {
        const host =
          typeof window !== "undefined" ? window.location.hostname : "this domain";
        setSyncError(
          `Sign-in blocked: "${host}" is not authorized in Firebase Console (Authentication → Settings → Authorized domains).`
        );
        return;
      }
      if (code === "auth/popup-blocked") {
        setSyncError(
          "Your browser blocked the Google sign-in popup. Please allow popups for this site and try again."
        );
        return;
      }
      setSyncError("Could not complete Google sign-in. Please try again.");
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setSyncError(null);
    try {
      await logOut();
    } catch {
      setSyncError("Could not sign out right now.");
    }
  }, []);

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
      if (authUser) {
        setGameRecords((prev) => [record, ...prev].slice(0, 100));
        void authFetch("/api/history", {
          method: "POST",
          body: JSON.stringify(record),
        }).catch((err) => console.error("Failed to sync record:", err));
      } else {
        setGameRecords(saveGameRecord(record));
      }
    },
    [language, authUser]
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
    const { state } = createInitialEngineState(allNames);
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
    void refreshGlobalNames();
  }, [allNames, refreshGlobalNames]);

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

        // Save newly discovered non-built-in names globally when signed in
        const alreadyInList = allNames.some(
          (n) => cleanEng(n.name) === cleanEng(guessed)
        );
        if (!alreadyInList && authUser) {
          const entry = inferNameTraits(
            guessed,
            engineState.inferredGender,
            engineState.inferredOrigin
          );
          setAllNames((prev) => [entry, ...prev]);
          void authFetch("/api/names", {
            method: "POST",
            body: JSON.stringify(entry),
          })
            .then(() => refreshGlobalNames())
            .catch((err) => console.error("Failed to save discovered name:", err));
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
      authUser,
      refreshGlobalNames,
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
      setLearnedName(entry.name);

      if (authUser) {
        setAllNames((prev) => {
          const exists = prev.some(
            (n) => cleanEng(n.name) === cleanEng(entry.name) && n.gender === entry.gender
          );
          return exists ? prev : [entry, ...prev];
        });
        void authFetch("/api/names", {
          method: "POST",
          body: JSON.stringify(entry),
        })
          .then(() => refreshGlobalNames())
          .catch((err) => console.error("Failed to save revealed name:", err));
      }

      setGameRecords((prev) => {
        if (prev.length === 0) return prev;
        const latest = prev[0];
        const updated = [{ ...latest, actualName: entry.name }, ...prev.slice(1)];
        if (authUser) {
          void authFetch(`/api/history/${encodeURIComponent(latest.id)}`, {
            method: "PATCH",
            body: JSON.stringify({ actualName: entry.name }),
          }).catch((err) => console.error("Failed to update record:", err));
        } else {
          try {
            localStorage.setItem(
              "nexora_game_history_v1",
              JSON.stringify(updated)
            );
          } catch {
            // ignore
          }
        }
        return updated;
      });
    },
    [
      engineState.inferredGender,
      engineState.inferredOrigin,
      authUser,
      refreshGlobalNames,
    ]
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
      if (authUser) {
        setAllNames((prev) => {
          const exists = prev.some(
            (n) => cleanEng(n.name) === cleanEng(entry.name) && n.gender === entry.gender
          );
          return exists ? prev : [entry, ...prev];
        });
        void authFetch("/api/names", {
          method: "POST",
          body: JSON.stringify(entry),
        })
          .then(() => refreshGlobalNames())
          .catch((err) => console.error("Failed to teach name:", err));
      }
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
      authUser,
      refreshGlobalNames,
    ]
  );

  const handleAddCustomName = useCallback(
    async (entry: NameEntry): Promise<boolean> => {
      const res = await authFetch("/api/names", {
        method: "POST",
        body: JSON.stringify(entry),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not save name right now.");
      }
      const inserted = Number(data?.inserted || 0) > 0;
      if (inserted) {
        soundEngine.tap();
        await refreshGlobalNames();
      }
      return inserted;
    },
    [refreshGlobalNames]
  );

  const handleBulkAddCustomNames = useCallback(
    async (entries: NameEntry[]): Promise<number> => {
      const res = await authFetch("/api/names/bulk", {
        method: "POST",
        body: JSON.stringify({ entries }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not import names right now.");
      }
      const added = Number(data?.inserted || 0);
      if (added > 0) {
        soundEngine.victory();
        await refreshGlobalNames();
      }
      return added;
    },
    [refreshGlobalNames]
  );

  const handleUpdateCustomNames = useCallback(
    async (entries: NameEntry[]): Promise<number> => {
      const res = await authFetch("/api/names/bulk", {
        method: "PATCH",
        body: JSON.stringify({ entries }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not update names right now.");
      }
      const changed = Number(data?.updated || 0);
      if (changed > 0) {
        soundEngine.victory();
        await refreshGlobalNames();
      }
      return changed;
    },
    [refreshGlobalNames]
  );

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
    if (authUser) {
      setGameRecords([]);
      void authFetch("/api/history", { method: "DELETE" }).catch((err) =>
        console.error("Failed to clear history:", err)
      );
    } else {
      clearGameHistory();
      setGameRecords([]);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900">
      <TopBar
        copy={copy}
        activeView={activeView}
        isPlaying={gameState === "PLAYING"}
        user={authUser}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSelectHome={() => {
          setActiveView("game");
          if (gameState !== "PLAYING") setGameState("TITLE_MENU");
        }}
        onSelectRules={handleSelectRules}
        onSelectDatabase={() => {
          setActiveView("database");
          void refreshGlobalNames();
        }}
        onSelectHistory={() => setActiveView("history")}
        onPrimaryAction={startNewGame}
      />

      {syncError && (
        <div className="mx-auto mt-3 max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="cursor-pointer font-semibold underline hover:text-rose-950"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {activeView === "database" ? (
        <NameDatabaseView
          copy={copy}
          names={allNames}
          isSignedIn={Boolean(authUser)}
          onSignIn={handleSignIn}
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
