import React, { useState } from 'react';
import { HardDrive, Info, Palette, Shield, Volume2 } from 'lucide-react';
import { HarshKernel } from '../kernel/kernel';
import { playSystemChime } from '../os/sound';
import { saveToDownloads } from '../os/downloads';
import { ACCENT_MAP, AccentId, OS_WALLPAPERS, OsSettings } from '../os/types';

interface SettingsAppProps {
  kernel: HarshKernel;
  settings: OsSettings;
  onUpdateSettings: (patch: Partial<OsSettings>) => void;
  onKernelMutated: () => void;
  onResetFilesystem: () => void;
  onNotify: (title: string, message: string) => void;
}

type Section = 'appearance' | 'account' | 'sound' | 'storage' | 'about';

export const SettingsApp: React.FC<SettingsAppProps> = ({
  kernel,
  settings,
  onUpdateSettings,
  onKernelMutated,
  onResetFilesystem,
  onNotify,
}) => {
  const [section, setSection] = useState<Section>('appearance');

  const handleExportVfs = () => {
    const json = kernel.vfs.exportSnapshotJson();
    const saved = saveToDownloads(kernel, 'harshos-vfs-backup.json', json, true, 'json');
    if (saved.ok) {
      onKernelMutated();
      onNotify('Backup saved to Downloads', saved.path);
    }
  };

  const navItems: Array<{ id: Section; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'account', label: 'Account & Lock', icon: Shield },
    { id: 'sound', label: 'Display & Sound', icon: Volume2 },
    { id: 'storage', label: 'Storage & Data', icon: HardDrive },
    { id: 'about', label: 'About HarshOS', icon: Info },
  ];

  return (
    <div className="flex h-full bg-white dark:bg-[#0f141c] text-slate-900 dark:text-slate-100">
      <aside className="w-48 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131924] p-2.5 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-600 text-white font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </aside>

      <div className="os-scroll flex-1 overflow-y-auto p-6 space-y-6 text-sm">
        {section === 'appearance' && (
          <>
            <div>
              <h2 className="text-lg font-semibold">Appearance</h2>
              <p className="text-xs text-slate-500 mt-0.5">Customize theme, wallpaper, and desktop layout.</p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Theme</div>
              <div className="flex gap-2">
                {(['dark', 'light'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: t })}
                    className={`px-4 py-2 rounded-lg border text-xs font-medium capitalize cursor-pointer ${
                      settings.theme === t
                        ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t} Mode
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Wallpaper</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {OS_WALLPAPERS.map((wp) => (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => onUpdateSettings({ wallpaper: wp.id })}
                    className={`group rounded-lg overflow-hidden border text-left cursor-pointer ${
                      settings.wallpaper === wp.id
                        ? 'border-sky-500 ring-2 ring-sky-500/40'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className={`h-16 w-full overflow-hidden ${wp.previewClass}`}>
                      {wp.src && (
                        <img
                          src={wp.src}
                          alt={wp.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="px-2 py-1 text-[11px] truncate">{wp.name}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Accent Color</div>
              <div className="flex gap-2.5">
                {(Object.keys(ACCENT_MAP) as AccentId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateSettings({ accent: id })}
                    title={ACCENT_MAP[id].name}
                    className={`w-7 h-7 rounded-full cursor-pointer ${ACCENT_MAP[id].swatch} ${
                      settings.accent === id ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900' : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs font-semibold">Show Desktop Icons</div>
                <div className="text-[11px] text-slate-500">Display shortcuts directly on the wallpaper</div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ showDesktopIcons: !settings.showDesktopIcons })}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  settings.showDesktopIcons ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              >
                {settings.showDesktopIcons ? 'On' : 'Off'}
              </button>
            </div>
          </>
        )}

        {section === 'account' && (
          <div className="space-y-5 max-w-md">
            <div>
              <h2 className="text-lg font-semibold">Account & Lock Screen</h2>
              <p className="text-xs text-slate-500 mt-0.5">Manage your profile name and optional lock password.</p>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium">Display Name</span>
              <input
                type="text"
                value={settings.displayName}
                onChange={(e) => onUpdateSettings({ displayName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs outline-none focus:border-sky-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium">Lock Screen Password (leave blank for instant unlock)</span>
              <input
                type="password"
                value={settings.lockPassword}
                onChange={(e) => onUpdateSettings({ lockPassword: e.target.value })}
                placeholder="No password set"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs outline-none focus:border-sky-500"
              />
            </label>
          </div>
        )}

        {section === 'sound' && (
          <div className="space-y-5 max-w-md">
            <div>
              <h2 className="text-lg font-semibold">Display & Sound</h2>
              <p className="text-xs text-slate-500 mt-0.5">Adjust screen brightness and system audio chimes.</p>
            </div>
            <label className="block space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Brightness</span>
                <span className="font-mono tabular-nums">{settings.brightness}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={settings.brightness}
                onChange={(e) => onUpdateSettings({ brightness: Number(e.target.value) })}
                className="w-full accent-sky-600"
              />
            </label>
            <label className="block space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-medium">System Volume</span>
                <span className="font-mono tabular-nums">{settings.volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.volume}
                onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
                className="w-full accent-sky-600"
              />
            </label>
            <button
              type="button"
              onClick={() => playSystemChime(settings.volume, 'timer')}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
            >
              Test System Sound
            </button>
          </div>
        )}

        {section === 'storage' && (
          <div className="space-y-5 max-w-md">
            <div>
              <h2 className="text-lg font-semibold">Storage & Filesystem</h2>
              <p className="text-xs text-slate-500 mt-0.5">All files in HarshOS persist locally in your browser.</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] space-y-2 text-xs font-mono">
              <div className="flex justify-between"><span>Filesystem</span><span>RamFS (Persistent)</span></div>
              <div className="flex justify-between"><span>Active Inodes</span><span>{kernel.vfs.inodeCount()}</span></div>
              <div className="flex justify-between"><span>Stored Bytes</span><span>{kernel.vfs.totalStorageBytes()} B</span></div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportVfs}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium cursor-pointer"
              >
                Export Backup JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetFilesystem();
                  onNotify('Filesystem reset', 'Default HarshOS files restored.');
                }}
                className="px-4 py-2 rounded-lg border border-rose-500/50 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
              >
                Reset Filesystem
              </button>
            </div>
          </div>
        )}

        {section === 'about' && (
          <div className="space-y-4 max-w-md">
            <h2 className="text-xl font-bold tracking-tight">HarshOS Desktop</h2>
            <p className="text-xs text-slate-500">
              A modular x86_64 operating system framework brought to life with a full desktop window manager, persistent filesystem, and integrated applications.
            </p>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 text-xs font-mono">
              <div className="px-4 py-2.5 flex justify-between"><span className="text-slate-500">Version</span><span>1.0.0</span></div>
              <div className="px-4 py-2.5 flex justify-between"><span className="text-slate-500">Kernel</span><span>HarshOS 0.1.0-alpha</span></div>
              <div className="px-4 py-2.5 flex justify-between"><span className="text-slate-500">Architecture</span><span>x86_64</span></div>
              <div className="px-4 py-2.5 flex justify-between"><span className="text-slate-500">Shell</span><span>hsh (Harsh Shell)</span></div>
              <div className="px-4 py-2.5 flex justify-between"><span className="text-slate-500">Memory</span><span>128 MiB PMM · 4 MiB Heap</span></div>
              <div className="px-4 py-2.5 flex justify-between"><span className="text-slate-500">Uptime</span><span>{kernel.formatUptime()}</span></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
