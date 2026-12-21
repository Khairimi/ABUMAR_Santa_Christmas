// Names are not secret. Ids are fixed so a rename never changes who gives to whom.
export const DEFAULT_NAMES = [
  "Ryan", "Irfan", "Wanie", "Uncle Faizal", "Uncle Tash", "Aunty Teya",
  "Mami", "Abi", "Umi", "Atok", "Paklong", "Makngah",
  "Papa", "Dina", "Qila", "Zaf", "Zharif", "Ira",
  "Uncle Azrul", "Bonda", "Ammar", "Adam", "Anas",
];

export const IDS = DEFAULT_NAMES.map((_, i) => "p" + String(i + 1).padStart(2, "0"));
export const TOTAL = IDS.length; // exactly 23
export const BUDGET = "RM10";
export const BUDGET_EACH = 10;
export const BUDGET_PLANNED_TOTAL = TOTAL * BUDGET_EACH; // RM230 for all 23 (planned, not actual spending). Use plannedBudget(n) for the live figure.
export const plannedBudget = (activeCount) => activeCount * BUDGET_EACH;
export const MAX_ATTEMPTS = 5;
export const LOCK_SECONDS = 15 * 60;
export const TOKEN_TTL_SECONDS = 120; // reveal token lifetime
