import { Language } from "../types/game";

export interface UIStrings {
  heroTagline: string;
  heroTitle: string;
  heroSubtitle: string;
  languageLabel: string;
  startButton: string;
  howToPlayTitle: string;
  step1Title: string;
  step1Desc: string;
  step2Title: string;
  step2Desc: string;
  step3Title: string;
  step3Desc: string;
  navHome: string;
  navRules: string;
  navDatabase: string;
  navHistory: string;
  headerRestart: string;
  timeRemaining: string;
  timeLowTag: string;
  timeUsedLabel: string;
  questionLabel: string;
  guessBadge: string;
  guessPromptTitle: string;
  confirmYes: string;
  confirmNo: string;
  giveUpButton: string;
  clueBoardTitle: string;
  noCluesYet: string;
  eliminatedTitle: string;
  conversationTitle: string;
  youLabel: string;
  confidenceLabel: string;
  possibleNamesLabel: string;
  nexoraWonTitle: string;
  userWonTitle: string;
  timeUpTitle: string;
  revealPromptLabel: string;
  revealPlaceholder: string;
  revealButton: string;
  learnedConfirmation: string;
  playAgain: string;
  statsPlayed: string;
  statsGuessed: string;
  statsBestTime: string;
  historyEmpty: string;
  clearLabel: string;
  soundOn: string;
  soundOff: string;
  noHistoryNote: string;
  outcomeNexora: string;
  outcomeUser: string;
  outcomeTimeout: string;
  databaseTitle: string;
  databaseSubtitle: string;
  searchPlaceholder: string;
  addNameTitle: string;
  addNamePlaceholder: string;
  addNameButton: string;
  namesCountLabel: string;
  filterAll: string;
  filterMale: string;
  filterFemale: string;
  filterUnisex: string;
  showingLabel: string;
  ofLabel: string;
}

export const UI_COPY: Record<Language, UIStrings> = {
  bangla: {
    heroTagline: "Global Shared Database · 5-Minute Challenge",
    heroTitle: "Can NEXORA guess your name in 5 minutes?",
    heroSubtitle:
      "Think of a Bangladeshi name in English spelling. Zero API delay — NEXORA asks smart questions in Bangla and narrows it down instantly.",
    languageLabel: "Question language",
    startButton: "Start Game",
    howToPlayTitle: "How it works",
    step1Title: "Hold a name in mind",
    step1Desc: "Pick your own name, a friend's name, or any familiar Bangladeshi name (English spelling).",
    step2Title: "Answer Bangla questions",
    step2Desc: "Tap quick English buttons to answer — no typing needed.",
    step3Title: "Teach NEXORA new names",
    step3Desc: "If you stump NEXORA, reveal the name in English and it saves it for next time.",
    navHome: "Game",
    navRules: "Rules",
    navDatabase: "Name List",
    navHistory: "History",
    headerRestart: "New Game",
    timeRemaining: "Time left",
    timeLowTag: "Low time",
    timeUsedLabel: "Time used",
    questionLabel: "Question",
    guessBadge: "NEXORA's Guess",
    guessPromptTitle: "I believe your name is:",
    confirmYes: "Yes, that's it!",
    confirmNo: "No, wrong guess",
    giveUpButton: "Reveal my name",
    clueBoardTitle: "Clues gathered",
    noCluesYet: "No clues gathered yet. Your answers will appear here.",
    eliminatedTitle: "Eliminated guesses",
    conversationTitle: "Question log",
    youLabel: "You:",
    confidenceLabel: "Confidence",
    possibleNamesLabel: "possible names",
    nexoraWonTitle: "NEXORA guessed your name!",
    userWonTitle: "You outsmarted NEXORA!",
    timeUpTitle: "Time is up — 5 minutes elapsed!",
    revealPromptLabel: "What was the secret name? Enter it in English:",
    revealPlaceholder: "e.g., Tanvir, Anika...",
    revealButton: "Save & Reveal",
    learnedConfirmation: "Got it! NEXORA saved this name to the global database.",
    playAgain: "Play Again",
    statsPlayed: "Played",
    statsGuessed: "NEXORA wins",
    statsBestTime: "Best time",
    historyEmpty: "No rounds played yet. Start your first game to build your record.",
    clearLabel: "Clear",
    soundOn: "Sound On",
    soundOff: "Sound Off",
    noHistoryNote: "Sign in with Google to sync your score history and share new names globally.",
    outcomeNexora: "NEXORA won",
    outcomeUser: "You won",
    outcomeTimeout: "Time up",
    databaseTitle: "Bangladeshi Name Database",
    databaseSubtitle: "Browse, search, and expand the built-in list of Bangladeshi names.",
    searchPlaceholder: "Search names (e.g., Rahim, Anika)...",
    addNameTitle: "Add a new name",
    addNamePlaceholder: "Enter name in English...",
    addNameButton: "Add Name",
    namesCountLabel: "names indexed",
    filterAll: "All",
    filterMale: "Male",
    filterFemale: "Female",
    filterUnisex: "Unisex",
    showingLabel: "Showing",
    ofLabel: "of",
  },
  banglish: {
    heroTagline: "Global Shared Database · 5 Minute Challenge",
    heroTitle: "NEXORA ki tomar nam guess korte parbe?",
    heroSubtitle:
      "Mone mone ekta Bangladeshi nam vabo. Kono API deri nei — NEXORA Bangla borno o dhoni miliye 5 minute e namta ber korar chesta korbe.",
    languageLabel: "Kothar vasha",
    startButton: "Khela Shuru Koro",
    howToPlayTitle: "Kivabe khelbe",
    step1Title: "Ekta nam mone rakho",
    step1Desc: "Nijer nam, priyo bondhur nam, ba je kono porichito Bangladeshi nam vabo.",
    step2Title: "Sothik button e tap koro",
    step2Desc: "Kono kichu type korte hobe na — sohoj button e click kore instant uttor dao.",
    step3Title: "Notun nam shikhiye dao",
    step3Desc: "NEXORA na parleo nam reveal kore dile se seta chirodin er jonne mone rakhbe!",
    navHome: "Game",
    navRules: "Niyom",
    navDatabase: "Name List",
    navHistory: "History",
    headerRestart: "Notun Game",
    timeRemaining: "Baki somoy",
    timeLowTag: "Somoy kom",
    timeUsedLabel: "Legeche",
    questionLabel: "Prosno",
    guessBadge: "NEXORA er Guess",
    guessPromptTitle: "Amar mone hoy tomar nam holo:",
    confirmYes: "Hya, thik nam!",
    confirmNo: "Na, vul hoyeche",
    giveUpButton: "Nam prokash koro",
    clueBoardTitle: "Khuje paoa clue",
    noCluesYet: "Ekhono kono clue nei. Uttar dile ekhane dekha jabe.",
    eliminatedTitle: "Vul guess gulo",
    conversationTitle: "Prosnottor talika",
    youLabel: "Tumi:",
    confidenceLabel: "Nishchoyota",
    possibleNamesLabel: "ti somvabbo nam",
    nexoraWonTitle: "NEXORA tomar nam dhore feleche!",
    userWonTitle: "Darun! Tumi NEXORA ke harale",
    timeUpTitle: "5 minute somoy shes!",
    revealPromptLabel: "Tomar asol namta bolo — NEXORA eta save kore rakhbe:",
    revealPlaceholder: "Jemon: Tanvir, Anika...",
    revealButton: "Save o Janao",
    learnedConfirmation: "Darun! Ei namta NEXORA er database e add hoye geche.",
    playAgain: "Abar Khelo",
    statsPlayed: "Mot khela",
    statsGuessed: "NEXORA jiteche",
    statsBestTime: "Best somoy",
    historyEmpty: "Ekhono kono khela hoyni. Prothom round shuru koro!",
    clearLabel: "Clear",
    soundOn: "Sound On",
    soundOff: "Sound Off",
    noHistoryNote: "Google diye sign in korle tomar score o notun nam global database e save thakbe.",
    outcomeNexora: "NEXORA jiteche",
    outcomeUser: "Tumi jitecho",
    outcomeTimeout: "Somoy shes",
    databaseTitle: "Bangladeshi Name Database",
    databaseSubtitle: "Sokol builtin ar tomar add kora Bangladeshi nam ekhane dekhte o khujte parbe.",
    searchPlaceholder: "Nam khojo (jemon: Rahim, আনিকা)...",
    addNameTitle: "Notun nam add koro",
    addNamePlaceholder: "Nam likho...",
    addNameButton: "Add Koro",
    namesCountLabel: "ti nam ache",
    filterAll: "Sob",
    filterMale: "Chele",
    filterFemale: "Meye",
    filterUnisex: "Ubhoy",
    showingLabel: "Dekhacche",
    ofLabel: "er moddhe",
  },
  english: {
    heroTagline: "Global Shared Database · 5-Minute Challenge",
    heroTitle: "Can NEXORA guess your name in 5 minutes?",
    heroSubtitle:
      "Think of a Bangladeshi name. Zero API lag — NEXORA uses Bangla letter and sound patterns to guess it instantaneously.",
    languageLabel: "Language",
    startButton: "Start Game",
    howToPlayTitle: "How it works",
    step1Title: "Hold a name in mind",
    step1Desc: "Pick your own name, a friend's name, or any familiar Bangladeshi name.",
    step2Title: "Tap the matching option",
    step2Desc: "No typing needed — answer quick, unambiguous Bangla sound questions.",
    step3Title: "Teach NEXORA new names",
    step3Desc: "If you stump NEXORA, reveal the name and it remembers it for future rounds.",
    navHome: "Game",
    navRules: "Rules",
    navDatabase: "Name List",
    navHistory: "History",
    headerRestart: "New Game",
    timeRemaining: "Time left",
    timeLowTag: "Low time",
    timeUsedLabel: "Time used",
    questionLabel: "Question",
    guessBadge: "NEXORA's Guess",
    guessPromptTitle: "I believe your name is:",
    confirmYes: "Yes, that's it!",
    confirmNo: "No, wrong guess",
    giveUpButton: "Reveal my name",
    clueBoardTitle: "Clues gathered",
    noCluesYet: "No clues gathered yet. Your answers will appear here.",
    eliminatedTitle: "Eliminated guesses",
    conversationTitle: "Question log",
    youLabel: "You:",
    confidenceLabel: "Confidence",
    possibleNamesLabel: "possible names",
    nexoraWonTitle: "NEXORA guessed your name!",
    userWonTitle: "You outsmarted NEXORA!",
    timeUpTitle: "Time is up — 5 minutes elapsed!",
    revealPromptLabel: "What was the secret name? Teach it to NEXORA:",
    revealPlaceholder: "e.g., তানভীর, Tanvir...",
    revealButton: "Save & Reveal",
    learnedConfirmation: "Got it! NEXORA saved this name to the global database.",
    playAgain: "Play Again",
    statsPlayed: "Played",
    statsGuessed: "NEXORA wins",
    statsBestTime: "Best time",
    historyEmpty: "No rounds played yet. Start your first game to build your record.",
    clearLabel: "Clear",
    soundOn: "Sound On",
    soundOff: "Sound Off",
    noHistoryNote: "Sign in with Google to sync your score history and share new names globally.",
    outcomeNexora: "NEXORA won",
    outcomeUser: "You won",
    outcomeTimeout: "Time up",
    databaseTitle: "Bangladeshi Name Database",
    databaseSubtitle: "Browse, search, and expand the built-in list of Bangladeshi names.",
    searchPlaceholder: "Search names (e.g., Rahim, রাহিম)...",
    addNameTitle: "Add a new name",
    addNamePlaceholder: "Enter name...",
    addNameButton: "Add Name",
    namesCountLabel: "names indexed",
    filterAll: "All",
    filterMale: "Male",
    filterFemale: "Female",
    filterUnisex: "Unisex",
    showingLabel: "Showing",
    ofLabel: "of",
  },
};

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
