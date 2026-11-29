import { TrainingLevel, WorkoutStats } from '../types';
import { formatPace } from './geo';
import { buildHeartRateZones, computeHeartRateTelemetry, HeartRateZoneId } from './heartRateZones';

export type CoachFeedbackSeverity = 'positive' | 'info' | 'warning' | 'critical';
export type CoachOverallRating = 'excelente' | 'bom' | 'atencao' | 'alerta';
export type SplitTrend = 'negative' | 'even' | 'positive' | 'irregular';

export interface CoachDiagnosticItem {
  id: string;
  category: 'pace' | 'heart_rate' | 'strategy' | 'recovery';
  severity: CoachFeedbackSeverity;
  title: string;
  metricBadge: string;
  detail: string;
}

export interface CoachDebriefReport {
  overallRating: CoachOverallRating;
  ratingLabel: string;
  headline: string;
  summaryMessage: string;
  spokenSummary: string;
  nextSessionAction: string;
  diagnostics: CoachDiagnosticItem[];
  metrics: {
    paceStdDevSec: number;
    paceCvPct: number;
    targetPaceMinKm: number;
    paceDeltaSec: number;
    avgHrBpm: number;
    maxHrBpm: number;
    pctMaxHr: number;
    hrZoneId: HeartRateZoneId;
    hrZoneCode: string;
    hrZoneName: string;
    highHrZoneSharePct: number;
    splitTrend: SplitTrend;
  };
}

export interface AnalyzeWorkoutParams {
  stats: WorkoutStats;
  level: TrainingLevel;
  athleteName?: string;
  athleteAge?: number;
  borgPse?: number;
}

function getAverageTargetPace(level: TrainingLevel): number {
  const valid = (level.intervals || [])
    .map((i) => i.targetPaceMinKm)
    .filter((p) => Number.isFinite(p) && p > 0 && p < 20);
  if (valid.length === 0) return 5.5;
  return valid.reduce((acc, p) => acc + p, 0) / valid.length;
}

function collectPaceSamplesMinKm(stats: WorkoutStats): number[] {
  const fromPath = (stats.path || [])
    .filter((p) => Number.isFinite(p.paceMinKm) && p.paceMinKm >= 2.2 && p.paceMinKm <= 16 && (p.speedKmh ?? 0) >= 3)
    .map((p) => p.paceMinKm);

  if (fromPath.length >= 6) return fromPath;

  const fromSplits = (stats.splits || [])
    .filter((s) => Number.isFinite(s.paceMinKm) && s.paceMinKm >= 2.2 && s.paceMinKm <= 16)
    .map((s) => s.paceMinKm);

  return fromSplits;
}

function computeMeanAndStdDev(values: number[]): { mean: number; stdDev: number } {
  if (values.length === 0) return { mean: 0, stdDev: 0 };
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  if (values.length < 2) return { mean, stdDev: 0 };
  const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
  return { mean, stdDev: Math.sqrt(variance) };
}

/**
 * Analyzes completed workout telemetry (pace regularity, split trend, heart-rate zones,
 * target adherence, and perceived exertion) to produce a personalized Coach debrief report.
 */
export function analyzeWorkoutForCoachDebrief({
  stats,
  level,
  athleteName,
  athleteAge = 28,
  borgPse,
}: AnalyzeWorkoutParams): CoachDebriefReport {
  const firstName = (athleteName || '').trim().split(/\s+/)[0] || 'Atleta';
  const targetPaceMinKm = getAverageTargetPace(level);
  const avgPaceMinKm =
    Number.isFinite(stats.avgPaceMinKm) && stats.avgPaceMinKm > 0 && stats.avgPaceMinKm < 25
      ? stats.avgPaceMinKm
      : targetPaceMinKm;
  const paceDeltaSec = Math.round((avgPaceMinKm - targetPaceMinKm) * 60);

  // 1. Pace Consistency & Split Fade Analysis
  const paceSamples = collectPaceSamplesMinKm(stats);
  let paceStdDevSec = 0;
  let paceCvPct = 0;
  let splitTrend: SplitTrend = 'even';
  let halfDiffSec = 0;

  if (paceSamples.length >= 2) {
    const { mean, stdDev } = computeMeanAndStdDev(paceSamples);
    paceStdDevSec = Math.round(stdDev * 60);
    paceCvPct = mean > 0 ? Math.round((stdDev / mean) * 100) : 0;

    const mid = Math.floor(paceSamples.length / 2);
    const firstHalfAvg =
      paceSamples.slice(0, mid).reduce((acc, v) => acc + v, 0) / Math.max(1, mid);
    const secondHalfAvg =
      paceSamples.slice(mid).reduce((acc, v) => acc + v, 0) / Math.max(1, paceSamples.length - mid);
    halfDiffSec = Math.round((secondHalfAvg - firstHalfAvg) * 60); // positive = slowed down in 2nd half

    const isIntervalSession = stats.workoutMode === 'intervalado';
    const irregularCvThreshold = isIntervalSession ? 19 : 11;
    const irregularStdThreshold = isIntervalSession ? 48 : 30;

    if (paceCvPct >= irregularCvThreshold || paceStdDevSec >= irregularStdThreshold) {
      splitTrend = 'irregular';
    } else if (halfDiffSec >= 18) {
      splitTrend = 'positive';
    } else if (halfDiffSec <= -12) {
      splitTrend = 'negative';
    } else {
      splitTrend = 'even';
    }
  }

  // 2. Heart Rate Zone Analysis (Tanaka Max HR)
  const { maxHr, zones } = buildHeartRateZones(athleteAge);
  const avgHrBpm = Math.max(85, Math.min(maxHr, Math.round(stats.avgHeartRateBpm || 150)));
  const pctMaxHr = Math.min(100, Math.round((avgHrBpm / maxHr) * 100));
  const activeHrZone =
    zones.find((z) => pctMaxHr >= z.minPct && pctMaxHr < z.maxPct) ||
    (pctMaxHr >= 90 ? zones[4] : zones[0]);

  // Estimate percentage of session spent in high cardiac zones (Z4/Z5) from path telemetry
  let highHrZoneSharePct = activeHrZone.id >= 4 ? (activeHrZone.id === 5 ? 78 : 55) : 12;
  const movingPoints = (stats.path || []).filter((p) => (p.speedKmh ?? 0) >= 3);
  if (movingPoints.length >= 6) {
    const stride = Math.max(1, Math.floor(movingPoints.length / 60));
    let sampled = 0;
    let highCount = 0;
    for (let i = 0; i < movingPoints.length; i += stride) {
      const pt = movingPoints[i];
      const elapsedAtPt = Math.round((i / movingPoints.length) * stats.durationSeconds);
      const tel = computeHeartRateTelemetry({
        athleteAge,
        currentPaceMinKm: pt.paceMinKm || avgPaceMinKm,
        currentSpeedKmh: pt.speedKmh || 60 / avgPaceMinKm,
        isPaused: false,
        elapsedSeconds: elapsedAtPt,
        inclinePercent: stats.inclinePercent,
        venue: stats.venueType,
      });
      sampled += 1;
      if (tel.activeZone.id >= 4) highCount += 1;
    }
    if (sampled > 0) {
      highHrZoneSharePct = Math.round((highCount / sampled) * 100);
    }
  }

  const isVeryHighHr =
    activeHrZone.id === 5 ||
    (activeHrZone.id === 4 && (stats.workoutMode === 'longao' || highHrZoneSharePct >= 50)) ||
    highHrZoneSharePct >= 60;
  const isElevatedHrForLongRun = stats.workoutMode === 'longao' && activeHrZone.id >= 4;
  const isIrregularPace = splitTrend === 'irregular';
  const isLateFade = splitTrend === 'positive';
  const isNegativeSplit = splitTrend === 'negative';

  const distanceKm = stats.totalDistanceMeters / 1000;
  const targetDistanceKm = Math.max(0.5, level.targetDistanceKm || 3);
  const distanceCompletionPct = Math.round((distanceKm / targetDistanceKm) * 100);
  const isHighExertion = typeof borgPse === 'number' && borgPse >= 8;

  // 3. Build Diagnostic Cards
  const diagnostics: CoachDiagnosticItem[] = [];

  // Pace diagnostic
  if (isIrregularPace) {
    diagnostics.push({
      id: 'pace-irregular',
      category: 'pace',
      severity: 'warning',
      title: 'Ritmo Irregular Detectado',
      metricBadge: `±${paceStdDevSec}s/km · CV ${paceCvPct}%`,
      detail: `Houve oscilações frequentes de velocidade ao longo do percurso (variação de ${paceStdDevSec}s/km). Tente travar a cadência entre 172–180 ppm nos primeiros quilômetros para economizar glicogênio.`,
    });
  } else if (isLateFade) {
    diagnostics.push({
      id: 'pace-fade',
      category: 'pace',
      severity: 'warning',
      title: 'Queda de Ritmo na 2ª Metade',
      metricBadge: `+${halfDiffSec}s/km no final`,
      detail: `A segunda metade ficou ${halfDiffSec}s/km mais lenta que o início. Largar 10–15s/km mais conservador no primeiro quilômetro ajuda a sustentar a velocidade até o fechamento.`,
    });
  } else if (isNegativeSplit) {
    diagnostics.push({
      id: 'pace-negative-split',
      category: 'pace',
      severity: 'positive',
      title: 'Negative Split de Elite',
      metricBadge: `${halfDiffSec}s/km mais rápido`,
      detail: `Excelente gestão de energia: você fechou a segunda metade ${Math.abs(halfDiffSec)}s/km mais rápido do que começou, sinal claro de boa reserva aeróbica.`,
    });
  } else {
    diagnostics.push({
      id: 'pace-consistent',
      category: 'pace',
      severity: 'positive',
      title: 'Ritmo Estável e Controlado',
      metricBadge: paceSamples.length >= 2 ? `±${paceStdDevSec}s/km` : `${formatPace(avgPaceMinKm)} /km`,
      detail: `Boa constância de passada com pace médio de ${formatPace(avgPaceMinKm)} /km ${
        Math.abs(paceDeltaSec) <= 12
          ? '(cravado na meta da missão).'
          : paceDeltaSec < 0
            ? `(${Math.abs(paceDeltaSec)}s/km mais forte que a meta).`
            : `(${paceDeltaSec}s/km acima da meta da missão).`
      }`,
    });
  }

  // Heart rate diagnostic
  if (isVeryHighHr) {
    diagnostics.push({
      id: 'hr-very-high',
      category: 'heart_rate',
      severity: 'critical',
      title: isElevatedHrForLongRun
        ? 'Zona Cardíaca Muito Alta para Longão'
        : 'Estresse Cardiovascular Elevado (Z4/Z5)',
      metricBadge: `${avgHrBpm} bpm · ${pctMaxHr}% FC Máx (${activeHrZone.code})`,
      detail: `Sua média cardíaca atingiu ${avgHrBpm} bpm (${activeHrZone.code} - ${activeHrZone.name}), com ~${highHrZoneSharePct}% do treino em zonas de limiar/VO2 máx. Reduzir o ritmo em 20–30s/km nos treinos contínuos evita fadiga acumulada.`,
    });
  } else if (activeHrZone.id === 4) {
    diagnostics.push({
      id: 'hr-threshold',
      category: 'heart_rate',
      severity: 'info',
      title: 'Estímulo Forte em Limiar Anaeróbico',
      metricBadge: `${avgHrBpm} bpm · ${activeHrZone.code} (${pctMaxHr}%)`,
      detail: `Treino bem posicionado na faixa de limiar (${activeHrZone.minBpm}–${activeHrZone.maxBpm} bpm), excelente para elevar sua velocidade sustentável — lembre-se de alternar com sessões leves em Z2.`,
    });
  } else {
    diagnostics.push({
      id: 'hr-aerobic',
      category: 'heart_rate',
      severity: 'positive',
      title: 'Eficiência Cardíaca em Zona Aeróbica',
      metricBadge: `${avgHrBpm} bpm · ${activeHrZone.code} (${pctMaxHr}%)`,
      detail: `Frequência cardíaca bem controlada em ${activeHrZone.code} (${activeHrZone.name}), fortalecendo a base aeróbica com baixo risco de sobrecarga articular e sistêmica.`,
    });
  }

  // Strategy / Target / Perceived Effort diagnostic
  if (isHighExertion) {
    diagnostics.push({
      id: 'recovery-borg',
      category: 'recovery',
      severity: 'critical',
      title: 'Carga Percebida Exaustiva (PSE Alta)',
      metricBadge: `Borg ${borgPse}/10`,
      detail: `Combinando seu esforço percebido (${borgPse}/10) com a carga cardíaca (${activeHrZone.code}), priorize 24–48h de recuperação ativa, sono de qualidade e reposição de eletrólitos.`,
    });
  } else if (distanceCompletionPct < 80) {
    diagnostics.push({
      id: 'strategy-volume',
      category: 'strategy',
      severity: 'info',
      title: 'Volume Abaixo da Meta da Missão',
      metricBadge: `${distanceKm.toFixed(2)} / ${targetDistanceKm.toFixed(1)} km`,
      detail: `Você completou ${distanceCompletionPct}% da distância alvo. Na próxima tentativa, comece em um ritmo 15s/km mais leve para concluir 100% do trajeto com folga.`,
    });
  } else {
    diagnostics.push({
      id: 'strategy-complete',
      category: 'strategy',
      severity: 'positive',
      title: stats.ghostDefeated ? 'Meta Cumprida & Fantasma Superado' : 'Meta de Distância Cumprida',
      metricBadge: `${distanceKm.toFixed(2)} km · Pico ${stats.maxSpeedKmh.toFixed(1)} km/h`,
      detail: stats.ghostDefeated
        ? `Você completou ${distanceCompletionPct}% da distância planejada, atingiu ${stats.maxSpeedKmh.toFixed(1)} km/h de pico e superou o Corredor Fantasma.`
        : `Você concluiu ${distanceCompletionPct}% da meta com velocidade máxima de ${stats.maxSpeedKmh.toFixed(1)} km/h. Um leve ajuste de ritmo já permite vencer o Corredor Fantasma.`,
    });
  }

  // 4. Overall Rating, Headline, Personalized Narrative & Next Step
  let overallRating: CoachOverallRating = 'bom';
  let ratingLabel = 'BOM DESEMPENHO';
  let headline = '';
  let nextSessionAction = '';

  const z2 = zones[1]; // Z2 Aeróbica

  if ((isVeryHighHr && (isIrregularPace || isHighExertion)) || (isHighExertion && activeHrZone.id >= 4)) {
    overallRating = 'alerta';
    ratingLabel = 'ALERTA DE CARGA';
    headline = isIrregularPace
      ? 'Atenção: Zonas Cardíacas Muito Altas e Ritmo Irregular'
      : 'Alerta de Intensidade Elevada: Priorize Recuperação';
    nextSessionAction = `Próximo treino: 25–35 min de corrida leve regenerativa em ${z2.code} (${z2.minBpm}–${z2.maxBpm} bpm), evitando acelerações bruscas.`;
  } else if (isVeryHighHr || isIrregularPace || isLateFade) {
    overallRating = 'atencao';
    ratingLabel = 'PONTO DE ATENÇÃO';
    if (isVeryHighHr) {
      headline = 'Zona Cardíaca Muito Alta — Dose Melhor o Esforço Inicial';
      nextSessionAction = `Próximo treino: rodada aeróbica controlada mantendo a FC abaixo de ${zones[2].maxBpm} bpm (${zones[1].code}–${zones[2].code}) para construir base.`;
    } else if (isIrregularPace) {
      headline = 'Ritmo Oscilante — Foque em Consistência de Passada';
      nextSessionAction = `Próximo treino: corrida progressiva com metrônomo/cadência firme (~176 ppm), buscando variação menor que 15s/km entre splits.`;
    } else {
      headline = 'Bom Esforço, mas com Queda de Ritmo no Final';
      nextSessionAction = `Próximo treino: inicie o 1º km 10–15s mais leve que ${formatPace(targetPaceMinKm)} /km para chegar inteiro e acelerar no trecho final.`;
    }
  } else if (isNegativeSplit || (distanceCompletionPct >= 95 && Math.abs(paceDeltaSec) <= 15 && activeHrZone.id <= 3)) {
    overallRating = 'excelente';
    ratingLabel = 'EXECUÇÃO DE ELITE';
    headline = isNegativeSplit
      ? 'Negative Split Cirúrgico com Controle Fisiológico'
      : 'Consistência Exemplar de Pace e Zona Cardíaca Ideal';
    nextSessionAction = `Próximo treino: você está pronto para evoluir — experimente um bloco de ritmo (Tempo Run) a ${formatPace(Math.max(3.5, targetPaceMinKm - 0.15))} /km ou avance para o próximo nível.`;
  } else {
    overallRating = 'bom';
    ratingLabel = 'DESEMPENHO SÓLIDO';
    headline = 'Treino Consistente e Boa Resposta Cardiovascular';
    nextSessionAction = `Próximo treino: mantenha a regularidade alternando um treino leve em ${z2.code} (${z2.minBpm}–${z2.maxBpm} bpm) com uma sessão intervalada curta.`;
  }

  // Build rich personalized message
  const paceSummaryPart = isIrregularPace
    ? `Seu ritmo ficou irregular (variação de ±${paceStdDevSec}s/km, CV ${paceCvPct}%), o que eleva o gasto energético sem necessidade.`
    : isLateFade
      ? `Notei uma queda de ${halfDiffSec}s/km na segunda metade — sinal de largada forte demais ou fadiga acumulada.`
      : isNegativeSplit
        ? `Você executou um excelente negative split (${Math.abs(halfDiffSec)}s/km mais rápido no final), fechando com pace médio de ${formatPace(avgPaceMinKm)} /km.`
        : `Você manteve boa estabilidade no pace médio de ${formatPace(avgPaceMinKm)} /km (meta: ${formatPace(targetPaceMinKm)} /km).`;

  const hrSummaryPart = isVeryHighHr
    ? `Na parte cardíaca, a média de ${avgHrBpm} bpm (${pctMaxHr}% da FC Máx, ${activeHrZone.code}) ficou bem alta, passando cerca de ${highHrZoneSharePct}% do tempo em Z4/Z5.`
    : `Sua frequência cardíaca média de ${avgHrBpm} bpm (${pctMaxHr}% da FC Máx) trabalhou em ${activeHrZone.code} (${activeHrZone.name}), mantendo o esforço sob controle.`;

  const recoveryPart = isHighExertion
    ? ` Como você marcou esforço ${borgPse}/10 na Escala de Borg, dê pelo menos 24 a 48 horas antes de outro estímulo intenso.`
    : isVeryHighHr
      ? ` Para evoluir sem overtraining, encaixe uma corrida regenerativa leve em ${z2.code} na próxima sessão.`
      : ` Continue com essa disciplina para consolidar seus ganhos aeróbicos e desbloquear novos setores.`;

  const summaryMessage = `${firstName}, analisei sua telemetria dos ${distanceKm.toFixed(2)} km em ${level.codename}. ${paceSummaryPart} ${hrSummaryPart}${recoveryPart}`;

  const spokenSummary = `Análise do Coach para ${firstName}: ${headline}. ${paceSummaryPart} ${hrSummaryPart} ${nextSessionAction}`;

  return {
    overallRating,
    ratingLabel,
    headline,
    summaryMessage,
    spokenSummary,
    nextSessionAction,
    diagnostics,
    metrics: {
      paceStdDevSec,
      paceCvPct,
      targetPaceMinKm,
      paceDeltaSec,
      avgHrBpm,
      maxHrBpm: maxHr,
      pctMaxHr,
      hrZoneId: activeHrZone.id,
      hrZoneCode: activeHrZone.code,
      hrZoneName: activeHrZone.name,
      highHrZoneSharePct,
      splitTrend,
    },
  };
}
