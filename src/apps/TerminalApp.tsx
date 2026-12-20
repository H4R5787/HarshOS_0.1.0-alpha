import React, { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  ConsoleLine,
  HARSHOS_COMMANDS,
  HarshKernel,
  ShellSession,
} from '../kernel/kernel';
import { AppId } from '../os/types';

interface TerminalAppProps {
  kernel: HarshKernel;
  username: string;
  initialDir?: string;
  onKernelMutated: () => void;
  onOpenApp: (appId: AppId, payload?: { filePath?: string; dirPath?: string }) => void;
  onPowerAction: (action: 'reboot' | 'shutdown') => void;
}

interface TermTab {
  id: string;
  title: string;
  session: ShellSession;
  lines: ConsoleLine[];
  historyIdx: number;
}

export const TerminalApp: React.FC<TerminalAppProps> = ({
  kernel,
  username,
  initialDir,
  onKernelMutated,
  onOpenApp,
  onPowerAction,
}) => {
  const lineIdRef = useRef(1);
  const makeLine = (text: string, kind: ConsoleLine['kind']): ConsoleLine => ({
    id: lineIdRef.current++,
    text,
    kind,
  });

  const createTab = (num: number, dir?: string): TermTab => {
    const session = kernel.createShellSession(username);
    if (dir && kernel.vfs.isDirectory(dir)) {
      session.cwd = dir;
    }
    return {
      id: `tab_${Date.now()}_${num}`,
      title: `${username}@harshos`,
      session,
      lines: [
        makeLine('HarshOS Shell (hsh) v1.0 — x86_64', 'banner'),
        makeLine("Type 'help' for commands or 'neofetch' for system overview.", 'output'),
        makeLine('', 'output'),
      ],
      historyIdx: -1,
    };
  };

  const [tabs, setTabs] = useState<TermTab[]>(() => [createTab(1, initialDir)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeTab.lines.length, activeTabId]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [activeTabId]);

  const promptPath = (cwd: string) => {
    if (cwd === '/home/harsh') return '~';
    if (cwd.startsWith('/home/harsh/')) return '~' + cwd.slice('/home/harsh'.length);
    return cwd;
  };

  const execute = (raw: string) => {
    const cmdText = raw;
    setInput('');
    const promptPrefix = `${username}@harshos:${promptPath(activeTab.session.cwd)}$ `;
    const res = kernel.executeCommand(cmdText, activeTab.session);

    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== activeTab.id) return t;
        if (res.clear) {
          return { ...t, lines: [], historyIdx: -1 };
        }
        return {
          ...t,
          lines: [
            ...t.lines,
            makeLine(`${promptPrefix}${cmdText}`, 'prompt'),
            ...res.lines.map((l) => makeLine(l.text, l.kind)),
          ],
          historyIdx: -1,
        };
      }),
    );

    if (res.openFile) {
      onOpenApp('editor', { filePath: res.openFile });
    }
    if (res.openApp) {
      onOpenApp(res.openApp as AppId);
    }
    if (res.action === 'reboot' || res.action === 'shutdown') {
      onPowerAction(res.action);
    }
    onKernelMutated();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      execute(input);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const hist = activeTab.session.history;
      if (!hist.length) return;
      const next = activeTab.historyIdx === -1 ? hist.length - 1 : Math.max(0, activeTab.historyIdx - 1);
      setInput(hist[next]);
      setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIdx: next } : t)));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const hist = activeTab.session.history;
      if (activeTab.historyIdx === -1) return;
      const next = activeTab.historyIdx + 1;
      if (next >= hist.length) {
        setInput('');
        setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIdx: -1 } : t)));
      } else {
        setInput(hist[next]);
        setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, historyIdx: next } : t)));
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const parts = input.split(' ');
      if (parts.length === 1) {
        const prefix = parts[0].toLowerCase();
        const match = HARSHOS_COMMANDS.find((c) => c.startsWith(prefix));
        if (match) setInput(match + ' ');
      } else {
        const partial = parts[parts.length - 1];
        const entries = kernel.vfs.readdir(activeTab.session.cwd) || [];
        const match = entries.find((entry) => entry.name.startsWith(partial));
        if (match) {
          parts[parts.length - 1] = match.name;
          setInput(parts.join(' '));
        }
      }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      execute('clear');
    }
  };

  const addTab = () => {
    const newTab = createTab(tabs.length + 1, activeTab.session.cwd);
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) return;
    const remaining = tabs.filter((t) => t.id !== id);
    setTabs(remaining);
    if (activeTabId === id) {
      setActiveTabId(remaining[remaining.length - 1].id);
    }
  };

  const lineClass = (kind: ConsoleLine['kind']): string => {
    switch (kind) {
      case 'banner':
        return 'text-emerald-300 font-semibold';
      case 'log-info':
        return 'text-sky-300';
      case 'log-warn':
        return 'text-amber-300';
      case 'prompt':
        return 'text-emerald-400';
      case 'error':
        return 'text-rose-400';
      default:
        return 'text-slate-200';
    }
  };

  return (
    <div
      className="flex flex-col h-full bg-[#0a0e14] text-slate-200"
      onClick={() => inputRef.current?.focus()}
    >
      {/* Tab bar */}
      <div className="flex items-center gap-1 px-2 py-1.5 bg-[#111722] border-b border-slate-800/90 overflow-x-auto os-scroll shrink-0">
        {tabs.map((tab) => {
          const active = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              onClick={(e) => {
                e.stopPropagation();
                setActiveTabId(tab.id);
              }}
              className={`flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-mono cursor-pointer shrink-0 transition-colors ${
                active
                  ? 'bg-[#0a0e14] text-slate-100 border border-slate-700/70'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <span className="truncate max-w-[140px]">
                {tab.title}: {promptPath(tab.session.cwd)}
              </span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  aria-label="Close tab"
                  className="hover:text-rose-400 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addTab();
          }}
          title="New terminal tab"
          aria-label="New terminal tab"
          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Terminal buffer */}
      <div
        ref={scrollRef}
        className="os-scroll flex-1 overflow-y-auto px-4 py-3 font-mono text-[13px] leading-[1.5] whitespace-pre-wrap break-all select-text"
      >
        {activeTab.lines.map((line) => (
          <div key={line.id} className={lineClass(line.kind)}>
            {line.text || '\u00A0'}
          </div>
        ))}

        <div className="flex items-center mt-0.5 text-emerald-400">
          <span className="shrink-0 mr-1.5 select-none">
            {username}@harshos:<span className="text-sky-400">{promptPath(activeTab.session.cwd)}</span>$
          </span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-label="Terminal command input"
            className="flex-1 bg-transparent text-slate-100 outline-none border-none p-0 caret-emerald-400 font-mono text-[13px]"
          />
        </div>
      </div>

      {/* Quick command strip */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0e131c] border-t border-slate-800/80 overflow-x-auto os-scroll shrink-0">
        {['about', 'skills', 'projects', 'experience', 'certs', 'contact', 'neofetch', 'open portfolio', 'open arcade', 'ls -l', 'help'].map((c) => (
          <button
            key={c}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              execute(c);
            }}
            className="shrink-0 px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-[11px] font-mono text-slate-300 hover:text-emerald-300 transition-colors cursor-pointer"
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
};
