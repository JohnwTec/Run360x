import React, { useMemo, useState } from 'react';
import { Activity, Heart, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { UserProfile, WorkoutStats } from '../types';
import { formatPace } from '../utils/geo';
import { buildHeartRateZones, computeHeartRateTelemetry } from '../utils/heartRateZones';

interface HeartRateOverTimeChartProps {
  userProfile: UserProfile;
  theme?: 'dark' | 'light';
}

interface SessionCandidate {
  id: string;
  label: string;
  shortDate: string;
  title: string;
  durationMinutes: number;
  avgHrBpm: number;
  avgPaceMinKm: number;
  distanceKm: number;
  mode: 'longao' | 'tempo' | 'intervalado';
  sourceWorkout?: WorkoutStats;
}

interface HrTimePoint {
  timeLabel: string;
  minute: number;
  bpm: number;
  pctMaxHr: number;
  zoneCode: string;
  zoneName: string;
  paceLabel?: string;
}

interface SessionComparisonPoint {
  label: string;
  title: string;
  avgBpm: number;
  peakBpm: number;
  minBpm: number;
  distanceKm: number;
}

type ChartViewMode = 'session_timeline' | 'sessions_trend';

const FALLBACK_RECENT_SESSIONS: SessionCandidate[] = [
  {
    id: 'fallback-s1',
    label: 'Hoje · Ritmo Cruzeiro 5K',
    shortDate: 'Hoje',
    title: 'Ritmo Cruzeiro 5K',
    durationMinutes: 28,
    avgHrBpm: 155,
    avgPaceMinKm: 5.13,
    distanceKm: 5.42,
    mode: 'tempo',
  },
  {
    id: 'fallback-s2',
    label: 'Há 2 dias · Intervalado Sub-5',
    shortDate: 'Há 2d',
    title: 'Intervalado Sub-5',
    durationMinutes: 34,
    avgHrBpm: 164,
    avgPaceMinKm: 4.93,
    distanceKm: 6.8,
    mode: 'intervalado',
  },
  {
    id: 'fallback-s3',
    label: 'Há 4 dias · Base Aeróbica Parque',
    shortDate: 'Há 4d',
    title: 'Base Aeróbica Parque',
    durationMinutes: 44,
    avgHrBpm: 149,
    avgPaceMinKm: 5.37,
    distanceKm: 8.15,
    mode: 'longao',
  },
  {
    id: 'fallback-s4',
    label: 'Há 6 dias · Regenerativo Leve',
    shortDate: 'Há 6d',
    title: 'Regenerativo Leve',
    durationMinutes: 24,
    avgHrBpm: 138,
    avgPaceMinKm: 5.73,
    distanceKm: 4.2,
    mode: 'longao',
  },
];

function formatMinuteLabel(min: number): string {
  const wholeMin = Math.floor(min);
  const secs = Math.round((min - wholeMin) * 60);
  if (secs === 0 || secs === 60) {
    return `${secs === 60 ? wholeMin + 1 : wholeMin}m`;
  }
  return `${wholeMin}:${String(secs).padStart(2, '0')}`;
}

function getZoneForBpm(
  bpm: number,
  zones: ReturnType<typeof buildHeartRateZones>['zones'],
  maxHr: number
): { code: string; name: string; pctMaxHr: number } {
  const pctMaxHr = Math.min(100, Math.round((bpm / Math.max(1, maxHr)) * 100));
  const match =
    zones.find((z) => pctMaxHr >= z.minPct && pctMaxHr < z.maxPct) ||
    (pctMaxHr >= 90 ? zones[4] : zones[0]);
  return { code: match.code, name: match.name, pctMaxHr };
}

function buildSessionTimeline(
  session: SessionCandidate,
  athleteAge: number,
  zones: ReturnType<typeof buildHeartRateZones>['zones'],
  maxHr: number,
  restingHr: number
): HrTimePoint[] {
  const workout = session.sourceWorkout;
  const path = workout?.path || [];
  const durationSec = Math.max(180, workout?.durationSeconds || session.durationMinutes * 60);
  const targetPoints = 28;

  // Use real recorded path telemetry when sufficient moving samples exist
  if (workout && path.length >= 8) {
    const step = Math.max(1, Math.floor((path.length - 1) / (targetPoints - 1)));
    const sampled: HrTimePoint[] = [];

    for (let i = 0; i < path.length; i += step) {
      const pt = path[i];
      const progress = path.length > 1 ? i / (path.length - 1) : 0;
      const elapsedSec = Math.round(progress * durationSec);
      const tel = computeHeartRateTelemetry({
        athleteAge,
        currentPaceMinKm: pt.paceMinKm || session.avgPaceMinKm,
        currentSpeedKmh: pt.speedKmh || 60 / Math.max(2.5, session.avgPaceMinKm),
        isPaused: false,
        elapsedSeconds: elapsedSec,
        inclinePercent: workout.inclinePercent,
        venue: workout.venueType,
      });

      // Gentle warmup ramp over the first 12% of the session
      const warmupFactor = progress < 0.12 ? 0.84 + (progress / 0.12) * 0.16 : 1;
      const bpm = Math.max(
        restingHr + 25,
        Math.min(maxHr, Math.round(tel.currentBpm * warmupFactor))
      );
      const z = getZoneForBpm(bpm, zones, maxHr);

      sampled.push({
        timeLabel: formatMinuteLabel(elapsedSec / 60),
        minute: Number((elapsedSec / 60).toFixed(1)),
        bpm,
        pctMaxHr: z.pctMaxHr,
        zoneCode: z.code,
        zoneName: z.name,
        paceLabel:
          pt.paceMinKm && pt.paceMinKm > 2 && pt.paceMinKm < 16
            ? `${formatPace(pt.paceMinKm)} /km`
            : undefined,
      });
    }

    if (sampled.length >= 4) return sampled;
  }

  // Deterministic physiological curve calibrated to the session's avgHrBpm & workout mode
  const points: HrTimePoint[] = [];
  const totalMinutes = Math.max(10, Math.round(durationSec / 60));
  const baseHr = Math.max(restingHr + 35, Math.min(maxHr - 8, session.avgHrBpm));

  for (let i = 0; i < targetPoints; i++) {
    const t = i / (targetPoints - 1); // 0..1
    const minute = t * totalMinutes;
    let delta = 0;

    if (t < 0.14) {
      // Progressive warmup ramp
      const ramp = t / 0.14;
      delta = -24 * (1 - ramp);
    } else if (t > 0.9) {
      // Cooldown drop at end
      const cool = (t - 0.9) / 0.1;
      delta = session.mode === 'tempo' ? 6 - cool * 16 : -14 * cool;
    } else if (session.mode === 'intervalado') {
      // 4 structured high-intensity sprint peaks with active recoveries
      const cycle = Math.sin((t - 0.14) * Math.PI * 8);
      const drift = (t - 0.14) * 9;
      delta = cycle * 15 + drift;
    } else if (session.mode === 'tempo') {
      // Steady threshold climb with controlled finish push
      const drift = (t - 0.14) * 14;
      const wave = Math.sin(t * Math.PI * 5) * 3;
      delta = -2 + drift + wave;
    } else {
      // Aerobic endurance steady state with mild cardiac drift
      const drift = (t - 0.14) * 8;
      const wave = Math.sin(t * Math.PI * 4) * 3.5;
      delta = -3 + drift + wave;
    }

    const bpm = Math.max(restingHr + 25, Math.min(maxHr, Math.round(baseHr + delta)));
    const z = getZoneForBpm(bpm, zones, maxHr);

    points.push({
      timeLabel: formatMinuteLabel(minute),
      minute: Number(minute.toFixed(1)),
      bpm,
      pctMaxHr: z.pctMaxHr,
      zoneCode: z.code,
      zoneName: z.name,
      paceLabel: `${formatPace(session.avgPaceMinKm)} /km`,
    });
  }

  return points;
}

export const HeartRateOverTimeChart: React.FC<HeartRateOverTimeChartProps> = ({
  userProfile,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const athleteAge = userProfile.age || 28;
  const { maxHr, restingHr, zones } = useMemo(() => buildHeartRateZones(athleteAge), [athleteAge]);
  const z4ThresholdBpm = zones[3].minBpm; // 80% FC Máx (Limiar Anaeróbico)
  const z5ThresholdBpm = zones[4].minBpm; // 90% FC Máx (VO2 Máx)

  const sessions: SessionCandidate[] = useMemo(() => {
    const history = userProfile.history || [];
    if (history.length > 0) {
      return history.slice(0, 6).map((h, idx) => {
        const shortDate =
          h.timeOfDay && h.date
            ? `${h.date.split(',')[0].slice(0, 6)} · ${h.timeOfDay}`
            : `Sessão ${idx + 1}`;
        return {
          id: h.id,
          label: `${shortDate} · ${h.workoutTitle}`,
          shortDate: idx === 0 ? 'Última' : `S-${idx + 1}`,
          title: h.workoutTitle,
          durationMinutes: Math.max(5, Math.round(h.durationSeconds / 60)),
          avgHrBpm: Math.round(h.avgHeartRateBpm || 154),
          avgPaceMinKm: h.avgPaceMinKm || 5.3,
          distanceKm: Number((h.totalDistanceMeters / 1000).toFixed(2)),
          mode: h.workoutMode || 'tempo',
          sourceWorkout: h,
        };
      });
    }
    return FALLBACK_RECENT_SESSIONS;
  }, [userProfile.history]);

  const [viewMode, setViewMode] = useState<ChartViewMode>('session_timeline');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(sessions[0]?.id || '');

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || sessions[0],
    [sessions, selectedSessionId]
  );

  const timelineData = useMemo(() => {
    if (!activeSession) return [];
    return buildSessionTimeline(activeSession, athleteAge, zones, maxHr, restingHr);
  }, [activeSession, athleteAge, zones, maxHr, restingHr]);

  const comparisonData: SessionComparisonPoint[] = useMemo(() => {
    // Chronological order (oldest -> most recent)
    return [...sessions].reverse().map((s) => {
      const pts = buildSessionTimeline(s, athleteAge, zones, maxHr, restingHr);
      const bpms = pts.map((p) => p.bpm);
      const peakBpm = bpms.length > 0 ? Math.max(...bpms) : Math.min(maxHr, s.avgHrBpm + 14);
      const minBpm = bpms.length > 0 ? Math.min(...bpms) : Math.max(restingHr + 20, s.avgHrBpm - 22);
      const avgBpm =
        bpms.length > 0
          ? Math.round(bpms.reduce((acc, v) => acc + v, 0) / bpms.length)
          : s.avgHrBpm;
      return {
        label: s.shortDate,
        title: s.title,
        avgBpm,
        peakBpm,
        minBpm,
        distanceKm: s.distanceKm,
      };
    });
  }, [sessions, athleteAge, zones, maxHr, restingHr]);

  const summary = useMemo(() => {
    if (timelineData.length === 0) {
      return { avgBpm: 0, peakBpm: 0, minBpm: 0, avgZone: 'Z2', peakPct: 0 };
    }
    const bpms = timelineData.map((p) => p.bpm);
    const avgBpm = Math.round(bpms.reduce((acc, v) => acc + v, 0) / bpms.length);
    const peakBpm = Math.max(...bpms);
    const minBpm = Math.min(...bpms);
    const avgZone = getZoneForBpm(avgBpm, zones, maxHr).code;
    const peakPct = Math.min(100, Math.round((peakBpm / maxHr) * 100));
    return { avgBpm, peakBpm, minBpm, avgZone, peakPct };
  }, [timelineData, zones, maxHr]);

  const gridStroke = isLight ? '#e2e8f0' : '#1e293b';
  const axisTick = isLight ? '#64748b' : '#94a3b8';

  const yDomain: [number, number] = [
    Math.max(85, Math.floor((Math.min(summary.minBpm || 110, zones[0].minBpm) - 10) / 10) * 10),
    Math.min(215, Math.ceil((Math.max(summary.peakBpm || 175, maxHr) + 5) / 10) * 10),
  ];

  return (
    <div
      className={`p-5 rounded-2xl border space-y-4 ${
        isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
      }`}
    >
      {/* Header + Mode Switch */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-rose-500 animate-pulse shrink-0" />
            <h3 className="text-base font-bold">
              Frequência Cardíaca ao Longo do Tempo (Sessões Recentes)
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            {viewMode === 'session_timeline'
              ? `Curva de batimentos por minuto (bpm) durante ${activeSession?.title || 'a sessão'} com faixas de zona Z4/Z5 (FC Máx: ${maxHr} bpm)`
              : `Comparativo cronológico de FC média e pico nas últimas ${sessions.length} sessões registradas`}
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-1 p-1 rounded-xl border self-start md:self-auto ${
            isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
          }`}
        >
          <button
            type="button"
            onClick={() => setViewMode('session_timeline')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'session_timeline'
                ? isLight
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'bg-rose-500 text-white shadow-sm'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Por Sessão</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sessions_trend')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'sessions_trend'
                ? isLight
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'bg-rose-500 text-white shadow-sm'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Entre Sessões</span>
          </button>
        </div>
      </div>

      {/* Session Selector Chips (Timeline Mode) */}
      {viewMode === 'session_timeline' && (
        <div className="flex flex-wrap items-center gap-1.5">
          {sessions.map((s) => {
            const isSelected = activeSession?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSessionId(s.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-mono transition cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? isLight
                      ? 'bg-rose-500 border-rose-500 text-white font-bold shadow-sm'
                      : 'bg-rose-500/20 border-rose-400 text-rose-200 font-bold shadow-[0_0_14px_rgba(244,63,94,0.25)]'
                    : isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-950/70 hover:bg-slate-800 border-slate-800 text-slate-300'
                }`}
              >
                <span className="font-bold">{s.shortDate}</span>
                <span className="opacity-75 truncate max-w-[140px]">{s.title}</span>
                <span className="text-[10px] opacity-80">· {s.avgHrBpm} bpm</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Telemetry Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono">
        <div
          className={`p-3 rounded-xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
          }`}
        >
          <span className="text-[10px] uppercase text-slate-400 block">FC Média</span>
          <span className="text-lg font-black tabular-nums text-rose-500">
            {summary.avgBpm}{' '}
            <span className="text-[11px] font-semibold text-slate-400">bpm · {summary.avgZone}</span>
          </span>
        </div>

        <div
          className={`p-3 rounded-xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
          }`}
        >
          <span className="text-[10px] uppercase text-slate-400 block">Pico de FC</span>
          <span className="text-lg font-black tabular-nums text-amber-500">
            {summary.peakBpm}{' '}
            <span className="text-[11px] font-semibold text-slate-400">
              bpm ({summary.peakPct}%)
            </span>
          </span>
        </div>

        <div
          className={`p-3 rounded-xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
          }`}
        >
          <span className="text-[10px] uppercase text-slate-400 block">FC Mínima</span>
          <span className="text-lg font-black tabular-nums text-emerald-500">
            {summary.minBpm} <span className="text-[11px] font-semibold text-slate-400">bpm</span>
          </span>
        </div>

        <div
          className={`p-3 rounded-xl border ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
          }`}
        >
          <span className="text-[10px] uppercase text-slate-400 block">Limiar Z4 / FC Máx</span>
          <span className="text-lg font-black tabular-nums">
            {z4ThresholdBpm}{' '}
            <span className="text-[11px] font-semibold text-slate-400">/ {maxHr} bpm</span>
          </span>
        </div>
      </div>

      {/* Main Recharts Visualization */}
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {viewMode === 'session_timeline' ? (
            <AreaChart data={timelineData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="hrTimelineGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.48} />
                  <stop offset="60%" stopColor="#fb7185" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="timeLabel"
                tick={{ fill: axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={22}
              />
              <YAxis
                domain={yDomain}
                tick={{ fill: axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                unit=" bpm"
                width={62}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const pt = payload[0].payload as HrTimePoint;
                  return (
                    <div
                      className={`p-3 rounded-xl border text-xs font-mono shadow-lg space-y-1 ${
                        isLight
                          ? 'bg-white border-slate-200 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-slate-100'
                      }`}
                    >
                      <div className="font-bold text-slate-400">Tempo: {pt.timeLabel}</div>
                      <div className="text-sm font-black text-rose-500">
                        {pt.bpm} bpm{' '}
                        <span className="text-[11px] font-semibold text-amber-500">
                          ({pt.pctMaxHr}% FC Máx)
                        </span>
                      </div>
                      <div className="text-[11px]">
                        Zona: <strong>{pt.zoneCode}</strong> · {pt.zoneName}
                      </div>
                      {pt.paceLabel && (
                        <div className="text-[11px] text-cyan-400">Pace: {pt.paceLabel}</div>
                      )}
                    </div>
                  );
                }}
              />
              <ReferenceLine
                y={z5ThresholdBpm}
                stroke="#f43f5e"
                strokeDasharray="4 4"
                label={{
                  value: `Z5 VO2 (${z5ThresholdBpm})`,
                  position: 'insideTopRight',
                  fill: '#f43f5e',
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                y={z4ThresholdBpm}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                label={{
                  value: `Z4 Limiar (${z4ThresholdBpm})`,
                  position: 'insideTopRight',
                  fill: '#f59e0b',
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                y={summary.avgBpm}
                stroke={isLight ? '#0284c7' : '#22d3ee'}
                strokeDasharray="3 3"
                label={{
                  value: `Média ${summary.avgBpm}`,
                  position: 'insideBottomRight',
                  fill: isLight ? '#0284c7' : '#22d3ee',
                  fontSize: 10,
                }}
              />
              <Area
                type="monotone"
                dataKey="bpm"
                name="Frequência Cardíaca"
                stroke="#f43f5e"
                strokeWidth={2.75}
                fill="url(#hrTimelineGradient)"
                activeDot={{ r: 5, fill: '#f43f5e', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          ) : (
            <ComposedChart data={comparisonData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="hrAvgSessionGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={yDomain}
                tick={{ fill: axisTick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                unit=" bpm"
                width={62}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const pt = payload[0].payload as SessionComparisonPoint;
                  return (
                    <div
                      className={`p-3 rounded-xl border text-xs font-mono shadow-lg space-y-1 ${
                        isLight
                          ? 'bg-white border-slate-200 text-slate-900'
                          : 'bg-slate-950 border-slate-700 text-slate-100'
                      }`}
                    >
                      <div className="font-sans font-bold">{pt.title}</div>
                      <div className="text-rose-500 font-bold">FC Média: {pt.avgBpm} bpm</div>
                      <div className="text-amber-500 font-bold">Pico: {pt.peakBpm} bpm</div>
                      <div className="text-emerald-500">Mínima: {pt.minBpm} bpm</div>
                      <div className="text-slate-400">Distância: {pt.distanceKm.toFixed(2)} km</div>
                    </div>
                  );
                }}
              />
              <ReferenceLine
                y={z4ThresholdBpm}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                label={{
                  value: `Z4 (${z4ThresholdBpm})`,
                  position: 'insideTopRight',
                  fill: '#f59e0b',
                  fontSize: 10,
                }}
              />
              <Area
                type="monotone"
                dataKey="avgBpm"
                name="FC Média (bpm)"
                stroke="#f43f5e"
                strokeWidth={2.5}
                fill="url(#hrAvgSessionGrad)"
              />
              <Line
                type="monotone"
                dataKey="peakBpm"
                name="Pico FC (bpm)"
                stroke="#f59e0b"
                strokeWidth={2}
                strokeDasharray="4 3"
                dot={{ r: 4, fill: '#f59e0b' }}
              />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default HeartRateOverTimeChart;
