import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Shield,
  Sparkles,
  Volume2,
  X,
  ArrowUpRight,
} from 'lucide-react';
import { RunVenueType } from '../types';
import { formatPace } from '../utils/geo';
import { tacticalAudio } from '../utils/audio';

export type CoachTipEventKind = 'level_up' | 'mission_complete';

export interface CoachTipTriggerEvent {
  id: string;
  kind: CoachTipEventKind;
  headline: string;
  subline: string;
  newLevel?: number;
}

export interface CoachFortificationDrill {
  id: string;
  name: string;
  sets: string;
  benefit: string;
}

export interface CoachFortificationPlan {
  focusTitle: string;
  targetMuscles: string;
  durationMins: number;
  performanceSummary: string;
  coachAdvice: string;
  drills: CoachFortificationDrill[];
}

export interface CoachPerformanceSnapshot {
  currentPaceMinKm: number;
  targetPaceMinKm: number;
  currentSpeedKmh: number;
  maxSpeedKmh: number;
  totalDistanceMeters: number;
  elapsedSeconds: number;
  heartRateBpm: number;
  heartZoneCode: string;
  heartZoneNumber: number;
  cadencePpm: number;
  venue: RunVenueType;
  inclinePercent: number;
  elevationGainMeters: number;
}

interface CoachTipCardProps {
  event: CoachTipTriggerEvent;
  performance: CoachPerformanceSnapshot;
  onDismiss: () => void;
  onOpenCrossTraining?: () => void;
  theme?: 'dark' | 'light';
}

export function buildCoachFortificationPlan(perf: CoachPerformanceSnapshot): CoachFortificationPlan {
  const distKm = (perf.totalDistanceMeters / 1000).toFixed(2);
  const paceStr = formatPace(perf.currentPaceMinKm);
  const targetPaceStr = formatPace(perf.targetPaceMinKm);
  const paceDiff = perf.currentPaceMinKm - perf.targetPaceMinKm;
  const peakSpeed = Math.max(perf.currentSpeedKmh, perf.maxSpeedKmh);

  // 1. Steep Trail or Treadmill Incline load
  if (
    (perf.venue === 'trail' && perf.elevationGainMeters >= 20) ||
    (perf.venue === 'treadmill' && perf.inclinePercent >= 4)
  ) {
    const elevDetail =
      perf.venue === 'treadmill'
        ? `inclinação de ${perf.inclinePercent.toFixed(1)}% na esteira`
        : `+${Math.round(perf.elevationGainMeters)}m de ganho altimétrico em trilha`;

    return {
      focusTitle: 'Blindagem de Subida: Glúteos e Cadeia Posterior',
      targetMuscles: 'Glúteo Médio, Quadríceps e Panturrilhas',
      durationMins: 12,
      performanceSummary: `${distKm} km · ${elevDetail} · ${perf.heartZoneCode} (${perf.heartRateBpm} bpm)`,
      coachAdvice:
        'A sobrecarga vertical eleva a demanda sobre o tendão de Aquiles e os extensores do quadril. Priorize força excêntrica pós-treino para ganhar tração nas próximas subidas.',
      drills: [
        {
          id: 'elev-calf',
          name: 'Elevação de Panturrilha Excêntrica no Degrau',
          sets: '3x 15 reps (descida 3s)',
          benefit: 'Protege o tendão de Aquiles e melhora a propulsão em aclives.',
        },
        {
          id: 'elev-bulgarian',
          name: 'Afundo Búlgaro Controlado',
          sets: '3x 10 reps cada perna',
          benefit: 'Fortalece quadríceps e estabiliza o joelho nas descidas técnicas.',
        },
        {
          id: 'elev-glute',
          name: 'Ponte de Glúteo Unilateral',
          sets: '3x 12 reps cada lado',
          benefit: 'Evita queda pélvica quando a fadiga acumula em subidas longas.',
        },
      ],
    };
  }

  // 2. High Speed / Anaerobic Intensity (Z4-Z5 or > 15 km/h)
  if (perf.heartZoneNumber >= 4 || peakSpeed >= 15.5) {
    return {
      focusTitle: 'Potência em Alta Velocidade & Proteção Posterior',
      targetMuscles: 'Isquiotibiais, Core Profundo e Quadril',
      durationMins: 10,
      performanceSummary: `Pico ${peakSpeed.toFixed(1)} km/h · Pace ${paceStr}/km · ${perf.heartZoneCode} (${perf.heartRateBpm} bpm)`,
      coachAdvice:
        'Você atingiu zona de alta velocidade e recrutamento anaeróbico. Fortificar posteriores de coxa e mobilidade pélvica reduz risco de estiramento e sustenta tiros mais rápidos.',
      drills: [
        {
          id: 'speed-nordic',
          name: 'Ponte de Posterior com Deslizamento',
          sets: '3x 10 reps lentas',
          benefit: 'Aumenta a resistência excêntrica dos isquiotibiais em sprints.',
        },
        {
          id: 'speed-plank',
          name: 'Prancha Frontal com Elevação Alternada',
          sets: '3x 40 segundos',
          benefit: 'Transfere força das pernas sem desperdiçar energia no tronco.',
        },
        {
          id: 'speed-hip90',
          name: 'Mobilidade 90/90 de Quadril',
          sets: '2x 10 rotações',
          benefit: 'Mantém amplitude limpa de passada em ritmos intensos.',
        },
      ],
    };
  }

  // 3. Lower Cadence / Overstriding prevention
  if (perf.cadencePpm < 170) {
    return {
      focusTitle: 'Reforço Tibial & Eficiência de Cadência',
      targetMuscles: 'Tibial Anterior, Tornozelos e Core',
      durationMins: 10,
      performanceSummary: `Cadência ${perf.cadencePpm} ppm · ${distKm} km · Pace ${paceStr}/km`,
      coachAdvice:
        'Sua cadência média ficou abaixo de 170 ppm, aumentando o tempo de contato com o solo. Fortalecer tornozelos e tibial anterior ajuda a encurtar a passada e prevenir canelite.',
      drills: [
        {
          id: 'cad-tibial',
          name: 'Caminhada nos Calcanhares (Tibial Anterior)',
          sets: '3x 30 passos',
          benefit: 'Prevenção direta contra canelite e sobrecarga na tíbia.',
        },
        {
          id: 'cad-pogo',
          name: 'Saltitos Elásticos Curtos (Pogo Hops)',
          sets: '3x 20 segundos',
          benefit: 'Melhora a rigidez elástica do tornozelo para elevar o PPM.',
        },
        {
          id: 'cad-birddog',
          name: 'Perdigueiro (Bird-Dog) Controlado',
          sets: '3x 10 reps alternadas',
          benefit: 'Alinha coluna e quadril durante a fase de aterrissagem.',
        },
      ],
    };
  }

  // 4. Pace above target / endurance fatigue support
  if (paceDiff > 0.3) {
    return {
      focusTitle: 'Resistência de Core & Economia de Corrida',
      targetMuscles: 'Core Lateral, Adutores e Flexores de Quadril',
      durationMins: 12,
      performanceSummary: `Pace ${paceStr}/km (Alvo ${targetPaceStr}/km) · ${distKm} km · ${perf.heartZoneCode}`,
      coachAdvice:
        'Quando o ritmo se afasta do alvo sob fadiga, o tronco tende a oscilar. Este bloco de resistência estabiliza a postura para economizar oxigênio na reta final das missões.',
      drills: [
        {
          id: 'end-sideplank',
          name: 'Prancha Lateral Isométrica',
          sets: '3x 35 segundos cada lado',
          benefit: 'Mantém o tronco ereto nos quilômetros finais do treino.',
        },
        {
          id: 'end-sumo',
          name: 'Agachamento Sumô com Isometria',
          sets: '3x 12 reps (pausa 2s)',
          benefit: 'Reforça adutores e estabilizadores profundos do quadril.',
        },
        {
          id: 'end-hipflex',
          name: 'Avanço Ajoelhado de Flexores de Quadril',
          sets: '3x 30 segundos cada lado',
          benefit: 'Libera psoas encurtado e devolve fluidez à passada.',
        },
      ],
    };
  }

  // 5. Consistent on-target run or Track precision
  return {
    focusTitle: 'Estabilidade Articular & Manutenção de Performance',
    targetMuscles: 'Tornozelos, Glúteos e Estabilizadores do Tronco',
    durationMins: 10,
    performanceSummary: `${distKm} km · Pace sólido ${paceStr}/km · Cadência ${perf.cadencePpm} ppm`,
    coachAdvice:
      'Execução consistente dentro do alvo! Aproveite a evolução de nível para blindar tornozelos e pelve, consolidando base estrutural para suportar maiores volumes semanais.',
    drills: [
      {
        id: 'bal-singleleg',
        name: 'Equilíbrio Unipodal com Rotação de Tronco',
        sets: '3x 30 segundos cada perna',
        benefit: 'Aprimora propriocepção de tornozelo em curvas e pisos irregulares.',
      },
      {
        id: 'bal-calf',
        name: 'Elevação de Panturrilha Unilateral',
        sets: '3x 12 reps cada lado',
        benefit: 'Sustenta a potência elástica durante voltas consecutivas.',
      },
      {
        id: 'bal-plank',
        name: 'Prancha Frontal Isométrica',
        sets: '3x 45 segundos',
        benefit: 'Consolida a postura atlética para aumentar volume sem dores.',
      },
    ],
  };
}

export const CoachTipCard: React.FC<CoachTipCardProps> = ({
  event,
  performance,
  onDismiss,
  onOpenCrossTraining,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const [expanded, setExpanded] = useState<boolean>(true);
  const [checkedDrills, setCheckedDrills] = useState<Record<string, boolean>>({});
  const [spokenJustNow, setSpokenJustNow] = useState<boolean>(false);

  const plan = useMemo(() => buildCoachFortificationPlan(performance), [performance]);
  const isLevelUp = event.kind === 'level_up';

  const completedDrillsCount = plan.drills.filter((d) => checkedDrills[d.id]).length;

  const handleToggleDrill = (id: string) => {
    setCheckedDrills((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSpeakTip = () => {
    const drillNames = plan.drills.map((d) => `${d.name}, ${d.sets}`).join('. ');
    tacticalAudio.speakTacticalCoach(
      `Dica de Coach após ${event.headline}. ${plan.focusTitle}. ${plan.coachAdvice} Sugestões de fortificação: ${drillNames}.`,
      {
        category: 'milestone',
        priority: 'high',
        interrupt: true,
        ignoreCategoryFilter: true,
      }
    );
    setSpokenJustNow(true);
    setTimeout(() => setSpokenJustNow(false), 3000);
  };

  return (
    <section
      aria-label="Dica de Coach"
      className={`rounded-3xl border overflow-hidden transition-all duration-300 ${
        isLevelUp
          ? isLight
            ? 'bg-amber-50/75 border-amber-300 text-slate-900 shadow-sm'
            : 'bg-slate-900/95 border-amber-400/55 text-slate-100 shadow-[0_0_24px_rgba(245,158,11,0.14)]'
          : isLight
          ? 'bg-emerald-50/75 border-emerald-300 text-slate-900 shadow-sm'
          : 'bg-slate-900/95 border-emerald-400/50 text-slate-100 shadow-[0_0_24px_rgba(16,185,129,0.14)]'
      }`}
    >
      {/* Header */}
      <div className="p-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${
              isLevelUp
                ? isLight
                  ? 'bg-amber-100 border-amber-300 text-amber-700'
                  : 'bg-amber-950/70 border-amber-400/40 text-amber-300'
                : isLight
                ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                : 'bg-emerald-950/70 border-emerald-400/40 text-emerald-300'
            }`}
          >
            {isLevelUp ? <Sparkles className="w-5 h-5" /> : <Award className="w-5 h-5" />}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold">
              <span
                className={
                  isLevelUp
                    ? isLight
                      ? 'text-amber-700'
                      : 'text-amber-300'
                    : isLight
                    ? 'text-emerald-700'
                    : 'text-emerald-300'
                }
              >
                Dica de Coach
              </span>
              <span aria-hidden="true" className="opacity-45">
                ·
              </span>
              <span className={isLight ? 'text-slate-600' : 'text-slate-300'}>
                {event.headline}
              </span>
            </div>

            <h3 className="text-sm sm:text-base font-extrabold leading-snug mt-0.5">
              {plan.focusTitle}
            </h3>

            <p className={`text-[11px] font-mono tabular-nums mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {plan.performanceSummary}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Recolher Dica de Coach' : 'Expandir Dica de Coach'}
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition cursor-pointer ${
              isLight
                ? 'bg-white/80 hover:bg-white border-slate-200 text-slate-700'
                : 'bg-slate-950/70 hover:bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar Dica de Coach"
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition cursor-pointer ${
              isLight
                ? 'bg-white/80 hover:bg-white border-slate-200 text-slate-500 hover:text-slate-900'
                : 'bg-slate-950/70 hover:bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expandable Fortification Content */}
      {expanded && (
        <div
          className={`px-4 pb-4 pt-3 space-y-3 border-t ${
            isLight ? 'border-slate-200/80' : 'border-slate-800/90'
          }`}
        >
          {/* Performance-driven coaching rationale */}
          <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            {plan.coachAdvice}
          </p>

          {/* Unboxed metadata row */}
          <div className={`flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span className="flex items-center gap-1 font-semibold">
              <Shield className="w-3.5 h-3.5 text-emerald-500" />
              {plan.targetMuscles}
            </span>
            <span aria-hidden="true">·</span>
            <span>Bloco de {plan.durationMins} min</span>
            <span aria-hidden="true">·</span>
            <span>
              {completedDrillsCount}/{plan.drills.length} concluídos
            </span>
          </div>

          {/* Interactive Fortification Checklist */}
          <div
            className={`divide-y rounded-2xl border overflow-hidden ${
              isLight
                ? 'bg-white/90 border-slate-200 divide-slate-100'
                : 'bg-slate-950/75 border-slate-800 divide-slate-800/80'
            }`}
          >
            {plan.drills.map((drill) => {
              const checked = Boolean(checkedDrills[drill.id]);
              return (
                <button
                  key={drill.id}
                  type="button"
                  onClick={() => handleToggleDrill(drill.id)}
                  className={`w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 transition cursor-pointer min-h-[44px] ${
                    isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-900/70'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 mt-0.5 shrink-0 transition-colors ${
                      checked
                        ? 'text-emerald-500'
                        : isLight
                        ? 'text-slate-300'
                        : 'text-slate-600'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          checked
                            ? 'line-through opacity-60'
                            : isLight
                            ? 'text-slate-900'
                            : 'text-slate-100'
                        }`}
                      >
                        {drill.name}
                      </span>
                      <span
                        className={`text-[11px] font-mono tabular-nums font-bold shrink-0 ${
                          isLight ? 'text-orange-600' : 'text-cyan-400'
                        }`}
                      >
                        {drill.sets}
                      </span>
                    </div>
                    <p className={`text-[11px] mt-0.5 leading-snug ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {drill.benefit}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleSpeakTip}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                spokenJustNow
                  ? isLight
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                    : 'bg-emerald-950/70 border-emerald-400/50 text-emerald-300'
                  : isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-cyan-300'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{spokenJustNow ? 'Reproduzindo...' : 'Ouvir Dica'}</span>
            </button>

            {onOpenCrossTraining && (
              <button
                type="button"
                onClick={onOpenCrossTraining}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  isLight
                    ? 'bg-slate-900 hover:bg-slate-800 text-white'
                    : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span>Ver Rotinas de Fortificação</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
