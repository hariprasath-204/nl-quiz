"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import confetti from "canvas-confetti";
import { siteConfig } from "@/config/site";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Award,
  Home,
  LogOut,
  Building,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ExamCompletedPage() {
  const [completionData, setCompletionData] = useState<any>(null);

  useEffect(() => {
    // 1. Release all proctoring & keyboard locks upon arriving at completed screen
    if (typeof document !== "undefined" && document.fullscreenElement) {
      try {
        document.exitFullscreen().catch(() => {});
      } catch (_) {}
    }
    const nav = typeof navigator !== "undefined" ? (navigator as any) : null;
    if (nav?.keyboard && typeof nav.keyboard.unlock === "function") {
      try {
        nav.keyboard.unlock();
      } catch (_) {}
    }

    const raw = sessionStorage.getItem("debugging_completion");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setCompletionData(parsed);

        // Fire celebratory golden confetti
        if (parsed.participantHeading?.includes("TASK COMPLETED")) {
          confetti({
            particleCount: 120,
            spread: 80,
            origin: { y: 0.6 },
            colors: ["#ffd700", "#c5a059", "#ffffff", "#e7ca7a"],
          });
        }
      } catch (e) {}
    }
  }, []);

  const heading = completionData?.participantHeading || "EXAM SUBMITTED SUCCESSFULLY!";
  const message =
    completionData?.participantMessage ||
    "Congratulations! Your exam has been submitted. Results will be announced by the organisers. Thank you for your participation.";
  const statusBadge = completionData?.statusBadge || "success";

  return (
    <div className="flex-1 flex items-center justify-center py-16 px-4 sm:px-6 lg:px-8 bg-transparent">
      <div className="max-w-xl w-full ww-card p-8 sm:p-12 text-center shadow-2xl space-y-6">
        {/* Chibi Harry Celebration Avatar */}
        <div className="relative w-32 h-40 mx-auto [animation:candleFloat_5s_ease-in-out_infinite]">
          <Image
            src="/hp-assets/harry-chibi.png"
            alt="Victory Avatar"
            fill
            sizes="128px"
            className="object-contain drop-shadow-[0_0_25px_rgba(255,215,0,0.5)]"
          />
        </div>

        {/* Status Icon */}
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto ${
            statusBadge === "success"
              ? "bg-[#1a472a]/40 border-2 border-emerald-500 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.3)]"
              : statusBadge === "review"
              ? "bg-amber-950/40 border-2 border-amber-500 text-amber-300"
              : "bg-[#c5a059]/20 border-2 border-[#ffd700] text-[#ffd700]"
          }`}
        >
          {statusBadge === "success" ? (
            <CheckCircle2 className="w-8 h-8" />
          ) : statusBadge === "review" ? (
            <AlertCircle className="w-8 h-8" />
          ) : (
            <Clock className="w-8 h-8" />
          )}
        </div>

        {/* Heading */}
        <div className="space-y-2">
          <div className="ww-category-badge">
            <span>✦ TOURNAMENT SUBMISSION SEALED ✦</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-cinzel font-extrabold text-[#ffd700] tracking-wider uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
            {heading}
          </h1>
        </div>

        {/* Message */}
        <div className="p-6 rounded-xl bg-[#0c0e15] border border-[#c5a059]/30 text-xs sm:text-sm text-slate-200 leading-relaxed font-sans">
          {message}
        </div>

        {/* Security & Keys Released Badge */}
        <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs sm:text-sm flex items-center justify-center gap-3 shadow-[0_0_20px_rgba(16,185,129,0.15)] text-center font-cinzel font-bold">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>TOURNAMENT CONCLUDED • ALL SECURITY RESTRICTIONS &amp; KEYBOARD SHORTCUTS ARE RELEASED</span>
        </div>

        {/* Submission Details */}
        <div className="grid grid-cols-2 gap-3 text-xs text-slate-300 bg-[#0c0e15] p-4 rounded-xl border border-[#c5a059]/25 font-mono">
          <div>
            <span className="block text-[#e7ca7a] font-cinzel text-[10px] font-bold">SUBMISSION REF</span>
            <span className="text-[#ffd700] font-bold">
              {completionData?.submissionId || "SUB-FINAL"}
            </span>
          </div>
          <div>
            <span className="block text-[#e7ca7a] font-cinzel text-[10px] font-bold">RECORDED TIMESTAMP</span>
            <span className="text-white font-bold">
              {new Date(completionData?.submittedAt || Date.now()).toLocaleTimeString()}
            </span>
          </div>
        </div>

        {/* Institutional Signature */}
        <div className="pt-2 text-xs text-slate-400 space-y-1 font-sans">
          <p className="font-cinzel font-bold text-[#e7ca7a]">{siteConfig.institution}</p>
          <p>{siteConfig.department}</p>
        </div>

        {/* Actions */}
        <div className="pt-4 flex items-center justify-center gap-3">
          <Link href="/">
            <button className="btn-ww-primary !py-3 !px-8 rounded text-xs font-cinzel">
              <Home className="w-4 h-4 mr-2" /> RETURN TO HOME
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}
