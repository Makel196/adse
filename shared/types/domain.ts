export type PartnerId = "adil" | "sevgi";

export type MoodType =
  "mutlu" | "ozledim" | "romantik" | "enerjik" | "sakin" | "yorgun";

export type MovieStatus = "watchlist" | "watching" | "watched";
export type MovieMediaType = "film" | "dizi" | "anime" | "belgesel";

export interface MovieItem {
  id: string;
  title: string;
  mediaType: MovieMediaType;
  genre: string;
  status: MovieStatus;
  addedBy: PartnerId;
  note: string;
  ratings: Partial<Record<PartnerId, number>>;
  watchedAt?: string;
  updatedAt: number;
  deleted?: boolean;
}

export interface SavingEntry {
  id: string;
  amount: number;
  monthKey: string;
  addedBy: PartnerId;
  note: string;
  goalId?: string;
  createdAt: string;
  updatedAt: number;
  deleted?: boolean;
}

export interface SavingGoal {
  id: string;
  title: string;
  targetAmount: number;
  icon: string;
  accent: string;
  updatedAt: number;
  deleted?: boolean;
}

export interface MonthlyTarget {
  monthKey: string;
  amount: number;
  updatedAt: number;
}

export type GameScores = Record<PartnerId, number>;

export interface ScoreSeason {
  id: string;
  updatedAt: number;
  resetBy: PartnerId;
  scores: GameScores;
}

export interface StepRace {
  // Samsung-only day in the creator's time zone. Both phones use the same instants.
  calendarDay?: true;
  startedAt: number;
  endsAt: number;
  closedAt?: number;
  // A missing total marks a withdrawn contribution. No health records are stored.
  entries: Partial<Record<PartnerId, { total?: number; measuredAt: number }>>;
}

export interface ChallengeItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  scores: GameScores;
  scoreResetAt?: number;
  scoreChangedAt?: Partial<Record<PartnerId, number>>;
  stepRace?: StepRace;
  targetScore: number;
  createdBy: PartnerId;
  updatedAt: number;
  deleted?: boolean;
}

export interface ReflexRecord {
  partner: PartnerId;
  bestMs: number;
  updatedAt: number;
}

export interface QuizRound {
  id: string;
  question: string;
  author: PartnerId;
  secretAnswer: string;
  options: string[];
  guessedAnswer?: string;
  guessedBy?: PartnerId;
  isCorrect?: boolean;
  updatedAt: number;
}

export type PlaceCategory = "doga" | "kafe" | "muze" | "tatil" | "manzara";

export interface PlaceItem {
  id: string;
  name: string;
  city: string;
  category: PlaceCategory;
  visited: boolean;
  addedBy: PartnerId;
  note: string;
  updatedAt: number;
  deleted?: boolean;
}

export type FoodCategory = "aksam" | "tatli" | "kahve" | "sokak" | "evde";

export interface FoodItem {
  id: string;
  name: string;
  placeName: string;
  category: FoodCategory;
  tried: boolean;
  addedBy: PartnerId;
  ratings: Partial<Record<PartnerId, number>>;
  note: string;
  updatedAt: number;
  deleted?: boolean;
}

export type ActivityCategory = "evde" | "disarida" | "romantik" | "yaratici";

export interface ActivityItem {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory;
  completed: boolean;
  completedAt?: string;
  addedBy: PartnerId | "sistem";
  updatedAt: number;
  deleted?: boolean;
}

export interface SpecialDateItem {
  id: string;
  title: string;
  date: string;
  omitYear?: boolean;
  repeatYearly: boolean;
  icon: string;
  updatedAt: number;
  deleted?: boolean;
}

export interface LoveNoteItem {
  id: string;
  author: PartnerId;
  text: string;
  createdAt: string;
  updatedAt: number;
  deleted?: boolean;
}

export interface PartnerStatus {
  mood: MoodType;
  message: string;
  updatedAt: number;
}

/** Stable seat IDs identify ownership; the name belongs to each private world. */
export interface PartnerProfile {
  name: string;
  updatedAt: number;
}

export interface CoupleAppState {
  version: number;
  personalDatesVersion?: number;
  partnerProfiles?: Record<PartnerId, PartnerProfile>;
  relationshipStartDate: string;
  partnerStatuses: Record<PartnerId, PartnerStatus>;
  movies: MovieItem[];
  savingEntries: SavingEntry[];
  savingGoals: SavingGoal[];
  monthlyTargets: Record<string, MonthlyTarget>;
  challenges: ChallengeItem[];
  scoreSeasons?: ScoreSeason[];
  reflexRecords: Partial<Record<PartnerId, ReflexRecord>>;
  quizRounds: QuizRound[];
  bonusPoints: Record<PartnerId, number>;
  places: PlaceItem[];
  foods: FoodItem[];
  activities: ActivityItem[];
  specialDates: SpecialDateItem[];
  loveNotes: LoveNoteItem[];
  lastModifiedAt: number;
}
