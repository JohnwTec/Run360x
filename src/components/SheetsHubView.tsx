import React, { useState, useEffect, useCallback } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
  LogOut,
  Upload,
  Edit3,
  Eraser,
  AlertTriangle,
  CheckCircle2,
  X,
  Table2,
  ExternalLink,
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
  DriveSpreadsheetFile,
  SpreadsheetMetadata,
  SheetsAuthExpiredError,
  listGoogleSpreadsheets,
  fetchSpreadsheetMetadata,
  fetchSheetValues,
  createRun360xSpreadsheet,
  appendSheetRows,
  updateSheetRangeValues,
  clearSheetRangeValues,
} from '../utils/sheetsApi';

interface SheetsHubViewProps {
  userProfile: UserProfile;
  theme: 'dark' | 'light';
}

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  isDestructive?: boolean;
  onConfirm: () => Promise<void>;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}m${String(s).padStart(2, '0')}s`;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
  });
}

function buildRun360xExportRows(profile: UserProfile, includeHeaders: boolean): string[][] {
  const headers = [
    'Data',
    'Hora',
    'Atleta',
    'Missão / Treino',
    'Local',
    'Distância (km)',
    'Tempo',
    'Pace (min/km)',
    'Vel. Máx (km/h)',
    'Calorias (kcal)',
    'XP Ganho',
  ];

  const rows: string[][] = [];
  if (includeHeaders) {
    rows.push(headers);
  }

  if (profile.history.length > 0) {
    profile.history.slice(0, 20).forEach((w) => {
      rows.push([
        w.date,
        w.timeOfDay,
        profile.name,
        w.workoutTitle,
        w.venueLabel || 'Pista',
        (w.totalDistanceMeters / 1000).toFixed(2),
        formatDuration(w.durationSeconds),
        w.avgPaceMinKm.toFixed(2),
        w.maxSpeedKmh.toFixed(1),
        String(w.caloriesKcal),
        String(w.xpGained),
      ]);
    });
  } else {
    const now = new Date();
    rows.push([
      now.toLocaleDateString('pt-BR'),
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      profile.name,
      `Resumo Geral (Nível ${profile.level})`,
      'RUN360X',
      profile.totalDistanceKm.toFixed(2),
      '-',
      '-',
      '-',
      '-',
      String(profile.xp),
    ]);
  }

  return rows;
}

export const SheetsHubView: React.FC<SheetsHubViewProps> = ({ userProfile, theme }) => {
  const isLight = theme === 'light';

  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  const [spreadsheets, setSpreadsheets] = useState<DriveSpreadsheetFile[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [appliedQuery, setAppliedQuery] = useState<string>('');

  const [selectedMeta, setSelectedMeta] = useState<SpreadsheetMetadata | null>(null);
  const [activeSheetTitle, setActiveSheetTitle] = useState<string>('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);

  const [isLoadingList, setIsLoadingList] = useState<boolean>(false);
  const [isLoadingSheet, setIsLoadingSheet] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Create spreadsheet modal
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [newSheetName, setNewSheetName] = useState<string>(
    `RUN360X · Treinos de ${userProfile.name || 'Atleta'}`
  );

  // Append custom row modal
  const [isAppendOpen, setIsAppendOpen] = useState<boolean>(false);
  const [rowValuesInput, setRowValuesInput] = useState<string>('');

  // Edit / Clear cell range modal
  const [isEditCellOpen, setIsEditCellOpen] = useState<boolean>(false);
  const [targetRange, setTargetRange] = useState<string>('A2');
  const [targetValue, setTargetValue] = useState<string>('');

  // Mandatory explicit confirmation dialog
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  const handleAuthExpired = useCallback((customMessage?: string) => {
    clearCachedAccessToken();
    setNeedsAuth(true);
    setSelectedMeta(null);
    setSheetRows([]);
    setErrorMsg(
      customMessage ||
        'Sua sessão do Google expirou ou precisa das permissões do Google Sheets. Clique em "Sign in with Google" para continuar.'
    );
  }, []);

  const loadSpreadsheets = useCallback(
    async (query: string) => {
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }

      setIsLoadingList(true);
      setErrorMsg(null);
      try {
        const files = await listGoogleSpreadsheets(token, query);
        setSpreadsheets(files);
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) {
          handleAuthExpired(err.message);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao listar planilhas.');
        }
      } finally {
        setIsLoadingList(false);
      }
    },
    [handleAuthExpired]
  );

  const loadSheetData = useCallback(
    async (spreadsheetId: string, tabTitle: string) => {
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setIsLoadingSheet(true);
      setErrorMsg(null);
      try {
        const values = await fetchSheetValues(token, spreadsheetId, tabTitle);
        setSheetRows(values);
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) {
          handleAuthExpired(err.message);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao ler dados da aba.');
        }
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleAuthExpired]
  );

  const handleSelectSpreadsheet = async (file: DriveSpreadsheetFile) => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setIsLoadingSheet(true);
    setErrorMsg(null);
    try {
      // Fetch metadata first to discover actual tab names (never hardcoding "Sheet1")
      const meta = await fetchSpreadsheetMetadata(token, file.id);
      setSelectedMeta(meta);
      const firstTab = meta.sheets[0]?.title || '';
      setActiveSheetTitle(firstTab);
      if (firstTab) {
        const values = await fetchSheetValues(token, meta.spreadsheetId, firstTab);
        setSheetRows(values);
      } else {
        setSheetRows([]);
      }
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleAuthExpired(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Não foi possível abrir a planilha.');
      }
    } finally {
      setIsLoadingSheet(false);
    }
  };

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
      loadSpreadsheets(appliedQuery);
    }
  }, [needsAuth, appliedQuery, loadSpreadsheets]);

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
    setSpreadsheets([]);
    setSelectedMeta(null);
    setSheetRows([]);
    setNeedsAuth(true);
    setStatusMsg('Conta Google desconectada com segurança.');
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
      if (err instanceof SheetsAuthExpiredError) {
        handleAuthExpired(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar a planilha.');
      }
    } finally {
      setIsMutating(false);
    }
  };

  const requestCreateSpreadsheet = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSheetName.trim() || 'RUN360X - Diário de Corridas';
    const initialRows = buildRun360xExportRows(userProfile, true);

    setPendingConfirm({
      title: 'Criar nova planilha no Google Sheets',
      description: `Deseja criar a planilha "${title}" no seu Google Drive com ${initialRows.length} linha(s) (cabeçalho + dados de corrida RUN360X)?`,
      confirmLabel: 'Criar planilha',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        const meta = await createRun360xSpreadsheet(token, title, initialRows);
        setIsCreateOpen(false);
        setSelectedMeta(meta);
        const firstTab = meta.sheets[0]?.title || '';
        setActiveSheetTitle(firstTab);
        if (firstTab) {
          await loadSheetData(meta.spreadsheetId, firstTab);
        }
        await loadSpreadsheets(appliedQuery);
        setStatusMsg(`Planilha "${meta.title}" criada com sucesso no Google Sheets.`);
      },
    });
  };

  const requestExportRun360xRows = () => {
    if (!selectedMeta || !activeSheetTitle) return;
    const includeHeaders = sheetRows.length === 0;
    const rows = buildRun360xExportRows(userProfile, includeHeaders);

    setPendingConfirm({
      title: 'Exportar treinos para o Google Sheets',
      description: `Deseja adicionar ${rows.length} linha(s) na aba "${activeSheetTitle}" da planilha "${selectedMeta.title}"?`,
      confirmLabel: 'Exportar linhas',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await appendSheetRows(token, selectedMeta.spreadsheetId, activeSheetTitle, rows);
        await loadSheetData(selectedMeta.spreadsheetId, activeSheetTitle);
        setStatusMsg(`${rows.length} linha(s) adicionada(s) em "${activeSheetTitle}".`);
      },
    });
  };

  const requestAppendCustomRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeta || !activeSheetTitle) return;
    const cells = rowValuesInput
      .split(',')
      .map((c) => c.trim())
      .filter((c, i, arr) => c.length > 0 || arr.length > 1);
    if (cells.length === 0 || cells.every((c) => !c)) {
      setErrorMsg('Informe ao menos um valor separado por vírgula para adicionar a linha.');
      return;
    }

    setPendingConfirm({
      title: 'Adicionar nova linha na planilha',
      description: `Deseja inserir uma nova linha com ${cells.length} coluna(s) na aba "${activeSheetTitle}" de "${selectedMeta.title}"?`,
      confirmLabel: 'Adicionar linha',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await appendSheetRows(token, selectedMeta.spreadsheetId, activeSheetTitle, [cells]);
        setIsAppendOpen(false);
        setRowValuesInput('');
        await loadSheetData(selectedMeta.spreadsheetId, activeSheetTitle);
        setStatusMsg('Nova linha adicionada à planilha.');
      },
    });
  };

  const requestUpdateCell = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeta || !activeSheetTitle) return;
    const cleanRange = targetRange.trim().toUpperCase();
    if (!/^[A-Z]+[0-9]+(:[A-Z]+[0-9]+)?$/.test(cleanRange)) {
      setErrorMsg('Informe uma célula ou intervalo A1 válido (ex: B2 ou A2:C2).');
      return;
    }

    setPendingConfirm({
      title: 'Confirmar alteração de célula',
      description: `Deseja sobrescrever o intervalo "${cleanRange}" na aba "${activeSheetTitle}" de "${selectedMeta.title}" com "${targetValue}"?`,
      confirmLabel: 'Atualizar célula',
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await updateSheetRangeValues(
          token,
          selectedMeta.spreadsheetId,
          activeSheetTitle,
          cleanRange,
          [[targetValue]]
        );
        setIsEditCellOpen(false);
        await loadSheetData(selectedMeta.spreadsheetId, activeSheetTitle);
        setStatusMsg(`Intervalo ${cleanRange} atualizado em "${activeSheetTitle}".`);
      },
    });
  };

  const requestClearRange = () => {
    if (!selectedMeta || !activeSheetTitle) return;
    const cleanRange = targetRange.trim().toUpperCase();
    if (!/^[A-Z]+[0-9]+(:[A-Z]+[0-9]+)?$/.test(cleanRange)) {
      setErrorMsg('Informe uma célula ou intervalo A1 válido para limpar (ex: B2 ou A2:E2).');
      return;
    }

    setPendingConfirm({
      title: 'Limpar células da planilha',
      description: `Tem certeza que deseja apagar o conteúdo do intervalo "${cleanRange}" na aba "${activeSheetTitle}" de "${selectedMeta.title}"?`,
      confirmLabel: 'Limpar intervalo',
      isDestructive: true,
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await clearSheetRangeValues(
          token,
          selectedMeta.spreadsheetId,
          activeSheetTitle,
          cleanRange
        );
        setIsEditCellOpen(false);
        await loadSheetData(selectedMeta.spreadsheetId, activeSheetTitle);
        setStatusMsg(`Intervalo ${cleanRange} limpo com sucesso.`);
      },
    });
  };

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/90 border-slate-800 text-slate-100';
  const subtleBg = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-700'
    : 'bg-slate-950/80 border-slate-800 text-slate-300';

  if (needsAuth) {
    return (
      <div className={`rounded-3xl border p-6 sm:p-10 max-w-2xl mx-auto shadow-xl ${cardBg}`}>
        <div className="flex flex-col items-center text-center space-y-5">
          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center ${
              isLight
                ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
            }`}
          >
            <FileSpreadsheet className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black tracking-tight">Google Sheets RUN360X</h2>
            <p className={`text-sm max-w-md mx-auto ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Conecte sua conta Google para abrir suas planilhas de treino, criar um diário de corridas automático, exportar histórico e editar células diretamente no app.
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
              <div className="font-bold mb-1">Abas Dinâmicas</div>
              <p className="opacity-80">Detecta automaticamente todas as abas reais de qualquer planilha.</p>
            </div>
            <div className={`p-3 rounded-2xl border ${subtleBg}`}>
              <div className="font-bold mb-1">Exportação de Treinos</div>
              <p className="opacity-80">Crie ou atualize planilhas com distância, pace, calorias e XP.</p>
            </div>
            <div className={`p-3 rounded-2xl border ${subtleBg}`}>
              <div className="font-bold mb-1">Confirmação Explícita</div>
              <p className="opacity-80">Toda criação, escrita ou limpeza exige sua confirmação antes.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const maxColumns = sheetRows.reduce((max, row) => Math.max(max, row.length), 0);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${cardBg}`}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isLight
                ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
            }`}
          >
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-black text-base tracking-tight truncate">
              Google Sheets · {googleUser?.email || 'Conectado'}
            </h2>
            <p className={`text-xs font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {spreadsheets.length} planilha(s) disponível(is) no seu Google Drive
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              isLight
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Nova Planilha RUN360X</span>
          </button>

          <button
            type="button"
            onClick={() => loadSpreadsheets(appliedQuery)}
            disabled={isLoadingList}
            className={`p-2 rounded-xl border transition cursor-pointer ${subtleBg}`}
            title="Atualizar lista"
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

      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setAppliedQuery(searchQuery);
        }}
        className={`rounded-2xl border p-3 flex flex-col sm:flex-row gap-2 ${cardBg}`}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar planilhas pelo nome (ex: RUN360X, Treinos, Maratona)..."
            className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none ${
              isLight
                ? 'bg-slate-50 border-slate-200 focus:border-emerald-500 text-slate-900'
                : 'bg-slate-950 border-slate-700 focus:border-emerald-400 text-slate-100'
            }`}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              isLight
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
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

      {/* Main Split View: Spreadsheet List + Sheet Data Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Spreadsheets List */}
        <div className={`lg:col-span-4 rounded-2xl border overflow-hidden ${cardBg}`}>
          <div className={`px-4 py-3 border-b flex items-center justify-between ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            <span className="text-xs font-mono font-bold uppercase opacity-75">
              Planilhas ({spreadsheets.length})
            </span>
            {isLoadingList && <span className="text-[11px] font-mono opacity-60">Carregando...</span>}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
            {spreadsheets.length === 0 && !isLoadingList ? (
              <div className="p-8 text-center text-xs opacity-65">
                Nenhuma planilha encontrada. Clique em "Nova Planilha RUN360X" para criar a primeira.
              </div>
            ) : (
              spreadsheets.map((file) => {
                const isSelected = selectedMeta?.spreadsheetId === file.id;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => handleSelectSpreadsheet(file)}
                    className={`w-full text-left p-3.5 transition cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? isLight
                          ? 'bg-emerald-50'
                          : 'bg-emerald-500/15'
                        : isLight
                          ? 'hover:bg-slate-50'
                          : 'hover:bg-slate-800/70'
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{file.name}</div>
                      {file.modifiedTime && (
                        <div className="text-[10px] font-mono opacity-60">
                          Atualizada em {formatShortDate(file.modifiedTime)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Spreadsheet Viewer & Editor */}
        <div className={`lg:col-span-8 rounded-2xl border p-4 sm:p-5 min-h-[400px] space-y-4 ${cardBg}`}>
          {!selectedMeta ? (
            <div className="h-72 flex flex-col items-center justify-center text-center gap-2 opacity-65">
              <Table2 className="w-8 h-8" />
              <p className="text-sm font-semibold">Selecione uma planilha à esquerda</p>
              <p className="text-xs max-w-sm">
                Visualize abas e células, exporte seus treinos do RUN360X ou crie uma nova planilha de acompanhamento no Google Sheets.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <h3 className="font-black text-base truncate">{selectedMeta.title}</h3>
                  {selectedMeta.spreadsheetUrl && (
                    <a
                      href={selectedMeta.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-mono text-emerald-400 hover:underline inline-flex items-center gap-1 mt-0.5"
                    >
                      <span>Abrir no Google Sheets</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isMutating || !activeSheetTitle}
                    onClick={requestExportRun360xRows}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                      isLight
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Exportar Treinos</span>
                  </button>

                  <button
                    type="button"
                    disabled={isMutating || !activeSheetTitle}
                    onClick={() => setIsAppendOpen(true)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer ${subtleBg}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Linha</span>
                  </button>

                  <button
                    type="button"
                    disabled={isMutating || !activeSheetTitle}
                    onClick={() => setIsEditCellOpen(true)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer ${subtleBg}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar / Limpar</span>
                  </button>

                  <button
                    type="button"
                    disabled={isLoadingSheet || !activeSheetTitle}
                    onClick={() => loadSheetData(selectedMeta.spreadsheetId, activeSheetTitle)}
                    className={`p-1.5 rounded-xl border cursor-pointer ${subtleBg}`}
                    title="Recarregar aba"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Dynamic Sheet Tab Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedMeta.sheets.map((tab) => {
                  const active = tab.title === activeSheetTitle;
                  return (
                    <button
                      key={tab.sheetId}
                      type="button"
                      onClick={() => {
                        setActiveSheetTitle(tab.title);
                        loadSheetData(selectedMeta.spreadsheetId, tab.title);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        active
                          ? isLight
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-400 text-slate-950'
                          : isLight
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      }`}
                    >
                      {tab.title}
                    </button>
                  );
                })}
              </div>

              {/* Table Grid */}
              {isLoadingSheet ? (
                <div className="h-56 flex items-center justify-center text-xs font-mono opacity-70">
                  Carregando dados da aba "{activeSheetTitle}"...
                </div>
              ) : sheetRows.length === 0 ? (
                <div className={`p-8 rounded-2xl border text-center text-xs opacity-70 ${subtleBg}`}>
                  Esta aba está vazia. Clique em "Exportar Treinos" ou "Linha" para adicionar registros.
                </div>
              ) : (
                <div className={`rounded-2xl border overflow-x-auto max-h-[420px] ${subtleBg}`}>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={isLight ? 'bg-slate-100 border-b border-slate-200' : 'bg-slate-900 border-b border-slate-800'}>
                        <th className="px-2.5 py-2 font-mono text-[10px] opacity-60 w-10">#</th>
                        {Array.from({ length: maxColumns }).map((_, colIdx) => (
                          <th key={colIdx} className="px-3 py-2 font-bold whitespace-nowrap">
                            {sheetRows[0]?.[colIdx] || `Col ${colIdx + 1}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {sheetRows.slice(1).map((row, rowIdx) => (
                        <tr
                          key={rowIdx}
                          className={isLight ? 'hover:bg-white' : 'hover:bg-slate-900/70'}
                        >
                          <td className="px-2.5 py-2 font-mono text-[10px] opacity-55">
                            {rowIdx + 2}
                          </td>
                          {Array.from({ length: maxColumns }).map((_, colIdx) => (
                            <td key={colIdx} className="px-3 py-2 whitespace-nowrap max-w-[240px] truncate">
                              {row[colIdx] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Spreadsheet Modal */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-4 ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base">Nova Planilha RUN360X</h3>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-500/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={requestCreateSpreadsheet} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Nome da Planilha</label>
                <input
                  type="text"
                  required
                  value={newSheetName}
                  onChange={(e) => setNewSheetName(e.target.value)}
                  placeholder="RUN360X - Diário de Corridas"
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-emerald-500 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-emerald-400 text-slate-100'
                  }`}
                />
              </div>

              <p className="text-xs opacity-70">
                A planilha será criada com a aba "Treinos RUN360X" já preenchida com o cabeçalho e seu histórico/resumo atual.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subtleBg}`}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                    isLight
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                  }`}
                >
                  Continuar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Append Row Modal */}
      {isAppendOpen && selectedMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsAppendOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border p-6 shadow-2xl space-y-4 ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base">Adicionar Linha em "{activeSheetTitle}"</h3>
              <button
                type="button"
                onClick={() => setIsAppendOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-500/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={requestAppendCustomRow} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">
                  Valores separados por vírgula
                </label>
                <input
                  type="text"
                  required
                  value={rowValuesInput}
                  onChange={(e) => setRowValuesInput(e.target.value)}
                  placeholder="Ex: 29/11/2026, 07:30, Treino 5K, 5.00, 24m30s, 4.90"
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-emerald-500 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-emerald-400 text-slate-100'
                  }`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAppendOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subtleBg}`}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                    isLight
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                  }`}
                >
                  Continuar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit / Clear Cell Range Modal */}
      {isEditCellOpen && selectedMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsEditCellOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-4 ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base">Editar ou Limpar Célula</h3>
              <button
                type="button"
                onClick={() => setIsEditCellOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-500/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={requestUpdateCell} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Célula ou Intervalo (Notação A1)</label>
                <input
                  type="text"
                  required
                  value={targetRange}
                  onChange={(e) => setTargetRange(e.target.value)}
                  placeholder="Ex: B2 ou A2:C2"
                  className={`w-full px-3 py-2 rounded-xl border text-sm font-mono outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-emerald-500 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-emerald-400 text-slate-100'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Novo Valor (para atualizar)</label>
                <input
                  type="text"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  placeholder="Digite o novo valor da célula"
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-emerald-500 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-emerald-400 text-slate-100'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={requestClearRange}
                  className="px-3 py-2 rounded-xl text-xs font-bold border border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Limpar Intervalo</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditCellOpen(false)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subtleBg}`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                      isLight
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                    }`}
                  >
                    Atualizar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal for all mutating / destructive Sheets operations */}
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
                    : 'bg-emerald-500/15 text-emerald-400'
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
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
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
