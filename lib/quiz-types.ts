// Quiz Types Definition
// Supports the 4 hackathon rounds: MCQ, Letter Hunt, Picture Link, Match the Order

export type QuizRoundType = "mcq" | "letter-hunt" | "picture-link" | "match-order";

export interface QuizRound {
  id: string; // "round-1" | "round-2" | "round-3" | "round-4"
  roundNumber: number;
  type: QuizRoundType;
  title: string;
  enabled: boolean;
  secondsPerQuestion: number;
  marksPerQuestion: number;
}

export interface MatchPair {
  id: string;
  question: string;
  answer: string;
}

export interface QuizQuestion {
  id: string;
  roundId: string; // "round-1" | "round-2" | "round-3" | "round-4"
  type: QuizRoundType;
  question: string;
  
  // MCQ (Round 1)
  options?: string[]; // exactly 4 options
  correctOption?: number; // 0, 1, 2, or 3

  // Letter Hunt (Round 2)
  answer?: string; // Target uppercase answer e.g. "REACT"
  extraLetters?: string; // Scrambled noise letters e.g. "XZQPK"

  // Picture Link (Round 3)
  images?: string[]; // 2 or 3 image URLs from Cloudinary
  alternateAnswers?: string[]; // accepted alternative spellings

  // Match the Order (Round 4)
  instruction?: string;
  pairs?: MatchPair[]; // 4 pairs of sub-question & correct answer
}

export interface CandidateAnswerItem {
  questionId: string;
  roundId: string;
  roundTitle: string;
  roundType: string;
  questionText: string;
  candidateAnswer: string;
  candidateAnswerRaw?: any;
  correctAnswer: string;
  isCorrect: boolean;
  marksEarned: number;
  marksPossible: number;
  answeredAt: string;
}

export interface QuizResult {
  id: string;
  userId: string;
  team: string;
  college?: string;
  totalScore: number;
  perRoundScores: { [roundId: string]: number };
  startedAt?: string;
  submittedAt: string;
  durationSeconds?: number;
  timeTakenFormatted?: string;
  tabSwitchCount?: number;
  submittedAnswers?: CandidateAnswerItem[];
  isFinalSubmitted?: boolean;
  completedRoundsCount?: number;
}

export interface QuizUser {
  id: string;
  name: string;
  teamName: string;
  role: "admin" | "candidate" | "user";
  email?: string;
  college?: string;
  sessionToken?: string;
}

export interface QuizStoreData {
  rounds: QuizRound[];
  questions: QuizQuestion[];
  results: QuizResult[];
  lastUpdated?: string;
}
