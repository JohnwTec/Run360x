import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  User,
  Send,
  Zap,
  Brain,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Trash2,
  Copy,
  Check,
  Flame,
  Heart,
  Activity,
  ShieldAlert,
  Apple,
  ExternalLink,
  ChevronRight,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { UserProfile, TrainingLevel, WorkoutOption, LatLng } from '../types';

interface Message {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
  links?: Array<{ title: string; uri: string }>;
}

interface CoachChatProps {
  userProfile?: UserProfile;
  selectedLevel?: TrainingLevel;
  selectedWorkoutOption?: WorkoutOption;
  userPosition?: LatLng;
  theme?: 'dark' | 'light';
}

type CoachMode = 'rapido' | 'tatico' | 'fisiologia';

const QUICK_TOPICS = [
  {
    id: 'intervalado',
    category: 'Treinos',
    icon: Flame,
    color: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
    title: 'Tiros de 400m e Intervalados',
    prompt: 'Como devo aquecer e executar o treino de tiros de 400m para maximizar velocidade sem lesionar?',
  },
  {
    id: 'nutricao',
    category: 'Nutrição',
    icon: Apple,
    color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
    title: 'Nutrição Pré & Pós-Corrida',
    prompt: 'O que devo consumir de carboidrato e proteína 1 hora antes e após um treino intenso?',
  },
  {
    id: 'lesoes',
    category: 'Saúde',
    icon: ShieldAlert,
    color: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
    title: 'Prevenção de Canelite e Dores',
    prompt: 'Sinto um incômodo leve na canela e joelhos ao correr. Quais exercícios e cuidados posso fazer?',
  },
  {
    id: 'ritmo',
    category: 'Desempenho',
    icon: Activity,
    color: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20',
    title: 'Como Baixar o Pace',
    prompt: 'Quais técnicas de cadência, mecânica de passada e respiração ajudam a diminuir o pace?',
  },
  {
    id: 'zonas_fc',
    category: 'Fisiologia',
    icon: Heart,
    color: 'text-pink-500 bg-pink-500/10 border-pink-500/20',
    title: 'Minhas Zonas de FC (Z1–Z5)',
    prompt: 'Calcule minhas zonas de frequência cardíaca (Z1 a Z5) com base no meu perfil e explique como usar.',
  },
  {
    id: 'esteira_trail',
    category: 'Terrenos',
    icon: MapPin,
    color: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
    title: 'Esteira, Pista e Trail Run',
    prompt: 'Como ajustar inclinação na esteira, pacing em pista e técnica de subida em trail run?',
  },
];

function buildLocalCoachReply(
  rawQuery: string,
  mode: CoachMode,
  includeContext: boolean,
  userProfile?: UserProfile,
  selectedLevel?: TrainingLevel,
  selectedWorkoutOption?: WorkoutOption,
  userPosition?: LatLng
): { reply: string; links?: Array<{ title: string; uri: string }> } {
  const q = rawQuery
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const age = userProfile?.age && userProfile.age >= 12 && userProfile.age <= 90 ? userProfile.age : 28;
  const maxHr = Math.round(208 - 0.7 * age); // Fórmula de Tanaka
  const z2Min = Math.round(maxHr * 0.6);
  const z2Max = Math.round(maxHr * 0.7);
  const z3Max = Math.round(maxHr * 0.8);
  const z4Max = Math.round(maxHr * 0.9);
  const athleteLabel = userProfile?.name || 'Atleta';
  const levelInfo =
    includeContext && selectedLevel
      ? `\n\n**Contexto do seu plano ativo:** ${athleteLabel} (Nível ${userProfile?.level || 1}) · Missão **${selectedLevel.title}**${selectedWorkoutOption ? ` (${selectedWorkoutOption.title})` : ''}.`
      : '';

  const extraDetail =
    mode === 'fisiologia'
      ? `\n\n### Parâmetros Fisiológicos (Idade ${age} anos · FC Máx estimada: ${maxHr} bpm)\n- **Z2 Aeróbica:** ${z2Min}–${z2Max} bpm (base mitocondrial e queima lipídica).\n- **Z3 Tempo/Ritmo:** ${z2Max + 1}–${z3Max} bpm (economia de corrida).\n- **Z4 Limiar de Lactato:** ${z3Max + 1}–${z4Max} bpm (sustentação em ritmo de prova).\n- **Z5 VO2 Máx:** acima de ${z4Max} bpm (tiros curtos de 200m–800m).`
      : '';

  // 1. Tiros / Pista / Intervalados / Velocidade
  if (/(tiro|400m|200m|pista|interval|sprint|velocidade|explos)/.test(q)) {
    return {
      reply: `### Protocolo Tático: Tiros de 400m / 200m em Pista\n\n- **Aquecimento obrigatório (10–12 min):** Trote leve em Z2 (${z2Min}–${z2Max} bpm) + 3 educativos (skipping alto, anfersen, corrida lateral) + 3 acelerações progressivas de 60m.\n- **Execução sem queimar a 1ª volta:** Corra os primeiros 200m controlado em ~90% do esforço alvo e sustente a postura nos 200m finais.\n- **Intervalo de recuperação:** Para tiros de 400m, faça 90s a 2 min de trote muito leve ou caminhada ativa para limpar lactato antes da próxima repetição.\n- **Desaquecimento (5–8 min):** Trote regenerativo em Z1/Z2 para normalizar a frequência cardíaca.${extraDetail}${levelInfo}`,
    };
  }

  // 2. Nutrição & Hidratação
  if (/(nutri|carbo|proteina|comer|aliment|hidrat|agua|eletrol|gel|cafeina|pre treino|pos treino)/.test(q)) {
    return {
      reply: `### Nutrição & Hidratação Esportiva\n\n- **60 a 90 min antes (Pré-treino):** Priorize carboidratos de fácil digestão e baixo teor de fibra/gordura (ex.: banana com aveia e mel, pão branco com geleia ou tapioca leve — cerca de 30–50g de carboidrato).\n- **Durante treinos > 50 min:** Reponha **400–600 ml de água/hora** em goles pequenos a cada 15–20 min. Em calor intenso ou treinos acima de 60 min, adicione eletrólitos (sódio 300–500 mg/h) e 30g de carboidrato.\n- **Até 45 min após (Pós-treino):** Combine **carboidrato + proteína (proporção 3:1)** — ex.: iogurte com frutas e granola, arroz + frango/ovos ou shake proteico com banana — para acelerar a ressíntese de glicogênio muscular.${extraDetail}${levelInfo}`,
    };
  }

  // 3. Lesões / Dor / Canelite / Joelho / Fascite
  if (/(canel|dor|lesao|lesoes|joelho|fascite|aquiles|tendin|panturrilha|incomodo|machuc)/.test(q)) {
    return {
      reply: `### Prevenção de Canelite & Proteção Articular\n\n- **Regra dos 10%:** Não aumente o volume semanal de corrida em mais de 10% de uma semana para outra.\n- **Ajuste imediato na mecânica:** Aumente levemente a cadência (+5% a +8%, mirando 170–180 passos/min) com passadas mais curtas — isso reduz drasticamente o impacto no joelho e na tíbia.\n- **Fortalecimento 3x/semana (10 min):** Elevação de panturrilha excêntrica no degrau, elevação de ponta dos pés (tibial anterior), ponte unilateral de glúteo e agachamento isométrico.\n- **Sinal de alerta:** Se a dor for aguda, localizada no osso ou piorar durante a corrida, suspenda os treinos de impacto e procure um médico do esporte ou fisioterapeuta.${extraDetail}${levelInfo}`,
    };
  }

  // 4. Pace / Cadência / Respiração / Baixar Tempo
  if (/(pace|ritmo|cadencia|passada|respir|baixar|melhorar|5k|10k|21k|maratona)/.test(q)) {
    return {
      reply: `### Como Baixar seu Pace de Forma Sustentável\n\n- **Regra 80/20:** Faça cerca de 80% do seu volume semanal em ritmo confortável (Z2: ${z2Min}–${z2Max} bpm) e 20% em sessões de qualidade (intervalados Z4/Z5 ou tempo run).\n- **Cadência eficiente:** Busque passos curtos e ágeis aterrissando abaixo do centro de gravidade (evite frear estendendo o calcanhar muito à frente do quadril).\n- **Respiração ritmada:** Use o padrão **3:2** (inspira por 3 passos, expira por 2) em ritmo moderado e **2:2** em ritmos fortes para estabilizar o core.\n- **Negative Split:** Comece os primeiros 20% da prova 5–10s/km mais conservador e acelere progressivamente na segunda metade.${extraDetail}${levelInfo}`,
    };
  }

  // 5. Zonas de FC / Batimentos / Coração
  if (/(zona|bpm|batimento|cardiac|fc|coracao|aerob|limiar|vo2)/.test(q)) {
    return {
      reply: `### Suas Zonas de Frequência Cardíaca (Fórmula de Tanaka · ${age} anos)\n\n- **FC Máxima Estimada:** **${maxHr} bpm**\n- **Z1 Recuperação (50–60%):** ${Math.round(maxHr * 0.5)}–${z2Min} bpm — trote regenerativo e aquecimento.\n- **Z2 Base Aeróbica (60–70%):** ${z2Min}–${z2Max} bpm — constrói resistência e reduz risco de lesão.\n- **Z3 Ritmo / Tempo (70–80%):** ${z2Max + 1}–${z3Max} bpm — melhora economia de corrida.\n- **Z4 Limiar Anaeróbico (80–90%):** ${z3Max + 1}–${z4Max} bpm — eleva velocidade sustentada de prova.\n- **Z5 Combate / VO2 Máx (90–100%):** ${z4Max + 1}–${maxHr} bpm — tiros curtos máximos (use com recuperação adequada).${levelInfo}`,
    };
  }

  // 6. Esteira, Trail, Subidas, Locais
  if (/(esteira|trail|montanha|subida|ladeira|inclinacao|parque|local|locais|onde correr)/.test(q)) {
    const links = userPosition
      ? [
          {
            title: 'Ver Parques e Pistas no OpenStreetMap (Gratuito)',
            uri: `https://www.openstreetmap.org/#map=15/${userPosition.lat.toFixed(5)}/${userPosition.lng.toFixed(5)}`,
          },
        ]
      : undefined;

    return {
      reply: `### Estratégia por Terreno: Esteira, Pista & Trail Run\n\n- **Esteira:** Configure **1% de inclinação** para compensar a ausência de resistência do ar e aproximar o gasto energético da corrida de rua. Para simulações de subida, alterne blocos de 2 min entre 4% e 6%.\n- **Trail Run & Ladeiras:** Encurte a passada, incline o tronco levemente a partir dos tornozelos e olhe 3 a 5 metros à frente para antecipar raízes e pedras.\n- **Pista 400m / 200m:** Use a raia 1 apenas para tiros fortes e faça o trote de recuperação nas raias externas (6–8) para preservar o piso e respeitar outros atletas.${extraDetail}${levelInfo}`,
      links,
    };
  }

  // 7. Recuperação / Sono / Alongamento / Fortalecimento
  if (/(recuper|sono|dormir|descanso|along|miofascial|fortalec|academia|musculacao|cross)/.test(q)) {
    return {
      reply: `### Recuperação Muscular & Fortalecimento do Corredor\n\n- **Sono é o maior anabólico natural:** Mire **7h30 a 9h de sono** após sessões de tiros ou longões — é durante o sono profundo que ocorre o reparo das microlesões musculares.\n- **Recuperação ativa:** 15–20 min de caminhada leve, mobilidade de quadril/tornozelo e liberação miofascial (rolo de espuma em panturrilhas, quadríceps e glúteos).\n- **Força complementar (2x/semana):** Agachamento búlgaro, levantamento terra romeno, prancha lateral e panturrilha excêntrica aumentam sua economia de corrida em até 5%.${extraDetail}${levelInfo}`,
    };
  }

  // Resposta tática geral personalizada
  return {
    reply: `### Orientação Tática Run360X\n\n- **Planejamento da sessão:** Estruture seu treino com **10 min de aquecimento progressivo**, bloco principal controlado no pace alvo e **5 min de desaquecimento**.\n- **Controle de intensidade:** Use a zona aeróbica **Z2 (${z2Min}–${z2Max} bpm)** para a maioria dos treinos e reserve **Z4/Z5** para 1 ou 2 sessões de qualidade na semana.\n- **Dica rápida:** Você pode me perguntar diretamente sobre *tiros de 400m*, *nutrição pré/pós*, *canelite/dores*, *zonas de FC*, *esteira/trail*, *como baixar o pace* ou *recuperação muscular*.${extraDetail}${levelInfo}`,
  };
}

export function CoachChat({
  userProfile,
  selectedLevel,
  selectedWorkoutOption,
  userPosition,
  theme = 'dark',
}: CoachChatProps) {
  const isLight = theme === 'light';

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Saudações, Atleta! Sou o seu **Coach Tático & Consultor Esportivo Run360X (Motor Local 100% Gratuito)**.\n\nFunciono instantaneamente e **sem custos de API ou internet** para orientar em **treinos de pista (400m/200m), esteira, estrada e trail**, **zonas de FC personalizadas**, **nutrição**, **prevenção de lesões** e **recuperação**.\n\nComo posso ajudar na sua evolução hoje?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [inputMessage, setInputMessage] = useState('');
  const [mode, setMode] = useState<CoachMode>('tatico');
  const [includeContext, setIncludeContext] = useState(true);

  // Voice States (Web Speech API nativa do navegador — 100% gratuita)
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = (textToSend?: string) => {
    const query = (textToSend ?? inputMessage).trim();
    if (!query) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: nowTime,
    };

    const { reply, links } = buildLocalCoachReply(
      query,
      mode,
      includeContext,
      userProfile,
      selectedLevel,
      selectedWorkoutOption,
      userPosition
    );

    const botMsg: Message = {
      id: `bot-${Date.now() + 1}`,
      sender: 'bot',
      text: reply,
      timestamp: nowTime,
      links,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    if (!textToSend) setInputMessage('');
  };

  // Text to Speech (native browser API — zero cost)
  const toggleSpeech = (msgId: string, text: string) => {
    if (!('speechSynthesis' in window)) return;

    if (isSpeaking && speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setSpeakingMsgId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*#_`~]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.05;

    utterance.onend = () => {
      setIsSpeaking(false);
      setSpeakingMsgId(null);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setSpeakingMsgId(null);
    };

    setSpeakingMsgId(msgId);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  // Speech Recognition (native browser API — zero cost)
  const toggleSpeechRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (isListening) {
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'pt-BR';
      recognition.interimResults = false;

      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) setInputMessage(transcript);
        setIsListening(false);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderFormattedText = (content: string) => {
    const lines = content.split('\n');
    return lines.map((line, idx) => {
      if (line.startsWith('### ')) {
        return (
          <h4 key={idx} className="font-bold text-sm my-1 text-cyan-600 dark:text-cyan-300">
            {line.replace('### ', '')}
          </h4>
        );
      }
      if (line.startsWith('## ') || line.startsWith('# ')) {
        return (
          <h3 key={idx} className="font-extrabold text-base my-1 text-cyan-600 dark:text-cyan-300">
            {line.replace(/^#+\s/, '')}
          </h3>
        );
      }

      const parts = line.split(/(\*\*.*?\*\*)/g);
      const lineContent = parts.map((part, pIdx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={pIdx} className="font-semibold text-slate-900 dark:text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return part;
      });

      if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
        return (
          <li key={idx} className="ml-4 list-disc my-0.5 leading-relaxed">
            {lineContent}
          </li>
        );
      }

      if (!line.trim()) {
        return <div key={idx} className="h-1.5" />;
      }

      return (
        <p key={idx} className="my-0.5 leading-relaxed">
          {lineContent}
        </p>
      );
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Header Banner */}
      <div
        className={`p-5 rounded-3xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-colors ${
          isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-900/90 border-cyan-500/30'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`p-3 rounded-2xl border ${
              isLight
                ? 'bg-orange-50 border-orange-200 text-orange-600'
                : 'bg-cyan-950 border-cyan-500/40 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.2)]'
            }`}
          >
            <Bot className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black tracking-wide uppercase">COACH TÁTICO & SAÚDE</h2>
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold flex items-center gap-1 ${
                  isLight
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-emerald-950 border border-emerald-500/40 text-emerald-300'
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                LOCAL · 100% GRATUITO
              </span>
            </div>
            <p className={`text-xs font-mono mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Base científica offline para pista, esteira, trail, zonas de FC, nutrição e prevenção de lesões
            </p>
          </div>
        </div>

        {/* Depth Selector */}
        <div
          className={`flex flex-wrap items-center gap-1 p-1 rounded-2xl border text-xs font-mono font-bold ${
            isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
          }`}
        >
          <button
            onClick={() => setMode('rapido')}
            className={`px-2.5 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1 ${
              mode === 'rapido'
                ? isLight
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'bg-cyan-500 text-slate-950 font-bold'
                : isLight
                ? 'text-slate-600 hover:text-slate-900'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Direto</span>
          </button>

          <button
            onClick={() => setMode('tatico')}
            className={`px-2.5 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1 ${
              mode === 'tatico'
                ? isLight
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'bg-cyan-500 text-slate-950 font-bold'
                : isLight
                ? 'text-slate-600 hover:text-slate-900'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Tático</span>
          </button>

          <button
            onClick={() => setMode('fisiologia')}
            className={`px-2.5 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1 ${
              mode === 'fisiologia'
                ? isLight
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'bg-emerald-500 text-slate-950 font-bold'
                : isLight
                ? 'text-slate-600 hover:text-slate-900'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>+ Zonas FC</span>
          </button>
        </div>
      </div>

      {/* Quick Topic Chips */}
      <div className="space-y-2">
        <span
          className={`text-[10px] font-mono uppercase font-bold tracking-wider block px-1 ${
            isLight ? 'text-slate-500' : 'text-slate-400'
          }`}
        >
          Consultas Rápidas de Treino & Saúde:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_TOPICS.map((topic) => {
            const Icon = topic.icon;
            return (
              <button
                key={topic.id}
                onClick={() => handleSendMessage(topic.prompt)}
                className={`px-3 py-2 rounded-2xl border text-xs font-mono transition cursor-pointer flex items-center gap-2 ${
                  isLight
                    ? 'bg-white hover:bg-orange-50 border-slate-200 text-slate-800 hover:border-orange-300 shadow-sm'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-200 hover:border-cyan-500/40'
                }`}
              >
                <div className={`p-1 rounded-lg ${topic.color}`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <span className="font-bold">{topic.title}</span>
                <ChevronRight className="w-3 h-3 text-slate-400 opacity-60" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Chat Thread Window */}
      <div
        className={`p-4 sm:p-6 rounded-3xl border min-h-[420px] max-h-[560px] overflow-y-auto flex flex-col justify-between space-y-4 ${
          isLight ? 'bg-white border-slate-200 shadow-inner' : 'bg-slate-900/80 border-slate-800'
        }`}
      >
        <div className="space-y-4">
          {messages.map((msg) => {
            const isBot = msg.sender === 'bot';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 text-xs sm:text-sm ${isBot ? 'justify-start' : 'justify-end'}`}
              >
                {isBot && (
                  <div
                    className={`w-8 h-8 rounded-2xl border flex items-center justify-center shrink-0 mt-1 ${
                      isLight
                        ? 'bg-orange-100 border-orange-200 text-orange-700'
                        : 'bg-cyan-950 border-cyan-500/40 text-cyan-400'
                    }`}
                  >
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-3xl p-4 space-y-2 relative group ${
                    isBot
                      ? isLight
                        ? 'bg-slate-100 text-slate-800 border border-slate-200/80'
                        : 'bg-slate-950 text-slate-100 border border-slate-800/80'
                      : isLight
                      ? 'bg-orange-500 text-white font-medium'
                      : 'bg-cyan-500 text-slate-950 font-medium'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[10px] font-mono opacity-80 border-b border-black/10 dark:border-white/10 pb-1 mb-1">
                    <span className="font-bold uppercase tracking-wider">
                      {isBot ? 'Coach Run360X' : 'Atleta'}
                    </span>
                    <span className="text-[9px]">{msg.timestamp}</span>
                  </div>

                  <div className="text-xs leading-relaxed">{renderFormattedText(msg.text)}</div>

                  {msg.links && msg.links.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                      {msg.links.map((link, lIdx) => (
                        <a
                          key={lIdx}
                          href={link.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono flex items-center gap-1.5 transition ${
                            isLight
                              ? 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100 text-emerald-800'
                              : 'bg-emerald-950/60 border-emerald-500/40 hover:border-emerald-400 text-emerald-200'
                          }`}
                        >
                          <MapPin className="w-3 h-3 shrink-0 text-emerald-500" />
                          <span>{link.title}</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-60 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}

                  {isBot && (
                    <div className="flex items-center justify-end gap-1 pt-1 opacity-80 hover:opacity-100 transition">
                      <button
                        onClick={() => toggleSpeech(msg.id, msg.text)}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          speakingMsgId === msg.id
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : isLight
                            ? 'bg-white hover:bg-slate-200 border-slate-200 text-slate-600'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                        }`}
                        title="Ouvir resposta (Voz em Português)"
                      >
                        {speakingMsgId === msg.id ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className={`p-1.5 rounded-lg border transition cursor-pointer ${
                          isLight
                            ? 'bg-white hover:bg-slate-200 border-slate-200 text-slate-600'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                        }`}
                        title="Copiar texto"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {!isBot && (
                  <div
                    className={`w-8 h-8 rounded-2xl border flex items-center justify-center shrink-0 mt-1 ${
                      isLight
                        ? 'bg-slate-200 border-slate-300 text-slate-700'
                        : 'bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Controls Bar */}
      <div
        className={`p-3 rounded-3xl border space-y-2 ${
          isLight ? 'bg-white border-slate-200 shadow-md' : 'bg-slate-900 border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between px-2 text-[10px] font-mono">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
              className="rounded accent-cyan-500"
            />
            <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
              Usar perfil do Atleta (Idade, Nível e Missão Selecionada)
            </span>
          </label>

          {messages.length > 1 && (
            <button
              onClick={() => setMessages([messages[0]])}
              className={`flex items-center gap-1 hover:underline transition cursor-pointer ${
                isLight ? 'text-slate-500 hover:text-rose-600' : 'text-slate-400 hover:text-rose-400'
              }`}
            >
              <Trash2 className="w-3 h-3" /> Limpar Histórico
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleSpeechRecognition}
            className={`p-3 rounded-2xl border transition cursor-pointer flex items-center justify-center shrink-0 ${
              isListening
                ? 'bg-rose-500 text-white border-rose-400 animate-ping'
                : isLight
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
            }`}
            title="Falar mensagem (Reconhecimento de Voz)"
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Pergunte sobre tiros de 400m, zonas de FC, canelite, nutrição, esteira..."
            className={`flex-1 px-4 py-3 rounded-2xl border text-xs sm:text-sm font-sans focus:outline-none transition ${
              isLight
                ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-orange-500 focus:bg-white'
                : 'bg-slate-950 border-slate-800 text-slate-100 focus:border-cyan-500 focus:bg-slate-900'
            }`}
          />

          <button
            type="submit"
            disabled={!inputMessage.trim()}
            className={`px-5 py-3 rounded-2xl font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition cursor-pointer shrink-0 ${
              !inputMessage.trim()
                ? 'opacity-50 cursor-not-allowed bg-slate-700 text-slate-400'
                : isLight
                ? 'bg-orange-500 hover:bg-orange-600 text-white shadow-md'
                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
            }`}
          >
            <span>Enviar</span>
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
