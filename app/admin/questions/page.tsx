"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import { quizConfig } from "@/config/quiz-config";
import {
  loadQuizData,
  fetchQuizDataFromDB,
  saveQuizData,
  resetToSampleData,
  uploadImageToCloudinary,
} from "@/lib/quiz-store";
import {
  QuizRound,
  QuizQuestion,
  QuizRoundType,
  MatchPair,
} from "@/lib/quiz-types";
import {
  HelpCircle,
  Plus,
  Trash2,
  Edit3,
  Download,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  X,
  Image as ImageIcon,
  Loader2,
  Database,
  Filter,
} from "lucide-react";

export default function QuestionsSettingPage() {
  const [rounds, setRounds] = useState<QuizRound[]>([]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters & Modal
  const [selectedRoundFilter, setSelectedRoundFilter] = useState<string>("all");
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetModal, setConfirmResetModal] = useState(false);

  // Form State
  const [formId, setFormId] = useState<string>("");
  const [formRoundId, setFormRoundId] = useState<string>("round-1");
  const [formQuestionText, setFormQuestionText] = useState<string>("");

  // MCQ
  const [formMcqOptions, setFormMcqOptions] = useState<string[]>(["", "", "", ""]);
  const [formMcqCorrect, setFormMcqCorrect] = useState<number>(0);

  // Letter Hunt
  const [formLhAnswer, setFormLhAnswer] = useState<string>("");
  const [formLhExtra, setFormLhExtra] = useState<string>("");

  // Picture Link
  const [formPlImages, setFormPlImages] = useState<string[]>([]);
  const [formPlUrlInput, setFormPlUrlInput] = useState<string>("");
  const [formPlAnswer, setFormPlAnswer] = useState<string>("");
  const [formPlAlternates, setFormPlAlternates] = useState<string>("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // Match the Order
  const [formMatchInstruction, setFormMatchInstruction] = useState<string>("");
  const [formMatchPairs, setFormMatchPairs] = useState<MatchPair[]>([
    { id: "p1", question: "", answer: "" },
    { id: "p2", question: "", answer: "" },
    { id: "p3", question: "", answer: "" },
    { id: "p4", question: "", answer: "" },
  ]);

  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const importFileRef = useRef<HTMLInputElement>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const data = loadQuizData();
    setRounds(data.rounds);
    setQuestions(data.questions);
    setIsLoading(false);

    // Fetch directly from DB and refresh
    fetchQuizDataFromDB().then((dbData) => {
      if (dbData && dbData.questions) {
        setRounds(dbData.rounds);
        setQuestions(dbData.questions);
      }
    });
  }, []);

  const currentFormRoundType = useMemo<QuizRoundType>(() => {
    const r = rounds.find((rnd) => rnd.id === formRoundId);
    return r ? r.type : "mcq";
  }, [rounds, formRoundId]);

  // Modal Openers
  const openAddModal = () => {
    setIsEditing(false);
    setFormId(`q-${Date.now()}`);
    setFormRoundId(selectedRoundFilter !== "all" ? selectedRoundFilter : "round-1");
    setFormQuestionText("");
    setFormMcqOptions(["", "", "", ""]);
    setFormMcqCorrect(0);
    setFormLhAnswer("");
    setFormLhExtra("");
    setFormPlImages([]);
    setFormPlUrlInput("");
    setFormPlAnswer("");
    setFormPlAlternates("");
    setFormMatchInstruction("Match the items on the left to their corresponding answers on the right.");
    setFormMatchPairs([
      { id: "p1", question: "", answer: "" },
      { id: "p2", question: "", answer: "" },
      { id: "p3", question: "", answer: "" },
      { id: "p4", question: "", answer: "" },
    ]);
    setFormError(null);
    setQuestionModalOpen(true);
  };

  const openEditModal = (q: QuizQuestion) => {
    setIsEditing(true);
    setFormId(q.id);
    setFormRoundId(q.roundId);
    setFormQuestionText(q.question);

    if (q.type === "mcq") {
      setFormMcqOptions(q.options && q.options.length === 4 ? [...q.options] : ["", "", "", ""]);
      setFormMcqCorrect(q.correctOption ?? 0);
    } else if (q.type === "letter-hunt") {
      setFormLhAnswer(q.answer || "");
      setFormLhExtra(q.extraLetters || "");
    } else if (q.type === "picture-link") {
      setFormPlImages(q.images ? [...q.images] : []);
      setFormPlUrlInput("");
      setFormPlAnswer(q.answer || "");
      setFormPlAlternates((q.alternateAnswers || []).join(", "));
    } else if (q.type === "match-order") {
      setFormMatchInstruction(q.instruction || "");
      setFormMatchPairs(
        q.pairs && q.pairs.length === 4
          ? q.pairs.map((p) => ({ ...p }))
          : [
              { id: "p1", question: "", answer: "" },
              { id: "p2", question: "", answer: "" },
              { id: "p3", question: "", answer: "" },
              { id: "p4", question: "", answer: "" },
            ]
      );
    }
    setFormError(null);
    setQuestionModalOpen(true);
  };

  // Picture Link Image Handling (Custom number of images supported)
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (formPlImages.length >= 10) {
      setFormError("Maximum 10 images allowed for Picture Link.");
      return;
    }

    setIsUploadingImage(true);
    setFormError(null);

    try {
      const file = files[0];
      const uploadedUrl = await uploadImageToCloudinary(file);
      setFormPlImages((prev) => [...prev, uploadedUrl]);
    } catch (err: any) {
      setFormError(err.message || "Failed to upload image.");
    } finally {
      setIsUploadingImage(false);
      if (e.target) e.target.value = "";
    }
  };

  const handleAddImageUrl = () => {
    const url = formPlUrlInput.trim();
    if (!url) return;
    if (formPlImages.length >= 10) {
      setFormError("Maximum 10 images allowed for Picture Link.");
      return;
    }
    setFormPlImages((prev) => [...prev, url]);
    setFormPlUrlInput("");
    setFormError(null);
  };

  const handleRemoveImage = (index: number) => {
    setFormPlImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Save Question
  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formQuestionText.trim()) {
      setFormError("Question text is required.");
      return;
    }

    const round = rounds.find((r) => r.id === formRoundId);
    const qType = round?.type || "mcq";

    let newQ: QuizQuestion = {
      id: formId || `q-${Date.now()}`,
      roundId: formRoundId,
      type: qType,
      question: formQuestionText.trim(),
    };

    if (qType === "mcq") {
      if (formMcqOptions.some((opt) => !opt.trim())) {
        setFormError("All 4 MCQ options must be entered.");
        return;
      }
      newQ.options = formMcqOptions.map((o) => o.trim());
      newQ.correctOption = formMcqCorrect;
    } else if (qType === "letter-hunt") {
      const cleanAns = formLhAnswer.trim().toUpperCase();
      if (!cleanAns) {
        setFormError("Answer is required.");
        return;
      }
      if (!/^[A-Z]+$/.test(cleanAns)) {
        setFormError("Answer must contain uppercase letters only (A-Z).");
        return;
      }
      const cleanExtra = formLhExtra.trim().toUpperCase();
      if (!cleanExtra) {
        setFormError("Extra noise letters are required.");
        return;
      }
      newQ.answer = cleanAns;
      newQ.extraLetters = cleanExtra;
    } else if (qType === "picture-link") {
      if (formPlImages.length < 1) {
        setFormError("Picture Link requires at least 1 image.");
        return;
      }
      const cleanAns = formPlAnswer.trim().toUpperCase();
      if (!cleanAns) {
        setFormError("Primary connecting answer is required.");
        return;
      }
      const alternates = formPlAlternates
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length > 0);

      newQ.images = formPlImages;
      newQ.answer = cleanAns;
      newQ.alternateAnswers = alternates;
    } else if (qType === "match-order") {
      const emptyPair = formMatchPairs.some(
        (p) => !p.question.trim() || !p.answer.trim()
      );
      if (emptyPair) {
        setFormError("All 4 question-answer pairs must be filled.");
        return;
      }
      newQ.instruction = formMatchInstruction.trim();
      newQ.pairs = formMatchPairs.map((p) => ({
        id: p.id,
        question: p.question.trim(),
        answer: p.answer.trim(),
      }));
    }

    let updated: QuizQuestion[];
    if (isEditing) {
      updated = questions.map((q) => (q.id === newQ.id ? newQ : q));
    } else {
      updated = [...questions, newQ];
    }

    setQuestions(updated);
    await saveQuizData({ questions: updated });
    setQuestionModalOpen(false);
    showToast(
      "success",
      isEditing ? "Question updated successfully." : "Question added successfully."
    );
  };

  const handleDelete = async (qId: string) => {
    const updated = questions.filter((q) => q.id !== qId);
    setQuestions(updated);
    await saveQuizData({ questions: updated });
    setConfirmDeleteId(null);
    showToast("success", "Question deleted.");
  };

  // Data Bank Export / Import
  const handleExportJSON = () => {
    const exportData = {
      eventName: quizConfig.eventName,
      concept: quizConfig.concept,
      exportedAt: new Date().toISOString(),
      rounds,
      questions,
    };
    const jsonStr = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quiz_question_bank_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("success", "Question bank exported as JSON.");
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const parsed = JSON.parse(evt.target?.result as string);
        if (!parsed.questions || !Array.isArray(parsed.questions)) {
          throw new Error("Invalid format: questions array is required.");
        }
        const newQuestions = parsed.questions;
        setQuestions(newQuestions);
        await saveQuizData({ questions: newQuestions });
        showToast("success", `Successfully imported ${newQuestions.length} questions.`);
      } catch (err: any) {
        showToast("error", `Import failed: ${err.message}`);
      }
    };
    reader.readAsText(file);
    if (e.target) e.target.value = "";
  };

  const handleResetSample = async () => {
    await resetToSampleData();
    const data = loadQuizData();
    setQuestions(data.questions);
    setConfirmResetModal(false);
    showToast("success", "Question bank reset to verified sample data.");
  };

  const filteredQuestions = useMemo(() => {
    if (selectedRoundFilter === "all") return questions;
    return questions.filter((q) => q.roundId === selectedRoundFilter);
  }, [questions, selectedRoundFilter]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-amber-200 font-cinzel text-sm">
        Loading Question Setting...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto font-sans select-none">
      {/* Toast */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-xl border flex items-center gap-3 text-xs sm:text-sm font-sans shadow-2xl animate-slideUp ${
            toastMessage.type === "success"
              ? "bg-emerald-950/90 border-emerald-500 text-emerald-200"
              : "bg-rose-950/90 border-rose-500 text-rose-200"
          }`}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#c5a059]/30">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-cinzel text-amber-300 uppercase tracking-widest px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30">
              Quiz Setup
            </span>
            <span className="text-xs text-slate-400 font-cinzel">
              {quizConfig.eventName}
            </span>
          </div>
          <h1 className="text-2xl font-cinzel font-black text-[#ffd700] tracking-wide mt-1">
            Question Setting
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Add, edit, filter, and manage questions across all 4 competition rounds.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={handleExportJSON}
            className="py-2 px-3 rounded-xl border border-[#c5a059]/40 bg-[#131722] text-[#ffd700] hover:border-[#ffd700] text-xs font-cinzel font-semibold flex items-center gap-1.5 cursor-pointer"
            title="Export Question Bank JSON"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <input
            type="file"
            accept=".json,application/json"
            ref={importFileRef}
            onChange={handleImportJSON}
            className="hidden"
          />
          <button
            onClick={() => importFileRef.current?.click()}
            className="py-2 px-3 rounded-xl border border-emerald-500/40 bg-[#131722] text-emerald-300 hover:border-emerald-500 text-xs font-cinzel font-semibold flex items-center gap-1.5 cursor-pointer"
            title="Import Question Bank JSON"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>

          <button
            onClick={() => setConfirmResetModal(true)}
            className="py-2 px-3 rounded-xl border border-rose-800 bg-rose-950/40 text-rose-300 hover:bg-rose-900/60 text-xs font-cinzel font-semibold flex items-center gap-1.5 cursor-pointer"
            title="Reset to Sample Questions"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            onClick={openAddModal}
            className="py-2 px-4 rounded-xl font-cinzel font-bold text-xs uppercase tracking-wider bg-gradient-to-r from-[#ffd700] to-[#c5a059] text-black hover:opacity-90 transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* Round Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setSelectedRoundFilter("all")}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-cinzel font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
            selectedRoundFilter === "all"
              ? "bg-[#ffd700] text-black shadow-md"
              : "bg-[#0c0e15] border border-[#c5a059]/30 text-slate-300 hover:text-white"
          }`}
        >
          All Rounds ({questions.length})
        </button>
        {rounds.map((r) => {
          const count = questions.filter((q) => q.roundId === r.id).length;
          return (
            <button
              key={r.id}
              onClick={() => setSelectedRoundFilter(r.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-cinzel font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                selectedRoundFilter === r.id
                  ? "bg-[#ffd700] text-black shadow-md"
                  : "bg-[#0c0e15] border border-[#c5a059]/30 text-slate-300 hover:text-white"
              }`}
            >
              {r.title} ({count})
            </button>
          );
        })}
      </div>

      {/* Questions List */}
      {filteredQuestions.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-[#0c0e15] border border-[#c5a059]/20 space-y-2">
          <HelpCircle className="w-10 h-10 text-slate-500 mx-auto" />
          <p className="text-slate-400 text-sm">No questions in this round yet.</p>
          <button
            onClick={openAddModal}
            className="py-1.5 px-4 rounded-lg bg-[#ffd700] text-black text-xs font-cinzel font-bold cursor-pointer"
          >
            Add the First Question
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredQuestions.map((q) => {
            const roundObj = rounds.find((r) => r.id === q.roundId);
            return (
              <div
                key={q.id}
                className="p-5 rounded-2xl bg-[#0c0e15] border border-[#c5a059]/30 flex items-start justify-between gap-4 hover:border-[#c5a059]/60 transition-all shadow-lg"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 uppercase font-semibold">
                      {roundObj?.title || q.roundId}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
                      {q.type}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-medium text-white leading-relaxed">
                    {q.question}
                  </h3>

                  {/* Previews per type */}
                  {q.type === "mcq" && (
                    <div className="text-xs text-slate-400 font-sans">
                      Correct:{" "}
                      <span className="text-emerald-300 font-bold">
                        Option {String.fromCharCode(65 + (q.correctOption ?? 0))}
                      </span>{" "}
                      ({q.options?.[q.correctOption ?? 0]})
                    </div>
                  )}

                  {q.type === "letter-hunt" && (
                    <div className="text-xs text-slate-400 font-mono">
                      Answer: <strong className="text-[#ffd700]">{q.answer}</strong>{" "}
                      <span className="text-slate-500">|</span> Extra letters: {q.extraLetters}
                    </div>
                  )}

                  {q.type === "picture-link" && (
                    <div className="text-xs text-slate-400 font-sans flex items-center gap-2">
                      <span className="text-amber-200">{q.images?.length || 0} images</span>
                      <span>•</span>
                      <span>
                        Answer: <strong className="text-[#ffd700]">{q.answer}</strong>
                      </span>
                    </div>
                  )}

                  {q.type === "match-order" && (
                    <div className="text-xs text-slate-400 font-sans">
                      4 Question-Answer pairs configured
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => openEditModal(q)}
                    className="p-2.5 rounded-xl bg-[#131722] border border-[#c5a059]/30 text-amber-200 hover:text-[#ffd700] hover:border-[#ffd700] transition-all cursor-pointer"
                    title="Edit Question"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setConfirmDeleteId(q.id)}
                    className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-800 text-rose-300 hover:bg-rose-900/60 transition-all cursor-pointer"
                    title="Delete Question"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* QUESTION MODAL (ADD / UPDATE) */}
      {questionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-2xl w-full bg-[#0c0e15] border-2 border-[#c5a059]/50 rounded-2xl p-6 sm:p-8 space-y-5 my-8 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#c5a059]/30">
              <h3 className="font-cinzel text-lg font-bold text-[#ffd700]">
                {isEditing ? "Update Question" : "Add New Question"}
              </h3>
              <button
                type="button"
                onClick={() => setQuestionModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-700 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveQuestion} className="space-y-4 text-xs font-sans">
              <div>
                <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                  Target Round
                </label>
                <select
                  value={formRoundId}
                  onChange={(e) => setFormRoundId(e.target.value)}
                  disabled={isEditing}
                  className="w-full py-2.5 px-3 rounded-xl cursor-pointer"
                >
                  {rounds.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.type.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                  Question Text
                </label>
                <textarea
                  rows={3}
                  value={formQuestionText}
                  onChange={(e) => setFormQuestionText(e.target.value)}
                  placeholder="Enter question text clearly..."
                  className="w-full py-2 px-3 rounded-xl"
                />
              </div>

              {/* 1. MCQ */}
              {currentFormRoundType === "mcq" && (
                <div className="space-y-3 pt-2">
                  <div className="text-[11px] font-cinzel text-amber-300 uppercase tracking-wider">
                    Options (Select Correct Radio Option)
                  </div>
                  {formMcqOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="mcqCorrectOption"
                        checked={formMcqCorrect === idx}
                        onChange={() => setFormMcqCorrect(idx)}
                        className="w-4 h-4 accent-[#ffd700] cursor-pointer"
                      />
                      <span className="font-cinzel font-bold text-amber-300 w-6">
                        {String.fromCharCode(65 + idx)}:
                      </span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const updated = [...formMcqOptions];
                          updated[idx] = e.target.value;
                          setFormMcqOptions(updated);
                        }}
                        placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                        className="flex-1 py-2 px-3 rounded-xl"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* 2. Letter Hunt */}
              {currentFormRoundType === "letter-hunt" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                      Correct Answer (Letters Only)
                    </label>
                    <input
                      type="text"
                      value={formLhAnswer}
                      onChange={(e) => setFormLhAnswer(e.target.value.toUpperCase())}
                      placeholder="e.g. REACT"
                      className="w-full py-2.5 px-3 rounded-xl font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                      Extra Noise Letters
                    </label>
                    <input
                      type="text"
                      value={formLhExtra}
                      onChange={(e) => setFormLhExtra(e.target.value.toUpperCase())}
                      placeholder="e.g. PYTHNZ"
                      className="w-full py-2.5 px-3 rounded-xl font-mono uppercase"
                    />
                  </div>
                </div>
              )}

              {/* 3. Picture Link */}
              {currentFormRoundType === "picture-link" && (
                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-cinzel text-amber-300 uppercase tracking-wider font-bold">
                      Configured Clue Images ({formPlImages.length} attached)
                    </span>
                    <span className="text-xs text-amber-200/80 font-mono">
                      Custom count: add as many as needed
                    </span>
                  </div>

                  {/* Existing Images Gallery */}
                  <div className="flex flex-wrap gap-3">
                    {formPlImages.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="relative w-28 h-20 rounded-xl overflow-hidden border-2 border-[#c5a059]/40 group bg-[#131722]"
                      >
                        <Image
                          src={imgUrl}
                          alt="Clue"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-cinzel text-[#ffd700]">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          className="absolute top-1 right-1 p-1 bg-black/80 rounded-full text-rose-400 hover:text-white transition-colors cursor-pointer"
                          title="Remove image"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}

                    {/* Upload Image Box */}
                    <label className="w-28 h-20 rounded-xl border-2 border-dashed border-[#c5a059]/40 hover:border-[#ffd700] flex flex-col items-center justify-center gap-1 cursor-pointer bg-[#131722] hover:bg-[#1a2133] transition-all">
                      {isUploadingImage ? (
                        <Loader2 className="w-5 h-5 text-[#ffd700] animate-spin" />
                      ) : (
                        <>
                          <ImageIcon className="w-5 h-5 text-amber-300" />
                          <span className="text-[10px] text-slate-300 font-cinzel font-semibold">+ Upload File</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingImage}
                        onChange={handleImageFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Direct Image URL input */}
                  <div className="p-3 rounded-xl bg-[#131722] border border-[#c5a059]/30 space-y-1.5">
                    <label className="block text-[10px] font-cinzel text-slate-300 uppercase tracking-wider">
                      Or Add Image by Direct URL / Local Path
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={formPlUrlInput}
                        onChange={(e) => setFormPlUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddImageUrl();
                          }
                        }}
                        placeholder="e.g. https://example.com/clue.jpg or /hp-assets/clue.png"
                        className="flex-1 py-1.5 px-3 rounded-lg bg-[#0c0e15] border border-[#c5a059]/40 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-[#ffd700]"
                      />
                      <button
                        type="button"
                        onClick={handleAddImageUrl}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/40 text-[#ffd700] text-xs font-cinzel font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                        Primary Connecting Answer
                      </label>
                      <input
                        type="text"
                        value={formPlAnswer}
                        onChange={(e) => setFormPlAnswer(e.target.value.toUpperCase())}
                        placeholder="e.g. DOCKER"
                        className="w-full py-2 px-3 rounded-xl font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                        Alternate Spellings (Comma separated)
                      </label>
                      <input
                        type="text"
                        value={formPlAlternates}
                        onChange={(e) => setFormPlAlternates(e.target.value.toUpperCase())}
                        placeholder="e.g. CONTAINER, DOCKER CONTAINER"
                        className="w-full py-2 px-3 rounded-xl font-mono uppercase"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Match the Order */}
              {currentFormRoundType === "match-order" && (
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                      Instruction Text
                    </label>
                    <input
                      type="text"
                      value={formMatchInstruction}
                      onChange={(e) => setFormMatchInstruction(e.target.value)}
                      placeholder="e.g. Match each language to its creator:"
                      className="w-full py-2 px-3 rounded-xl"
                    />
                  </div>

                  <div className="text-[11px] font-cinzel text-amber-300 uppercase tracking-wider">
                    4 Pairs of (Sub-question, Correct Answer)
                  </div>

                  {formMatchPairs.map((pair, idx) => (
                    <div key={pair.id} className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={pair.question}
                        onChange={(e) => {
                          const updated = [...formMatchPairs];
                          updated[idx].question = e.target.value;
                          setFormMatchPairs(updated);
                        }}
                        placeholder={`Sub-question #${idx + 1}`}
                        className="py-2 px-3 rounded-xl"
                      />
                      <input
                        type="text"
                        value={pair.answer}
                        onChange={(e) => {
                          const updated = [...formMatchPairs];
                          updated[idx].answer = e.target.value;
                          setFormMatchPairs(updated);
                        }}
                        placeholder={`Correct Answer #${idx + 1}`}
                        className="py-2 px-3 rounded-xl"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#c5a059]/20">
                <button
                  type="button"
                  onClick={() => setQuestionModalOpen(false)}
                  className="py-2.5 px-5 rounded-xl border border-slate-700 text-slate-300 hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2.5 px-6 rounded-xl font-cinzel font-bold text-xs uppercase tracking-wider bg-gradient-to-r from-[#ffd700] to-[#c5a059] text-black hover:opacity-90 transition-all cursor-pointer shadow-md"
                >
                  {isEditing ? "Update Question" : "Add Question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE MODAL */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#0c0e15] border border-rose-500/50 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
            <h3 className="font-cinzel text-base font-bold text-white">
              Confirm Delete Question?
            </h3>
            <p className="text-xs text-slate-400">
              Are you sure you want to delete this question? This cannot be undone.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="py-2 px-4 rounded-xl border border-slate-700 text-slate-300 hover:bg-white/5 cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDeleteId)}
                className="py-2 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-cinzel font-bold text-xs uppercase cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM RESET MODAL */}
      {confirmResetModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#0c0e15] border border-rose-500/50 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            <RotateCcw className="w-10 h-10 text-rose-400 mx-auto" />
            <h3 className="font-cinzel text-base font-bold text-white">
              Reset Question Bank?
            </h3>
            <p className="text-xs text-slate-400">
              This will restore all verified sample questions. Candidate scores will remain intact.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setConfirmResetModal(false)}
                className="py-2 px-4 rounded-xl border border-slate-700 text-slate-300 hover:bg-white/5 cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleResetSample}
                className="py-2 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-cinzel font-bold text-xs uppercase cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
