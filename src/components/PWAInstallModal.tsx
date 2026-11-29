import React, { useState, useEffect, useMemo } from 'react';
import {
  Smartphone,
  Watch,
  Share2,
  PlusSquare,
  Download,
  X,
  CheckCircle2,
  Copy,
  Check,
  FileCode2,
  Terminal,
  Package,
  Info,
} from 'lucide-react';
import { tacticalAudio } from '../utils/audio';
import {
  PLATFORM_INSTALLER_SPECS,
  EcosystemId,
  DeviceTarget,
  InstallerFileEntry,
} from '../data/platformInstallers';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme?: 'dark' | 'light';
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const ECOSYSTEM_TABS: { id: EcosystemId; label: string }[] = [
  { id: 'android', label: 'Android' },
  { id: 'apple', label: 'Apple' },
  { id: 'xiaomi', label: 'Xiaomi HyperOS' },
];

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [ecosystem, setEcosystem] = useState<EcosystemId>('android');
  const [device, setDevice] = useState<DeviceTarget>('mobile');
  const [selectedFileId, setSelectedFileId] = useState<string>('');
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [installedSuccess, setInstalledSuccess] = useState<boolean>(false);
  const [manualPwaHint, setManualPwaHint] = useState<string | null>(null);
  const [copiedCommand, setCopiedCommand] = useState<boolean>(false);
  const [copiedFileId, setCopiedFileId] = useState<string | null>(null);

  useEffect(() => {
    const isInStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(isInStandaloneMode);

    const ua = window.navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) {
      setEcosystem('apple');
    } else if (/xiaomi|redmi|poco|miui|hyperos/.test(ua)) {
      setEcosystem('xiaomi');
    } else {
      setEcosystem('android');
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalledSuccess(true);
      setIsStandalone(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const activeSpec = useMemo(
    () => PLATFORM_INSTALLER_SPECS[ecosystem][device],
    [ecosystem, device]
  );

  useEffect(() => {
    setSelectedFileId(activeSpec.files[0]?.id ?? '');
    setManualPwaHint(null);
    setCopiedCommand(false);
  }, [activeSpec]);

  const activeFile: InstallerFileEntry | undefined = useMemo(
    () =>
      activeSpec.files.find((f) => f.id === selectedFileId) ??
      activeSpec.files[0],
    [activeSpec, selectedFileId]
  );

  if (!isOpen) return null;

  const triggerDownload = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadBundle = () => {
    const bundlePayload = {
      app: 'RUN360X',
      ecosystem: activeSpec.ecosystem,
      device: activeSpec.device,
      packageId: activeSpec.packageId,
      outputFormat: activeSpec.outputFormat,
      minOs: activeSpec.minOs,
      buildTool: activeSpec.buildTool,
      buildCommand: activeSpec.buildCommand,
      steps: activeSpec.steps,
      files: activeSpec.files.map((f) => ({
        repoPath: f.repoPath,
        filename: f.filename,
        content: f.content,
      })),
    };
    triggerDownload(
      `run360x-${activeSpec.ecosystem}-${activeSpec.device}-installer-pack.json`,
      JSON.stringify(bundlePayload, null, 2),
      'application/json'
    );
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(activeSpec.buildCommand);
      setCopiedCommand(true);
      window.setTimeout(() => setCopiedCommand(false), 2000);
    } catch {
      setCopiedCommand(false);
    }
  };

  const handleCopyFile = async (file: InstallerFileEntry) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedFileId(file.id);
      window.setTimeout(() => setCopiedFileId(null), 2000);
    } catch {
      setCopiedFileId(null);
    }
  };

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalledSuccess(true);
        tacticalAudio.playLevelUpSound();
      }
      setDeferredPrompt(null);
      return;
    }

    if (ecosystem === 'apple') {
      setManualPwaHint(
        'No Safari do iPhone/iPad: toque em Compartilhar na barra inferior e escolha "Adicionar à Tela de Início".'
      );
    } else if (ecosystem === 'xiaomi') {
      setManualPwaHint(
        'No Mi Browser ou Chrome do HyperOS: abra o menu (⋮ ou ≡), toque em "Instalar aplicativo" / "Adicionar à tela inicial" e libere o uso de bateria sem restrições.'
      );
    } else {
      setManualPwaHint(
        'No Chrome ou Samsung Internet: abra o menu do navegador (⋮) e toque em "Instalar aplicativo" ou "Adicionar à tela inicial".'
      );
    }
  };

  const surfaceClass = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-950 border-slate-800 text-slate-100';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const subtleSurface = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-900/80 border-slate-800';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="installer-modal-title"
    >
      <div
        className={`w-full max-w-4xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${surfaceClass}`}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b ${
            isLight ? 'border-slate-200' : 'border-slate-800'
          }`}
        >
          <div className="min-w-0">
            <p className={`text-xs font-medium ${mutedText}`}>
              Celular & Smartwatch · Android, Apple e Xiaomi HyperOS
            </p>
            <h2
              id="installer-modal-title"
              className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5"
            >
              Central de Instalação RUN360X
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar central de instalação"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Platform & Device Selectors */}
        <div
          className={`px-5 sm:px-6 py-3.5 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
            isLight ? 'bg-slate-50/70 border-slate-200' : 'bg-slate-900/50 border-slate-800'
          }`}
        >
          {/* Ecosystem segmented tabs */}
          <div
            className={`inline-flex p-1 rounded-xl border ${
              isLight
                ? 'bg-slate-100 border-slate-200'
                : 'bg-slate-900 border-slate-800'
            }`}
            role="tablist"
            aria-label="Ecossistema"
          >
            {ECOSYSTEM_TABS.map((tab) => {
              const active = ecosystem === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setEcosystem(tab.id)}
                  className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? isLight
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'bg-cyan-500 text-slate-950'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Device segmented toggle */}
          <div
            className={`inline-flex p-1 rounded-xl border ${
              isLight
                ? 'bg-slate-100 border-slate-200'
                : 'bg-slate-900 border-slate-800'
            }`}
            role="tablist"
            aria-label="Tipo de dispositivo"
          >
            <button
              type="button"
              role="tab"
              aria-selected={device === 'mobile'}
              onClick={() => setDevice('mobile')}
              className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                device === 'mobile'
                  ? isLight
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'bg-slate-800 text-white'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Celular</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={device === 'watch'}
              onClick={() => setDevice('watch')}
              className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                device === 'watch'
                  ? isLight
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'bg-slate-800 text-white'
                  : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Watch className="w-4 h-4" />
              <span>Smartwatch</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Installed Status Banner */}
          {(isStandalone || installedSuccess) && device === 'mobile' && (
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-3 text-sm ${
                isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {installedSuccess
                    ? 'Instalação do RUN360X iniciada com sucesso'
                    : 'RUN360X já está em execução no modo aplicativo'}
                </p>
                <p className="text-xs opacity-85 mt-0.5">
                  Os arquivos de empacotamento nativo abaixo continuam disponíveis para publicação nas lojas ou relógios.
                </p>
              </div>
            </div>
          )}

          {/* Target Overview + Primary Actions */}
          <div className={`p-4 sm:p-5 rounded-2xl border ${subtleSurface}`}>
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-lg font-bold tracking-tight">
                  {activeSpec.title}
                </h3>
                <p className={`text-sm ${mutedText}`}>{activeSpec.subtitle}</p>
                <div
                  className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono pt-1 ${mutedText}`}
                >
                  <span>ID: {activeSpec.packageId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Saída: {activeSpec.outputFormat}</span>
                  <span aria-hidden="true">·</span>
                  <span>Requisito: {activeSpec.minOs}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {device === 'mobile' && (
                  <button
                    type="button"
                    onClick={handleInstallPwa}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Instalar PWA Agora</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDownloadBundle}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    device === 'watch'
                      ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 border-cyan-500'
                      : isLight
                      ? 'bg-white border-slate-300 text-slate-900 hover:bg-slate-100'
                      : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                  }`}
                >
                  <Package className="w-4 h-4" />
                  <span>Baixar Pacote ({activeSpec.files.length} arquivos)</span>
                </button>
              </div>
            </div>

            {/* Inline PWA Manual Hint (replaces window.alert) */}
            {manualPwaHint && (
              <div
                className={`mt-4 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                  isLight
                    ? 'bg-cyan-50 border-cyan-200 text-cyan-950'
                    : 'bg-cyan-950/40 border-cyan-500/30 text-cyan-200'
                }`}
              >
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-500" />
                <div className="space-y-1">
                  <p className="leading-relaxed">{manualPwaHint}</p>
                  {ecosystem === 'apple' && (
                    <p className="inline-flex items-center gap-1.5 opacity-90">
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Compartilhar</span>
                      <span aria-hidden="true">→</span>
                      <PlusSquare className="w-3.5 h-3.5" />
                      <span>Adicionar à Tela de Início</span>
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Build Command + Step-by-Step Instructions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className={`lg:col-span-5 p-4 rounded-2xl border space-y-3 ${subtleSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Passo a passo de instalação</h4>
                <span className={`text-xs ${mutedText}`}>{activeSpec.buildTool}</span>
              </div>

              <ol className={`space-y-2.5 text-xs leading-relaxed ${mutedText}`}>
                {activeSpec.steps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2.5">
                    <span
                      className={`w-5 h-5 rounded-md text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                        isLight
                          ? 'bg-slate-200 text-slate-800'
                          : 'bg-slate-800 text-cyan-300'
                      }`}
                    >
                      {index + 1}
                    </span>
                    <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>
                      {step}
                    </span>
                  </li>
                ))}
              </ol>

              {/* Copyable build command */}
              <div className="pt-2">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className={`inline-flex items-center gap-1.5 font-medium ${mutedText}`}>
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Comando de compilação</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCommand}
                    className={`inline-flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer ${
                      isLight
                        ? 'text-cyan-700 hover:text-cyan-900'
                        : 'text-cyan-400 hover:text-cyan-300'
                    }`}
                  >
                    {copiedCommand ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
                <pre
                  className={`p-3 rounded-xl text-[11px] font-mono overflow-x-auto border ${
                    isLight
                      ? 'bg-slate-900 text-cyan-300 border-slate-800'
                      : 'bg-slate-950 text-cyan-300 border-slate-800'
                  }`}
                >
                  <code>{activeSpec.buildCommand}</code>
                </pre>
              </div>
            </div>

            {/* File Selector & Live Code Preview */}
            <div
              className={`lg:col-span-7 rounded-2xl border flex flex-col overflow-hidden ${subtleSurface}`}
            >
              <div
                className={`p-3.5 border-b ${
                  isLight ? 'border-slate-200' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h4 className="text-sm font-semibold inline-flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-cyan-500" />
                    <span>Arquivos de Instalação Gerados</span>
                  </h4>
                  <span className={`text-xs font-mono ${mutedText}`}>
                    {activeSpec.files.length} arquivos
                  </span>
                </div>

                {/* File selector tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {activeSpec.files.map((file) => {
                    const selected = activeFile?.id === file.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => setSelectedFileId(file.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                          selected
                            ? isLight
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/50'
                            : isLight
                            ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {file.filename}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeFile && (
                <div className="flex-1 flex flex-col min-h-0">
                  <div
                    className={`px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isLight
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] truncate opacity-80">
                        {activeFile.repoPath}
                      </p>
                      <p className={`text-xs ${mutedText}`}>
                        {activeFile.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyFile(activeFile)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {copiedFileId === activeFile.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(
                            activeFile.filename,
                            activeFile.content,
                            activeFile.mimeType
                          )
                        }
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar</span>
                      </button>
                    </div>
                  </div>

                  <pre
                    className={`p-3.5 text-[11px] font-mono leading-relaxed overflow-auto max-h-64 ${
                      isLight
                        ? 'bg-slate-950 text-slate-200'
                        : 'bg-slate-950 text-slate-200'
                    }`}
                  >
                    <code>{activeFile.content}</code>
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
