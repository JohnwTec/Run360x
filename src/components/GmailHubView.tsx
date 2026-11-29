import React, { useState, useEffect, useCallback } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Mail,
  Send,
  Inbox,
  Star,
  FileText,
  Trash2,
  RefreshCw,
  Search,
  LogOut,
  Plus,
  Reply,
  MailOpen,
  MailCheck,
  AlertTriangle,
  CheckCircle2,
  X,
  Activity,
  Tag,
} from 'lucide-react';
import { UserProfile } from '../types';
import {
  initAuth,
  googleSignIn,
  getAccessToken,
  clearCachedAccessToken,
  logout,
} from '../utils/gmailAuth';
import {
  GmailProfile,
  GmailLabel,
  GmailMessageSummary,
  GmailMessageDetail,
  GmailAuthExpiredError,
  fetchGmailProfile,
  fetchGmailLabels,
  fetchGmailMessages,
  fetchGmailMessageDetail,
  sendGmailMessage,
  createGmailDraft,
  modifyGmailMessageLabels,
  trashGmailMessage,
  deleteGmailMessagePermanently,
} from '../utils/gmailApi';

interface GmailHubViewProps {
  userProfile: UserProfile;
  theme: 'dark' | 'light';
  initialRecipient?: { email: string; name?: string } | null;
  onClearInitialRecipient?: () => void;
}

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  isDestructive?: boolean;
  onConfirm: () => Promise<void>;
}

const FOLDER_OPTIONS = [
  { id: 'INBOX', label: 'Entrada', icon: Inbox },
  { id: 'STARRED', label: 'Com Estrela', icon: Star },
  { id: 'SENT', label: 'Enviados', icon: Send },
  { id: 'DRAFT', label: 'Rascunhos', icon: FileText },
  { id: 'TRASH', label: 'Lixeira', icon: Trash2 },
] as const;

function formatShortDate(rawDate: string): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate.slice(0, 16);
  return parsed.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function extractSenderDisplay(from: string): string {
  const match = from.match(/^"?([^"<]+)"?\s*</);
  if (match && match[1]) return match[1].trim();
  return from.replace(/[<>]/g, '').trim();
}

function extractEmailAddress(from: string): string {
  const match = from.match(/<([^>]+)>/);
  if (match && match[1]) return match[1].trim();
  return from.trim();
}

export const GmailHubView: React.FC<GmailHubViewProps> = ({
  userProfile,
  theme,
  initialRecipient,
  onClearInitialRecipient,
}) => {
  const isLight = theme === 'light';

  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  const [gmailProfile, setGmailProfile] = useState<GmailProfile | null>(null);
  const [labels, setLabels] = useState<GmailLabel[]>([]);
  const [activeFolder, setActiveFolder] = useState<string>('INBOX');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [appliedQuery, setAppliedQuery] = useState<string>('');

  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageDetail | null>(null);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Compose state
  const [isComposeOpen, setIsComposeOpen] = useState<boolean>(false);
  const [composeTo, setComposeTo] = useState<string>('');
  const [composeSubject, setComposeSubject] = useState<string>('');
  const [composeBody, setComposeBody] = useState<string>('');

  // Mandatory explicit confirmation dialog state for all mutating/destructive Gmail operations
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  const handleAuthExpired = useCallback(() => {
    clearCachedAccessToken();
    setNeedsAuth(true);
    setSelectedMessage(null);
    setErrorMsg('Sua sessão do Gmail expirou. Clique em "Sign in with Google" para reconectar.');
  }, []);

  const loadMailbox = useCallback(
    async (folder: string, query: string) => {
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }

      setIsLoadingList(true);
      setErrorMsg(null);
      try {
        const [profile, labelList, messageList] = await Promise.all([
          fetchGmailProfile(token),
          fetchGmailLabels(token),
          fetchGmailMessages(token, { labelId: folder, query, maxResults: 15 }),
        ]);
        setGmailProfile(profile);
        setLabels(labelList.filter((l) => l.type === 'user').slice(0, 8));
        setMessages(messageList);
      } catch (err) {
        if (err instanceof GmailAuthExpiredError) {
          handleAuthExpired();
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar mensagens do Gmail.');
        }
      } finally {
        setIsLoadingList(false);
      }
    },
    [handleAuthExpired]
  );

  useEffect(() => {
    const unsub = initAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!needsAuth) {
      loadMailbox(activeFolder, appliedQuery);
    }
  }, [needsAuth, activeFolder, appliedQuery, loadMailbox]);

  useEffect(() => {
    if (!needsAuth && initialRecipient?.email) {
      setComposeTo(initialRecipient.email);
      setComposeSubject(
        initialRecipient.name
          ? `RUN360X · Olá ${initialRecipient.name}`
          : 'Mensagem via RUN360X'
      );
      setIsComposeOpen(true);
      onClearInitialRecipient?.();
    }
  }, [needsAuth, initialRecipient, onClearInitialRecipient]);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setNeedsAuth(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o login com o Google.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setGoogleUser(null);
    setGmailProfile(null);
    setMessages([]);
    setSelectedMessage(null);
    setNeedsAuth(true);
    setStatusMsg('Conta Gmail desconectada com segurança.');
  };

  const handleOpenMessage = async (summary: GmailMessageSummary) => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setIsLoadingDetail(true);
    setErrorMsg(null);
    try {
      const detail = await fetchGmailMessageDetail(token, summary.id);
      setSelectedMessage(detail);
    } catch (err) {
      if (err instanceof GmailAuthExpiredError) {
        handleAuthExpired();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Não foi possível abrir esta mensagem.');
      }
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm.onConfirm;
    setPendingConfirm(null);
    setIsMutating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await action();
    } catch (err) {
      if (err instanceof GmailAuthExpiredError) {
        handleAuthExpired();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar operação no Gmail.');
      }
    } finally {
      setIsMutating(false);
    }
  };

  const requestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTo = composeTo.trim();
    const trimmedSubject = composeSubject.trim() || '(Sem assunto)';
    if (!trimmedTo || !trimmedTo.includes('@')) {
      setErrorMsg('Informe um endereço de e-mail válido no campo "Para".');
      return;
    }

    setPendingConfirm({
      title: 'Confirmar envio de e-mail',
      description: `Deseja enviar este e-mail pelo seu Gmail para "${trimmedTo}" com o assunto "${trimmedSubject}"?`,
      confirmLabel: 'Enviar e-mail',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await sendGmailMessage(token, {
          to: trimmedTo,
          subject: trimmedSubject,
          body: composeBody,
        });
        setIsComposeOpen(false);
        setComposeTo('');
        setComposeSubject('');
        setComposeBody('');
        setStatusMsg(`E-mail enviado com sucesso para ${trimmedTo}.`);
        await loadMailbox(activeFolder, appliedQuery);
      },
    });
  };

  const requestSaveDraft = () => {
    const trimmedTo = composeTo.trim();
    const trimmedSubject = composeSubject.trim() || '(Sem assunto)';
    setPendingConfirm({
      title: 'Salvar rascunho no Gmail',
      description: `Deseja salvar um rascunho no seu Gmail${trimmedTo ? ` para "${trimmedTo}"` : ''} com o assunto "${trimmedSubject}"?`,
      confirmLabel: 'Salvar rascunho',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await createGmailDraft(token, {
          to: trimmedTo,
          subject: trimmedSubject,
          body: composeBody,
        });
        setIsComposeOpen(false);
        setStatusMsg('Rascunho salvo na pasta Rascunhos do seu Gmail.');
        await loadMailbox(activeFolder, appliedQuery);
      },
    });
  };

  const requestToggleRead = (msg: GmailMessageDetail) => {
    const markAsRead = msg.isUnread;
    setPendingConfirm({
      title: markAsRead ? 'Marcar como lida' : 'Marcar como não lida',
      description: `Deseja marcar a mensagem "${msg.subject}" como ${markAsRead ? 'lida' : 'não lida'} no Gmail?`,
      confirmLabel: 'Confirmar',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await modifyGmailMessageLabels(
          token,
          msg.id,
          markAsRead ? [] : ['UNREAD'],
          markAsRead ? ['UNREAD'] : []
        );
        setSelectedMessage((prev) => (prev ? { ...prev, isUnread: !markAsRead } : prev));
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, isUnread: !markAsRead } : m))
        );
        setStatusMsg(markAsRead ? 'Mensagem marcada como lida.' : 'Mensagem marcada como não lida.');
      },
    });
  };

  const requestToggleStar = (msg: GmailMessageDetail) => {
    const addStar = !msg.isStarred;
    setPendingConfirm({
      title: addStar ? 'Adicionar estrela' : 'Remover estrela',
      description: `Deseja ${addStar ? 'destacar com estrela' : 'remover a estrela de'} "${msg.subject}" no Gmail?`,
      confirmLabel: 'Confirmar',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await modifyGmailMessageLabels(
          token,
          msg.id,
          addStar ? ['STARRED'] : [],
          addStar ? [] : ['STARRED']
        );
        setSelectedMessage((prev) => (prev ? { ...prev, isStarred: addStar } : prev));
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, isStarred: addStar } : m))
        );
        setStatusMsg(addStar ? 'Estrela adicionada.' : 'Estrela removida.');
      },
    });
  };

  const requestTrashMessage = (msg: GmailMessageDetail) => {
    setPendingConfirm({
      title: 'Mover mensagem para a Lixeira',
      description: `Tem certeza que deseja mover "${msg.subject}" (de ${extractSenderDisplay(msg.from)}) para a Lixeira do Gmail?`,
      confirmLabel: 'Mover para Lixeira',
      isDestructive: true,
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await trashGmailMessage(token, msg.id);
        setSelectedMessage(null);
        setMessages((prev) => prev.filter((m) => m.id !== msg.id));
        setStatusMsg('Mensagem movida para a Lixeira.');
      },
    });
  };

  const requestPermanentDelete = (msg: GmailMessageDetail) => {
    setPendingConfirm({
      title: 'Excluir permanentemente do Gmail',
      description: `Tem certeza que deseja excluir permanentemente "${msg.subject}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir permanentemente',
      isDestructive: true,
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await deleteGmailMessagePermanently(token, msg.id);
        setSelectedMessage(null);
        setMessages((prev) => prev.filter((m) => m.id !== msg.id));
        setStatusMsg('Mensagem excluída permanentemente.');
      },
    });
  };

  const fillWorkoutReportTemplate = () => {
    const latestRun = userProfile.history[0];
    const latestSummary = latestRun
      ? `Último treino: ${(latestRun.totalDistanceMeters / 1000).toFixed(2)} km em ${Math.floor(latestRun.durationSeconds / 60)}m${String(latestRun.durationSeconds % 60).padStart(2, '0')}s (Pace médio ${latestRun.avgPaceMinKm.toFixed(2)} min/km)`
      : 'Sem treinos finalizados na sessão atual.';

    setComposeSubject(`Relatório de Corrida RUN360X — ${userProfile.name}`);
    setComposeBody(
      [
        `Olá! Segue meu relatório de desempenho no RUN360X:`,
        '',
        `Atleta: ${userProfile.name}`,
        `Nível: ${userProfile.level} (${userProfile.xp} XP)`,
        `Distância acumulada: ${userProfile.totalDistanceKm.toFixed(1)} km`,
        `Setores conquistados: ${userProfile.conqueredSectors.length}`,
        `Meta semanal: ${userProfile.weeklyGoals?.targetKm ?? 25} km / ${userProfile.weeklyGoals?.targetSessions ?? 4} treinos`,
        latestSummary,
        '',
        'Enviado via RUN360X Gmail Hub.',
      ].join('\n')
    );
  };

  const handleOpenReply = (msg: GmailMessageDetail) => {
    setComposeTo(extractEmailAddress(msg.from));
    setComposeSubject(msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`);
    setComposeBody(`\n\n--- Em ${formatShortDate(msg.date)}, ${extractSenderDisplay(msg.from)} escreveu: ---\n${msg.snippet}`);
    setIsComposeOpen(true);
  };

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/90 border-slate-800 text-slate-100';
  const subtleBg = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-700'
    : 'bg-slate-950/80 border-slate-800 text-slate-300';

  // Unauthenticated view with official "Sign in with Google" button style
  if (needsAuth) {
    return (
      <div className={`rounded-3xl border p-6 sm:p-10 max-w-2xl mx-auto shadow-xl ${cardBg}`}>
        <div className="flex flex-col items-center text-center space-y-5">
          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center ${
              isLight
                ? 'bg-orange-50 border-orange-200 text-orange-600'
                : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
            }`}
          >
            <Mail className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black tracking-tight">Central Gmail RUN360X</h2>
            <p className={`text-sm max-w-md mx-auto ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Conecte sua conta Google para ler mensagens de inscrições e assessorias esportivas, organizar marcadores e enviar relatórios dos seus treinos direto do app.
            </p>
          </div>

          {errorMsg && (
            <div className="w-full p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-medium flex items-center gap-2 text-left">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="w-full p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-xs font-medium flex items-center gap-2 text-left">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* Official Sign in with Google button style */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoggingIn}
            className="gsi-material-button inline-flex items-center justify-center gap-3 px-5 py-2.5 rounded-full bg-white text-[#1f1f1f] border border-[#747775] hover:bg-[#f8fafd] active:bg-[#e8eef7] shadow-sm font-medium text-sm transition cursor-pointer disabled:opacity-60"
          >
            <div className="gsi-material-button-state" />
            <div className="gsi-material-button-content-wrapper flex items-center gap-3">
              <div className="gsi-material-button-icon w-5 h-5 shrink-0">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="block w-5 h-5"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </div>
              <span className="gsi-material-button-contents">
                {isLoggingIn ? 'Conectando...' : 'Sign in with Google'}
              </span>
            </div>
          </button>

          <div className={`w-full grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t text-left text-xs ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            <div className={`p-3 rounded-2xl border ${subtleBg}`}>
              <div className="font-bold mb-1">Caixa & Busca</div>
              <p className="opacity-80">Acesse sua caixa de entrada, enviados, rascunhos e pesquise provas ou assessorias.</p>
            </div>
            <div className={`p-3 rounded-2xl border ${subtleBg}`}>
              <div className="font-bold mb-1">Relatório de Treino</div>
              <p className="opacity-80">Preencha um e-mail com seu nível, distância e metas em 1 clique.</p>
            </div>
            <div className={`p-3 rounded-2xl border ${subtleBg}`}>
              <div className="font-bold mb-1">Confirmação Explícita</div>
              <p className="opacity-80">Nenhuma mensagem é enviada, alterada ou apagada sem sua confirmação.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${cardBg}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isLight
                ? 'bg-orange-50 border-orange-200 text-orange-600'
                : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400'
            }`}
          >
            <Mail className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-black text-base tracking-tight truncate">
              Gmail · {gmailProfile?.emailAddress || googleUser?.email || 'Conectado'}
            </h2>
            <p className={`text-xs font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {gmailProfile
                ? `${gmailProfile.messagesTotal.toLocaleString('pt-BR')} mensagens · ${gmailProfile.threadsTotal.toLocaleString('pt-BR')} conversas`
                : 'Sincronizando conta...'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setComposeTo('');
              setComposeSubject('');
              setComposeBody('');
              setIsComposeOpen(true);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              isLight
                ? 'bg-orange-500 hover:bg-orange-600 text-white'
                : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Novo E-mail</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fillWorkoutReportTemplate();
              setIsComposeOpen(true);
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
              isLight
                ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Enviar Relatório</span>
          </button>

          <button
            type="button"
            onClick={() => loadMailbox(activeFolder, appliedQuery)}
            disabled={isLoadingList}
            className={`p-2 rounded-xl border transition cursor-pointer ${subtleBg}`}
            title="Atualizar caixa"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingList ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
              isLight
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-xs font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Folder Toolbar */}
      <div className={`rounded-2xl border p-3 space-y-3 ${cardBg}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedQuery(searchQuery);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar no Gmail (ex: corrida, inscrição, maratona, is:unread)..."
              className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none ${
                isLight
                  ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                  : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
              }`}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isLight
                  ? 'bg-orange-500 text-white hover:bg-orange-600'
                  : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
              }`}
            >
              Buscar
            </button>
            {appliedQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setAppliedQuery('');
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${subtleBg}`}
              >
                Limpar
              </button>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {FOLDER_OPTIONS.map((folder) => {
            const Icon = folder.icon;
            const active = activeFolder === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => {
                  setActiveFolder(folder.id);
                  setSelectedMessage(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? isLight
                      ? 'bg-orange-500 text-white'
                      : 'bg-cyan-400 text-slate-950'
                    : isLight
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{folder.label}</span>
              </button>
            );
          })}

          {labels.map((label) => {
            const active = activeFolder === label.id;
            return (
              <button
                key={label.id}
                type="button"
                onClick={() => {
                  setActiveFolder(label.id);
                  setSelectedMessage(null);
                }}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1 transition cursor-pointer ${
                  active
                    ? isLight
                      ? 'bg-orange-100 border-orange-300 text-orange-800'
                      : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                    : subtleBg
                }`}
              >
                <Tag className="w-3 h-3" />
                <span>{label.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split View: Message List & Message Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Messages List */}
        <div className={`lg:col-span-5 rounded-2xl border overflow-hidden ${cardBg}`}>
          <div className={`px-4 py-3 border-b flex items-center justify-between ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            <span className="text-xs font-mono font-bold uppercase opacity-75">
              Mensagens ({messages.length})
            </span>
            {isLoadingList && (
              <span className="text-[11px] font-mono opacity-60">Carregando...</span>
            )}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
            {messages.length === 0 && !isLoadingList ? (
              <div className="p-8 text-center text-xs opacity-65">
                Nenhuma mensagem encontrada nesta pasta.
              </div>
            ) : (
              messages.map((msg) => {
                const isSelected = selectedMessage?.id === msg.id;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => handleOpenMessage(msg)}
                    className={`w-full text-left p-3.5 transition cursor-pointer flex flex-col gap-1 ${
                      isSelected
                        ? isLight
                          ? 'bg-orange-50'
                          : 'bg-cyan-500/15'
                        : isLight
                          ? 'hover:bg-slate-50'
                          : 'hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          msg.isUnread ? 'font-black' : 'font-semibold opacity-80'
                        }`}
                      >
                        {extractSenderDisplay(msg.from)}
                      </span>
                      <span className="text-[10px] font-mono opacity-60 shrink-0">
                        {formatShortDate(msg.date)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {msg.isUnread && (
                        <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                      )}
                      {msg.isStarred && (
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                      )}
                      <span
                        className={`text-xs truncate ${
                          msg.isUnread ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {msg.subject}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-65 line-clamp-2">{msg.snippet}</p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Message Detail Reader */}
        <div className={`lg:col-span-7 rounded-2xl border p-5 min-h-[380px] ${cardBg}`}>
          {isLoadingDetail ? (
            <div className="h-64 flex items-center justify-center text-xs font-mono opacity-70">
              Carregando conteúdo da mensagem...
            </div>
          ) : !selectedMessage ? (
            <div className="h-64 flex flex-col items-center justify-center text-center gap-2 opacity-65">
              <MailOpen className="w-8 h-8" />
              <p className="text-sm font-semibold">Selecione uma mensagem para ler</p>
              <p className="text-xs max-w-xs">
                Você também pode clicar em "Novo E-mail" ou "Enviar Relatório" para compartilhar seus treinos pelo Gmail.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1 min-w-0 flex-1">
                  <h3 className="text-base font-black leading-snug break-words">
                    {selectedMessage.subject}
                  </h3>
                  <div className="text-xs opacity-80 break-all">
                    <span className="font-semibold">De:</span> {selectedMessage.from}
                  </div>
                  {selectedMessage.to && (
                    <div className="text-xs opacity-70 break-all">
                      <span className="font-semibold">Para:</span> {selectedMessage.to}
                    </div>
                  )}
                  <div className="text-[11px] font-mono opacity-60">
                    {formatShortDate(selectedMessage.date)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => handleOpenReply(selectedMessage)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer ${subtleBg}`}
                    title="Responder"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    <span>Responder</span>
                  </button>

                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => requestToggleStar(selectedMessage)}
                    className={`p-2 rounded-xl border cursor-pointer ${subtleBg}`}
                    title={selectedMessage.isStarred ? 'Remover estrela' : 'Adicionar estrela'}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        selectedMessage.isStarred ? 'text-amber-400 fill-amber-400' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => requestToggleRead(selectedMessage)}
                    className={`p-2 rounded-xl border cursor-pointer ${subtleBg}`}
                    title={selectedMessage.isUnread ? 'Marcar como lida' : 'Marcar como não lida'}
                  >
                    {selectedMessage.isUnread ? (
                      <MailCheck className="w-3.5 h-3.5" />
                    ) : (
                      <MailOpen className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {activeFolder === 'TRASH' ? (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => requestPermanentDelete(selectedMessage)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-rose-500/40 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 flex items-center gap-1 cursor-pointer"
                      title="Excluir permanentemente"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => requestTrashMessage(selectedMessage)}
                      className="p-2 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                      title="Mover para Lixeira"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`p-4 rounded-2xl border text-sm leading-relaxed whitespace-pre-wrap break-words max-h-[400px] overflow-y-auto ${subtleBg}`}
              >
                {selectedMessage.bodyText}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compose Email Modal */}
      {isComposeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsComposeOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl rounded-3xl border p-6 shadow-2xl space-y-4 ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-cyan-400" />
                <h3 className="font-black text-base">Escrever E-mail no Gmail</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-500/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={requestSendEmail} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Para</label>
                <input
                  type="email"
                  required
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="treinador@exemplo.com"
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Assunto</label>
                <input
                  type="text"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Assunto do e-mail"
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                  }`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold">Mensagem</label>
                  <button
                    type="button"
                    onClick={fillWorkoutReportTemplate}
                    className="text-[11px] font-bold text-cyan-400 hover:underline cursor-pointer"
                  >
                    Preencher relatório RUN360X
                  </button>
                </div>
                <textarea
                  rows={7}
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Digite sua mensagem..."
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none resize-y ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsComposeOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subtleBg}`}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={requestSaveDraft}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  Salvar Rascunho
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                    isLight
                      ? 'bg-orange-500 hover:bg-orange-600 text-white'
                      : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for all mutating / destructive Gmail operations */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-4 ${cardBg}`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl shrink-0 ${
                  pendingConfirm.isDestructive
                    ? 'bg-rose-500/15 text-rose-400'
                    : 'bg-cyan-500/15 text-cyan-400'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-black text-base">{pendingConfirm.title}</h3>
                <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {pendingConfirm.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subtleBg}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                  pendingConfirm.isDestructive
                    ? 'bg-rose-500 hover:bg-rose-600 text-white'
                    : isLight
                      ? 'bg-orange-500 hover:bg-orange-600 text-white'
                      : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                }`}
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
