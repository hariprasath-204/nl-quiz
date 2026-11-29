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
  QuizResult,
  CandidateAnswerItem,
} from "@/lib/quiz-types";
import { Announcement } from "@/types";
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
  AlertTriangle,
  RotateCcw,
  ZoomIn,
  X,
  Link2,
  Eye,
  Check,
  ArrowRightLeft,
  Bell,
  Radio,
} from "lucide-react";

// Web Audio API chime for live admin broadcast alerts
function playNotificationChime() {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch (_) {}
}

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

  // Tab Switch Violation Count
  const [tabSwitchCount, setTabSwitchCount] = useState<number>(0);

  // User Exam Starting Time
  const [examStartedAt, setExamStartedAt] = useState<string | null>(null);
  const [finalDurationFormatted, setFinalDurationFormatted] = useState<string | null>(null);

  // Fullscreen Gate Protection
  const {
    isFullscreen,
    showOverlay,
    enterFullscreen,
    releaseAll,
    errorMessage: fsError,
  } = useFullscreenGate({
    enabled: examStage !== "gateway" && examStage !== "final_submitted",
    onViolation: (type) => {
      console.warn("Proctor violation event:", type);
      setTabSwitchCount((prev) => {
        const next = prev + 1;
        if (currentUser) {
          fetch("/api/exam/proctor", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "tab_switch",
              teamId: currentUser.id,
              teamName: currentUser.teamName,
              eventType: type === "fullscreen_exit" ? "fullscreen_exit" : "tab_blur",
              durationAwaySeconds: 1,
            }),
          }).catch((e) => console.warn("Proctor tab switch report failed:", e));
        }
        return next;
      });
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
  // Question-by-question candidate submitted answers (persisted on final submit for admin audit)
  const [candidateAnswers, setCandidateAnswers] = useState<CandidateAnswerItem[]>([]);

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
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Round 4 (Match the Order):
  const [matchPairs, setMatchPairs] = useState<{ [subQId: string]: string }>({});
  const [selectedSubQId, setSelectedSubQId] = useState<string | null>(null);
  const [shuffledMatchAnswers, setShuffledMatchAnswers] = useState<string[]>([]);

  // 2-Second Question Action Toast (Success / Warning)
  const [actionToast, setActionToast] = useState<{
    type: "success" | "warning";
    message: string;
  } | null>(null);
  const saveToastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSubmitOnEventEndRef = useRef<() => void>(() => {});

  // ==================== LIVE ADMIN NOTIFICATION BROADCASTS ====================
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [, setDismissedAnnouncementIds] = useState<string[]>([]);
  const [activeToastAnnouncement, setActiveToastAnnouncement] = useState<Announcement | null>(null);
  const seenAnnouncementIdsRef = useRef<Set<string>>(new Set());

  const processIncomingAnnouncements = useCallback(
    (rawAnnouncements: Announcement[] | any) => {
      const list: Announcement[] = Array.isArray(rawAnnouncements)
        ? (rawAnnouncements as Announcement[])
        : ((rawAnnouncements ? Object.values(rawAnnouncements) : []) as Announcement[]);
      setAnnouncements(list);

      const currentTeamId = currentUser?.id;
      const currentTeamName = currentUser?.teamName;

      const applicable = list.filter((ann) => {
        if (ann.published === false) return false;
        if (ann.target === "all" || ann.target === "active") return true;
        if (ann.target === "specific") {
          return ann.targetTeamId === currentTeamId || ann.targetTeamName === currentTeamName;
        }
        return false;
      });

      if (applicable.length > 0) {
        const latest = applicable[0];
        if (!seenAnnouncementIdsRef.current.has(latest.id)) {
          seenAnnouncementIdsRef.current.add(latest.id);
          setActiveToastAnnouncement(latest);
          playNotificationChime();
        }
      }
    },
    [currentUser]
  );

  const handleDismissAnnouncement = (id: string) => {
    setDismissedAnnouncementIds((prev) => [...prev, id]);
    if (activeToastAnnouncement?.id === id) {
      setActiveToastAnnouncement(null);
    }
  };

  // ==================== INITIALIZATION & AUTH ====================
  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      router.replace("/login");
      return;
    }
    setCurrentUser(user);

    // Restore existing startedAt timestamp if previously started
    const storedStart =
      sessionStorage.getItem(`exam_started_at_${user.id}`) ||
      localStorage.getItem(`exam_started_at_${user.id}`);
    if (storedStart) {
      setExamStartedAt(storedStart);
    }

    // Restore cached candidate answers if any
    try {
      const storedAnswers = sessionStorage.getItem(`exam_candidate_answers_${user.id}`);
      if (storedAnswers) {
        setCandidateAnswers(JSON.parse(storedAnswers));
      }
    } catch (_) {}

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

  // ==================== EVENT LIFECYCLE & LIVE BROADCAST MONITOR ====================
  // If admin stops the event (END EVENT), redirect to /exam/ended
  // If event is not yet live (waiting state), redirect candidate to /exam/waiting
  // Listen for admin live broadcast messages and announcements in real-time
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
            autoSubmitOnEventEndRef.current();
          } else if (
            data?.event?.status === "ready_to_start" ||
            (data?.event && !data.event.isLive && data.event.status !== "live" && data.event.status !== "paused")
          ) {
            releaseAll();
            router.push("/exam/waiting");
          }

          // Real-time broadcast sync
          if (data?.announcements) {
            processIncomingAnnouncements(data.announcements);
          }
        });
      } catch (_) {}
    }

    // 2. Active polling fallback every 3 seconds
    const checkStatus = async () => {
      if (isCancelled) return;
      try {
        const teamParam = currentUser?.id ? `?teamId=${encodeURIComponent(currentUser.id)}` : "";
        const res = await fetch(`/api/exam/status${teamParam}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data.isEnded || data.eventStatus === "ended") {
            autoSubmitOnEventEndRef.current();
          } else if (!data.isLive && !data.isPaused) {
            releaseAll();
            router.push("/exam/waiting");
          }

          // Polling broadcast sync
          if (data.announcements) {
            processIncomingAnnouncements(data.announcements);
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
  }, [router, releaseAll, currentUser, processIncomingAnnouncements]);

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

  // ==================== INTERMEDIATE ROUND SAVE & LEADERBOARD SYNC ====================
  // Automatically persists progress and updates leaderboard at the end of each round
  const saveRoundProgress = useCallback(
    (
      currentScores: { [roundId: string]: number },
      currentAnswers: CandidateAnswerItem[],
      completedRounds: number
    ) => {
      if (!currentUser) return;

      let total = 0;
      Object.values(currentScores).forEach((sc) => {
        total += sc;
      });

      const now = new Date();
      const nowIso = now.toISOString();

      const storedStart =
        examStartedAt ||
        sessionStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        localStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        nowIso;

      const startTime = new Date(storedStart);
      const diffMs = Math.max(0, now.getTime() - startTime.getTime());
      const durationSeconds = Math.round(diffMs / 1000);

      const mins = Math.floor(durationSeconds / 60);
      const secs = durationSeconds % 60;
      const timeTakenFormatted = `${mins}m ${secs.toString().padStart(2, "0")}s`;

      const result: QuizResult = {
        id: `res-${currentUser.id}`,
        userId: currentUser.id,
        team: currentUser.teamName || currentUser.name,
        college: currentUser.college || "",
        totalScore: Math.round(total * 100) / 100,
        perRoundScores: currentScores,
        startedAt: storedStart,
        submittedAt: nowIso,
        durationSeconds: durationSeconds,
        timeTakenFormatted: timeTakenFormatted,
        tabSwitchCount: tabSwitchCount,
        submittedAnswers: currentAnswers || [],
        isFinalSubmitted: false, // In-progress between rounds
        completedRoundsCount: completedRounds,
      };

      addResult(result);
    },
    [currentUser, examStartedAt, tabSwitchCount]
  );

  // ==================== FINAL EXAM SUBMISSION HANDLER ====================
  const finishExam = useCallback(
    (
      finalScores: { [roundId: string]: number },
      finalAnswers?: CandidateAnswerItem[]
    ) => {
      if (!currentUser) return;

      // Release fullscreen lock upon completion
      releaseAll();

      let total = 0;
      Object.values(finalScores).forEach((sc) => {
        total += sc;
      });

      const finishTime = new Date();
      const finishIso = finishTime.toISOString();

      const storedStart =
        examStartedAt ||
        sessionStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        localStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        finishIso;

      const startTime = new Date(storedStart);
      const diffMs = Math.max(0, finishTime.getTime() - startTime.getTime());
      const durationSeconds = Math.round(diffMs / 1000);

      const mins = Math.floor(durationSeconds / 60);
      const secs = durationSeconds % 60;
      const timeTakenFormatted = `${mins}m ${secs.toString().padStart(2, "0")}s`;
      setFinalDurationFormatted(timeTakenFormatted);

      let answersToSave = finalAnswers || candidateAnswers;
      if (!answersToSave || answersToSave.length === 0) {
        try {
          const cached = sessionStorage.getItem(`exam_candidate_answers_${currentUser.id}`);
          if (cached) answersToSave = JSON.parse(cached);
        } catch (_) {}
      }

      const result: QuizResult = {
        id: `res-${currentUser.id}`,
        userId: currentUser.id,
        team: currentUser.teamName || currentUser.name,
        college: currentUser.college || "",
        totalScore: Math.round(total * 100) / 100,
        perRoundScores: finalScores,
        startedAt: storedStart,
        submittedAt: finishIso,
        durationSeconds: durationSeconds,
        timeTakenFormatted: timeTakenFormatted,
        tabSwitchCount: tabSwitchCount,
        submittedAnswers: answersToSave || [],
        isFinalSubmitted: true,
        completedRoundsCount: enabledRoundsWithQuestions.length,
      };

      addResult(result);
      setExamStage("final_submitted");
    },
    [
      currentUser,
      examStartedAt,
      candidateAnswers,
      tabSwitchCount,
      enabledRoundsWithQuestions.length,
      releaseAll,
    ]
  );

  // ==================== ADMIN EVENT-END AUTO-SUBMISSION HANDLER ====================
  const handleAutoSubmitOnEventEnd = useCallback(() => {
    // Release fullscreen lock
    releaseAll();

    // If candidate has already completed, simply redirect to ended page
    if (examStage === "final_submitted") {
      router.push("/exam/ended");
      return;
    }

    // Auto-submit current exam progress if user is logged in
    if (currentUser) {
      let answersToSave = candidateAnswers;
      if (!answersToSave || answersToSave.length === 0) {
        try {
          const cached = sessionStorage.getItem(`exam_candidate_answers_${currentUser.id}`);
          if (cached) answersToSave = JSON.parse(cached);
        } catch (_) {}
      }

      let total = 0;
      Object.values(perRoundScores).forEach((sc) => {
        total += sc;
      });

      const finishTime = new Date();
      const finishIso = finishTime.toISOString();

      const storedStart =
        examStartedAt ||
        sessionStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        localStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        finishIso;

      const startTime = new Date(storedStart);
      const diffMs = Math.max(0, finishTime.getTime() - startTime.getTime());
      const durationSeconds = Math.round(diffMs / 1000);

      const mins = Math.floor(durationSeconds / 60);
      const secs = durationSeconds % 60;
      const timeTakenFormatted = `${mins}m ${secs.toString().padStart(2, "0")}s`;

      const result: QuizResult = {
        id: `res-${currentUser.id}`,
        userId: currentUser.id,
        team: currentUser.teamName || currentUser.name,
        college: currentUser.college || "",
        totalScore: Math.round(total * 100) / 100,
        perRoundScores: perRoundScores,
        startedAt: storedStart,
        submittedAt: finishIso,
        durationSeconds: durationSeconds,
        timeTakenFormatted: timeTakenFormatted,
        tabSwitchCount: tabSwitchCount,
        submittedAnswers: answersToSave || [],
        isFinalSubmitted: true,
        completedRoundsCount: activeRoundIndex + 1,
      };

      addResult(result);
    }

    router.push("/exam/ended");
  }, [
    currentUser,
    candidateAnswers,
    perRoundScores,
    examStartedAt,
    tabSwitchCount,
    examStage,
    activeRoundIndex,
    releaseAll,
    router,
  ]);

  // Keep ref updated to latest closure
  autoSubmitOnEventEndRef.current = handleAutoSubmitOnEventEnd;

  // ==================== QUESTION SAVE & SILENT SCORING ====================
  const handleSaveAnswer = useCallback(
    (isTimerExpired: boolean = false) => {
      if (!currentQ || !currentRound || !currentUser) return;

      // Check if user has selected / entered an answer
      let hasAnswered = false;
      if (currentQ.type === "mcq") {
        hasAnswered = selectedMcqOption !== null;
      } else if (currentQ.type === "letter-hunt") {
        hasAnswered = letterHuntBoxes.join("").trim().length > 0;
      } else if (currentQ.type === "picture-link") {
        hasAnswered = pictureLinkInput.trim().length > 0;
      } else if (currentQ.type === "match-order") {
        hasAnswered = Object.keys(matchPairs).length > 0;
      }

      // If user clicked manually but did NOT select an answer, show warning toast and block advancing
      if (!isTimerExpired && !hasAnswered) {
        if (saveToastTimerRef.current) clearTimeout(saveToastTimerRef.current);
        setActionToast({
          type: "warning",
          message: "Please select an answer to proceed!",
        });
        saveToastTimerRef.current = setTimeout(() => {
          setActionToast(null);
        }, 2000);
        return;
      }

      let pointsAwarded = 0;
      const roundMarks = currentRound.marksPerQuestion || 1;
      let candidateAnswerStr = "(No answer)";
      let correctAnswerStr = "";
      let isCorrect = false;

      // 1. Classic MCQ Scoring
      if (currentQ.type === "mcq") {
        if (selectedMcqOption !== null && currentQ.options) {
          const letter = String.fromCharCode(65 + selectedMcqOption);
          candidateAnswerStr = `Option ${letter}: ${currentQ.options[selectedMcqOption] || ""}`;
        }
        if (currentQ.correctOption !== undefined && currentQ.options) {
          const letter = String.fromCharCode(65 + currentQ.correctOption);
          correctAnswerStr = `Option ${letter}: ${currentQ.options[currentQ.correctOption] || ""}`;
        }
        if (
          selectedMcqOption !== null &&
          selectedMcqOption === currentQ.correctOption
        ) {
          pointsAwarded = roundMarks;
          isCorrect = true;
        }
      }
      // 2. Letter Hunt Scoring
      else if (currentQ.type === "letter-hunt") {
        const candidateWord = letterHuntBoxes.join("").toUpperCase().trim();
        const targetWord = (currentQ.answer || "").toUpperCase().trim();
        candidateAnswerStr = candidateWord || "(No answer)";
        correctAnswerStr = targetWord;
        if (candidateWord && candidateWord === targetWord) {
          pointsAwarded = roundMarks;
          isCorrect = true;
        }
      }
      // 3. Picture Link Scoring
      else if (currentQ.type === "picture-link") {
        const typed = pictureLinkInput.toUpperCase().trim();
        const mainAns = (currentQ.answer || "").toUpperCase().trim();
        const alternates = (currentQ.alternateAnswers || []).map((a) =>
          a.toUpperCase().trim()
        );
        candidateAnswerStr = pictureLinkInput.trim() || "(No answer)";
        correctAnswerStr = (currentQ.answer || "").trim();
        if (currentQ.alternateAnswers && currentQ.alternateAnswers.length > 0) {
          correctAnswerStr += ` (Alternate: ${currentQ.alternateAnswers.join(", ")})`;
        }
        if (typed && (typed === mainAns || alternates.includes(typed))) {
          pointsAwarded = roundMarks;
          isCorrect = true;
        }
      }
      // 4. Match the Order Scoring (Marks per correct pair)
      else if (currentQ.type === "match-order") {
        const pairs = currentQ.pairs || [];
        if (pairs.length > 0) {
          let correctPairs = 0;
          const userPairsList: string[] = [];
          const correctPairsList: string[] = [];
          pairs.forEach((p) => {
            const userAns = matchPairs[p.id] || "(Unmatched)";
            userPairsList.push(`${p.question} ➔ ${userAns}`);
            correctPairsList.push(`${p.question} ➔ ${p.answer}`);
            if (matchPairs[p.id] === p.answer) {
              correctPairs++;
            }
          });
          pointsAwarded = (correctPairs / pairs.length) * roundMarks;
          pointsAwarded = Math.round(pointsAwarded * 100) / 100;
          candidateAnswerStr = userPairsList.join(" | ");
          correctAnswerStr = correctPairsList.join(" | ");
          isCorrect = correctPairs === pairs.length;
        }
      }

      // Record candidate question answer item
      const answerRecord: CandidateAnswerItem = {
        questionId: currentQ.id,
        roundId: currentRound.id,
        roundTitle: currentRound.title,
        roundType: currentRound.type,
        questionText: currentQ.question,
        candidateAnswer: candidateAnswerStr,
        correctAnswer: correctAnswerStr,
        isCorrect: isCorrect,
        marksEarned: pointsAwarded,
        marksPossible: roundMarks,
        answeredAt: new Date().toISOString(),
      };

      const updatedCandidateAnswers = [...candidateAnswers, answerRecord];
      setCandidateAnswers(updatedCandidateAnswers);
      try {
        sessionStorage.setItem(
          `exam_candidate_answers_${currentUser.id}`,
          JSON.stringify(updatedCandidateAnswers)
        );
      } catch (_) {}

      // Silently accumulate score for this round
      const updatedScores = {
        ...perRoundScores,
        [currentRound.id]: (perRoundScores[currentRound.id] || 0) + pointsAwarded,
      };
      setPerRoundScores(updatedScores);

      // Trigger 2-second toast message in left top corner under timer
      if (saveToastTimerRef.current) clearTimeout(saveToastTimerRef.current);
      if (isTimerExpired) {
        setActionToast({
          type: hasAnswered ? "success" : "warning",
          message: hasAnswered
            ? "Time's up! Answer saved automatically."
            : "Time expired! Moving to next question.",
        });
      } else {
        setActionToast({
          type: "success",
          message: "Your answer has been saved!",
        });
      }
      saveToastTimerRef.current = setTimeout(() => {
        setActionToast(null);
      }, 2000);

      // Move to next question or end round
      if (currentQuestionIndex + 1 < roundQuestions.length) {
        setCurrentQuestionIndex((prev) => prev + 1);
      } else {
        // Completed current round
        if (activeRoundIndex + 1 < enabledRoundsWithQuestions.length) {
          // Immediately trigger auto-submission of round progress & update leaderboard in real-time
          saveRoundProgress(
            updatedScores,
            updatedCandidateAnswers,
            activeRoundIndex + 1
          );
          setExamStage("round_submitted");
        } else {
          // Last round completed -> Submit Exam Silently with all question answers
          finishExam(updatedScores, updatedCandidateAnswers);
        }
      }
    },
    [
      currentQ,
      currentRound,
      currentUser,
      selectedMcqOption,
      letterHuntBoxes,
      pictureLinkInput,
      matchPairs,
      candidateAnswers,
      currentQuestionIndex,
      roundQuestions.length,
      activeRoundIndex,
      enabledRoundsWithQuestions.length,
      perRoundScores,
      saveRoundProgress,
      finishExam,
    ]
  );

  // Listen for copy-paste events and report to proctoring monitor
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (!currentUser) return;
      const text = e.clipboardData?.getData("text") || "";
      fetch("/api/exam/proctor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "paste",
          teamId: currentUser.id,
          teamName: currentUser.teamName,
          pastedText: text.slice(0, 150),
          linesCount: text.split("\n").length,
          charCount: text.length,
        }),
      }).catch((e) => console.warn("Proctor paste report failed:", e));
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [currentUser]);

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
          handleSaveAnswer(true);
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

    if (currentUser?.id) {
      const existing =
        sessionStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        localStorage.getItem(`exam_started_at_${currentUser.id}`);
      if (!existing) {
        const now = new Date().toISOString();
        sessionStorage.setItem(`exam_started_at_${currentUser.id}`, now);
        localStorage.setItem(`exam_started_at_${currentUser.id}`, now);
        setExamStartedAt(now);
      }
    }

    setExamStage("round_intro");
  };

  // Handler to start current round smoothly without redundant fullscreen calls
  const handleStartRound = useCallback(async () => {
    if (!currentRound) return;

    if (currentUser?.id && !examStartedAt) {
      const existing =
        sessionStorage.getItem(`exam_started_at_${currentUser.id}`) ||
        localStorage.getItem(`exam_started_at_${currentUser.id}`);
      const now = existing || new Date().toISOString();
      sessionStorage.setItem(`exam_started_at_${currentUser.id}`, now);
      localStorage.setItem(`exam_started_at_${currentUser.id}`, now);
      setExamStartedAt(now);
    }

    const questionsForRound = allQuestions.filter(
      (q) => q.roundId === currentRound.id
    );
    const shuffled = shuffleArray(questionsForRound);
    setRoundQuestions(shuffled);
    setCurrentQuestionIndex(0);

    setExamStage("in_question");
  }, [currentRound, allQuestions, currentUser, examStartedAt]);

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

  // Continue to next round smoothly without any page reload or browser security popups
  const handleContinueNextRound = () => {
    const nextIdx = activeRoundIndex + 1;
    const nextRound = enabledRoundsWithQuestions[nextIdx];
    if (!nextRound) return;

    const questionsForNextRound = allQuestions.filter(
      (q) => q.roundId === nextRound.id
    );
    const shuffled = shuffleArray(questionsForNextRound);
    setActiveRoundIndex(nextIdx);
    setRoundQuestions(shuffled);
    setCurrentQuestionIndex(0);
    setExamStage("in_question");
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

  const handleLetterHuntClearAll = () => {
    setLetterHuntBoxes(new Array(letterHuntBoxes.length).fill(""));
    setLetterHuntTiles((prev) => prev.map((t) => ({ ...t, used: false })));
  };

  // Keyboard typing support for Letter Hunt
  useEffect(() => {
    if (examStage !== "in_question" || currentQ?.type !== "letter-hunt") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === "Backspace") {
        e.preventDefault();
        for (let i = letterHuntBoxes.length - 1; i >= 0; i--) {
          if (letterHuntBoxes[i]) {
            handleBoxClick(i);
            break;
          }
        }
      } else if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key)) {
        const char = e.key.toUpperCase();
        const availableTile = letterHuntTiles.find(
          (t) => !t.used && t.letter.toUpperCase() === char
        );
        if (availableTile) {
          handleTileClick(availableTile.id);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [examStage, currentQ, letterHuntBoxes, letterHuntTiles]);

  // Match the Order Interaction
  const handleSubQuestionClick = (subQId: string) => {
    setSelectedSubQId((prev) => (prev === subQId ? null : subQId));
  };

  const handleClearPair = (e: React.MouseEvent, subQId: string) => {
    e.stopPropagation();
    const updated = { ...matchPairs };
    delete updated[subQId];
    setMatchPairs(updated);
    if (selectedSubQId === subQId) setSelectedSubQId(null);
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

  const handleResetAllMatches = () => {
    setMatchPairs({});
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
            {finalDurationFormatted && (
              <div>
                <span className="text-amber-200/80">Time Taken:</span>{" "}
                <span className="text-[#ffd700] font-mono font-bold">{finalDurationFormatted}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Between Rounds Screen: "Round X submitted" with Continue button
  if (examStage === "round_submitted") {
    const nextRound = enabledRoundsWithQuestions[activeRoundIndex + 1];
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#0c0e15]/95 backdrop-blur-md border border-[#c5a059]/40 p-8 rounded-2xl text-center space-y-6 shadow-[0_0_45px_rgba(0,0,0,0.85)] animate-fadeIn">
          <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto">
            <Sparkles className="w-8 h-8 text-[#ffd700]" />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-cinzel text-amber-300 uppercase tracking-widest">
              Section Completed
            </span>
            <h2 className="font-cinzel text-2xl font-bold text-[#ffd700]">
              Round {activeRoundIndex + 1} Submitted
            </h2>
            <p className="text-slate-300 text-xs">
              Answers locked securely. Proceed to the next round when ready.
            </p>
          </div>

          {nextRound && (
            <div className="p-3.5 rounded-xl bg-[#131722] border border-[#c5a059]/30 text-xs text-slate-300">
              <span className="text-slate-400">Upcoming Round:</span>{" "}
              <strong className="text-[#ffd700]">{nextRound.title}</strong>
            </div>
          )}

          <button
            type="button"
            onClick={handleContinueNextRound}
            className="w-full py-4 px-6 rounded-xl font-cinzel font-black text-sm tracking-widest uppercase bg-gradient-to-r from-[#ffd700] via-[#e7ca7a] to-[#c5a059] text-black hover:opacity-95 hover:scale-[1.01] active:scale-98 transition-all shadow-[0_0_25px_rgba(255,215,0,0.35)] flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Proceed to Next Round</span>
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
            {tabSwitchCount > 0 && (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-300 text-xs flex items-center justify-between font-mono">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  <span>Tab-Switch Violations Recorded:</span>
                </span>
                <span className="font-bold text-sm text-rose-400 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/30">
                  {tabSwitchCount}
                </span>
              </div>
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

      {/* REAL-TIME FLOATING DIRECTIVE TOAST (top-right under timer) */}
      {activeToastAnnouncement && (
        <div className="fixed top-16 sm:top-18 right-4 sm:right-8 z-50 max-w-sm w-[92vw] sm:w-[380px] animate-slideDown">
          <div
            className={`p-4 rounded-2xl border-2 backdrop-blur-xl shadow-2xl flex items-start gap-3 ${
              activeToastAnnouncement.priority === "critical"
                ? "bg-[#180a0e]/98 border-rose-500 text-rose-200 shadow-[0_0_35px_rgba(244,63,94,0.45)]"
                : activeToastAnnouncement.priority === "high"
                ? "bg-[#1a1207]/98 border-amber-500 text-amber-200 shadow-[0_0_35px_rgba(245,158,11,0.4)]"
                : "bg-[#0a0d14]/98 border-[#ffd700] text-slate-200 shadow-[0_0_30px_rgba(255,215,0,0.35)]"
            }`}
          >
            <div className="p-2 rounded-xl bg-black/40 border border-current shrink-0 mt-0.5">
              {activeToastAnnouncement.priority === "critical" ? (
                <Radio className="w-4 h-4 text-rose-400 animate-pulse" />
              ) : (
                <Bell className="w-4 h-4 text-[#ffd700] animate-bounce" />
              )}
            </div>

            <div className="flex-1 space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] font-cinzel font-black tracking-widest uppercase text-[#ffd700] truncate">
                  ✦ ADMIN DIRECTIVE {activeToastAnnouncement.priority === "critical" ? "• CRITICAL" : ""} ✦
                </span>
                <span className="text-[9px] font-mono text-slate-400 shrink-0">
                  {new Date(activeToastAnnouncement.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <h3 className="font-cinzel text-xs sm:text-sm font-bold text-white truncate">
                {activeToastAnnouncement.title}
              </h3>
              <p className="text-xs font-sans text-slate-200 leading-relaxed break-words">
                {activeToastAnnouncement.message}
              </p>
              <div className="pt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleDismissAnnouncement(activeToastAnnouncement.id)}
                  className="px-3 py-1 rounded-lg font-cinzel text-[11px] font-bold bg-[#ffd700] text-black hover:bg-amber-300 transition-all cursor-pointer shadow"
                >
                  Acknowledge &amp; Dismiss
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDismissAnnouncement(activeToastAnnouncement.id)}
              className="p-1 rounded-full text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
              title="Close broadcast"
            >
              <X className="w-3.5 h-3.5" />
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

        {/* Candidate Identity & Synchronized Timer */}
        <div className="flex items-center gap-2.5 sm:gap-4 relative">
          <div className="hidden sm:block text-right">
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
          <div className="p-6 sm:p-8 rounded-2xl bg-[#0a0d14]/90 backdrop-blur-md border border-[#c5a059]/40 shadow-[0_0_35px_rgba(0,0,0,0.8)] space-y-3 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#ffd700] to-transparent" />
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-[11px] font-cinzel text-amber-300 uppercase tracking-widest font-semibold">
                <Sparkles className="w-3 h-3 text-[#ffd700]" />
                <span>Question {currentQuestionIndex + 1} of {roundQuestions.length}</span>
              </span>
              <span className="text-[11px] font-cinzel text-slate-400 uppercase tracking-wider">
                {currentRound.title}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-medium text-white leading-relaxed pt-1">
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

          {/* ================= ROUND 2: LETTER HUNT (DECODER MATRIX) ================= */}
          {currentQ.type === "letter-hunt" && (
            <div className="space-y-6">
              <div className="p-5 sm:p-7 rounded-2xl bg-[#0a0d14]/90 backdrop-blur-md border border-[#c5a059]/40 shadow-[0_0_40px_rgba(0,0,0,0.8)] space-y-6">
                {/* Console Bar */}
                <div className="flex items-center justify-between border-b border-[#c5a059]/20 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ffd700] animate-pulse" />
                    <span className="text-xs font-cinzel text-amber-300 font-bold uppercase tracking-wider">
                      Cipher Decoder Arena
                    </span>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3">
                    <span className="text-[11px] font-mono text-slate-300 bg-[#131722] px-2.5 py-1 rounded-lg border border-[#c5a059]/30">
                      {letterHuntBoxes.filter((b) => b !== "").length} / {letterHuntBoxes.length} filled
                    </span>
                    <button
                      type="button"
                      onClick={handleLetterHuntClearAll}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-cinzel transition-all cursor-pointer"
                      title="Clear all placed letters"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Solution Placement Slots (Holographic Rack) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 p-4 sm:p-6 bg-gradient-to-b from-[#131929]/80 to-[#0a0d14] border border-[#c5a059]/30 rounded-2xl shadow-inner min-h-[90px]">
                    {letterHuntBoxes.map((letter, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleBoxClick(idx)}
                        className={`group relative w-12 h-14 sm:w-14 sm:h-18 rounded-2xl border-2 font-mono text-xl sm:text-2xl font-black flex items-center justify-center transition-all cursor-pointer ${
                          letter
                            ? "bg-gradient-to-br from-[#1a233d] to-[#121626] border-[#ffd700] text-[#ffd700] shadow-[0_0_20px_rgba(255,215,0,0.35),inset_0_1px_1px_rgba(255,255,255,0.2)] hover:scale-105 active:scale-95"
                            : "bg-[#090b11]/80 border-dashed border-[#c5a059]/40 text-slate-600 hover:border-[#ffd700]/70 hover:bg-[#0f131f]"
                        }`}
                      >
                        <span className="absolute top-1 left-1.5 text-[9px] font-mono text-slate-500 group-hover:text-amber-400/80">
                          {idx + 1}
                        </span>

                        {letter ? (
                          <>
                            <span className="animate-popIn">{letter}</span>
                            <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow">
                              ✕
                            </span>
                          </>
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-700 group-hover:bg-[#ffd700]/50" />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400 font-sans">
                    <Sparkles className="w-3.5 h-3.5 text-[#ffd700]" />
                    <span>Click or type letters to place them. Click a filled tile or press Backspace to remove.</span>
                  </div>
                </div>

                {/* Available Scrambled Letter Runes */}
                <div className="space-y-2 pt-2">
                  <div className="text-center">
                    <span className="text-[10px] font-cinzel text-amber-300/80 uppercase tracking-widest">
                      Available Cipher Runes
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 max-w-xl mx-auto p-4 rounded-2xl bg-[#0c0f18] border border-[#c5a059]/20">
                    {letterHuntTiles.map((tile) => (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={tile.used}
                        onClick={() => handleTileClick(tile.id)}
                        className={`w-11 h-13 sm:w-13 sm:h-15 rounded-xl border font-mono text-lg sm:text-xl font-black flex items-center justify-center transition-all ${
                          tile.used
                            ? "opacity-20 bg-slate-900/60 border-slate-800 text-slate-600 scale-95 cursor-not-allowed shadow-none"
                            : "bg-gradient-to-b from-[#1c243c] to-[#111524] border-[#c5a059]/60 text-amber-200 hover:text-[#ffd700] hover:border-[#ffd700] shadow-[0_4px_0_#755823] hover:shadow-[0_2px_0_#755823] hover:translate-y-0.5 active:translate-y-1 active:shadow-none cursor-pointer"
                        }`}
                      >
                        {tile.letter}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= ROUND 3: PICTURE LINK (SYNAPSE CLUES) ================= */}
          {currentQ.type === "picture-link" && (
            <div className="space-y-6">
              <div className="p-5 sm:p-7 rounded-2xl bg-[#0a0d14]/90 backdrop-blur-md border border-[#c5a059]/40 shadow-[0_0_40px_rgba(0,0,0,0.8)] space-y-6">
                <div className="flex items-center justify-between border-b border-[#c5a059]/20 pb-3">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#ffd700]" />
                    <span className="text-xs font-cinzel text-amber-300 font-bold uppercase tracking-wider">
                      Synapse Visual Clues
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-300 bg-[#131722] px-2.5 py-1 rounded-lg border border-[#c5a059]/30">
                    {(currentQ.images || []).length} Clues Exhibited
                  </span>
                </div>

                {/* Gallery of Clue Images with Glowing Connectors (Adapts to any custom count of images) */}
                <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 py-2">
                  {(currentQ.images || []).map((imgUrl, imgIdx) => (
                    <React.Fragment key={imgIdx}>
                      <div
                        className={`group relative rounded-2xl overflow-hidden border-2 border-[#c5a059]/50 bg-[#0d1019] shadow-[0_10px_30px_rgba(0,0,0,0.8)] hover:border-[#ffd700] hover:shadow-[0_0_25px_rgba(255,215,0,0.3)] transition-all ${
                          (currentQ.images?.length || 1) === 1
                            ? "w-full max-w-md h-56 sm:h-68"
                            : (currentQ.images?.length || 2) === 2
                            ? "w-full max-w-[280px] h-48 sm:h-56"
                            : (currentQ.images?.length || 3) === 3
                            ? "w-full max-w-[230px] h-40 sm:h-48"
                            : "w-full max-w-[190px] h-36 sm:h-44"
                        }`}
                      >
                        {/* Clue Index Badge */}
                        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-[#c5a059]/40 text-[10px] font-cinzel text-[#ffd700] font-bold">
                          CLUE 0{imgIdx + 1}
                        </div>

                        {/* Zoom Button */}
                        <button
                          type="button"
                          onClick={() => setPreviewImage(imgUrl)}
                          className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-lg bg-black/70 backdrop-blur-md border border-[#c5a059]/40 text-amber-200 hover:text-white hover:border-[#ffd700] flex items-center justify-center transition-all cursor-pointer opacity-80 group-hover:opacity-100"
                          title="Click to enlarge image"
                        >
                          <ZoomIn className="w-4 h-4" />
                        </button>

                        <Image
                          src={imgUrl}
                          alt={`Clue ${imgIdx + 1}`}
                          fill
                          unoptimized
                          className="object-cover group-hover:scale-108 transition-transform duration-500 ease-out"
                        />

                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                      </div>

                      {/* Stylized Nexus Connector */}
                      {imgIdx < (currentQ.images?.length || 0) - 1 && (
                        <div className="flex flex-col items-center justify-center py-2 md:py-0">
                          <div className="w-10 h-10 rounded-full bg-[#131722] border-2 border-[#ffd700]/70 text-[#ffd700] flex items-center justify-center shadow-[0_0_15px_rgba(255,215,0,0.3)]">
                            <Link2 className="w-5 h-5 animate-pulse" />
                          </div>
                          <span className="text-[10px] font-cinzel text-amber-400/80 uppercase mt-1">LINK</span>
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>

                {/* Connecting Answer Input Console */}
                <div className="max-w-md mx-auto space-y-3 pt-2">
                  <div className="text-center space-y-1">
                    <label className="block text-xs font-cinzel font-bold text-[#ffd700] uppercase tracking-widest">
                      Connecting Word / Phrase Solution
                    </label>
                    <p className="text-[11px] text-slate-400 font-sans">
                      Find the single common thread connecting all the visual clues above.
                    </p>
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      autoComplete="off"
                      value={pictureLinkInput}
                      onChange={(e) => setPictureLinkInput(e.target.value)}
                      placeholder="ENTER CONNECTING ANSWER..."
                      className="w-full text-center uppercase tracking-widest font-mono text-base sm:text-lg py-3.5 px-10 rounded-xl bg-[#0e121d] border-2 border-[#c5a059]/50 text-white placeholder:text-slate-600 focus:border-[#ffd700] focus:shadow-[0_0_20px_rgba(255,215,0,0.3)] focus:outline-none transition-all"
                    />
                    {pictureLinkInput && (
                      <button
                        type="button"
                        onClick={() => setPictureLinkInput("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Lightbox Modal */}
              {previewImage && (
                <div
                  className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center p-4"
                  onClick={() => setPreviewImage(null)}
                >
                  <div className="relative max-w-4xl w-full max-h-[85vh] h-full flex flex-col items-center justify-center" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setPreviewImage(null)}
                      className="absolute top-2 right-2 sm:-top-10 sm:right-0 px-3 py-1.5 rounded-lg bg-black/80 border border-[#c5a059]/40 text-[#ffd700] text-xs font-cinzel flex items-center gap-1.5 hover:bg-slate-900 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Close Preview</span>
                    </button>
                    <div className="relative w-full h-full rounded-2xl overflow-hidden border-2 border-[#ffd700]/60 shadow-[0_0_50px_rgba(255,215,0,0.3)]">
                      <Image
                        src={previewImage}
                        alt="Clue Large Preview"
                        fill
                        unoptimized
                        className="object-contain"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= ROUND 4: MATCH THE ORDER (RELATIONAL MATRIX) ================= */}
          {currentQ.type === "match-order" && (
            <div className="space-y-6">
              <div className="p-5 sm:p-7 rounded-2xl bg-[#0a0d14]/90 backdrop-blur-md border border-[#c5a059]/40 shadow-[0_0_40px_rgba(0,0,0,0.8)] space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#c5a059]/20 pb-3 gap-3">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="w-4 h-4 text-[#ffd700]" />
                    <span className="text-xs font-cinzel text-amber-300 font-bold uppercase tracking-wider">
                      Relational Pairing Matrix
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 bg-[#131722] px-3 py-1 rounded-xl border border-[#c5a059]/30">
                      <span className="text-[11px] font-mono text-amber-200">
                        {Object.keys(matchPairs).length} / {(currentQ.pairs || []).length} Pairs Linked
                      </span>
                      <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-[#ffd700] transition-all duration-300"
                          style={{
                            width: `${(Object.keys(matchPairs).length / Math.max(1, (currentQ.pairs || []).length)) * 100}%`,
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetAllMatches}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-cinzel transition-all cursor-pointer"
                      title="Reset all connections"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Instructions Pill */}
                <div className="p-3 rounded-xl bg-[#131722]/80 border border-[#c5a059]/20 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-300 font-sans gap-2">
                  <span>
                    <strong className="text-[#ffd700]">Step 1:</strong> Tap an item in Column A to select it.{" "}
                    <strong className="text-[#ffd700]">Step 2:</strong> Tap its matching answer in Column B.
                  </span>
                  {selectedSubQId && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-cinzel animate-pulse shrink-0">
                      <span>Selecting pair...</span>
                    </span>
                  )}
                </div>

                {/* Dual Synchronized Columns */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  {/* Left Column: Questions */}
                  <div className="space-y-3">
                    <div className="text-xs font-cinzel text-amber-400 uppercase tracking-wider font-semibold flex items-center gap-1.5">
                      <span>Column A: Target Items</span>
                    </div>

                    {(currentQ.pairs || []).map((pair, idx) => {
                      const isSelected = selectedSubQId === pair.id;
                      const pairedAnswer = matchPairs[pair.id];
                      const matchedChoiceIdx = pairedAnswer
                        ? shuffledMatchAnswers.indexOf(pairedAnswer)
                        : -1;
                      const matchedChoiceLetter =
                        matchedChoiceIdx !== -1
                          ? String.fromCharCode(65 + matchedChoiceIdx)
                          : "";

                      return (
                        <div
                          key={pair.id}
                          onClick={() => handleSubQuestionClick(pair.id)}
                          className={`w-full p-4 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? "bg-gradient-to-r from-[#1c243c] to-[#121626] border-2 border-[#ffd700] shadow-[0_0_20px_rgba(255,215,0,0.3)] text-white"
                              : pairedAnswer
                              ? "bg-[#0f1b1a] border-emerald-500/50 shadow-[0_0_12px_rgba(16,185,129,0.12)] hover:border-emerald-400"
                              : "bg-[#0c0f18] border-[#c5a059]/30 hover:border-[#c5a059]/70 text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center border shrink-0 ${
                                isSelected
                                  ? "bg-[#ffd700] text-black border-[#ffd700]"
                                  : pairedAnswer
                                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                                  : "bg-[#131722] text-[#ffd700] border-[#c5a059]/40"
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <span className="text-sm font-sans font-medium text-white">
                              {pair.question}
                            </span>
                          </div>

                          {pairedAnswer ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono font-bold">
                                <Check className="w-3 h-3" />
                                <span>Choice [{matchedChoiceLetter}]</span>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => handleClearPair(e, pair.id)}
                                className="p-1 rounded text-slate-400 hover:text-rose-400 text-[11px] hover:underline"
                                title="Remove connection"
                              >
                                Clear
                              </button>
                            </div>
                          ) : isSelected ? (
                            <span className="text-[10px] font-cinzel text-amber-300 uppercase tracking-wider animate-pulse shrink-0">
                              Pick Choice →
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {/* Right Column: Answers */}
                  <div className="space-y-3">
                    <div className="text-xs font-cinzel text-amber-400 uppercase tracking-wider font-semibold flex items-center gap-1.5">
                      <span>Column B: Matching Choices</span>
                    </div>

                    {shuffledMatchAnswers.map((ansText, ansIdx) => {
                      const matchedSubQId = Object.keys(matchPairs).find(
                        (key) => matchPairs[key] === ansText
                      );
                      const matchedIndex = (currentQ.pairs || []).findIndex(
                        (p) => p.id === matchedSubQId
                      );

                      const isAvailableForSelected = selectedSubQId && !matchedSubQId;

                      return (
                        <div
                          key={ansIdx}
                          onClick={() => handleAnswerClick(ansText)}
                          className={`w-full p-4 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                            matchedSubQId
                              ? "bg-[#0f1b1a] border-emerald-500/50 text-emerald-200"
                              : isAvailableForSelected
                              ? "bg-[#141b2e] border-2 border-[#ffd700]/70 hover:bg-[#1e2742] hover:border-[#ffd700] text-white shadow-[0_0_15px_rgba(255,215,0,0.2)] animate-pulse"
                              : "bg-[#0c0f18] border-[#c5a059]/30 text-slate-300 hover:border-[#c5a059]/60"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-md bg-[#131722] border border-[#c5a059]/30 font-mono text-xs flex items-center justify-center text-slate-400">
                              {String.fromCharCode(65 + ansIdx)}
                            </span>
                            <span className="text-sm font-sans">{ansText}</span>
                          </div>

                          {matchedIndex !== -1 && (
                            <span className="text-xs px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 font-mono border border-emerald-500/30">
                              Matches #{matchedIndex + 1}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

      </main>

      {/* 2-SECOND QUESTION ACTION TOAST (Left Top Corner under timer) */}
      {actionToast && (
        <div className="fixed top-16 sm:top-20 left-4 sm:left-8 z-50 pointer-events-none animate-slideDown">
          <div
            className={`flex items-center gap-2.5 px-4 sm:px-5 py-2.5 rounded-xl backdrop-blur-md border-2 shadow-2xl text-xs font-cinzel font-bold tracking-wider ${
              actionToast.type === "success"
                ? "bg-[#091512]/98 border-emerald-500/80 text-emerald-200 shadow-[0_0_25px_rgba(16,185,129,0.35)]"
                : "bg-[#181308]/98 border-amber-500/80 text-amber-200 shadow-[0_0_25px_rgba(245,158,11,0.35)]"
            }`}
          >
            {actionToast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{actionToast.message}</span>
          </div>
        </div>
      )}

      {/* PERSISTENT STICKY BOTTOM ACTION DOCK */}
      <footer className="sticky bottom-0 z-40 bg-[#080a10]/95 backdrop-blur-xl border-t border-[#c5a059]/40 py-3 px-4 sm:px-8 shadow-[0_-10px_35px_rgba(0,0,0,0.85)]">
        <div className="max-w-4xl mx-auto flex items-center justify-end">
          <button
            type="button"
            onClick={() => handleSaveAnswer(false)}
            className="py-3 px-6 sm:px-9 rounded-xl font-cinzel font-black text-xs sm:text-sm tracking-wider uppercase bg-gradient-to-r from-[#ffd700] via-[#e7ca7a] to-[#c5a059] text-black hover:opacity-95 hover:scale-[1.02] active:scale-95 transition-all shadow-[0_0_25px_rgba(255,215,0,0.35)] flex items-center gap-2 cursor-pointer"
          >
            <span>
              {currentQuestionIndex + 1 === roundQuestions.length
                ? activeRoundIndex + 1 === enabledRoundsWithQuestions.length
                  ? "Save & Submit Exam"
                  : "Save & Complete Round"
                : "Save & Next Question"}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
