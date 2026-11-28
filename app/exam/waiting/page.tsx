"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { siteConfig } from "@/config/site";
import {
  Clock,
  Users,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Play,
  Hourglass,
  Sparkles,
  RefreshCw,
  LogOut,
  Crown,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ExamWaitingPage() {
  const router = useRouter();
  const [team, setTeam] = useState<any>(null);
  const [eventStatus, setEventStatus] = useState<string>("ready_to_start");
  const [durationMinutes, setDurationMinutes] = useState<number>(120);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState<boolean>(false);

  useEffect(() => {
    const teamId = sessionStorage.getItem("debugging_team_id") || localStorage.getItem("debugging_team_id");
    const token = sessionStorage.getItem("debugging_session_token") || localStorage.getItem("debugging_session_token");

    if (!teamId || !token) {
      router.push("/login");
      return;
    }

    // Load team details
    fetch("/api/auth/verify-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, token }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.team) {
          setTeam(data.team);
        } else if (data.code === "INVALID_TOKEN") {
          router.push("/login");
        }
      })
      .catch(() => {});

    // Status polling check
    const checkEventStatus = async () => {
      try {
        const res = await fetch(`/api/exam/status?teamId=${teamId}`);
        const data = await res.json();
        if (data.success) {
          setEventStatus(data.eventStatus);
          if (data.durationMinutes) {
            setDurationMinutes(data.durationMinutes);
          }

          if (data.isLive) {
            setIsStarting(true);
            setTimeout(() => {
              router.push("/exam");
            }, 1200);
          } else if (data.isEnded) {
            router.push("/exam/ended");
          }
        }
      } catch (e) {
        console.warn("Event status check error:", e);
      }
    };

    checkEventStatus();
    const interval = setInterval(checkEventStatus, 2500);

    return () => clearInterval(interval);
  }, [router]);

  const handleManualCheck = async () => {
    setIsChecking(true);
    try {
      const teamId = sessionStorage.getItem("debugging_team_id") || localStorage.getItem("debugging_team_id");
      const res = await fetch(`/api/exam/status?teamId=${teamId}`);
      const data = await res.json();
      if (data.success) {
        setEventStatus(data.eventStatus);
        if (data.isLive) {
          setIsStarting(true);
          router.push("/exam");
        } else if (data.isEnded) {
          router.push("/exam/ended");
        }
      }
    } finally {
      setTimeout(() => setIsChecking(false), 500);
    }
  };

  return (
    <div className="min-h-screen bg-[#06070a] text-slate-200 flex flex-col justify-between py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background ambient gold aura */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-[#ffd700]/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-3xl mx-auto w-full space-y-8 relative z-10">
        {/* Floating character / Icon */}
        <div className="text-center space-y-3">
          <div className="relative w-28 h-36 mx-auto [animation:candleFloat_5s_ease-in-out_infinite]">
            <Image
              src="/hp-assets/hermione-chibi.png"
              alt="Awaiting Signal"
              fill
              sizes="112px"
              priority
              className="object-contain drop-shadow-[0_0_25px_rgba(255,215,0,0.5)]"
            />
          </div>

          <div className="ww-category-badge">✦ THE GREAT AWAITING CHAMBER ✦</div>
          <h1 className="text-2xl sm:text-4xl font-cinzel font-extrabold text-[#ffd700] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
            Waiting for Event to Start
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto font-sans leading-relaxed">
            The examination hall is currently locked. The synchronized quiz arena will launch automatically the moment the Event Administrator starts the event.
          </p>
        </div>

        {/* Live Status Card */}
        <div className="ww-card p-6 sm:p-8 text-center space-y-5 border-2 border-[#c5a059]/40 shadow-[0_0_35px_rgba(255,215,0,0.15)]">
          {isStarting ? (
            <div className="space-y-3 animate-pulse">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center mx-auto">
                <Play className="w-8 h-8 fill-current animate-ping" />
              </div>
              <h2 className="font-cinzel text-xl font-bold text-emerald-400">
                EVENT COMMENCED!
              </h2>
              <p className="text-xs text-slate-300 font-sans">
                Transporting your squad into the secure examination arena...
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-3">
                <span className="relative flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-amber-500"></span>
                </span>
                <span className="font-cinzel text-sm sm:text-base font-bold text-[#ffd700] tracking-wider uppercase">
                  Awaiting Administrator Signal
                </span>
              </div>

              <div className="p-4 rounded-xl bg-[#0c0e15] border border-[#c5a059]/30 flex flex-col sm:flex-row items-center justify-around gap-4 text-xs font-mono">
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-sans">CURRENT STATE</span>
                  <span className="text-amber-400 font-bold uppercase">{eventStatus.replace(/_/g, " ")}</span>
                </div>
                <div className="hidden sm:block w-px h-8 bg-slate-800" />
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-sans">SYNCHRONIZED DURATION</span>
                  <span className="text-[#ffd700] font-bold">{durationMinutes} MINUTES</span>
                </div>
                <div className="hidden sm:block w-px h-8 bg-slate-800" />
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[11px] font-sans">ARENA DISPATCH</span>
                  <span className="text-emerald-400 font-bold">AUTOMATIC AUTO-LAUNCH</span>
                </div>
              </div>

              <p className="text-xs text-slate-400 font-sans">
                Please remain on this page. Do not close or refresh your browser. All registered teams will enter the arena simultaneously.
              </p>
            </div>
          )}

          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleManualCheck}
              disabled={isChecking || isStarting}
              className="btn-ww-secondary !py-2.5 !px-5 rounded text-xs font-cinzel flex items-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? "animate-spin" : ""}`} />
              <span>{isChecking ? "Checking Status..." : "Check Status"}</span>
            </button>
          </div>
        </div>

        {/* Squad Details Card */}
        {team && (
          <div className="ww-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#c5a059]/20 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#ffd700]" />
                <h3 className="font-cinzel text-sm font-bold text-[#ffd700]">
                  Squad Roster ({team.id})
                </h3>
              </div>
              <span className="text-xs text-slate-400 font-sans">{team.teamName}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {team.members?.map((m: any, idx: number) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg bg-[#0c0e15] border border-[#c5a059]/20 flex flex-col justify-center space-y-1"
                >
                  <span className="font-cinzel font-bold text-slate-200 block truncate flex items-center gap-1.5 text-xs sm:text-sm">
                    {m.name}
                    {m.isLeader && <Crown className="w-3.5 h-3.5 text-[#ffd700] shrink-0" />}
                  </span>
                  <span className="text-slate-400 font-mono text-[11px] sm:text-xs block">
                    {m.registerNumber}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Back Link */}
        <div className="text-center pt-2">
          <Link href="/dashboard" className="text-xs text-slate-400 hover:text-[#ffd700] font-sans transition-colors">
            ← Return to Squad Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
