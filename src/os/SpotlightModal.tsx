import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, FileText, Folder, Search } from 'lucide-react';
import { HarshKernel, safeEvalMath } from '../kernel/kernel';
import { FileType } from '../kernel/ramfs';
import { APP_REGISTRY } from './apps';
import { AppId } from './types';

interface SpotlightModalProps {
  open: boolean;
  kernel: HarshKernel;
  onClose: () => void;
  onOpenApp: (appId: AppId, payload?: { filePath?: string; dirPath?: string }) => void;
}

export const SpotlightModal: React.FC<SpotlightModalProps> = ({
  open,
  kernel,
  onClose,
  onOpenApp,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const mathResult = useMemo(() => {
    const q = query.trim();
    if (!q || !/[0-9]/.test(q) || !/[+\-*/^()]/.test(q)) return null;
    return safeEvalMath(q);
  }, [query]);

  const matchedApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return APP_REGISTRY;
    return APP_REGISTRY.filter(
      (a) => a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q),
    );
  }, [query]);

  const matchedFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return kernel.vfs
      .listAllPaths()
      .filter((p) => p.path.toLowerCase().includes(q))
      .slice(0, 6);
  }, [kernel, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9000] bg-black/40 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-[#11161f]/95 backdrop-blur-xl shadow-2xl text-slate-900 dark:text-slate-100"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4.5 h-4.5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && matchedApps.length > 0) {
                onOpenApp(matchedApps[0].id);
                onClose();
              }
            }}
            placeholder="Search apps, files, or type a calculation..."
            className="flex-1 bg-transparent outline-none text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
          <kbd className="text-[11px] font-mono text-slate-400">ESC</kbd>
        </div>

        <div className="os-scroll max-h-[55vh] overflow-y-auto p-2 space-y-2">
          {mathResult !== null && (
            <button
              type="button"
              onClick={() => {
                onOpenApp('calculator');
                onClose();
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3 text-sm">
                <Calculator className="w-4 h-4 text-sky-500" />
                <span className="font-mono">{query.trim()}</span>
              </span>
              <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                = {mathResult}
              </span>
            </button>
          )}

          {matchedApps.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Applications
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {matchedApps.map((app) => {
                  const Icon = app.icon;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        onOpenApp(app.id);
                        onClose();
                      }}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${app.iconBg}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{app.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {app.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedFiles.length > 0 && (
            <div className="pt-1 border-t border-slate-200 dark:border-slate-800">
              <div className="px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Files
              </div>
              {matchedFiles.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => {
                    if (f.fileType === FileType.Directory) {
                      onOpenApp('files', { dirPath: f.path });
                    } else {
                      onOpenApp('editor', { filePath: f.path });
                    }
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-xs font-mono truncate">
                    {f.fileType === FileType.Directory ? (
                      <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    )}
                    <span className="truncate">{f.path}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0 ml-2">
                    {f.fileType === FileType.Directory ? 'Folder' : `${f.size} B`}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchedApps.length === 0 && matchedFiles.length === 0 && mathResult === null && (
            <div className="py-8 text-center text-xs text-slate-400">
              No matching applications or files found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
