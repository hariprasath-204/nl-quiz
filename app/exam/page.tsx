"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { quizConfig } from "@/config/quiz-config";
import { getCurrentUser } from "@/lib/quiz-auth";
import {
  loadQuizData,
  fetchQuizDataFromDB,
  addResult,
  hasUserSubmitted,
} from "@/lib/quiz-store";
import {
  QuizRound,
  QuizQuestion,
  QuizUser,
  MatchPair,
} from "@/lib/quiz-types";
import { db } from "@/lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { useFullscreenGate } from "@/hooks/useFullscreenGate";
import {
  Clock,
  Shield,
  Layers,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ChevronRight,
  Sparkles,
  Lock,
  Maximize2,
  Minimize2,
  AlertTriangle,
} from "lucide-react";

// Fisher-Yates shuffle helper
function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function ExamPage() {
  const router = useRouter();

  // 1. Session State
  const [currentUser, setCurrentUser] = useState<QuizUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isAlreadySubmitted, setIsAlreadySubmitted] = useState(false);

  // 2. Exam Rounds & Questions
  const [allRounds, setAllRounds] = useState<QuizRound[]>([]);
  const [allQuestions, setAllQuestions] = useState<QuizQuestion[]>([]);

  // Active round progression
  const [activeRoundIndex, setActiveRoundIndex] = useState(0);
  const [examStage, setExamStage] = useState<
    "gateway" | "round_intro" | "in_question" | "round_submitted" | "final_submitted"
  >("gateway");

  // Fullscreen Gate Protection
  const {
    isFullscreen,
    showOverlay,
    enterFullscreen,
    releaseAll,
    errorMessage: fsError,
  } = useFullscreenGate({
    enabled: examStage === "in_question" || examStage === "round_intro",
    onViolation: (type) => {
      console.warn("Proctor violation event:", type);
    },
  });

  // Filtered enabled rounds that actually contain questions
  const enabledRoundsWithQuestions = useMemo(() => {
    return allRounds.filter((r) => {
      if (!r.enabled) return false;
      const count = allQuestions.filter((q) => q.roundId === r.id).length;
      return count > 0;
    });
  }, [allRounds, allQuestions]);

  const currentRound: QuizRound | undefined = enabledRoundsWithQuestions[activeRoundIndex];

  // Active questions for the current round (shuffled per team)
  const [roundQuestions, setRoundQuestions] = useState<QuizQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  // Silent scoring state (never exposed to candidate)
  const [perRoundScores, setPerRoundScores] = useState<{ [roundId: string]: number }>({});

  // Auto-start countdown for round intro
  const [introCountdown, setIntroCountdown] = useState<number>(3);

  // Timer per question
  const [secondsRemaining, setSecondsRemaining] = useState<number>(60);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // ==================== CANDIDATE INPUT STATES ====================
  // Round 1 (MCQ): Selected option index (0, 1, 2, 3)
  const [selectedMcqOption, setSelectedMcqOption] = useState<number | null>(null);
  // Shuffled options for current MCQ question: [{ originalIndex, text }]
  const [shuffledMcqOptions, setShuffledMcqOptions] = useState<
    Array<{ originalIndex: number; text: string }>
  >([]);

  // Round 2 (Letter Hunt):
  const [letterHuntBoxes, setLetterHuntBoxes] = useState<string[]>([]);
  const [letterHuntTiles, setLetterHuntTiles] = useState<
    Array<{ id: string; letter: string; used: boolean }>
  >([]);

  // Round 3 (Picture Link):
  const [pictureLinkInput, setPictureLinkInput] = useState<string>("");

  // Round 4 (Match the Order):
  const [matchPairs, setMatchPairs] = useState<{ [subQId: string]: string }>({});
  const [selectedSubQId, setSelectedSubQId] = useState<string | null>(null);
  const [shuffledMatchAnswers, setShuffledMatchAnswers] = useState<string[]>([]);

  // ==================== INITIALIZATION & AUTH ====================
  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      router.replace("/login");
      return;
    }
    setCurrentUser(user);

    // Check if team already attempted the exam
    if (hasUserSubmitted(user.id)) {
      setIsAlreadySubmitted(true);
      setIsInitializing(false);
      return;
    }

    // Load quiz bank directly from Database
    const storeData = loadQuizData();
    setAllRounds(storeData.rounds);
    setAllQuestions(storeData.questions);
    setIsInitializing(false);

    // Fetch latest questions directly from Database
    fetchQuizDataFromDB().then((dbData) => {
      if (dbData && dbData.questions) {
        setAllRounds(dbData.rounds);
        setAllQuestions(dbData.questions);
      }
    });
  }, [router]);

  // ==================== EVENT LIFECYCLE MONITOR ====================
  // If admin stops the event (END EVENT), redirect to /exam/ended
  // If event is not yet live (waiting state), redirect candidate to /exam/waiting
  useEffect(() => {
    let isCancelled = false;

    // 1. Direct real-time Firebase listener
    let unsubFirestore: (() => void) | null = null;
    if (db) {
      try {
        unsubFirestore = onSnapshot(doc(db, "config", "master"), (snap) => {
          if (isCancelled) return;
          const data = snap.data();
          if (data?.event?.status === "ended") {
            releaseAll();
            router.push("/exam/ended");
          } else if (
            data?.event?.status === "ready_to_start" ||
            (data?.event && !data.event.isLive && data.event.status !== "live" && data.event.status !== "paused")
          ) {
            releaseAll();
            router.push("/exam/waiting");
          }
        });
      } catch (_) {}
    }

    // 2. Active polling fallback every 3 seconds
    const checkStatus = async () => {
      if (isCancelled) return;
      try {
        const res = await fetch("/api/exam/status", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data.isEnded || data.eventStatus === "ended") {
            releaseAll();
            router.push("/exam/ended");
          } else if (!data.isLive && !data.isPaused) {
            releaseAll();
            router.push("/exam/waiting");
          }
        }
      } catch (_) {}
    };

    checkStatus();
    const interval = setInterval(checkStatus, 3000);

    return () => {
      isCancelled = true;
      if (unsubFirestore) unsubFirestore();
      clearInterval(interval);
    };
  }, [router, releaseAll]);

  // Setup questions when entering a round
  const currentQ = roundQuestions[currentQuestionIndex];

  // Initialize/shuffle inputs whenever current question changes
  useEffect(() => {
    if (examStage !== "in_question" || !currentQ || !currentRound) return;

    // Reset timer to round's seconds per question
    setSecondsRemaining(currentRound.secondsPerQuestion || 60);

    // Reset Round-specific inputs
    if (currentQ.type === "mcq") {
      setSelectedMcqOption(null);
      const originalOptions = currentQ.options || [];
      const mapped = originalOptions.map((text, idx) => ({
        originalIndex: idx,
        text,
      }));
      setShuffledMcqOptions(shuffleArray(mapped));
    } else if (currentQ.type === "letter-hunt") {
      const targetAns = (currentQ.answer || "").toUpperCase().trim();
      const extra = (currentQ.extraLetters || "").toUpperCase().trim();
      setLetterHuntBoxes(new Array(targetAns.length).fill(""));

      const allLetters = (targetAns + extra).split("");
      const tiles = shuffleArray(allLetters).map((ch, idx) => ({
        id: `tile-${idx}-${ch}`,
        letter: ch,
        used: false,
      }));
      setLetterHuntTiles(tiles);
    } else if (currentQ.type === "picture-link") {
      setPictureLinkInput("");
    } else if (currentQ.type === "match-order") {
      setMatchPairs({});
      setSelectedSubQId(null);
      const answers = (currentQ.pairs || []).map((p) => p.answer);
      setShuffledMatchAnswers(shuffleArray(answers));
    }
  }, [examStage, currentQuestionIndex, currentQ, currentRound]);

  // ==================== QUESTION SAVE & SILENT SCORING ====================
  const handleSaveAnswer = useCallback(() => {
    if (!currentQ || !currentRound || !currentUser) return;

    let pointsAwarded = 0;
    const roundMarks = currentRound.marksPerQuestion || 1;

    // 1. Classic MCQ Scoring
    if (currentQ.type === "mcq") {
      if (
        selectedMcqOption !== null &&
        selectedMcqOption === currentQ.correctOption
      ) {
        pointsAwarded = roundMarks;
      }
    }
    // 2. Letter Hunt Scoring
    else if (currentQ.type === "letter-hunt") {
      const candidateWord = letterHuntBoxes.join("").toUpperCase().trim();
      const targetWord = (currentQ.answer || "").toUpperCase().trim();
      if (candidateWord && candidateWord === targetWord) {
        pointsAwarded = roundMarks;
      }
    }
    // 3. Picture Link Scoring
    else if (currentQ.type === "picture-link") {
      const typed = pictureLinkInput.toUpperCase().trim();
      const mainAns = (currentQ.answer || "").toUpperCase().trim();
      const alternates = (currentQ.alternateAnswers || []).map((a) =>
        a.toUpperCase().trim()
      );
      if (typed && (typed === mainAns || alternates.includes(typed))) {
        pointsAwarded = roundMarks;
      }
    }
    // 4. Match the Order Scoring (Marks per correct pair)
    else if (currentQ.type === "match-order") {
      const pairs = currentQ.pairs || [];
      if (pairs.length > 0) {
        let correctPairs = 0;
        pairs.forEach((p) => {
          if (matchPairs[p.id] === p.answer) {
            correctPairs++;
          }
        });
        pointsAwarded = (correctPairs / pairs.length) * roundMarks;
      }
    }

    // Silently accumulate score for this round
    setPerRoundScores((prev) => ({
      ...prev,
      [currentRound.id]: (prev[currentRound.id] || 0) + pointsAwarded,
    }));

    // Move to next question or end round
    if (currentQuestionIndex + 1 < roundQuestions.length) {
      setCurrentQuestionIndex((prev) => prev + 1);
    } else {
      // Completed current round
      if (activeRoundIndex + 1 < enabledRoundsWithQuestions.length) {
        setExamStage("round_submitted");
      } else {
        // Last round completed -> Submit Exam Silently
        finishExam({
          ...perRoundScores,
          [currentRound.id]: (perRoundScores[currentRound.id] || 0) + pointsAwarded,
        });
      }
    }
  }, [
    currentQ,
    currentRound,
    currentUser,
    selectedMcqOption,
    letterHuntBoxes,
    pictureLinkInput,
    matchPairs,
    currentQuestionIndex,
    roundQuestions.length,
    activeRoundIndex,
    enabledRoundsWithQuestions.length,
    perRoundScores,
  ]);

  // Final submission handler
  const finishExam = (finalScores: { [roundId: string]: number }) => {
    if (!currentUser) return;

    // Release fullscreen lock upon completion
    releaseAll();

    let total = 0;
    Object.values(finalScores).forEach((sc) => {
      total += sc;
    });

    const result = {
      id: `res-${currentUser.id}-${Date.now()}`,
      userId: currentUser.id,
      team: currentUser.teamName || currentUser.name,
      college: currentUser.college || "",
      totalScore: Math.round(total * 100) / 100,
      perRoundScores: finalScores,
      submittedAt: new Date().toISOString(),
    };

    addResult(result);
    setExamStage("final_submitted");
  };

  // Timer Countdown Effect
  useEffect(() => {
    if (examStage !== "in_question") {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          handleSaveAnswer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [examStage, handleSaveAnswer]);

  // Launch into exam from Gateway screen with fullscreen lock
  const handleGatewayLaunch = async () => {
    try {
      await enterFullscreen();
    } catch (e) {
      console.warn("Fullscreen gateway entry notice:", e);
    }
    setExamStage("round_intro");
  };

  // Handler to start current round with Fullscreen request
  const handleStartRound = useCallback(async () => {
    if (!currentRound) return;
    const questionsForRound = allQuestions.filter(
      (q) => q.roundId === currentRound.id
    );
    const shuffled = shuffleArray(questionsForRound);
    setRoundQuestions(shuffled);
    setCurrentQuestionIndex(0);

    // Request Fullscreen on candidate round launch
    try {
      await enterFullscreen();
    } catch (_) {}

    setExamStage("in_question");
  }, [currentRound, allQuestions, enterFullscreen]);

  // Automatic Round Start Countdown (Runs on round_intro screen)
  useEffect(() => {
    if (examStage !== "round_intro" || !currentRound) return;

    setIntroCountdown(3);

    const timer = setInterval(() => {
      setIntroCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleStartRound();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [examStage, currentRound, handleStartRound]);

  // Continue to next round from "Round X submitted" screen
  const handleContinueNextRound = async () => {
    try {
      await enterFullscreen();
    } catch (_) {}
    setActiveRoundIndex((prev) => prev + 1);
    setExamStage("round_intro");
  };

  // Letter Hunt Interaction
  const handleTileClick = (tileId: string) => {
    const tile = letterHuntTiles.find((t) => t.id === tileId);
    if (!tile || tile.used) return;

    const firstEmptyIndex = letterHuntBoxes.findIndex((b) => b === "");
    if (firstEmptyIndex === -1) return;

    const newBoxes = [...letterHuntBoxes];
    newBoxes[firstEmptyIndex] = tile.letter;
    setLetterHuntBoxes(newBoxes);

    setLetterHuntTiles((prev) =>
      prev.map((t) => (t.id === tileId ? { ...t, used: true } : t))
    );
  };

  const handleBoxClick = (index: number) => {
    const letter = letterHuntBoxes[index];
    if (!letter) return;

    const newBoxes = [...letterHuntBoxes];
    newBoxes[index] = "";
    setLetterHuntBoxes(newBoxes);

    const usedTile = letterHuntTiles.find(
      (t) => t.letter === letter && t.used === true
    );
    if (usedTile) {
      setLetterHuntTiles((prev) =>
        prev.map((t) => (t.id === usedTile.id ? { ...t, used: false } : t))
      );
    }
  };

  // Match the Order Interaction
  const handleSubQuestionClick = (subQId: string) => {
    if (matchPairs[subQId]) {
      const updated = { ...matchPairs };
      delete updated[subQId];
      setMatchPairs(updated);
      setSelectedSubQId(subQId);
    } else {
      setSelectedSubQId(subQId);
    }
  };

  const handleAnswerClick = (answerText: string) => {
    if (!selectedSubQId) return;

    const updated = { ...matchPairs };
    Object.keys(updated).forEach((key) => {
      if (updated[key] === answerText) delete updated[key];
    });

    updated[selectedSubQId] = answerText;
    setMatchPairs(updated);
    setSelectedSubQId(null);
  };

  // ==================== RENDER STATES ====================

  // Loading Screen
  if (isInitializing) {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-3 border-[#ffd700] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="font-cinzel text-amber-200/90 text-sm tracking-widest uppercase">
            Loading Examination Environment...
          </p>
        </div>
      </div>
    );
  }

  // Already Submitted Screen (Strictly NO score)
  if (isAlreadySubmitted) {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#0c0e15]/90 backdrop-blur-md border border-[#c5a059]/40 p-8 rounded-2xl text-center space-y-4 shadow-[0_0_40px_rgba(0,0,0,0.8)]">
          <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="font-cinzel text-xl font-bold text-[#ffd700] tracking-wide">
            Examination Completed
          </h2>
          <p className="text-slate-300 text-sm font-sans leading-relaxed">
            You have already submitted this exam.
          </p>
          <div className="pt-2">
            <span className="text-xs text-slate-500 font-cinzel">
              {quizConfig.eventName}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // No Enabled Rounds Screen
  if (enabledRoundsWithQuestions.length === 0) {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#0c0e15]/90 backdrop-blur-md border border-[#c5a059]/40 p-8 rounded-2xl text-center space-y-4 shadow-xl">
          <AlertCircle className="w-12 h-12 text-amber-400 mx-auto" />
          <h2 className="font-cinzel text-lg font-bold text-[#ffd700]">
            No Active Rounds
          </h2>
          <p className="text-slate-400 text-sm">
            There are currently no active question rounds scheduled. Please contact the event administrator.
          </p>
        </div>
      </div>
    );
  }

  // Pre-Exam Gateway Screen (Terminal Access & Fullscreen Enforcer)
  if (examStage === "gateway") {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="max-w-2xl w-full bg-[#0c0e15]/95 backdrop-blur-md border border-[#c5a059]/40 p-6 sm:p-10 rounded-2xl text-center space-y-6 shadow-[0_0_50px_rgba(0,0,0,0.85)] animate-fadeIn">
          {/* Header Title */}
          <div className="space-y-1">
            <h1 className="text-xl sm:text-3xl font-cinzel font-black text-[#ffd700] tracking-wider drop-shadow-[0_0_20px_rgba(255,215,0,0.35)] uppercase">
              {quizConfig.eventName}
            </h1>
            <h2 className="text-lg sm:text-2xl font-cinzel font-extrabold text-[#ffd700] tracking-widest uppercase">
              TERMINAL ACCESS
            </h2>
            <div className="pt-2 text-[11px] sm:text-xs text-amber-200/80 font-sans uppercase tracking-wider space-y-0.5">
              <div>AYYA NADAR JANAKI AMMAL COLLEGE (AUTONOMOUS)</div>
              <div>DEPARTMENT OF COMPUTER APPLICATIONS (UG AND PG)</div>
            </div>
          </div>

          {/* Candidate Team Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#131722] border border-[#c5a059]/50 text-xs sm:text-sm font-cinzel">
            <span className="text-slate-400">TEAM:</span>
            <span className="text-[#ffd700] font-bold">{currentUser?.id || "T-01"}</span>
            <span className="text-slate-300">({currentUser?.teamName || currentUser?.name})</span>
          </div>

          {/* Dual Information Feature Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
            <div className="p-4 rounded-xl bg-[#131722]/90 border border-[#c5a059]/25 space-y-2">
              <div className="text-xs font-cinzel font-bold text-[#ffd700] flex items-center gap-1.5">
                <span>✦</span>
                <span>DUO SQUAD COLLABORATION</span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 font-sans leading-relaxed">
                Both registered teammates must collaborate exclusively on this authorized workstation. Logging into another computer triggers an immediate session lock.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#131722]/90 border border-[#c5a059]/25 space-y-2">
              <div className="text-xs font-cinzel font-bold text-[#ffd700] flex items-center gap-1.5">
                <span>✦</span>
                <span>SERVER-SYNCHRONIZED TIMERS</span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 font-sans leading-relaxed">
                The timer is server-authoritative. Answers are saved automatically when the round timer expires. Advancing between rounds is synchronized.
              </p>
            </div>
          </div>

          {/* Strict Environment Proctoring Card */}
          <div className="p-4 sm:p-5 rounded-xl bg-amber-500/5 border border-amber-500/30 text-left space-y-3">
            <div className="flex items-center gap-2 text-xs font-cinzel font-bold text-amber-300">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>STRICT ENVIRONMENT PROCTORING ACTIVE</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300 font-sans">
              Do not switch tabs, apps, or exit fullscreen. Violations are recorded in real-time.
            </p>
            <div className="p-3 rounded-lg bg-[#0c0e15] border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-400 gap-1">
              <div>
                <span className="text-slate-300 font-medium">Maximum Allowed Violations:</span>{" "}
                <strong className="text-amber-400">3</strong>
              </div>
              <div className="text-amber-200/70 text-[10px] sm:text-[11px]">
                Exceeding limit flags squad for proctor review &amp; disqualification
              </div>
            </div>
          </div>

          {/* Prominent Action Button: GO TO FULLSCREEN MODE */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleGatewayLaunch}
              className="w-full max-w-md mx-auto py-4 px-8 rounded-xl font-cinzel font-black text-sm sm:text-base tracking-widest uppercase bg-gradient-to-r from-[#ffd700] via-[#e7ca7a] to-[#c5a059] text-black hover:opacity-95 hover:scale-[1.01] active:scale-[0.99] transition-all shadow-[0_0_30px_rgba(255,215,0,0.35)] flex items-center justify-center gap-3 cursor-pointer"
            >
              <Maximize2 className="w-5 h-5 text-black" />
              <span>GO TO FULLSCREEN MODE</span>
            </button>
            <p className="text-[11px] text-slate-400 font-sans">
              Entering fullscreen enables the secure examination arena and locks unauthorized shortcuts.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Final Submitted Screen (Strictly NO score)
  if (examStage === "final_submitted") {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-[#0c0e15]/90 backdrop-blur-md border-2 border-[#ffd700]/50 p-8 sm:p-10 rounded-2xl text-center space-y-6 shadow-[0_0_50px_rgba(255,215,0,0.15)] animate-fadeIn">
          <div className="w-20 h-20 rounded-full bg-emerald-500/10 border-2 border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h1 className="font-cinzel text-2xl font-bold text-[#ffd700]">
              Submission Confirmed
            </h1>
            <p className="text-slate-200 text-sm sm:text-base font-sans">
              Your exam has been submitted. Results will be announced by the organisers.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#131722]/90 border border-[#c5a059]/20 text-xs text-slate-400 font-sans space-y-1">
            <div>
              <span className="text-amber-200/80">Candidate Team:</span>{" "}
              <span className="text-white font-medium">{currentUser?.teamName}</span>
            </div>
            <div>
              <span className="text-amber-200/80">Event:</span>{" "}
              <span className="text-white font-medium">{quizConfig.eventName}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Between Rounds Screen: "Round X submitted" with Continue button
  if (examStage === "round_submitted") {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#0c0e15]/90 backdrop-blur-md border border-[#c5a059]/40 p-8 rounded-2xl text-center space-y-6 shadow-[0_0_35px_rgba(0,0,0,0.8)]">
          <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto">
            <Sparkles className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="font-cinzel text-2xl font-bold text-[#ffd700]">
              Round {activeRoundIndex + 1} submitted
            </h2>
            <p className="text-slate-400 text-xs">
              Section locked. Prepare for the next round.
            </p>
          </div>
          <button
            onClick={handleContinueNextRound}
            className="w-full py-3.5 px-6 rounded-xl font-cinzel font-bold text-sm tracking-wider uppercase bg-gradient-to-r from-[#ffd700] via-[#e7ca7a] to-[#c5a059] text-black hover:opacity-90 transition-all shadow-[0_0_20px_rgba(255,215,0,0.3)] flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Continue</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // Round Intro Screen: Opens directly on first enabled round
  // STRICTLY NO MARKS SHOWN (Removed "Marks / Qn" card)
  if (examStage === "round_intro" && currentRound) {
    const qCount = allQuestions.filter((q) => q.roundId === currentRound.id).length;

    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="max-w-xl w-full bg-[#0c0e15]/90 backdrop-blur-md border-2 border-[#c5a059]/50 p-6 sm:p-10 rounded-2xl text-center space-y-6 shadow-[0_0_40px_rgba(0,0,0,0.9)]">
          {/* Event Header */}
          <div className="space-y-1">
            <span className="text-[11px] font-cinzel text-amber-300 uppercase tracking-widest">
              {quizConfig.concept}
            </span>
            <h1 className="text-xl sm:text-2xl font-cinzel font-black text-[#ffd700] tracking-wide">
              {quizConfig.eventName}
            </h1>
          </div>

          {/* Round Title & Details (NO MARKS DISPLAYED) */}
          <div className="py-4 border-y border-[#c5a059]/30 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 font-cinzel">
              <Layers className="w-3.5 h-3.5" />
              <span>ROUND {activeRoundIndex + 1} OF {enabledRoundsWithQuestions.length}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-cinzel font-bold text-white">
              {currentRound.title}
            </h2>

            {/* Questions count and Time only - No marks displayed */}
            <div className="grid grid-cols-2 gap-3 pt-3 max-w-sm mx-auto">
              <div className="p-3.5 rounded-xl bg-[#131722] border border-[#c5a059]/20 text-center">
                <div className="text-slate-400 text-[11px] uppercase tracking-wider font-cinzel">
                  Questions
                </div>
                <div className="text-lg font-bold text-[#ffd700] mt-0.5">
                  {qCount}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#131722] border border-[#c5a059]/20 text-center">
                <div className="text-slate-400 text-[11px] uppercase tracking-wider font-cinzel">
                  Time / Qn
                </div>
                <div className="text-lg font-bold text-[#ffd700] mt-0.5">
                  {currentRound.secondsPerQuestion}s
                </div>
              </div>
            </div>
          </div>

          {/* Candidate Team Badge */}
          <div className="flex items-center justify-center gap-2 text-xs text-slate-300 font-sans">
            <Shield className="w-4 h-4 text-[#ffd700]" />
            <span>Candidate: </span>
            <strong className="text-amber-200">{currentUser?.teamName}</strong>
          </div>

          {/* Enhanced Automatic Round Start (NO Start Button) */}
          <div
            onClick={handleStartRound}
            className="pt-2 space-y-4 cursor-pointer group"
            title="Click to start immediately or wait for countdown"
          >
            <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-[#ffd700]/30 animate-ping opacity-30" />
              <div className="absolute inset-0 rounded-full border-2 border-[#ffd700] border-t-transparent animate-spin" />
              <div className="w-14 h-14 rounded-full bg-[#131722] border border-[#c5a059]/40 flex items-center justify-center font-mono text-2xl font-black text-[#ffd700] shadow-[0_0_20px_rgba(255,215,0,0.35)] group-hover:scale-105 transition-transform">
                {introCountdown}
              </div>
            </div>

            <div className="space-y-1">
              <div className="font-cinzel text-sm sm:text-base font-bold text-[#ffd700] tracking-wider uppercase">
                Round Starting Automatically
              </div>
              <p className="text-[11px] text-slate-400 font-sans">
                Full-screen mode locking and question 1 loading in {introCountdown}s...
              </p>
            </div>

            {/* Visual animated progress bar */}
            <div className="w-full max-w-xs mx-auto h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#c5a059] via-[#ffd700] to-[#fff2cc] transition-all duration-1000 ease-linear rounded-full"
                style={{ width: `${((3 - introCountdown + 1) / 3) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== IN-EXAM ACTIVE QUESTION SCREEN ====================
  if (!currentQ || !currentRound) return null;

  return (
    <div className="min-h-screen bg-transparent relative z-10 text-slate-200 flex flex-col font-sans select-none">
      {/* FULLSCREEN GATE OVERLAY (Displayed when candidate exits fullscreen or switches app) */}
      {showOverlay && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#0c0e15] border-2 border-amber-500/70 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-[0_0_50px_rgba(255,215,0,0.25)] animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto">
              <Maximize2 className="w-8 h-8 animate-pulse" />
            </div>
            <h2 className="font-cinzel text-xl font-bold text-[#ffd700]">
              Fullscreen Required
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm font-sans leading-relaxed">
              This examination requires full-screen mode to maintain test integrity. Please return to full-screen mode to continue answering questions.
            </p>
            {fsError && (
              <p className="text-rose-400 text-xs font-mono">{fsError}</p>
            )}
            <button
              type="button"
              onClick={enterFullscreen}
              className="w-full py-3.5 px-6 rounded-xl font-cinzel font-bold text-sm tracking-wider uppercase bg-gradient-to-r from-[#ffd700] via-[#e7ca7a] to-[#c5a059] text-black hover:opacity-90 transition-all shadow-[0_0_20px_rgba(255,215,0,0.3)] cursor-pointer"
            >
              Resume Fullscreen
            </button>
          </div>
        </div>
      )}

      {/* Header: Strictly NO running score */}
      <header className="sticky top-0 z-30 bg-[#0c0e15]/90 backdrop-blur-md border-b border-[#c5a059]/30 px-4 sm:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-[#ffd700]">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h1 className="font-cinzel text-xs sm:text-sm font-bold text-[#ffd700] tracking-wide">
              {quizConfig.eventName}
            </h1>
            <div className="text-[11px] text-slate-400 flex items-center gap-2">
              <span>{currentRound.title}</span>
              <span>•</span>
              <span className="text-amber-300 font-medium">
                Q {currentQuestionIndex + 1} of {roundQuestions.length}
              </span>
            </div>
          </div>
        </div>

        {/* Candidate Identity & Synchronized Timer (Fullscreen toggle removed per specification) */}
        <div className="flex items-center gap-2.5 sm:gap-4">
          <div className="text-right">
            <div className="text-[10px] text-slate-400 uppercase font-cinzel">Team</div>
            <div className="text-xs font-semibold text-amber-200 max-w-[140px] truncate">
              {currentUser?.teamName}
            </div>
          </div>

          <div
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border font-mono text-sm sm:text-base font-bold tracking-wider ${
              secondsRemaining <= 10
                ? "bg-rose-950/80 border-rose-500 text-rose-300 animate-pulse"
                : "bg-[#131722] border-[#c5a059]/40 text-[#ffd700]"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>
              {Math.floor(secondsRemaining / 60)
                .toString()
                .padStart(2, "0")}
              :{(secondsRemaining % 60).toString().padStart(2, "0")}
            </span>
          </div>
        </div>
      </header>

      {/* Main Question Body */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-8 flex flex-col justify-between">
        <div className="space-y-6">
          {/* Question Text Box (STRICTLY NO MARKS DISPLAYED) */}
          <div className="p-6 sm:p-8 rounded-2xl bg-[#0c0e15] border border-[#c5a059]/40 shadow-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-cinzel text-amber-400 uppercase tracking-wider font-semibold">
                Question {currentQuestionIndex + 1}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-medium text-white leading-relaxed">
              {currentQ.question}
            </h2>
          </div>

          {/* ================= ROUND 1: CLASSIC MCQ ================= */}
          {currentQ.type === "mcq" && (
            <div className="grid grid-cols-1 gap-3 sm:gap-4">
              {shuffledMcqOptions.map((opt, optIdx) => {
                const label = String.fromCharCode(65 + optIdx);
                const isSelected = selectedMcqOption === opt.originalIndex;

                return (
                  <button
                    key={opt.originalIndex}
                    type="button"
                    onClick={() => setSelectedMcqOption(opt.originalIndex)}
                    className={`w-full p-4 rounded-xl border text-left transition-all flex items-center gap-4 cursor-pointer ${
                      isSelected
                        ? "bg-[#1a233a] border-[#ffd700] shadow-[0_0_15px_rgba(255,215,0,0.25)] text-white"
                        : "bg-[#0c0e15] border-[#c5a059]/25 hover:border-[#c5a059]/60 text-slate-300"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-lg font-cinzel font-bold text-sm flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? "bg-[#ffd700] text-black border-[#ffd700]"
                          : "bg-[#131722] text-[#ffd700] border-[#c5a059]/40"
                      }`}
                    >
                      {label}
                    </div>
                    <span className="text-sm sm:text-base font-sans">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* ================= ROUND 2: LETTER HUNT ================= */}
          {currentQ.type === "letter-hunt" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 p-4 bg-[#0c0e15] border border-[#c5a059]/30 rounded-2xl">
                {letterHuntBoxes.map((letter, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleBoxClick(idx)}
                    className={`w-11 h-13 sm:w-13 sm:h-16 rounded-xl border-2 font-mono text-xl sm:text-2xl font-black flex items-center justify-center transition-all cursor-pointer ${
                      letter
                        ? "bg-[#161c2e] border-[#ffd700] text-[#ffd700] shadow-[0_0_12px_rgba(255,215,0,0.3)] animate-popIn"
                        : "bg-[#080a10] border-dashed border-slate-700 text-slate-500 hover:border-slate-500"
                    }`}
                  >
                    {letter || ""}
                  </button>
                ))}
              </div>

              <div className="text-center text-xs text-slate-400 font-sans">
                Tap letters below to fill boxes. Tap a filled box to remove a letter.
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 max-w-lg mx-auto">
                {letterHuntTiles.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={tile.used}
                    onClick={() => handleTileClick(tile.id)}
                    className={`w-10 h-12 sm:w-12 sm:h-14 rounded-xl border font-mono text-lg sm:text-xl font-bold flex items-center justify-center transition-all cursor-pointer ${
                      tile.used
                        ? "opacity-25 bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed"
                        : "bg-[#131722] border-[#c5a059]/40 text-amber-200 hover:border-[#ffd700] hover:scale-105 active:scale-95 shadow-md"
                    }`}
                  >
                    {tile.letter}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ================= ROUND 3: PICTURE LINK ================= */}
          {currentQ.type === "picture-link" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
                {(currentQ.images || []).map((imgUrl, imgIdx) => (
                  <React.Fragment key={imgIdx}>
                    <div className="relative w-48 h-36 sm:w-56 sm:h-44 rounded-xl overflow-hidden border-2 border-[#c5a059]/40 bg-[#131722] shadow-lg group">
                      <Image
                        src={imgUrl}
                        alt={`Clue ${imgIdx + 1}`}
                        fill
                        unoptimized
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    {imgIdx < (currentQ.images?.length || 0) - 1 && (
                      <div className="text-2xl sm:text-3xl font-black text-[#ffd700] font-cinzel">
                        +
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>

              <div className="max-w-md mx-auto space-y-2">
                <label className="block text-xs font-cinzel text-amber-300 uppercase tracking-wider text-center">
                  Connecting Answer
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={pictureLinkInput}
                  onChange={(e) => setPictureLinkInput(e.target.value)}
                  placeholder="Type connecting word or phrase..."
                  className="w-full text-center uppercase tracking-widest font-mono text-base sm:text-lg py-3 px-4 rounded-xl"
                />
              </div>
            </div>
          )}

          {/* ================= ROUND 4: MATCH THE ORDER ================= */}
          {currentQ.type === "match-order" && (
            <div className="space-y-4">
              {currentQ.instruction && (
                <p className="text-xs sm:text-sm text-slate-300 italic text-center font-sans">
                  {currentQ.instruction}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-cinzel text-amber-400 uppercase tracking-wider font-semibold">
                    Questions
                  </div>
                  {(currentQ.pairs || []).map((pair, idx) => {
                    const isSelected = selectedSubQId === pair.id;
                    const pairedAnswer = matchPairs[pair.id];

                    return (
                      <button
                        key={pair.id}
                        type="button"
                        onClick={() => handleSubQuestionClick(pair.id)}
                        className={`w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? "bg-[#1a233a] border-[#ffd700] shadow-[0_0_15px_rgba(255,215,0,0.25)]"
                            : pairedAnswer
                            ? "bg-[#111624] border-emerald-500/50"
                            : "bg-[#0c0e15] border-[#c5a059]/30 hover:border-[#c5a059]/60"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-md bg-[#131722] border border-[#c5a059]/30 font-mono text-xs flex items-center justify-center text-[#ffd700]">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-sans text-white">{pair.question}</span>
                        </div>
                        {pairedAnswer && (
                          <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono">
                            Linked
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-cinzel text-amber-400 uppercase tracking-wider font-semibold">
                    Answers (Tap to Link)
                  </div>
                  {shuffledMatchAnswers.map((ansText, ansIdx) => {
                    const matchedSubQId = Object.keys(matchPairs).find(
                      (key) => matchPairs[key] === ansText
                    );
                    const matchedIndex = (currentQ.pairs || []).findIndex(
                      (p) => p.id === matchedSubQId
                    );

                    return (
                      <button
                        key={ansIdx}
                        type="button"
                        onClick={() => handleAnswerClick(ansText)}
                        className={`w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                          matchedSubQId
                            ? "bg-[#111624] border-emerald-500/50 text-emerald-200"
                            : selectedSubQId
                            ? "bg-[#0c0e15] border-[#ffd700]/50 hover:bg-[#161c2e] hover:border-[#ffd700] text-slate-200"
                            : "bg-[#0c0e15] border-[#c5a059]/30 text-slate-300"
                        }`}
                      >
                        <span className="text-sm font-sans">{ansText}</span>
                        {matchedIndex !== -1 && (
                          <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                            → #{matchedIndex + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* BOTTOM ACTION: ONLY "Save answer" button */}
        <div className="pt-8 border-t border-[#c5a059]/20 mt-8">
          <button
            type="button"
            onClick={handleSaveAnswer}
            className="w-full sm:w-auto sm:min-w-[240px] mx-auto py-3.5 px-8 rounded-xl font-cinzel font-bold text-sm tracking-widest uppercase bg-gradient-to-r from-[#ffd700] via-[#e7ca7a] to-[#c5a059] text-black hover:opacity-95 transition-all shadow-[0_0_20px_rgba(255,215,0,0.3)] flex items-center justify-center gap-2 cursor-pointer active:scale-98"
          >
            <span>Save answer</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
