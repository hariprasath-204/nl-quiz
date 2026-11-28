"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { siteConfig, quizConfig } from "@/config/site";
import {
  Users,
  Layers,
  Trophy,
  Code2,
  Terminal,
  FileCheck2,
  ShieldAlert,
  ArrowRight,
  CheckSquare,
  Square,
  Sparkles,
  Maximize2,
  Clock,
  HelpCircle,
  Loader2,
} from "lucide-react";

interface RuleSection {
  id: number;
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  points: string[];
}

const RULE_ICONS: Record<number, React.ComponentType<{ className?: string }>> = {
  1: Layers,
  2: Clock,
  3: HelpCircle,
  4: Maximize2,
  5: ShieldAlert,
  6: FileCheck2,
  7: Sparkles,
  8: Trophy,
  9: Terminal,
  10: Users,
};

export default function InstructionsPage() {
  const router = useRouter();
  const [acknowledged, setAcknowledged] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState<number>(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [isExamGateOpen, setIsExamGateOpen] = useState(true);
  const [rulesBadge, setRulesBadge] = useState("✦ EXAMINATION DECREES & PROTOCOLS ✦");
  const [rulesTitle, setRulesTitle] = useState("Competition Rules & Regulations");
  const [eventName, setEventName] = useState(quizConfig.eventName);
  const [ruleSections, setRuleSections] = useState<RuleSection[]>([]);
  const [isLoadingRules, setIsLoadingRules] = useState<boolean>(true);

  useEffect(() => {
    const teamId = sessionStorage.getItem("debugging_team_id") || localStorage.getItem("debugging_team_id");
    const token = sessionStorage.getItem("debugging_session_token") || localStorage.getItem("debugging_session_token");

    if (!teamId || !token) {
      router.push("/login");
      return;
    }

    // 1. Fetch live exam status
    fetch("/api/exam/status")
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          if (data.durationMinutes) {
            setDurationMinutes(data.durationMinutes);
          }
          if (data.isExamGateOpen === false) {
            setIsExamGateOpen(false);
          }
        }
      })
      .catch(() => { });

    // 2. Fetch decree configuration from Firebase Firestore
    fetch("/api/config")
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.config?.general) {
          const g = data.config.general;
          if (g.rulesBadge) setRulesBadge(g.rulesBadge);
          if (g.rulesTitle) setRulesTitle(g.rulesTitle);
          if (g.eventName) {
            setEventName(g.eventName);
          }
        }
      })
      .catch(() => { });

    // 3. Fetch contest rules directly from Firebase Firestore rules collection
    fetch("/api/exam/rules")
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.rules) && data.rules.length > 0) {
          setRuleSections(data.rules);
        }
      })
      .catch((err) => console.error("Failed to load rules from Firebase:", err))
      .finally(() => setIsLoadingRules(false));
  }, [router]);

  const handleProceed = async () => {
    setIsNavigating(true);

    // Enter Fullscreen directly on user gesture click when finishing rules page
    try {
      if (typeof document !== "undefined") {
        const docEl = document.documentElement as any;
        const requestFs =
          docEl.requestFullscreen ||
          docEl.webkitRequestFullscreen ||
          docEl.mozRequestFullScreen ||
          docEl.msRequestFullscreen;

        if (requestFs && !document.fullscreenElement) {
          await requestFs.call(docEl);
        }

        // Chromium keyboard lock
        const nav = navigator as any;
        if (nav.keyboard && typeof nav.keyboard.lock === "function") {
          await nav.keyboard.lock().catch(() => { });
        }
      }
    } catch (fsErr) {
      console.warn("Fullscreen entry on rules proceed:", fsErr);
    }

    try {
      const res = await fetch("/api/exam/status");
      const data = await res.json();
      if (data.success) {
        if (data.isExamGateOpen === false) {
          setIsExamGateOpen(false);
          setIsNavigating(false);
          return;
        }
        if (data.isEnded) {
          router.push("/exam/ended");
          return;
        }
        if (!data.isLive && !data.isPaused) {
          router.push("/exam/waiting");
          return;
        }
      }
    } catch (e) { }
    router.push("/exam");
  };

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full space-y-8 bg-transparent text-slate-200">
      {/* Top Animation Character & Announcement */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-6 text-center sm:text-left">
        <div className="relative w-28 h-36 shrink-0 [animation:candleFloat_6s_ease-in-out_infinite]">
          <Image
            src="/hp-assets/hermione-chibi.png"
            alt="Briefing Guide"
            fill
            sizes="112px"
            priority
            className="object-contain drop-shadow-[0_0_20px_rgba(255,215,0,0.4)]"
          />
        </div>
        <div className="space-y-1">
          <div className="ww-category-badge">✦ PRE-EXAMINATION BRIEFING ✦</div>
          <h2 className="font-cinzel text-xl sm:text-2xl font-bold text-[#ffd700]">
            Decrees &amp; Code of Honor
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 font-sans max-w-md">
            &ldquo;Books! And cleverness! There are more important things — friendship and bravery. Follow every decree to safeguard your team&apos;s victory.&rdquo;
          </p>
        </div>
      </div>

      {/* Header */}
      <div className="text-center space-y-2 border-t border-[#c5a059]/20 pt-6">
        <div className="ww-category-badge">
          <span>{rulesBadge}</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-cinzel font-extrabold text-[#ffd700] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
          {rulesTitle}
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto font-sans leading-relaxed">
          Please review the official decrees of <strong className="text-[#ffd700]">{eventName}</strong> thoroughly before beginning the {durationMinutes > 0 ? `${durationMinutes}-minute ` : ""}examination.
        </p>
      </div>

      {/* Contest Rules Sections (Dynamically loaded directly from Firebase Firestore) */}
      <div className="space-y-6">
        {isLoadingRules ? (
          <div className="p-12 text-center space-y-3 bg-[#0c0e15]/80 border border-[#c5a059]/30 rounded-2xl">
            <Loader2 className="w-8 h-8 animate-spin text-[#ffd700] mx-auto" />
            <p className="font-cinzel text-sm text-amber-200">
              Retrieving Official Decrees from Firebase...
            </p>
          </div>
        ) : ruleSections.length === 0 ? (
          <div className="p-8 text-center bg-[#0c0e15]/80 border border-[#c5a059]/30 rounded-2xl text-slate-400 text-sm font-sans">
            No active decrees configured in Firebase. Please proceed according to championship guidelines.
          </div>
        ) : (
          ruleSections.map((section) => {
            const Icon = section.icon || RULE_ICONS[section.id] || Sparkles;
            return (
              <div
                key={section.id}
                className="p-6 ww-card space-y-4 border border-[#c5a059]/30 hover:border-[#ffd700]/70 transition-all shadow-lg"
              >
                {/* Section Header */}
                <div className="flex items-center gap-3 pb-3 border-b border-[#c5a059]/25">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#c5a059]/30 to-[#ffd700]/10 border border-[#ffd700]/60 text-[#ffd700] flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(255,215,0,0.25)]">
                    <Icon className="w-4 h-4 text-[#ffd700]" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-cinzel font-bold text-[#ffd700] text-sm tracking-wider">
                      {section.id}.
                    </span>
                    <h3 className="font-cinzel text-base sm:text-lg font-bold text-white tracking-wide">
                      {section.title}
                    </h3>
                  </div>
                </div>

                {/* Points */}
                <ul className="space-y-2.5 pl-1 sm:pl-2">
                  {section.points.map((point, pIdx) => (
                    <li
                      key={pIdx}
                      className="flex items-start gap-3 text-xs sm:text-sm text-slate-200 leading-relaxed font-sans"
                    >
                      <span className="text-[#ffd700] mt-1 shrink-0 text-xs">✦</span>
                      <span className="flex-1 font-medium">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>

      {/* Acknowledgment Agreement */}
      <div className="ww-card p-6 sm:p-8 space-y-5">
        <label
          onClick={() => setAcknowledged(!acknowledged)}
          className="flex items-start gap-3 cursor-pointer select-none"
        >
          <div className="mt-0.5 text-[#ffd700]">
            {acknowledged ? (
              <CheckSquare className="w-5 h-5 fill-[#ffd700]/20 text-[#ffd700]" />
            ) : (
              <Square className="w-5 h-5 text-slate-500" />
            )}
          </div>
          <span className="text-xs sm:text-sm text-slate-200 leading-relaxed font-sans">
            Both registered team members have read, understood, and solemnly agree to adhere to all the rules of <strong className="text-[#ffd700]">{siteConfig.name}</strong>. We confirm that we are using only this designated computer and understand that violations will lead to instant disqualification.
          </span>
        </label>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[#c5a059]/20">
          <Link href="/dashboard">
            <button className="btn-ww-secondary !py-2.5 !px-5 rounded text-xs font-cinzel">
              Back to Dashboard
            </button>
          </Link>

          <button
            type="button"
            disabled={!acknowledged || isNavigating || !isExamGateOpen}
            onClick={handleProceed}
            className={`btn-ww-primary w-full sm:w-auto !py-3.5 !px-8 rounded-lg !text-xs font-cinzel tracking-wider disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${!isExamGateOpen ? "!bg-rose-950/60 !border-rose-500/50 !text-rose-300" : ""
              }`}
          >
            <span>
              {!isExamGateOpen
                ? "EXAMINATION ARENA LOCKED"
                : isNavigating
                  ? "VERIFYING HALL STATE..."
                  : "ENTER EXAMINATION HALL"}
            </span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </button>
        </div>
      </div>
    </div>
  );
}
