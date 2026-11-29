import React, { Component, ErrorInfo, ReactNode, useState, useEffect } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  History,
  Database,
  ShieldCheck,
} from 'lucide-react';
import { UserProfile } from '../types';
import { googleSignIn, logout } from '../utils/gmailAuth';
import {
  CloudAthleteProfileDoc,
  CloudWorkoutRecordDoc,
  syncUserProfileToCloud,
  subscribeUserCloudProfile,
  subscribeCloudWorkouts,
  deleteCloudWorkout,
} from '../utils/cloudSync';

interface ErrorBoundaryProps {
  children: ReactNode;
  theme: 'dark' | 'light';
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class CloudErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  declare setState: (state: Partial<ErrorBoundaryState>) => void;
  state: ErrorBoundaryState;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Erro inesperado no Firebase.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Firebase CloudSyncPanel ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const isLight = this.props.theme === 'light';
      return (
        <div
          className={`rounded-2xl border p-5 space-y-3 ${
            isLight
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/30 border-rose-500/40 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Falha na sincronização com o Firebase</span>
          </div>
          <p className="text-xs opacity-85 break-words">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface CloudSyncPanelProps {
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  userProfile: UserProfile;
  onApplyCloudProfile: (cloudDoc: CloudAthleteProfileDoc) => void;
  theme: 'dark' | 'light';
}

const CloudSyncPanelInner: React.FC<CloudSyncPanelProps> = ({
  firebaseUser,
  authReady,
  userProfile,
  onApplyCloudProfile,
  theme,
}) => {
  const isLight = theme === 'light';
  const [cloudProfile, setCloudProfile] = useState<CloudAthleteProfileDoc | null>(null);
  const [cloudWorkouts, setCloudWorkouts] = useState<CloudWorkoutRecordDoc[]>([]);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setCloudProfile(null);
      setCloudWorkouts([]);
      return;
    }

    const unsubProfile = subscribeUserCloudProfile(
      firebaseUser.uid,
      (docData) => {
        setCloudProfile(docData);
      },
      (err) => {
        setErrorMessage(
          err.message.includes('Quota exceeded')
            ? 'Cota diária gratuita do Firestore atingida. A cota é renovada amanhã.'
            : 'Erro ao sincronizar perfil na nuvem.'
        );
      }
    );

    const unsubWorkouts = subscribeCloudWorkouts(
      firebaseUser.uid,
      (items) => {
        setCloudWorkouts(items);
      },
      (err) => {
        setErrorMessage(
          err.message.includes('Quota exceeded')
            ? 'Cota diária gratuita do Firestore atingida. A cota é renovada amanhã.'
            : 'Erro ao carregar histórico de treinos na nuvem.'
        );
      }
    );

    return () => {
      unsubProfile();
      unsubWorkouts();
    };
  }, [authReady, firebaseUser]);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await googleSignIn();
      await syncUserProfileToCloud(res.user, userProfile);
      setStatusMessage('Conta Google conectada e perfil salvo no Firebase Firestore.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Não foi possível entrar com o Google.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleManualSync = async () => {
    if (!firebaseUser) return;
    setIsSyncing(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await syncUserProfileToCloud(firebaseUser, userProfile);
      setStatusMessage('Perfil e metas sincronizados com o Cloud Firestore.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message.includes('Quota exceeded')
          ? 'Cota diária gratuita do Firestore excedida.'
          : 'Erro ao sincronizar com o Firestore.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmDeleteWorkout = async (workoutId: string) => {
    if (!firebaseUser) return;
    setPendingDeleteId(null);
    setErrorMessage(null);
    try {
      await deleteCloudWorkout(firebaseUser.uid, workoutId);
      setStatusMessage('Registro de treino removido da nuvem.');
    } catch {
      setErrorMessage('Não foi possível excluir este treino da nuvem.');
    }
  };

  const handleSignOut = async () => {
    await logout();
    setStatusMessage('Sessão Firebase encerrada.');
  };

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/90 border-slate-800 text-slate-100';
  const subtleBg = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-700'
    : 'bg-slate-950/80 border-slate-800 text-slate-300';

  return (
    <div className={`rounded-3xl border p-5 sm:p-6 space-y-5 shadow-lg ${cardBg}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
              firebaseUser
                ? isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                : isLight
                  ? 'bg-orange-50 border-orange-200 text-orange-600'
                  : 'bg-cyan-500/15 border-cyan-500/35 text-cyan-400'
            }`}
          >
            {firebaseUser ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="font-black text-base tracking-tight flex items-center gap-2">
              <span>Firebase Cloud Sync</span>
              {firebaseUser && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  CONECTADO
                </span>
              )}
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {firebaseUser
                ? `${firebaseUser.displayName || 'Atleta'} · ${firebaseUser.email || ''}`
                : 'Entre com sua conta Google para salvar seu perfil, XP e treinos na nuvem com segurança.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!firebaseUser ? (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={isLoggingIn}
              className="gsi-material-button inline-flex items-center justify-center gap-2.5 px-4 py-2 rounded-full bg-white text-[#1f1f1f] border border-[#747775] hover:bg-[#f8fafd] shadow-sm font-medium text-xs transition cursor-pointer disabled:opacity-60"
            >
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="block w-4 h-4 shrink-0"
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
              </svg>
              <span>{isLoggingIn ? 'Conectando...' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  isLight
                    ? 'bg-orange-500 hover:bg-orange-600 text-white'
                    : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Sincronizando...' : 'Salvar na Nuvem'}</span>
              </button>

              {cloudProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyCloudProfile(cloudProfile);
                    setStatusMessage('Dados restaurados do Cloud Firestore para este dispositivo.');
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${subtleBg}`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Restaurar Nuvem</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${subtleBg}`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {firebaseUser && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Cloud Profile Summary */}
          <div className={`lg:col-span-5 rounded-2xl border p-4 space-y-3 ${subtleBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Perfil no Firestore</span>
              </span>
              <span className="text-[10px] font-mono opacity-65">Privado (Owner-Only)</span>
            </div>

            {cloudProfile ? (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className={`p-2.5 rounded-xl border ${cardBg}`}>
                  <div className="opacity-60 text-[10px] font-mono">NÍVEL / XP</div>
                  <div className="font-black">
                    LVL {cloudProfile.level} · {cloudProfile.xp} XP
                  </div>
                </div>
                <div className={`p-2.5 rounded-xl border ${cardBg}`}>
                  <div className="opacity-60 text-[10px] font-mono">DISTÂNCIA</div>
                  <div className="font-black">{cloudProfile.totalDistanceKm.toFixed(1)} km</div>
                </div>
                <div className={`p-2.5 rounded-xl border ${cardBg}`}>
                  <div className="opacity-60 text-[10px] font-mono">META SEMANAL</div>
                  <div className="font-black">
                    {cloudProfile.weeklyTargetKm} km / {cloudProfile.weeklyTargetSessions}x
                  </div>
                </div>
                <div className={`p-2.5 rounded-xl border ${cardBg}`}>
                  <div className="opacity-60 text-[10px] font-mono">SETORES</div>
                  <div className="font-black">{cloudProfile.conqueredSectorsCount}</div>
                </div>
              </div>
            ) : (
              <p className="text-xs opacity-70">
                Clique em "Salvar na Nuvem" ou finalize uma corrida para criar seu backup no Firestore.
              </p>
            )}
          </div>

          {/* Cloud Workout History */}
          <div className={`lg:col-span-7 rounded-2xl border p-4 space-y-3 ${subtleBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase flex items-center gap-1.5">
                <History className="w-4 h-4 text-cyan-400" />
                <span>Treinos na Nuvem ({cloudWorkouts.length})</span>
              </span>
            </div>

            {cloudWorkouts.length === 0 ? (
              <p className="text-xs opacity-70 py-4 text-center">
                Nenhum treino sincronizado ainda. Ao finalizar uma corrida conectado, ela será salva automaticamente aqui.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {cloudWorkouts.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${cardBg}`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{item.levelTitle}</div>
                      <div className="text-[11px] font-mono opacity-75">
                        {(item.distanceMeters / 1000).toFixed(2)} km · {item.avgPaceMinKm.toFixed(2)} min/km · +{item.xpEarned} XP
                      </div>
                    </div>

                    {pendingDeleteId === item.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleConfirmDeleteWorkout(item.id)}
                          className="px-2 py-1 rounded-lg bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${subtleBg}`}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(item.id)}
                        className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
                        title="Excluir treino da nuvem"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const CloudSyncPanel: React.FC<CloudSyncPanelProps> = (props) => (
  <CloudErrorBoundary theme={props.theme}>
    <CloudSyncPanelInner {...props} />
  </CloudErrorBoundary>
);
