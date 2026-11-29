import React from 'react';
import { AlertTriangle, Heart, ShieldAlert, X } from 'lucide-react';
import { HeartRateTelemetry } from '../utils/heartRateZones';

interface HrZoneAlertOverlayProps {
  /** True whenever the athlete is in Heart Rate Zone 4 or Zone 5 during an active, unlocked workout */
  active: boolean;
  /** Controls visibility of the top notification toast (defaults to true when active) */
  showNotification?: boolean;
  telemetry: HeartRateTelemetry;
  theme?: 'dark' | 'light';
  onDismiss?: () => void;
}

/**
 * Visual 'HR Zone Alert' overlay for WorkoutHUD.
 * When the athlete enters Heart Rate Zone 4 (Anaerobic Threshold) or Zone 5 (VO2 Max):
 * 1. Pulses a cardiac-synced neon warning border around the entire interface perimeter.
 * 2. Displays a floating Zone 4/5 warning notification card animated with `hud-combat-neon-card-z5`.
 */
export const HrZoneAlertOverlay: React.FC<HrZoneAlertOverlayProps> = ({
  active,
  showNotification = true,
  telemetry,
  theme = 'dark',
  onDismiss,
}) => {
  if (!active) return null;

  const isZone5 = telemetry.activeZone.id === 5;
  const isLight = theme === 'light';
  const clampedBpm = Math.min(210, Math.max(120, telemetry.currentBpm || 165));
  const pulseDurationSec = (60 / clampedBpm).toFixed(2);
  const redlinePct = Math.min(100, Math.max(0, Math.round(((telemetry.pctMaxHr - 80) / 20) * 100)));

  const pulseStyle = {
    '--hr-pulse-duration': `${pulseDurationSec}s`,
  } as React.CSSProperties;

  return (
    <>
      {/* Full-Interface Pulsing Warning Border Frame (stays active throughout Zone 4 & Zone 5) */}
      <div
        aria-hidden="true"
        style={pulseStyle}
        className="fixed inset-0 z-30 pointer-events-none p-1.5 sm:p-2"
      >
        <div
          className={`w-full h-full rounded-2xl border-2 sm:border-[3px] transition-colors duration-300 ${
            isZone5
              ? 'border-rose-500/90 hud-combat-neon-card-z5'
              : 'border-amber-500/85 hud-combat-neon-card'
          }`}
          style={{
            boxShadow: isZone5
              ? 'inset 0 0 36px rgba(244, 63, 94, 0.35), 0 0 28px rgba(244, 63, 94, 0.55)'
              : 'inset 0 0 26px rgba(245, 158, 11, 0.25), 0 0 20px rgba(244, 63, 94, 0.38)',
          }}
        />
      </div>

      {/* Floating Zone 4/5 Entry Warning Notification */}
      {showNotification && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-lg pointer-events-none px-1"
        >
          <div
            style={pulseStyle}
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border-2 p-3.5 sm:p-4 backdrop-blur-xl transition-all duration-300 hud-combat-neon-card-z5 ${
              isZone5
                ? isLight
                  ? 'bg-rose-950/95 border-rose-400 text-white'
                  : 'bg-slate-950/95 border-rose-500 text-white'
                : isLight
                  ? 'bg-slate-900/95 border-amber-400 text-white'
                  : 'bg-slate-950/92 border-rose-500/80 text-white'
            }`}
          >
            {/* Subtle sweeping crimson radar scan bar */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-14 pointer-events-none hud-combat-scan-bar"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(255, 23, 68, 0.24) 50%, transparent 100%)',
              }}
            />

            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                    isZone5
                      ? 'bg-rose-500/25 border-rose-400/70 text-rose-300'
                      : 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                  }`}
                >
                  {isZone5 ? (
                    <ShieldAlert className="w-6 h-6 animate-pulse" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 animate-pulse" />
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-black uppercase tracking-wider border ${
                        isZone5
                          ? 'bg-rose-500 text-white border-rose-300'
                          : 'bg-amber-500 text-slate-950 border-amber-300'
                      }`}
                    >
                      HR ZONE ALERT · {telemetry.activeZone.code}
                    </span>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-200/90">
                      {telemetry.activeZone.name}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span
                      className={`font-mono text-2xl sm:text-3xl font-black tabular-nums leading-none flex items-center gap-1.5 ${
                        isZone5
                          ? 'text-rose-400 hud-combat-chromatic-text-z5'
                          : 'text-amber-300 hud-combat-chromatic-text'
                      }`}
                    >
                      <Heart className="w-5 h-5 fill-current animate-ping" />
                      {telemetry.currentBpm}
                      <span className="text-xs font-bold uppercase text-rose-200/80">BPM</span>
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-300 tabular-nums">
                      {telemetry.pctMaxHr}% FC Máx ({telemetry.maxHr} bpm)
                    </span>
                  </div>

                  <p className="text-[11px] font-mono text-rose-100/90 leading-snug">
                    {isZone5
                      ? 'Zona crítica VO2 Máx atingida! Controle a respiração e reduza o ritmo se sentir fadiga extrema.'
                      : telemetry.cue}
                  </p>
                </div>
              </div>

              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Dispensar notificação de alerta de zona cardíaca"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Zone 4 -> Zone 5 Redline Intensity Meter */}
            <div className="relative z-10 mt-2.5 pt-2 border-t border-white/10 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono text-rose-200/80">
                <span>Z4 LIMIAR (80%)</span>
                <span className="font-bold text-white">
                  {isZone5 ? 'REDLINE VO2 MÁX' : 'ALTA INTENSIDADE'}
                </span>
                <span>Z5 MÁX (100%)</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isZone5
                      ? 'bg-gradient-to-r from-amber-400 via-rose-500 to-fuchsia-500'
                      : 'bg-gradient-to-r from-amber-400 to-rose-500'
                  }`}
                  style={{ width: `${Math.max(8, redlinePct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default HrZoneAlertOverlay;
