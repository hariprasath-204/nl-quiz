"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Layers,
  Save,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Award,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { quizConfig } from "@/config/quiz-config";
import { loadQuizData, saveQuizData } from "@/lib/quiz-store";
import { QuizRound } from "@/lib/quiz-types";

export default function RoundsSettingPage() {
  const [rounds, setRounds] = useState<QuizRound[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    const data = loadQuizData();
    setRounds(data.rounds);
    setIsLoading(false);
  }, []);

  const handleUpdateField = (
    roundId: string,
    field: keyof QuizRound,
    value: any
  ) => {
    setRounds((prev) =>
      prev.map((r) => (r.id === roundId ? { ...r, [field]: value } : r))
    );
  };

  const handleSaveRounds = async () => {
    try {
      await saveQuizData({ rounds });
      showToast("success", "Round configuration saved successfully.");
    } catch (err: any) {
      showToast("error", err.message || "Failed to save rounds.");
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-amber-200 font-cinzel text-sm">
        Loading Round Configurations...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto font-sans select-none">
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
            Round Setting
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Configure the 4 competition rounds, active status, and marks per question.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/timer-settings"
            className="py-2.5 px-4 rounded-xl font-cinzel text-xs uppercase tracking-wider border border-[#c5a059]/40 bg-[#131722] text-[#ffd700] hover:border-[#ffd700] transition-all flex items-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>Timer &amp; Duration</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </Link>

          <button
            onClick={handleSaveRounds}
            className="py-2.5 px-6 rounded-xl font-cinzel font-bold text-xs uppercase tracking-wider bg-gradient-to-r from-[#ffd700] to-[#c5a059] text-black hover:opacity-90 transition-all flex items-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(255,215,0,0.25)]"
          >
            <Save className="w-4 h-4" />
            <span>Save Rounds</span>
          </button>
        </div>
      </div>

      {/* Information Banner */}
      <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-amber-200/90 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#ffd700] shrink-0" />
          <span>
            <strong>Timer Note:</strong> Question timers and countdown durations are exclusively configured in the{" "}
            <Link href="/admin/timer-settings" className="underline text-[#ffd700] font-semibold hover:text-white">
              Timer &amp; Duration Settings
            </Link>{" "}
            page.
          </span>
        </div>
        <Link
          href="/admin/timer-settings"
          className="text-[11px] font-cinzel uppercase tracking-wider text-[#ffd700] shrink-0 hover:underline"
        >
          Configure Timers &rarr;
        </Link>
      </div>

      {/* Rounds Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {rounds.map((rnd) => (
          <div
            key={rnd.id}
            className={`p-6 rounded-2xl border transition-all ${
              rnd.enabled
                ? "bg-[#0c0e15] border-[#c5a059]/40 shadow-xl"
                : "bg-[#08090e] border-slate-800 opacity-60"
            }`}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between pb-3 border-b border-[#c5a059]/20">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[#ffd700] font-cinzel font-bold text-sm flex items-center justify-center">
                  #{rnd.roundNumber}
                </span>
                <div>
                  <div className="text-xs font-mono uppercase text-[#ffd700]">
                    {rnd.type}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    ID: {rnd.id}
                  </div>
                </div>
              </div>

              {/* Status Toggle */}
              <label className="flex items-center gap-2 cursor-pointer p-1.5 rounded-lg bg-[#131722] border border-[#c5a059]/20">
                <span className={`text-xs font-cinzel font-bold uppercase ${rnd.enabled ? "text-emerald-400" : "text-slate-400"}`}>
                  {rnd.enabled ? "Active" : "Disabled"}
                </span>
                <input
                  type="checkbox"
                  checked={rnd.enabled}
                  onChange={(e) =>
                    handleUpdateField(rnd.id, "enabled", e.target.checked)
                  }
                  className="w-4 h-4 rounded accent-[#ffd700] cursor-pointer"
                />
              </label>
            </div>

            {/* Fields (NO TIMER INPUT HERE) */}
            <div className="space-y-4 pt-4 text-xs font-sans">
              <div>
                <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                  Round Title
                </label>
                <input
                  type="text"
                  value={rnd.title}
                  onChange={(e) =>
                    handleUpdateField(rnd.id, "title", e.target.value)
                  }
                  className="w-full text-sm py-2.5 px-3 rounded-xl font-medium"
                />
              </div>

              <div>
                <label className="block text-[11px] font-cinzel text-amber-300 uppercase tracking-wider mb-1">
                  Marks / Question
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={rnd.marksPerQuestion}
                    onChange={(e) =>
                      handleUpdateField(
                        rnd.id,
                        "marksPerQuestion",
                        parseInt(e.target.value) || 1
                      )
                    }
                    className="w-full text-sm py-2.5 px-3 rounded-xl font-mono"
                  />
                  <Award className="w-4 h-4 text-slate-500 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
