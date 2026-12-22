// Pure constants shared by server games and client pages. Never import question/clue banks here (they must stay server-side).
export const SOURCES = { builtin: "Soalan sedia ada", custom: "Soalan hos sahaja", mixed: "Campuran" };
export const LEVELS = { easy: "Mudah", medium: "Sederhana", hard: "Sukar", mixed: "Campuran" };
export const MIN_CONTRIB = 1, MAX_CONTRIB = 3; // family-quiz questions per player
export const QUIZ_LIMITS = { questions: [3, 20], answerSec: [5, 60], maxPlayers: [2, 23] };
export const EMOJI_LIMITS = { rounds: [3, 20], answerSec: [5, 60], maxPlayers: [2, 23] };
export const BDAY_LIMITS = { rounds: [3, 12], answerSec: [8, 60], maxPlayers: [2, 23] };
