import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bluetooth,
  Lock,
  Moon,
  Power,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Wifi,
} from 'lucide-react';
import { ArcadeApp } from './apps/ArcadeApp';
import { BrowserApp } from './apps/BrowserApp';
import { CalculatorApp } from './apps/CalculatorApp';
import { CalendarApp } from './apps/CalendarApp';
import { EditorApp } from './apps/EditorApp';
import { FilesApp } from './apps/FilesApp';
import { MonitorApp } from './apps/MonitorApp';
import { NotesApp } from './apps/NotesApp';
import { PaintApp } from './apps/PaintApp';
import { PortfolioApp } from './apps/PortfolioApp';
import { SettingsApp } from './apps/SettingsApp';
import { TerminalApp } from './apps/TerminalApp';
import { ConsoleLine, HarshKernel, PowerState } from './kernel/kernel';
import { APP_MAP, APP_REGISTRY } from './os/apps';
import { playSystemChime } from './os/sound';
import { SpotlightModal } from './os/SpotlightModal';
import {
  DEFAULT_OS_SETTINGS,
  OS_WALLPAPERS,
  OsNotification,
  OsSettings,
  SnapZone,
  WindowInstance,
  AppId,
} from './os/types';
import { WindowFrame } from './os/WindowFrame';

const SETTINGS_KEY = 'harshos_settings_v1';
const TOP_BAR_H = 34;
const DOCK_RESERVE_H = 74;

function loadSettings(): OsSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_OS_SETTINGS;
    return { ...DEFAULT_OS_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_OS_SETTINGS;
  }
}

export function App() {
  const kernelRef = useRef<HarshKernel | null>(null);
  if (!kernelRef.current) kernelRef.current = new HarshKernel();
  const kernel = kernelRef.current;

  const [settings, setSettings] = useState<OsSettings>(loadSettings);
  const [powerState, setPowerState] = useState<PowerState>('booting');
  const [bootLines, setBootLines] = useState<ConsoleLine[]>([]);
  const [passwordInput, setPasswordInput] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(() => new Date());

  // Windows
  const [windows, setWindows] = useState<WindowInstance[]>([]);
  const [activeWinId, setActiveWinId] = useState<string | null>(null);
  const [snapPreview, setSnapPreview] = useState<SnapZone | null>(null);
  const nextZRef = useRef(20);

  // Overlays & Menus
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [sysMenuOpen, setSysMenuOpen] = useState(false);
  const [controlOpen, setControlOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [selectedDesktopIcon, setSelectedDesktopIcon] = useState<AppId | null>(null);
  const [notifications, setNotifications] = useState<OsNotification[]>([]);
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);

  const bootTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync Tailwind dark class with settings.theme
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<OsSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const notify = useCallback(
    (title: string, message: string) => {
      const entry: OsNotification = {
        id: String(Date.now() + Math.random()),
        title,
        message,
        time: new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
        read: false,
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 20));
      if (!settings.dndEnabled) {
        setToast({ title, message });
        playSystemChime(settings.volume, 'tick');
        if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
      }
    },
    [settings.dndEnabled, settings.volume],
  );

  // Live clock & kernel scheduler tick
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
      if (powerState === 'running') {
        kernel.sampleTelemetry();
        setRevision((r) => r + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [kernel, powerState]);

  // Global Cmd/Ctrl+K Spotlight shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (powerState === 'running') setSpotlightOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setSpotlightOpen(false);
        setSysMenuOpen(false);
        setControlOpen(false);
        setNotifOpen(false);
        setCtxMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [powerState]);

  const clearBootTimer = () => {
    if (bootTimerRef.current !== null) {
      window.clearInterval(bootTimerRef.current);
      bootTimerRef.current = null;
    }
  };

  const openApp = useCallback(
    (appId: AppId, payload?: { filePath?: string; dirPath?: string; url?: string }) => {
      const def = APP_MAP[appId];
      if (!def) return;

      // Focus existing non-payload window if already open
      setWindows((prev) => {
        const existing =
          !payload?.filePath && !payload?.dirPath
            ? prev.find((w) => w.appId === appId)
            : undefined;
        const z = ++nextZRef.current;
        if (existing) {
          setActiveWinId(existing.id);
          return prev.map((w) =>
            w.id === existing.id ? { ...w, minimized: false, zIndex: z } : w,
          );
        }

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const width = Math.min(def.defaultWidth, vw - 24);
        const height = Math.min(def.defaultHeight, vh - TOP_BAR_H - DOCK_RESERVE_H - 16);
        const offset = (prev.length % 5) * 28;
        const x = Math.max(12, Math.min(vw - width - 12, Math.round((vw - width) / 2) + offset - 20));
        const y = Math.max(TOP_BAR_H + 12, Math.min(vh - height - DOCK_RESERVE_H, Math.round((vh - height) / 2) + offset - 18));

        const id = `win_${appId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const title = payload?.filePath
          ? `${def.name} — ${payload.filePath.slice(payload.filePath.lastIndexOf('/') + 1)}`
          : def.name;
        const newWin: WindowInstance = {
          id,
          appId,
          title,
          x,
          y,
          width,
          height,
          minWidth: def.minWidth,
          minHeight: def.minHeight,
          zIndex: z,
          minimized: false,
          maximized: false,
          snapZone: 'none',
          payload,
        };
        setActiveWinId(id);
        return [...prev, newWin];
      });

      setSysMenuOpen(false);
      setControlOpen(false);
      setNotifOpen(false);
      setCtxMenu(null);
    },
    [],
  );

  const startBoot = useCallback(() => {
    clearBootTimer();
    const lines = kernel.boot();
    setBootLines([]);
    setWindows([]);
    setActiveWinId(null);
    setPowerState('booting');

    let i = 0;
    bootTimerRef.current = window.setInterval(() => {
      if (i < lines.length) {
        const entry = lines[i++];
        setBootLines((prev) => [...prev, { id: i, text: entry.text, kind: entry.kind }]);
      } else {
        clearBootTimer();
        window.setTimeout(() => {
          setPowerState('locked');
        }, 260);
      }
    }, 35);
  }, [kernel]);

  useEffect(() => {
    startBoot();
    return () => clearBootTimer();
  }, [startBoot]);

  const enterDesktop = () => {
    if (settings.lockPassword && passwordInput !== settings.lockPassword) {
      setUnlockError('Incorrect password');
      return;
    }
    setPasswordInput('');
    setUnlockError('');
    setPowerState('running');
    playSystemChime(settings.volume, 'notify');
    if (windows.length === 0) {
      openApp('terminal');
      openApp('portfolio');
    }
  };

  const focusWindow = (id: string) => {
    const z = ++nextZRef.current;
    setActiveWinId(id);
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, zIndex: z, minimized: false } : w)));
  };

  const closeWindow = (id: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
    if (activeWinId === id) setActiveWinId(null);
  };

  const minimizeWindow = (id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, minimized: true } : w)));
    if (activeWinId === id) setActiveWinId(null);
  };

  const snapWindow = (id: string, zone: SnapZone) => {
    const vw = window.innerWidth;
    const availH = window.innerHeight - TOP_BAR_H - DOCK_RESERVE_H;
    const halfW = Math.floor(vw / 2);
    const halfH = Math.floor(availH / 2);

    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const prevBounds =
          w.snapZone === 'none' && !w.maximized
            ? { x: w.x, y: w.y, width: w.width, height: w.height }
            : w.prevBounds;
        switch (zone) {
          case 'maximized':
            return { ...w, prevBounds, x: 0, y: TOP_BAR_H, width: vw, height: window.innerHeight - TOP_BAR_H - 64, maximized: true, snapZone: 'maximized' };
          case 'left':
            return { ...w, prevBounds, x: 0, y: TOP_BAR_H, width: halfW, height: availH, maximized: false, snapZone: 'left' };
          case 'right':
            return { ...w, prevBounds, x: halfW, y: TOP_BAR_H, width: vw - halfW, height: availH, maximized: false, snapZone: 'right' };
          case 'top-left':
            return { ...w, prevBounds, x: 0, y: TOP_BAR_H, width: halfW, height: halfH, maximized: false, snapZone: 'top-left' };
          case 'top-right':
            return { ...w, prevBounds, x: halfW, y: TOP_BAR_H, width: vw - halfW, height: halfH, maximized: false, snapZone: 'top-right' };
          case 'bottom-left':
            return { ...w, prevBounds, x: 0, y: TOP_BAR_H + halfH, width: halfW, height: availH - halfH, maximized: false, snapZone: 'bottom-left' };
          case 'bottom-right':
            return { ...w, prevBounds, x: halfW, y: TOP_BAR_H + halfH, width: vw - halfW, height: availH - halfH, maximized: false, snapZone: 'bottom-right' };
          default:
            return w;
        }
      }),
    );
  };

  const toggleMaximize = (id: string) => {
    const win = windows.find((w) => w.id === id);
    if (!win) return;
    if (win.maximized || win.snapZone !== 'none') {
      const def = APP_MAP[win.appId];
      setWindows((prev) =>
        prev.map((w) =>
          w.id === id
            ? {
                ...w,
                x: w.prevBounds?.x ?? 80,
                y: w.prevBounds?.y ?? 64,
                width: w.prevBounds?.width ?? def.defaultWidth,
                height: w.prevBounds?.height ?? def.defaultHeight,
                maximized: false,
                snapZone: 'none',
              }
            : w,
        ),
      );
    } else {
      snapWindow(id, 'maximized');
    }
  };

  const handlePowerAction = (action: 'reboot' | 'shutdown') => {
    if (action === 'reboot') {
      startBoot();
    } else {
      clearBootTimer();
      setWindows([]);
      setPowerState('halted');
    }
  };

  const activeWallpaper = OS_WALLPAPERS.find((w) => w.id === settings.wallpaper) ?? OS_WALLPAPERS[0];
  const activeWin = windows.find((w) => w.id === activeWinId) ?? null;

  const renderAppContent = (win: WindowInstance) => {
    const bumped = () => setRevision((r) => r + 1);
    switch (win.appId) {
      case 'portfolio':
        return (
          <PortfolioApp
            kernel={kernel}
            onKernelMutated={bumped}
            onOpenApp={openApp}
            onNotify={notify}
          />
        );
      case 'arcade':
        return <ArcadeApp />;
      case 'terminal':
        return (
          <TerminalApp
            kernel={kernel}
            username={settings.username}
            initialDir={win.payload?.dirPath}
            onKernelMutated={bumped}
            onOpenApp={openApp}
            onPowerAction={handlePowerAction}
          />
        );
      case 'files':
        return (
          <FilesApp
            kernel={kernel}
            revision={revision}
            initialDir={win.payload?.dirPath}
            onKernelMutated={bumped}
            onOpenApp={openApp}
            onNotify={notify}
          />
        );
      case 'editor':
        return (
          <EditorApp
            kernel={kernel}
            initialFile={win.payload?.filePath}
            onKernelMutated={bumped}
            onNotify={notify}
          />
        );
      case 'monitor':
        return <MonitorApp kernel={kernel} revision={revision} onKernelMutated={bumped} />;
      case 'browser':
        return (
          <BrowserApp
            kernel={kernel}
            onKernelMutated={bumped}
            onOpenApp={openApp}
            onNotify={notify}
          />
        );
      case 'notes':
        return <NotesApp kernel={kernel} revision={revision} onKernelMutated={bumped} onNotify={notify} />;
      case 'calculator':
        return <CalculatorApp />;
      case 'calendar':
        return <CalendarApp volume={settings.volume} onNotify={notify} />;
      case 'paint':
        return <PaintApp kernel={kernel} onKernelMutated={bumped} onNotify={notify} />;
      case 'settings':
        return (
          <SettingsApp
            kernel={kernel}
            settings={settings}
            onUpdateSettings={updateSettings}
            onKernelMutated={bumped}
            onResetFilesystem={() => {
              kernel.vfs.resetToDefaults();
              bumped();
            }}
            onNotify={notify}
          />
        );
      default:
        return null;
    }
  };

  // Boot Screen
  if (powerState === 'booting') {
    return (
      <div className="h-screen w-screen bg-[#070a0e] text-slate-200 flex flex-col justify-between p-6 font-mono text-xs sm:text-[13px]">
        <div className="max-w-3xl space-y-0.5 overflow-y-auto">
          {bootLines.map((l) => (
            <div
              key={l.id}
              className={
                l.kind === 'banner'
                  ? 'text-emerald-300 font-semibold'
                  : 'text-sky-300/90'
              }
            >
              {l.text}
            </div>
          ))}
          <div className="inline-block w-2 h-4 bg-emerald-400 vga-cursor mt-1" />
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              clearBootTimer();
              setPowerState('locked');
            }}
            className="px-3 py-1.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Skip Boot
          </button>
        </div>
      </div>
    );
  }

  // Halted Screen
  if (powerState === 'halted') {
    return (
      <div className="h-screen w-screen bg-black text-slate-200 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-lg font-semibold">HarshOS has powered off</div>
        <p className="text-xs text-slate-400 font-mono">ACPI shutdown complete (port 0x604 = 0x2000)</p>
        <button
          type="button"
          onClick={startBoot}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium cursor-pointer"
        >
          <Power className="w-4 h-4" />
          Power On
        </button>
      </div>
    );
  }

  // Lock / Login Screen
  if (powerState === 'locked') {
    return (
      <div className="relative h-screen w-screen overflow-hidden flex flex-col items-center justify-center text-white">
        {activeWallpaper.src ? (
          <img
            src={activeWallpaper.src}
            alt={activeWallpaper.name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover scale-105 blur-sm"
          />
        ) : (
          <div className={`absolute inset-0 ${activeWallpaper.previewClass}`} />
        )}
        <div className="absolute inset-0 bg-slate-950/45" />

        <div className="relative z-10 flex flex-col items-center gap-6 px-4 text-center">
          <div>
            <div className="text-6xl sm:text-7xl font-semibold tracking-tight tabular-nums">
              {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}
            </div>
            <div className="text-sm text-white/80 mt-1">
              {now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              enterDesktop();
            }}
            className="flex flex-col items-center gap-3 w-64"
          >
            <div className="w-16 h-16 rounded-full bg-slate-900/70 border border-white/25 flex items-center justify-center text-xl font-semibold backdrop-blur-md">
              {(settings.displayName || 'H').slice(0, 1).toUpperCase()}
            </div>
            <div className="text-base font-medium">{settings.displayName || 'Harsh'}</div>

            {settings.lockPassword && (
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setUnlockError('');
                }}
                placeholder="Enter password"
                autoFocus
                className="w-full px-3 py-2 rounded-lg bg-slate-900/60 border border-white/25 text-center text-sm text-white placeholder:text-white/50 outline-none focus:border-sky-400 backdrop-blur-md"
              />
            )}

            {unlockError && <div className="text-xs text-rose-300">{unlockError}</div>}

            <button
              type="submit"
              className="px-6 py-2 rounded-lg bg-white/90 hover:bg-white text-slate-900 text-sm font-semibold shadow-lg transition-colors cursor-pointer"
            >
              Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Main Desktop Environment
  const desktopApps = APP_REGISTRY.filter((a) => a.showOnDesktop);
  const snapRect = (zone: SnapZone): React.CSSProperties => {
    const vw = window.innerWidth;
    const availH = window.innerHeight - TOP_BAR_H - DOCK_RESERVE_H;
    if (zone === 'left') return { left: 8, top: TOP_BAR_H + 8, width: vw / 2 - 12, height: availH - 12 };
    if (zone === 'right') return { left: vw / 2 + 4, top: TOP_BAR_H + 8, width: vw / 2 - 12, height: availH - 12 };
    return { left: 8, top: TOP_BAR_H + 8, width: vw - 16, height: availH - 12 };
  };

  return (
    <div
      style={{ filter: `brightness(${settings.brightness}%)` }}
      className="relative h-screen w-screen overflow-hidden bg-slate-950 text-slate-900 dark:text-slate-100"
      onClick={() => {
        setSysMenuOpen(false);
        setControlOpen(false);
        setNotifOpen(false);
        setCtxMenu(null);
      }}
      onContextMenu={(e) => {
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.desktop === 'true') {
          e.preventDefault();
          setCtxMenu({ x: Math.min(e.clientX, window.innerWidth - 200), y: Math.min(e.clientY, window.innerHeight - 240) });
        }
      }}
    >
      {/* Wallpaper */}
      {activeWallpaper.src ? (
        <img
          src={activeWallpaper.src}
          alt={activeWallpaper.name}
          referrerPolicy="no-referrer"
          data-desktop="true"
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-auto"
        />
      ) : (
        <div data-desktop="true" className={`absolute inset-0 ${activeWallpaper.previewClass}`} />
      )}

      {/* Top Menu Bar (macOS-inspired single clean row) */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="fixed top-0 left-0 right-0 z-[5000] h-[34px] px-3 flex items-center justify-between bg-white/80 dark:bg-[#0e131b]/80 backdrop-blur-xl border-b border-black/10 dark:border-white/10 text-xs text-slate-900 dark:text-slate-100"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setSysMenuOpen((v) => !v);
                setControlOpen(false);
                setNotifOpen(false);
              }}
              className="px-2 py-1 rounded hover:bg-black/10 dark:hover:bg-white/10 font-semibold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
            >
              HarshOS
            </button>
            {sysMenuOpen && (
              <div className="absolute left-0 top-8 w-52 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-[#141a24]/95 backdrop-blur-xl shadow-2xl text-xs">
                <button type="button" onClick={() => openApp('portfolio')} className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer">About Harsh</button>
                <button type="button" onClick={() => openApp('settings')} className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer">System Settings...</button>
                <button type="button" onClick={() => openApp('monitor')} className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer">System Monitor</button>
                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                <button type="button" onClick={() => { setSysMenuOpen(false); setPowerState('locked'); }} className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white flex items-center gap-2 cursor-pointer">
                  <Lock className="w-3.5 h-3.5" /> Lock Screen
                </button>
                <button type="button" onClick={() => handlePowerAction('reboot')} className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white flex items-center gap-2 cursor-pointer">
                  <RotateCcw className="w-3.5 h-3.5" /> Restart...
                </button>
                <button type="button" onClick={() => handlePowerAction('shutdown')} className="w-full px-3 py-1.5 text-left hover:bg-rose-600 hover:text-white flex items-center gap-2 cursor-pointer">
                  <Power className="w-3.5 h-3.5" /> Shut Down...
                </button>
              </div>
            )}
          </div>

          <span className="font-medium text-slate-600 dark:text-slate-300 truncate hidden sm:inline">
            {activeWin ? APP_MAP[activeWin.appId].name : 'Desktop'}
          </span>

          {activeWin && (
            <div className="hidden md:flex items-center gap-3 text-slate-500 dark:text-slate-400">
              <button type="button" onClick={() => minimizeWindow(activeWin.id)} className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer">
                Minimize
              </button>
              <button type="button" onClick={() => toggleMaximize(activeWin.id)} className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer">
                {activeWin.maximized ? 'Restore' : 'Maximize'}
              </button>
              <button type="button" onClick={() => closeWindow(activeWin.id)} className="hover:text-rose-500 whitespace-nowrap shrink-0 cursor-pointer">
                Close
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSpotlightOpen(true)}
            title="Search (Ctrl+K)"
            aria-label="Open Spotlight Search"
            className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            title="Toggle Light / Dark theme"
            aria-label="Toggle theme"
            className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            {settings.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setControlOpen((v) => !v);
              setNotifOpen(false);
              setSysMenuOpen(false);
            }}
            title="Control Center"
            aria-label="Open Control Center"
            className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setControlOpen(false);
              setSysMenuOpen(false);
            }}
            title="Notifications"
            aria-label="Open Notifications"
            className="p-1.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => openApp('calendar')}
            className="px-2 py-1 rounded hover:bg-black/10 dark:hover:bg-white/10 font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
          >
            {now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}{' '}
            {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
          </button>
        </div>
      </header>

      {/* Desktop Icons */}
      {settings.showDesktopIcons && (
        <div
          data-desktop="true"
          className="fixed top-[48px] left-4 bottom-[86px] flex flex-col flex-wrap content-start gap-2 z-10"
          onClick={() => setSelectedDesktopIcon(null)}
        >
          {desktopApps.map((app) => {
            const Icon = app.icon;
            const selected = selectedDesktopIcon === app.id;
            return (
              <button
                key={app.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDesktopIcon(app.id);
                }}
                onDoubleClick={() => openApp(app.id)}
                className={`w-20 p-2 rounded-xl flex flex-col items-center gap-1.5 text-center transition-colors cursor-pointer ${
                  selected ? 'bg-sky-500/35 ring-1 ring-sky-400/70 backdrop-blur-sm' : 'hover:bg-white/15'
                }`}
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shadow-lg ${app.iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] leading-tight">
                  {app.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Window Snap Preview Overlay */}
      {snapPreview && (
        <div
          style={{ position: 'fixed', ...snapRect(snapPreview), zIndex: 4999 }}
          className="rounded-xl bg-sky-500/20 border-2 border-sky-400/70 backdrop-blur-xs pointer-events-none transition-all duration-100"
        />
      )}

      {/* Open Windows */}
      {windows.map((win) => (
        <WindowFrame
          key={win.id}
          win={win}
          isActive={win.id === activeWinId}
          onFocus={() => focusWindow(win.id)}
          onClose={() => closeWindow(win.id)}
          onMinimize={() => minimizeWindow(win.id)}
          onToggleMaximize={() => toggleMaximize(win.id)}
          onSnap={(zone) => snapWindow(win.id, zone)}
          onSnapPreview={setSnapPreview}
          onUpdateBounds={(bounds) => {
            setWindows((prev) => prev.map((w) => (w.id === win.id ? { ...w, ...bounds } : w)));
          }}
        >
          {renderAppContent(win)}
        </WindowFrame>
      ))}

      {/* Control Center Popover */}
      {controlOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed top-[42px] right-3 z-[6000] w-72 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-[#131924]/95 backdrop-blur-xl shadow-2xl space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateSettings({ wifiEnabled: !settings.wifiEnabled })}
              className={`p-2.5 rounded-xl flex items-center gap-2 font-medium cursor-pointer transition-colors ${
                settings.wifiEnabled ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Wifi className="w-4 h-4" /> Wi-Fi
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ bluetoothEnabled: !settings.bluetoothEnabled })}
              className={`p-2.5 rounded-xl flex items-center gap-2 font-medium cursor-pointer transition-colors ${
                settings.bluetoothEnabled ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Bluetooth className="w-4 h-4" /> Bluetooth
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-slate-500">
              <span>Brightness</span>
              <span className="font-mono tabular-nums">{settings.brightness}%</span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              value={settings.brightness}
              onChange={(e) => updateSettings({ brightness: Number(e.target.value) })}
              className="w-full accent-sky-600"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-slate-500">
              <span>Sound</span>
              <span className="font-mono tabular-nums">{settings.volume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={settings.volume}
              onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
              className="w-full accent-sky-600"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => openApp('settings')}
              className="text-sky-600 dark:text-sky-400 font-medium hover:underline cursor-pointer"
            >
              All Settings
            </button>
            <button
              type="button"
              onClick={() => setPowerState('locked')}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Lock Screen
            </button>
          </div>
        </div>
      )}

      {/* Notification Center Popover */}
      {notifOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed top-[42px] right-3 z-[6000] w-72 max-h-[60vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-[#131924]/95 backdrop-blur-xl shadow-2xl overflow-hidden text-xs"
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 font-semibold">
            <span>Notifications</span>
            {notifications.length > 0 && (
              <button type="button" onClick={() => setNotifications([])} className="text-[11px] font-normal text-sky-500 hover:underline cursor-pointer">
                Clear
              </button>
            )}
          </div>
          <div className="os-scroll flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-slate-400">No new notifications.</div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="px-4 py-2.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold truncate">{n.title}</span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{n.time}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5 truncate">{n.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Right-click Desktop Context Menu */}
      {ctxMenu && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[7000] w-48 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#141a24]/95 backdrop-blur-xl shadow-2xl text-xs"
        >
          <button
            type="button"
            onClick={() => {
              kernel.vfs.createDir(`/home/harsh/Desktop/folder_${Date.now() % 1000}`);
              setRevision((r) => r + 1);
              notify('Folder created', '/home/harsh/Desktop');
              setCtxMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer"
          >
            New Folder on Desktop
          </button>
          <button
            type="button"
            onClick={() => openApp('terminal', { dirPath: '/home/harsh/Desktop' })}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer"
          >
            Open Terminal Here
          </button>
          <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
          <button
            type="button"
            onClick={() => {
              const ids = OS_WALLPAPERS.map((w) => w.id);
              const next = ids[(ids.indexOf(settings.wallpaper) + 1) % ids.length];
              updateSettings({ wallpaper: next });
              setCtxMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer"
          >
            Next Wallpaper
          </button>
          <button
            type="button"
            onClick={() => openApp('settings')}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer"
          >
            Display Settings
          </button>
          <button
            type="button"
            onClick={() => { setCtxMenu(null); setPowerState('locked'); }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-600 hover:text-white cursor-pointer"
          >
            Lock Screen
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-[46px] right-4 z-[8000] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#141a24]/95 backdrop-blur-xl shadow-xl text-xs max-w-xs">
          <div className="font-semibold">{toast.title}</div>
          <div className="text-slate-500 dark:text-slate-400 truncate">{toast.message}</div>
        </div>
      )}

      {/* Floating Centered Dock */}
      <nav
        aria-label="Application Dock"
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[5000] flex items-center gap-1.5 px-2.5 py-2 rounded-2xl bg-white/75 dark:bg-[#0e131b]/75 backdrop-blur-xl border border-black/10 dark:border-white/15 shadow-2xl max-w-[96vw] overflow-x-auto os-scroll"
      >
        <button
          type="button"
          onClick={() => setSpotlightOpen(true)}
          title="Launcher & Search (Ctrl+K)"
          aria-label="Open Launcher"
          className="w-10 h-10 rounded-xl bg-slate-900/90 dark:bg-white/90 text-white dark:text-slate-900 flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </button>

        <div className="w-px h-7 bg-black/15 dark:bg-white/15 mx-0.5 shrink-0" />

        {APP_REGISTRY.map((app) => {
          const Icon = app.icon;
          const isOpen = windows.some((w) => w.appId === app.id);
          const isFocused = activeWin?.appId === app.id;
          return (
            <button
              key={app.id}
              type="button"
              onClick={() => openApp(app.id)}
              title={app.name}
              aria-label={`Open ${app.name}`}
              className="relative flex flex-col items-center group shrink-0 cursor-pointer"
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shadow transition-transform duration-150 group-hover:-translate-y-1 ${app.iconBg} ${
                  isFocused ? 'ring-2 ring-sky-400/90' : ''
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span
                className={`w-1 h-1 rounded-full mt-0.5 transition-opacity ${
                  isOpen ? 'bg-slate-900 dark:bg-white opacity-90' : 'opacity-0'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* Spotlight / App Launcher Modal */}
      <SpotlightModal
        open={spotlightOpen}
        kernel={kernel}
        onClose={() => setSpotlightOpen(false)}
        onOpenApp={openApp}
      />
    </div>
  );
}

export default App;
