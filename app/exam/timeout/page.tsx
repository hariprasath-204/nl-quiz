"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { siteConfig } from "@/config/site";
import {
  Hourglass,
  Clock,
  ShieldAlert,
  Home,
  CheckCircle2,
  FileCode,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ExamTimeoutPage() {
  const [teamId, setTeamId] = useState<string>("");

  useEffect(() => {
    // Release all proctoring locks, keys, and fullscreen upon reaching timeout page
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
      <div className="max-w-xl w-full ww-card p-8 sm:p-12 text-center shadow-2xl space-y-6 border-2 border-amber-500/50">
        {/* Hourglass Icon */}
        <div className="w-16 h-16 rounded-full bg-amber-500/15 border-2 border-amber-500 text-amber-400 flex items-center justify-center mx-auto shadow-[0_0_25px_rgba(245,158,11,0.3)]">
          <Clock className="w-8 h-8 animate-pulse" />
        </div>

        {/* Heading */}
        <div className="space-y-2">
          <div className="ww-category-badge">✦ EXAMINATION PERIOD CONCLUDED ✦</div>
          <h1 className="text-xl sm:text-3xl font-cinzel font-extrabold text-[#ffd700] tracking-wider uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
            Time Expired
          </h1>
          <p className="text-xs text-amber-300 font-mono">
            00:00:00 • Server Countdown Reached Zero
          </p>
        </div>

        {/* Reassurance Notice */}
        <div className="p-6 rounded-xl bg-[#0c0e15] border border-amber-500/40 text-xs sm:text-sm text-slate-200 leading-relaxed font-sans space-y-3">
          <div className="flex items-center justify-center gap-2 text-amber-400 font-cinzel font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Latest Answers Saved Successfully</span>
          </div>
          <p className="text-slate-300">
            The official examination duration has concluded. Your exam session has been closed to further modifications, and your answers have been sealed and recorded securely for the organisers.
          </p>
        </div>

        {/* Security & Keys Released Badge */}
        <div className="p-4 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs sm:text-sm flex items-center justify-center gap-3 shadow-[0_0_20px_rgba(16,185,129,0.15)] text-center font-cinzel font-bold">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>TOURNAMENT CONCLUDED • ALL SECURITY RESTRICTIONS &amp; KEYBOARD SHORTCUTS ARE RELEASED</span>
        </div>

        {/* Submission Details */}
        <div className="grid grid-cols-2 gap-3 text-xs text-slate-300 bg-[#0c0e15] p-4 rounded-xl border border-[#c5a059]/25 font-mono">
          <div>
            <span className="block text-[#e7ca7a] font-cinzel text-[10px] font-bold">SQUAD ID</span>
            <span className="text-[#ffd700] font-bold">{teamId || "COD27-T01"}</span>
          </div>
          <div>
            <span className="block text-[#e7ca7a] font-cinzel text-[10px] font-bold">SEALED TIMESTAMP</span>
            <span className="text-white font-bold">{new Date().toLocaleTimeString()}</span>
          </div>
        </div>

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
