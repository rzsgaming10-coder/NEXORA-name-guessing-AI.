export type Language = "bangla" | "banglish" | "english";

export type RobotMood = "idle" | "thinking" | "guessing" | "surprised";

export type AnswerValue =
  | "yes"
  | "probably_yes"
  | "unknown"
  | "probably_no"
  | "no";

export type GameState =
  | "TITLE_MENU"
  | "PLAYING"
  | "WON_BY_NEXORA"
  | "WON_BY_USER"
  | "TIME_UP";

export interface Clue {
  label: string;
  value: string;
}

export interface ChatTurn {
  role: "nexora" | "user";
  text: string;
  timestamp: number;
  guessedName?: string;
}

export interface EngineState {
  weights: number[];
  askedIds: string[];
  answers: Record<string, string>;
  eliminatedNames: string[];
  questionCount: number;
  clues: Clue[];
  inferredGender: "m" | "f" | "u";
  inferredOrigin: "muslim" | "hindu" | "bangla" | "modern" | "indigenous";
}

export interface DecisionOption {
  value: string;
  label: Record<Language, string>;
}

export interface EngineDecision {
  action: "ask" | "guess" | "ready_for_ai";
  kind: "choice" | "yesno";
  mood: RobotMood;
  questionId?: string;
  options?: DecisionOption[];
  message: string;
  guessedName?: string;
  guessedBangla?: string;
  confidence: number;
  remainingLikelyCount: number;
  reasoningHint: string;
}

export interface GameRecord {
  id: string;
  date: string;
  language: Language;
  outcome: "nexora_won" | "user_won" | "time_up";
  actualName?: string;
  questionsAsked: number;
  elapsedSeconds: number;
}
