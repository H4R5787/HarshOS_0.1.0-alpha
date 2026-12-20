import React, { useMemo, useState } from 'react';
import { Download, Plus, Search, StickyNote, Trash2 } from 'lucide-react';
import { HarshKernel } from '../kernel/kernel';
import { saveToDownloads } from '../os/downloads';

interface NotesAppProps {
  kernel: HarshKernel;
  revision: number;
  onKernelMutated: () => void;
  onNotify: (title: string, message: string) => void;
}

const NOTES_DIR = '/home/harsh/Notes';

export const NotesApp: React.FC<NotesAppProps> = ({
  kernel,
  revision: _revision,
  onKernelMutated,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [selectedName, setSelectedName] = useState<string>('getting-started.md');

  const notes = useMemo(() => {
    const entries = kernel.vfs.readdir(NOTES_DIR) || [];
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (!q) return true;
      const body = (kernel.vfs.readFile(`${NOTES_DIR}/${e.name}`) ?? '').toLowerCase();
      return e.name.toLowerCase().includes(q) || body.includes(q);
    });
  }, [kernel, search, _revision]);

  const activeName = notes.some((n) => n.name === selectedName)
    ? selectedName
    : notes[0]?.name ?? '';

  const activeContent = activeName
    ? kernel.vfs.readFile(`${NOTES_DIR}/${activeName}`) ?? ''
    : '';

  const handleChange = (text: string) => {
    if (!activeName) return;
    kernel.vfs.createFileWithContent(`${NOTES_DIR}/${activeName}`, text);
    onKernelMutated();
  };

  const handleCreate = () => {
    const name = `note-${Date.now() % 10000}.md`;
    kernel.vfs.createFileWithContent(`${NOTES_DIR}/${name}`, '# Untitled Note\n\n');
    setSelectedName(name);
    onKernelMutated();
    onNotify('Note created', name);
  };

  const handleDelete = () => {
    if (!activeName) return;
    kernel.vfs.deletePath(`${NOTES_DIR}/${activeName}`);
    onKernelMutated();
    onNotify('Note deleted', activeName);
  };

  return (
    <div className="flex h-full bg-white dark:bg-[#0f141c] text-slate-900 dark:text-slate-100">
      <aside className="w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131924] flex flex-col">
        <div className="p-2.5 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
          <div className="flex-1 flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d121a]">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes"
              className="w-full text-xs bg-transparent outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleCreate}
            title="New Note"
            className="p-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="os-scroll flex-1 overflow-y-auto p-1.5 space-y-1">
          {notes.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">No notes yet.</div>
          ) : (
            notes.map((n) => {
              const body = kernel.vfs.readFile(`${NOTES_DIR}/${n.name}`) ?? '';
              const firstLine = body.split('\n').find((l) => l.trim())?.replace(/^#+\s*/, '') || n.name;
              const active = n.name === activeName;
              return (
                <button
                  key={n.inode}
                  type="button"
                  onClick={() => setSelectedName(n.name)}
                  className={`w-full text-left p-2.5 rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{firstLine}</div>
                  <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{n.name}</div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {activeName ? (
          <>
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <span className="font-mono truncate">{NOTES_DIR}/{activeName}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const saved = saveToDownloads(kernel, activeName, activeContent, true, 'md');
                    if (saved.ok) {
                      onKernelMutated();
                      onNotify('Saved to Downloads', saved.path);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </div>
            <textarea
              value={activeContent}
              onChange={(e) => handleChange(e.target.value)}
              placeholder="Write your note here..."
              className="os-scroll flex-1 resize-none p-5 bg-transparent outline-none text-sm leading-relaxed select-text"
            />
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
            <StickyNote className="w-8 h-8 opacity-40" />
            <span>Create a note to get started.</span>
          </div>
        )}
      </div>
    </div>
  );
};
