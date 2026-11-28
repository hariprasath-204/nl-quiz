"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { siteConfig } from "@/config/site";
import {
  StopCircle,
  Home,
  CheckCircle2,
  AlertCircle,
  Award,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ExamEndedPage() {
  const [teamId, setTeamId] = useState<string>("");

  useEffect(() => {
    // Release all proctoring locks, keys, and fullscreen upon reaching ended page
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

    const tId = sessionStorage.getItem("debugging_team_id") || localStorage.getItem("debugging_team_id");
    if (tId) setTeamId(tId);
  }, []);

  return (
    <div className="min-h-screen bg-[#06070a] text-slate-200 flex items-center justify-center py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl w-full ww-card p-8 sm:p-12 text-center shadow-2xl space-y-6 border-2 border-slate-700">
        {/* Stop Icon */}
        <div className="w-16 h-16 rounded-full bg-slate-800/80 border-2 border-slate-600 text-slate-300 flex items-center justify-center mx-auto shadow-[0_0_25px_rgba(148,163,184,0.2)]">
          <StopCircle className="w-8 h-8 text-slate-300" />
        </div>

        {/* Heading */}
        <div className="space-y-2">
          <div className="ww-category-badge">✦ TOURNAMENT OFFICIALLY CONCLUDED ✦</div>
          <h1 className="text-xl sm:text-3xl font-cinzel font-extrabold text-[#ffd700] tracking-wider uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
            Event Ended
          </h1>
          <p className="text-xs text-slate-400 font-sans">
            NATIONAL LEVEL QUIZ 2k26 has officially been concluded by the event administration.
          </p>
        </div>

        {/* Notice */}
        <div className="p-6 rounded-xl bg-[#0c0e15] border border-slate-700 text-xs sm:text-sm text-slate-200 leading-relaxed font-sans space-y-2">
          <div className="flex items-center justify-center gap-2 text-[#ffd700] font-cinzel font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>All Solutions Archived</span>
          </div>
          <p className="text-slate-300">
            The quiz arena has been closed. All candidate submissions have been safely stored for official judging and leaderboard compilation.
          </p>
        </div>

        {/* Security & Keys Released Badge */}
        <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs sm:text-sm flex items-center justify-center gap-3 shadow-[0_0_20px_rgba(16,185,129,0.15)] text-center font-cinzel font-bold">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>TOURNAMENT CONCLUDED • ALL SECURITY RESTRICTIONS &amp; KEYBOARD SHORTCUTS ARE RELEASED</span>
        </div>

        {/* Squad info */}
        {teamId && (
          <div className="text-xs text-slate-400 font-mono bg-[#0c0e15] p-3 rounded-lg border border-slate-800">
            Squad Terminal: <strong className="text-[#ffd700]">{teamId}</strong>
          </div>
        )}

        {/* Institutional signature */}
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
