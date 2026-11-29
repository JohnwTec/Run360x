import React, { useState, useEffect, useCallback } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Contact,
  UserPlus,
  Search,
  RefreshCw,
  LogOut,
  Mail,
  Phone,
  Building2,
  Pencil,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  X,
  Users,
  Sparkles,
  FileText,
} from 'lucide-react';
import {
  initAuth,
  googleSignIn,
  getAccessToken,
  clearCachedAccessToken,
  logout,
} from '../utils/gmailAuth';
import {
  GoogleContactItem,
  MyGoogleAccountProfile,
  ContactDraftPayload,
  ContactsAuthExpiredError,
  fetchMyGoogleProfile,
  fetchGoogleContacts,
  searchGoogleContacts,
  fetchOtherGoogleContacts,
  createGoogleContact,
  updateGoogleContact,
  deleteGoogleContact,
} from '../utils/contactsApi';

interface ContactsHubViewProps {
  theme: 'dark' | 'light';
  onSendEmailToContact?: (recipient: { email: string; name?: string }) => void;
}

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  isDestructive?: boolean;
  onConfirm: () => Promise<void>;
}

const EMPTY_FORM: ContactDraftPayload = {
  givenName: '',
  familyName: '',
  email: '',
  phone: '',
  organization: '',
  jobTitle: '',
  notes: '',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ContactsHubView: React.FC<ContactsHubViewProps> = ({
  theme,
  onSendEmailToContact,
}) => {
  const isLight = theme === 'light';

  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  const [myProfile, setMyProfile] = useState<MyGoogleAccountProfile | null>(null);
  const [activeList, setActiveList] = useState<'connections' | 'other'>('connections');
  const [contacts, setContacts] = useState<GoogleContactItem[]>([]);
  const [selectedContact, setSelectedContact] = useState<GoogleContactItem | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [appliedQuery, setAppliedQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingContact, setEditingContact] = useState<GoogleContactItem | null>(null);
  const [formState, setFormState] = useState<ContactDraftPayload>(EMPTY_FORM);

  // Mandatory explicit confirmation dialog state
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  const handleAuthExpired = useCallback((customMessage?: string) => {
    clearCachedAccessToken();
    setNeedsAuth(true);
    setSelectedContact(null);
    setErrorMsg(
      customMessage ||
        'Sua sessão do Google expirou ou precisa das permissões de Contatos. Clique em "Sign in with Google" para continuar.'
    );
  }, []);

  const loadContactsData = useCallback(
    async (listMode: 'connections' | 'other', query: string) => {
      const token = await getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }

      setIsLoading(true);
      setErrorMsg(null);
      try {
        const [profile, items] = await Promise.all([
          fetchMyGoogleProfile(token),
          listMode === 'other'
            ? fetchOtherGoogleContacts(token)
            : query.trim()
              ? searchGoogleContacts(token, query)
              : fetchGoogleContacts(token, 100),
        ]);
        setMyProfile(profile);
        setContacts(items);
      } catch (err) {
        if (err instanceof ContactsAuthExpiredError) {
          handleAuthExpired(err.message);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar Google Contatos.');
        }
      } finally {
        setIsLoading(false);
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
      loadContactsData(activeList, appliedQuery);
    }
  }, [needsAuth, activeList, appliedQuery, loadContactsData]);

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
    setMyProfile(null);
    setContacts([]);
    setSelectedContact(null);
    setNeedsAuth(true);
    setStatusMsg('Conta Google desconectada com segurança.');
  };

  const openCreateModal = () => {
    setEditingContact(null);
    setFormState(EMPTY_FORM);
    setIsFormOpen(true);
  };

  const openEditModal = (contact: GoogleContactItem) => {
    setEditingContact(contact);
    setFormState({
      givenName: contact.givenName || contact.displayName,
      familyName: contact.familyName || '',
      email: contact.email || '',
      phone: contact.phone || '',
      organization: contact.organization || '',
      jobTitle: contact.jobTitle || '',
      notes: contact.notes || '',
    });
    setIsFormOpen(true);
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
      if (err instanceof ContactsAuthExpiredError) {
        handleAuthExpired(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar Google Contatos.');
      }
    } finally {
      setIsMutating(false);
    }
  };

  const requestSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = [formState.givenName.trim(), formState.familyName.trim()]
      .filter(Boolean)
      .join(' ');
    if (!fullName && !formState.email.trim() && !formState.phone.trim()) {
      setErrorMsg('Informe ao menos o nome, e-mail ou telefone do contato.');
      return;
    }

    if (editingContact) {
      setPendingConfirm({
        title: 'Confirmar atualização de contato',
        description: `Deseja salvar as alterações em "${fullName || editingContact.displayName}" no seu Google Contatos?`,
        confirmLabel: 'Salvar alterações',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setNeedsAuth(true);
            return;
          }
          const updated = await updateGoogleContact(
            token,
            editingContact.resourceName,
            editingContact.etag,
            formState
          );
          setIsFormOpen(false);
          setEditingContact(null);
          setSelectedContact(updated);
          setStatusMsg(`Contato "${updated.displayName}" atualizado no Google Contatos.`);
          await loadContactsData(activeList, appliedQuery);
        },
      });
    } else {
      setPendingConfirm({
        title: 'Adicionar novo contato',
        description: `Deseja criar o contato "${fullName || formState.email || formState.phone}" na sua conta Google Contatos?`,
        confirmLabel: 'Criar contato',
        onConfirm: async () => {
          const token = await getAccessToken();
          if (!token) {
            setNeedsAuth(true);
            return;
          }
          const created = await createGoogleContact(token, formState);
          setIsFormOpen(false);
          setActiveList('connections');
          setSelectedContact(created);
          setStatusMsg(`Contato "${created.displayName}" adicionado ao Google Contatos.`);
          await loadContactsData('connections', appliedQuery);
        },
      });
    }
  };

  const requestDeleteContact = (contact: GoogleContactItem) => {
    setPendingConfirm({
      title: 'Excluir contato permanentemente',
      description: `Tem certeza que deseja excluir "${contact.displayName}" do seu Google Contatos? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir contato',
      isDestructive: true,
      onConfirm: async () => {
        const token = await getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          return;
        }
        await deleteGoogleContact(token, contact.resourceName);
        setSelectedContact(null);
        setContacts((prev) => prev.filter((c) => c.resourceName !== contact.resourceName));
        setStatusMsg(`Contato "${contact.displayName}" excluído do Google Contatos.`);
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
                ? 'bg-orange-50 border-orange-200 text-orange-600'
                : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
            }`}
          >
            <Contact className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-black tracking-tight">Google Contatos RUN360X</h2>
            <p className={`text-sm max-w-md mx-auto ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Conecte sua conta Google para gerenciar parceiros de corrida, treinadores e contatos de emergência SOS, além de enviar relatórios por e-mail em um clique.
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
              <div className="font-bold mb-1">Agenda & Busca</div>
              <p className="opacity-80">Veja seus contatos e outros contatos salvos na sua conta Google.</p>
            </div>
            <div className={`p-3 rounded-2xl border ${subtleBg}`}>
              <div className="font-bold mb-1">Integração Gmail</div>
              <p className="opacity-80">Envie e-mails ou relatórios de treino diretamente para qualquer contato.</p>
            </div>
            <div className={`p-3 rounded-2xl border ${subtleBg}`}>
              <div className="font-bold mb-1">Confirmação Explícita</div>
              <p className="opacity-80">Criar, editar ou excluir contatos exige sempre sua confirmação.</p>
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
          {myProfile?.photoUrl ? (
            <img
              src={myProfile.photoUrl}
              alt={myProfile.displayName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover border border-cyan-500/30 shrink-0"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isLight
                  ? 'bg-orange-50 border-orange-200 text-orange-600'
                  : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400'
              }`}
            >
              <Contact className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-black text-base tracking-tight truncate">
              Google Contatos · {myProfile?.displayName || googleUser?.displayName || 'Conectado'}
            </h2>
            <p className={`text-xs font-mono truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {myProfile?.email || googleUser?.email || 'Sincronizado com People API'}
              {myProfile?.phone ? ` · ${myProfile.phone}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              isLight
                ? 'bg-orange-500 hover:bg-orange-600 text-white'
                : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Novo Contato</span>
          </button>

          <button
            type="button"
            onClick={() => loadContactsData(activeList, appliedQuery)}
            disabled={isLoading}
            className={`p-2 rounded-xl border transition cursor-pointer ${subtleBg}`}
            title="Atualizar contatos"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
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

      {/* Search & List Mode Bar */}
      <div className={`rounded-2xl border p-3 space-y-3 ${cardBg}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveList('connections');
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
              placeholder="Buscar contato por nome, e-mail, telefone ou assessoria..."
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
          <button
            type="button"
            onClick={() => {
              setActiveList('connections');
              setSelectedContact(null);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeList === 'connections'
                ? isLight
                  ? 'bg-orange-500 text-white'
                  : 'bg-cyan-400 text-slate-950'
                : isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Meus Contatos</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveList('other');
              setSelectedContact(null);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              activeList === 'other'
                ? isLight
                  ? 'bg-orange-500 text-white'
                  : 'bg-cyan-400 text-slate-950'
                : isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Outros Contatos</span>
          </button>
        </div>
      </div>

      {/* Split View: Contacts List + Contact Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: List */}
        <div className={`lg:col-span-5 rounded-2xl border overflow-hidden ${cardBg}`}>
          <div className={`px-4 py-3 border-b flex items-center justify-between ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
            <span className="text-xs font-mono font-bold uppercase opacity-75">
              Contatos ({contacts.length})
            </span>
            {isLoading && <span className="text-[11px] font-mono opacity-60">Carregando...</span>}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
            {contacts.length === 0 && !isLoading ? (
              <div className="p-8 text-center text-xs opacity-65">
                Nenhum contato encontrado.
              </div>
            ) : (
              contacts.map((contact) => {
                const isSelected = selectedContact?.resourceName === contact.resourceName;
                return (
                  <button
                    key={contact.resourceName}
                    type="button"
                    onClick={() => setSelectedContact(contact)}
                    className={`w-full text-left p-3.5 transition cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? isLight
                          ? 'bg-orange-50'
                          : 'bg-cyan-500/15'
                        : isLight
                          ? 'hover:bg-slate-50'
                          : 'hover:bg-slate-800/70'
                    }`}
                  >
                    {contact.photoUrl ? (
                      <img
                        src={contact.photoUrl}
                        alt={contact.displayName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-700/40"
                      />
                    ) : (
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                          isLight
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-cyan-500/20 text-cyan-300'
                        }`}
                      >
                        {getInitials(contact.displayName)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{contact.displayName}</div>
                      <div className="text-[11px] opacity-65 truncate">
                        {contact.email || contact.phone || contact.organization || 'Sem detalhes'}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Selected Contact Detail */}
        <div className={`lg:col-span-7 rounded-2xl border p-5 min-h-[360px] ${cardBg}`}>
          {!selectedContact ? (
            <div className="h-64 flex flex-col items-center justify-center text-center gap-2 opacity-65">
              <Contact className="w-8 h-8" />
              <p className="text-sm font-semibold">Selecione um contato para ver os detalhes</p>
              <p className="text-xs max-w-xs">
                Você pode adicionar novos parceiros de corrida ou treinadores, editar dados ou enviar um e-mail pelo Gmail.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3.5 min-w-0">
                  {selectedContact.photoUrl ? (
                    <img
                      src={selectedContact.photoUrl}
                      alt={selectedContact.displayName}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-2xl object-cover border border-cyan-500/30 shrink-0"
                    />
                  ) : (
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-black shrink-0 ${
                        isLight
                          ? 'bg-orange-100 text-orange-700'
                          : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {getInitials(selectedContact.displayName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-lg font-black truncate">{selectedContact.displayName}</h3>
                    {(selectedContact.jobTitle || selectedContact.organization) && (
                      <p className="text-xs opacity-75 truncate">
                        {[selectedContact.jobTitle, selectedContact.organization]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedContact.email && onSendEmailToContact && (
                    <button
                      type="button"
                      onClick={() =>
                        onSendEmailToContact({
                          email: selectedContact.email,
                          name: selectedContact.displayName,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                        isLight
                          ? 'bg-orange-500 hover:bg-orange-600 text-white'
                          : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Enviar E-mail</span>
                    </button>
                  )}

                  {selectedContact.source === 'connections' && (
                    <>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => openEditModal(selectedContact)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer ${subtleBg}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => requestDeleteContact(selectedContact)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-rose-500/35 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={`p-3.5 rounded-2xl border space-y-1 ${subtleBg}`}>
                  <div className="text-[11px] font-mono uppercase opacity-65 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>E-mail</span>
                  </div>
                  <div className="text-sm font-semibold break-all">
                    {selectedContact.email || 'Não informado'}
                  </div>
                </div>

                <div className={`p-3.5 rounded-2xl border space-y-1 ${subtleBg}`}>
                  <div className="text-[11px] font-mono uppercase opacity-65 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    <span>Telefone</span>
                  </div>
                  <div className="text-sm font-semibold break-all">
                    {selectedContact.phone || 'Não informado'}
                  </div>
                </div>

                <div className={`p-3.5 rounded-2xl border space-y-1 ${subtleBg}`}>
                  <div className="text-[11px] font-mono uppercase opacity-65 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Equipe / Organização</span>
                  </div>
                  <div className="text-sm font-semibold">
                    {selectedContact.organization || 'Não informada'}
                  </div>
                </div>

                <div className={`p-3.5 rounded-2xl border space-y-1 ${subtleBg}`}>
                  <div className="text-[11px] font-mono uppercase opacity-65 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Notas</span>
                  </div>
                  <div className="text-sm font-medium whitespace-pre-wrap">
                    {selectedContact.notes || 'Sem observações'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Contact Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsFormOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-lg rounded-3xl border p-6 shadow-2xl space-y-4 ${cardBg}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-cyan-400" />
                <h3 className="font-black text-base">
                  {editingContact ? 'Editar Contato' : 'Novo Contato no Google'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-500/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={requestSaveContact} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Nome</label>
                  <input
                    type="text"
                    value={formState.givenName}
                    onChange={(e) => setFormState((s) => ({ ...s, givenName: e.target.value }))}
                    placeholder="Ex: Carlos"
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                        : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Sobrenome</label>
                  <input
                    type="text"
                    value={formState.familyName}
                    onChange={(e) => setFormState((s) => ({ ...s, familyName: e.target.value }))}
                    placeholder="Ex: Silva"
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                        : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">E-mail</label>
                  <input
                    type="email"
                    value={formState.email}
                    onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                    placeholder="atleta@exemplo.com"
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                        : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Telefone</label>
                  <input
                    type="tel"
                    value={formState.phone}
                    onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                    placeholder="+55 11 99999-9999"
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                        : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Assessoria / Equipe</label>
                  <input
                    type="text"
                    value={formState.organization}
                    onChange={(e) => setFormState((s) => ({ ...s, organization: e.target.value }))}
                    placeholder="Ex: RUN360X Runners"
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                        : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Função / Papel</label>
                  <input
                    type="text"
                    value={formState.jobTitle}
                    onChange={(e) => setFormState((s) => ({ ...s, jobTitle: e.target.value }))}
                    placeholder="Ex: Treinador / Contato SOS"
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                        : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Observações</label>
                <textarea
                  rows={3}
                  value={formState.notes}
                  onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                  placeholder="Ex: Pace alvo 4:30/km, treina no Parque Ibirapuera"
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none resize-y ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 focus:border-orange-400 text-slate-900'
                      : 'bg-slate-950 border-slate-700 focus:border-cyan-400 text-slate-100'
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${subtleBg}`}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                    isLight
                      ? 'bg-orange-500 hover:bg-orange-600 text-white'
                      : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                  }`}
                >
                  {editingContact ? 'Continuar' : 'Criar Contato'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for all mutating / destructive Contacts operations */}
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
