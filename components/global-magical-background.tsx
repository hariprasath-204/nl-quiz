"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

interface Particle {
  x: number;
  y: number;
  radius: number;
  baseRadius: number;
  vx: number;
  vy: number;
  alpha: number;
  maxAlpha: number;
  hue: number;
  glow: number;
  pulseSpeed: number;
  pulsePhase: number;
}

interface ShootingSpell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  alpha: number;
  color: string;
  active: boolean;
}

interface LightStamp {
  xPercent: number; // 0 to 100
  yPercent: number; // 0 to 100
  radius: number;
  rotation: number;
  rotSpeed: number;
  pulsePhase: number;
  pulseSpeed: number;
  hue: number;
  type: "crest" | "sigil";
}

export function GlobalMagicalBackground() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    // Mouse tracking for subtle interactive stardust
    const mouse = { x: -1000, y: -1000, isMoving: false };
    let mouseTimeout: any;

    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.isMoving = true;
      clearTimeout(mouseTimeout);
      mouseTimeout = setTimeout(() => {
        mouse.isMoving = false;
      }, 2000);
    };
    window.addEventListener("mousemove", handleMouseMove);

    // 1. Stardust & Embers
    const particleCount = Math.min(50, Math.floor((width * height) / 25000));
    const particles: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() * 2 + 1,
        baseRadius: Math.random() * 2 + 1,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -Math.random() * 0.6 - 0.2, // Drifting upwards
        alpha: Math.random() * 0.7 + 0.2,
        maxAlpha: Math.random() * 0.6 + 0.3,
        hue: Math.random() > 0.3 ? 45 : 38, // Warm gold & amber
        glow: Math.random() * 12 + 6,
        pulseSpeed: Math.random() * 0.03 + 0.015,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    // 2. Two Luminous Magical Light Stamps (Replacing all candles)
    // Stamp 1: Top-Left Hogwarts Crest Seal of Light
    // Stamp 2: Bottom-Right Celestial Sigil of Light
    const stamps: LightStamp[] = [
      {
        xPercent: 14,
        yPercent: 24,
        radius: 95,
        rotation: 0,
        rotSpeed: 0.0018, // Slow, elegant rotation
        pulsePhase: 0,
        pulseSpeed: 0.02,
        hue: 45, // Warm Hogwarts Gold
        type: "crest",
      },
      {
        xPercent: 86,
        yPercent: 76,
        radius: 110,
        rotation: Math.PI / 4,
        rotSpeed: -0.0015, // Counter-rotating
        pulsePhase: Math.PI,
        pulseSpeed: 0.018,
        hue: 42, // Rich Amber & Sun Gold
        type: "sigil",
      },
    ];

    // 3. Shooting Spells / Wand Light Streaks
    const spells: ShootingSpell[] = [
      { x: 0, y: 0, vx: 0, vy: 0, length: 0, alpha: 0, color: "#ffd700", active: false },
      { x: 0, y: 0, vx: 0, vy: 0, length: 0, alpha: 0, color: "#7dd3fc", active: false },
    ];

    let lastSpellTime = Date.now();

    const triggerSpell = () => {
      const spell = spells.find((s) => !s.active);
      if (!spell) return;

      const fromLeft = Math.random() > 0.5;
      spell.x = fromLeft ? -50 : width + 50;
      spell.y = Math.random() * (height * 0.5);
      const angle = fromLeft
        ? (Math.random() * 25 + 15) * (Math.PI / 180)
        : (Math.random() * 25 + 140) * (Math.PI / 180);
      const speed = Math.random() * 6 + 10;
      spell.vx = Math.cos(angle) * speed;
      spell.vy = Math.sin(angle) * speed;
      spell.length = Math.random() * 80 + 100;
      spell.alpha = 1;
      spell.color = Math.random() > 0.4 ? "#ffd700" : "#38bdf8";
      spell.active = true;
    };

    // 4. Rotating Ancient Hogwarts Runic Ward Wheel (Center background)
    let runeAngle = 0;

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // --- LAYER 1: Rotating Runic Ward Ring in Background Center ---
      const centerX = width / 2;
      const centerY = height / 2;
      const maxRadius = Math.min(width, height) * 0.42;

      runeAngle += 0.0012;

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(runeAngle);

      // Outer delicate runic dashed ring
      ctx.beginPath();
      ctx.arc(0, 0, maxRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(197, 160, 89, 0.07)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 12]);
      ctx.stroke();

      // Middle geometric ring
      ctx.beginPath();
      ctx.arc(0, 0, maxRadius * 0.78, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 215, 0, 0.05)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.stroke();

      // Inner faint ring
      ctx.beginPath();
      ctx.arc(0, 0, maxRadius * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(197, 160, 89, 0.04)";
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.stroke();

      // Radial runic spokes
      const spokeCount = 12;
      for (let s = 0; s < spokeCount; s++) {
        const spokeRad = (s * Math.PI * 2) / spokeCount;
        ctx.beginPath();
        ctx.moveTo(Math.cos(spokeRad) * (maxRadius * 0.56), Math.sin(spokeRad) * (maxRadius * 0.56));
        ctx.lineTo(Math.cos(spokeRad) * maxRadius, Math.sin(spokeRad) * maxRadius);
        ctx.strokeStyle = "rgba(197, 160, 89, 0.04)";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.save();
        ctx.translate(Math.cos(spokeRad) * maxRadius, Math.sin(spokeRad) * maxRadius);
        ctx.rotate(spokeRad + Math.PI / 4);
        ctx.fillStyle = "rgba(255, 215, 0, 0.1)";
        ctx.fillRect(-3, -3, 6, 6);
        ctx.restore();
      }

      ctx.restore();

      // --- LAYER 2: Two Luminous Magical Light Stamps (Replacing all candles) ---
      stamps.forEach((stamp) => {
        stamp.rotation += stamp.rotSpeed;
        stamp.pulsePhase += stamp.pulseSpeed;

        const pulse = Math.sin(stamp.pulsePhase) * 0.25 + 0.75; // 0.50 to 1.00
        const posX = (stamp.xPercent / 100) * width;
        const posY = (stamp.yPercent / 100) * height;
        const R = stamp.radius;

        ctx.save();
        ctx.translate(posX, posY);

        // A. Radiant Ambient Light Aura Halo
        const stampAura = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.55);
        stampAura.addColorStop(0, `hsla(${stamp.hue}, 95%, 65%, ${0.22 * pulse})`);
        stampAura.addColorStop(0.35, `hsla(${stamp.hue}, 90%, 55%, ${0.10 * pulse})`);
        stampAura.addColorStop(0.7, `hsla(${stamp.hue}, 85%, 45%, ${0.03 * pulse})`);
        stampAura.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.fillStyle = stampAura;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.55, 0, Math.PI * 2);
        ctx.fill();

        // B. Rotating Stamped Seal Elements
        ctx.rotate(stamp.rotation);

        // Outer Primary Stamp Border
        ctx.strokeStyle = `hsla(${stamp.hue}, 90%, 65%, ${0.35 * pulse})`;
        ctx.lineWidth = 2.2;
        ctx.shadowColor = `hsla(${stamp.hue}, 95%, 60%, ${0.45 * pulse})`;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.stroke();

        // Outer Decorative Dashed Ring
        ctx.strokeStyle = `hsla(${stamp.hue}, 85%, 70%, ${0.25 * pulse})`;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Outer Notched Radial Ticks (Stamped seal teeth)
        const tickCount = stamp.type === "crest" ? 24 : 16;
        for (let t = 0; t < tickCount; t++) {
          const tRad = (t * Math.PI * 2) / tickCount;
          const outerR = R * 0.98;
          const innerR = t % 2 === 0 ? R * 0.88 : R * 0.91;
          ctx.strokeStyle = `hsla(${stamp.hue}, 90%, 75%, ${0.28 * pulse})`;
          ctx.lineWidth = t % 2 === 0 ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(tRad) * innerR, Math.sin(tRad) * innerR);
          ctx.lineTo(Math.cos(tRad) * outerR, Math.sin(tRad) * outerR);
          ctx.stroke();
        }

        // Middle Concentric Ring
        ctx.strokeStyle = `hsla(${stamp.hue}, 90%, 65%, ${0.30 * pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.72, 0, Math.PI * 2);
        ctx.stroke();

        if (stamp.type === "crest") {
          // Inner 8-Pointed Star of Light & Cardinal Ray Stamp
          const points = 8;
          ctx.beginPath();
          for (let p = 0; p < points * 2; p++) {
            const rad = (p * Math.PI) / points;
            const dist = p % 2 === 0 ? R * 0.65 : R * 0.28;
            const px = Math.cos(rad) * dist;
            const py = Math.sin(rad) * dist;
            if (p === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `hsla(${stamp.hue}, 95%, 70%, ${0.38 * pulse})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Center Luminous Seal Core
          const coreGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, R * 0.25);
          coreGrad.addColorStop(0, `rgba(255, 255, 255, ${0.75 * pulse})`);
          coreGrad.addColorStop(0.4, `hsla(${stamp.hue}, 95%, 65%, ${0.45 * pulse})`);
          coreGrad.addColorStop(1, "rgba(255, 215, 0, 0)");
          ctx.fillStyle = coreGrad;
          ctx.beginPath();
          ctx.arc(0, 0, R * 0.25, 0, Math.PI * 2);
          ctx.fill();

          // Cardinal Diamonds on 4 quadrants
          for (let d = 0; d < 4; d++) {
            const dRad = (d * Math.PI) / 2;
            ctx.save();
            ctx.translate(Math.cos(dRad) * (R * 0.48), Math.sin(dRad) * (R * 0.48));
            ctx.rotate(dRad + Math.PI / 4);
            ctx.fillStyle = `hsla(${stamp.hue}, 95%, 80%, ${0.45 * pulse})`;
            ctx.fillRect(-3, -3, 6, 6);
            ctx.restore();
          }
        } else {
          // Celestial Sigil Stamp: Concentric Sacred Triangles & Radiant Core
          for (let tri = 0; tri < 2; tri++) {
            const triOffset = (tri * Math.PI) / 3;
            ctx.beginPath();
            for (let pt = 0; pt < 3; pt++) {
              const ptRad = triOffset + (pt * Math.PI * 2) / 3;
              const px = Math.cos(ptRad) * (R * 0.62);
              const py = Math.sin(ptRad) * (R * 0.62);
              if (pt === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.strokeStyle = `hsla(${stamp.hue}, 95%, 72%, ${0.34 * pulse})`;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }

          // Inner Hexagram Ring
          ctx.beginPath();
          ctx.arc(0, 0, R * 0.32, 0, Math.PI * 2);
          ctx.strokeStyle = `hsla(${stamp.hue}, 90%, 65%, ${0.30 * pulse})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Center Sunburst Beacon of Light
          const sigilCore = ctx.createRadialGradient(0, 0, 1, 0, 0, R * 0.22);
          sigilCore.addColorStop(0, `rgba(255, 255, 255, ${0.80 * pulse})`);
          sigilCore.addColorStop(0.45, `hsla(${stamp.hue}, 95%, 68%, ${0.40 * pulse})`);
          sigilCore.addColorStop(1, "rgba(255, 180, 0, 0)");
          ctx.fillStyle = sigilCore;
          ctx.beginPath();
          ctx.arc(0, 0, R * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      });

      // --- LAYER 3: Drifting Magical Stardust & Golden Embers ---
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.pulsePhase += p.pulseSpeed;

        const pulse = Math.sin(p.pulsePhase) * 0.3 + 0.7;
        const currentAlpha = p.alpha * pulse;

        // Wrap around viewport edges
        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.save();
        ctx.shadowBlur = p.glow;
        ctx.shadowColor = `hsla(${p.hue}, 90%, 65%, ${currentAlpha})`;
        ctx.fillStyle = `hsla(${p.hue}, 95%, 75%, ${currentAlpha})`;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // --- LAYER 4: Interactive Mouse Stardust Follower ---
      if (mouse.isMoving && mouse.x > 0 && mouse.y > 0) {
        ctx.save();
        const cursorGlow = ctx.createRadialGradient(
          mouse.x,
          mouse.y,
          0,
          mouse.x,
          mouse.y,
          90
        );
        cursorGlow.addColorStop(0, "rgba(255, 215, 0, 0.12)");
        cursorGlow.addColorStop(0.5, "rgba(197, 160, 89, 0.04)");
        cursorGlow.addColorStop(1, "rgba(255, 215, 0, 0)");
        ctx.fillStyle = cursorGlow;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 90, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // --- LAYER 5: Shooting Wand Spells (Occasional Streaks) ---
      const currentTime = Date.now();
      if (currentTime - lastSpellTime > 4500 && Math.random() < 0.02) {
        triggerSpell();
        lastSpellTime = currentTime;
      }

      spells.forEach((s) => {
        if (!s.active) return;

        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= 0.012;

        if (s.alpha <= 0 || s.x < -150 || s.x > width + 150 || s.y > height + 150) {
          s.active = false;
          return;
        }

        ctx.save();
        const headX = s.x;
        const headY = s.y;
        const tailX = s.x - (s.vx / 10) * s.length;
        const tailY = s.y - (s.vy / 10) * s.length;

        const grad = ctx.createLinearGradient(headX, headY, tailX, tailY);
        grad.addColorStop(0, `${s.color}`);
        grad.addColorStop(0.3, `${s.color}88`);
        grad.addColorStop(1, "transparent");

        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.2;
        ctx.shadowBlur = 12;
        ctx.shadowColor = s.color;
        ctx.lineCap = "round";

        ctx.beginPath();
        ctx.moveTo(headX, headY);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        // Glowing Star at tip
        ctx.fillStyle = "#ffffff";
        ctx.shadowBlur = 15;
        ctx.shadowColor = s.color;
        ctx.beginPath();
        ctx.arc(headX, headY, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      });

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      clearTimeout(mouseTimeout);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {/* Deep Hogwarts Cosmic Gradient Backdrop */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(26,35,60,0.45)_0%,rgba(10,13,22,0.85)_50%,#040508_100%)]" />

      {/* HTML5 Magical Canvas (Light Stamps, Runes, Stardust, Shooting Spells) */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      {/* Subtle Enchanted Vignette Overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#06070a]/60 via-transparent to-[#06070a]/80" />
    </div>
  );
}
