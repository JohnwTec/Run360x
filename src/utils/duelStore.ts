/**
 * Zero-cost local formatting utilities for 1v1 Duel Mode.
 * (All paid Firebase / Firestore real-time cloud room writes removed.)
 */

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `D-${suffix}`;
}

export function formatLapTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds - Math.floor(seconds)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatLapDelta(deltaSeconds: number): string {
  if (!Number.isFinite(deltaSeconds)) return '0.0s';
  if (Math.abs(deltaSeconds) < 0.05) return '0.0s';
  const sign = deltaSeconds < 0 ? '-' : '+';
  const abs = Math.abs(deltaSeconds);
  if (abs >= 60) {
    const m = Math.floor(abs / 60);
    const s = Math.floor(abs % 60);
    return `${sign}${m}:${String(s).padStart(2, '0')}`;
  }
  return `${sign}${abs.toFixed(1)}s`;
}

export function formatSeparationMeters(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}
