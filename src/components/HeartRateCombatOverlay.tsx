import React from 'react';
import { HeartRateZoneId } from '../utils/heartRateZones';

interface HeartRateCombatOverlayProps {
  active: boolean;
  zoneId: HeartRateZoneId;
  bpm: number;
  pctMaxHr: number;
  theme?: 'dark' | 'light';
  variant?: 'viewport' | 'hud';
}

/**
 * Heart Rate Combat Zone Overlay (Z4 Limiar Anaeróbico & Z5 VO2 Máx).
 * Applies a Neon Red color distortion, chromatic edge aberration, and cardiac-synced
 * pulse vignette while keeping central workout telemetry sharp and legible.
 */
export const HeartRateCombatOverlay: React.FC<HeartRateCombatOverlayProps> = ({
  active,
  zoneId,
  bpm,
  pctMaxHr,
  theme = 'dark',
  variant = 'viewport',
}) => {
  const isZone5 = zoneId === 5;
  const isLight = theme === 'light';

  // Sync pulse duration directly to live heart rate (e.g. 175 BPM -> ~0.68s two-beat cycle)
  const clampedBpm = Math.min(210, Math.max(120, bpm || 165));
  const pulseDurationSec = (60 / clampedBpm).toFixed(2);
  const intensity = isZone5
    ? Math.min(1, 0.72 + Math.max(0, pctMaxHr - 90) * 0.028)
    : Math.min(0.75, 0.42 + Math.max(0, pctMaxHr - 80) * 0.032);

  const pulseStyle = {
    '--hr-pulse-duration': `${pulseDurationSec}s`,
  } as React.CSSProperties;

  if (variant === 'viewport') {
    const outerCrimson = isLight
      ? `rgba(225, 29, 72, ${(intensity * 0.26).toFixed(3)})`
      : `rgba(255, 16, 64, ${(intensity * 0.36).toFixed(3)})`;
    const outerMagenta = isLight
      ? `rgba(239, 68, 68, ${(intensity * 0.16).toFixed(3)})`
      : `rgba(255, 0, 102, ${(intensity * 0.24).toFixed(3)})`;

    return (
      <div
        aria-hidden="true"
        style={pulseStyle}
        className={`fixed inset-0 z-30 pointer-events-none transition-opacity duration-300 overflow-hidden ${
          active ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Neon Red Peripheral Vignette synced to athlete BPM */}
        <div
          className="absolute inset-0 hud-combat-vignette-pulse"
          style={{
            background: `radial-gradient(ellipse at center, transparent ${
              isZone5 ? '46%' : '54%'
            }, ${outerMagenta} 82%, ${outerCrimson} 100%)`,
          }}
        />

        {/* Chromatic RGB color-distortion side rails (Neon Red / Hot Crimson split) */}
        <div
          className={`absolute inset-0 ${
            isZone5 ? 'hud-combat-chromatic-layer-z5' : 'hud-combat-chromatic-layer'
          }`}
          style={{
            background: isLight
              ? 'linear-gradient(90deg, rgba(255,0,51,0.16) 0%, transparent 10%, transparent 90%, rgba(255,0,102,0.16) 100%)'
              : 'linear-gradient(90deg, rgba(255,0,51,0.34) 0%, transparent 11%, transparent 89%, rgba(255,0,119,0.34) 100%)',
            mixBlendMode: isLight ? 'multiply' : 'screen',
          }}
        />

        {/* Subtle neon-red scanline texture confined to the edges */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255, 23, 68, 0.08) 0px, rgba(255, 23, 68, 0.08) 1px, transparent 1px, transparent 5px)',
            WebkitMaskImage:
              'radial-gradient(ellipse at center, transparent 56%, rgba(0,0,0,0.85) 100%)',
            maskImage:
              'radial-gradient(ellipse at center, transparent 56%, rgba(0,0,0,0.85) 100%)',
          }}
        />

        {/* Corner tactical Neon Red targeting brackets */}
        <div className="absolute top-4 left-4 w-7 h-7 border-t-2 border-l-2 border-rose-500/80 rounded-tl-md shadow-[0_0_12px_rgba(255,23,68,0.8)]" />
        <div className="absolute top-4 right-4 w-7 h-7 border-t-2 border-r-2 border-rose-500/80 rounded-tr-md shadow-[0_0_12px_rgba(255,23,68,0.8)]" />
        <div className="absolute bottom-4 left-4 w-7 h-7 border-b-2 border-l-2 border-rose-500/80 rounded-bl-md shadow-[0_0_12px_rgba(255,23,68,0.8)]" />
        <div className="absolute bottom-4 right-4 w-7 h-7 border-b-2 border-r-2 border-rose-500/80 rounded-br-md shadow-[0_0_12px_rgba(255,23,68,0.8)]" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      style={pulseStyle}
      className={`absolute inset-0 z-0 pointer-events-none overflow-hidden rounded-3xl transition-opacity duration-300 ${
        active ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Neon Red radial aura wash inside the HUD gauge card */}
      <div
        className="absolute inset-0 hud-combat-vignette-pulse"
        style={{
          background: isLight
            ? `radial-gradient(circle at 50% 35%, rgba(255, 23, 68, ${(intensity * 0.14).toFixed(3)}) 0%, rgba(225, 29, 72, ${(intensity * 0.08).toFixed(3)}) 55%, rgba(255, 0, 60, ${(intensity * 0.2).toFixed(3)}) 100%)`
            : `radial-gradient(circle at 50% 35%, rgba(255, 23, 68, ${(intensity * 0.22).toFixed(3)}) 0%, rgba(190, 18, 60, ${(intensity * 0.14).toFixed(3)}) 55%, rgba(255, 0, 60, ${(intensity * 0.34).toFixed(3)}) 100%)`,
        }}
      />

      {/* Chromatic aberration horizontal glitch layer */}
      <div
        className={`absolute inset-0 ${
          isZone5 ? 'hud-combat-chromatic-layer-z5' : 'hud-combat-chromatic-layer'
        }`}
        style={{
          background:
            'linear-gradient(125deg, rgba(255,0,51,0.18) 0%, transparent 32%, transparent 68%, rgba(255,0,128,0.22) 100%)',
          mixBlendMode: isLight ? 'multiply' : 'screen',
        }}
      />

      {/* Vertical sweeping Neon Red laser scan bar */}
      <div
        className="absolute inset-x-0 top-0 h-20 hud-combat-scan-bar"
        style={{
          background:
            'linear-gradient(180deg, transparent 0%, rgba(255, 23, 68, 0.22) 50%, rgba(255, 0, 85, 0.06) 80%, transparent 100%)',
        }}
      />

      {/* Fine crimson scanlines */}
      <div
        className="absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255, 23, 68, 0.1) 0px, rgba(255, 23, 68, 0.1) 1px, transparent 1px, transparent 4px)',
        }}
      />
    </div>
  );
};
