import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Download,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  Grid2X2,
  Home,
  Image as ImageIcon,
  List,
  Pencil,
  Search,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { HarshKernel } from '../kernel/kernel';
import { DirEntry, FileType, normalizePath } from '../kernel/ramfs';
import { isImageDataUrl, triggerHostDownload } from '../os/downloads';
import { AppId } from '../os/types';

interface FilesAppProps {
  kernel: HarshKernel;
  revision: number;
  initialDir?: string;
  onKernelMutated: () => void;
  onOpenApp: (appId: AppId, payload?: { filePath?: string; dirPath?: string }) => void;
  onNotify: (title: string, message: string) => void;
}

const SIDEBAR_PLACES = [
  { label: 'Home', path: '/home/harsh' },
  { label: 'Desktop', path: '/home/harsh/Desktop' },
  { label: 'Documents', path: '/home/harsh/Documents' },
  { label: 'Downloads', path: '/home/harsh/Downloads' },
  { label: 'Notes', path: '/home/harsh/Notes' },
  { label: 'Pictures', path: '/home/harsh/Pictures' },
  { label: 'System (/etc)', path: '/etc' },
  { label: 'Root (/)', path: '/' },
];

export const FilesApp: React.FC<FilesAppProps> = ({
  kernel,
  revision: _revision,
  initialDir,
  onKernelMutated,
  onOpenApp,
  onNotify,
}) => {
  const [cwd, setCwd] = useState<string>(initialDir && kernel.vfs.isDirectory(initialDir) ? initialDir : '/home/harsh');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [newItemMode, setNewItemMode] = useState<'file' | 'folder' | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [previewImage, setPreviewImage] = useState<{ name: string; src: string } | null>(null);

  const entries = useMemo(() => {
    const list = kernel.vfs.readdir(cwd) || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((e) => e.name.toLowerCase().includes(q));
  }, [kernel, cwd, search, _revision]);

  const breadcrumbs = useMemo(() => {
    const parts = cwd.split('/').filter(Boolean);
    const list = [{ label: '/', path: '/' }];
    let acc = '';
    for (const p of parts) {
      acc += '/' + p;
      list.push({ label: p, path: acc });
    }
    return list;
  }, [cwd]);

  const goUp = () => {
    if (cwd === '/') return;
    const parent = normalizePath('..', cwd);
    setCwd(parent);
    setSelected(null);
  };

  const openEntry = (entry: DirEntry) => {
    const full = normalizePath(entry.name, cwd);
    if (entry.fileType === FileType.Directory) {
      setCwd(full);
      setSelected(null);
    } else {
      const data = kernel.vfs.readFile(full) ?? '';
      if (isImageDataUrl(data)) {
        setPreviewImage({ name: entry.name, src: data });
      } else {
        onOpenApp('editor', { filePath: full });
      }
    }
  };

  const downloadSelected = () => {
    if (!selected) return;
    const full = normalizePath(selected, cwd);
    const data = kernel.vfs.readFile(full);
    if (data === null) return;
    triggerHostDownload(selected, data);
    onNotify('Downloaded', selected);
  };

  const submitNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newItemName.trim();
    if (!name) return;
    const target = normalizePath(name, cwd);
    const ok =
      newItemMode === 'folder'
        ? kernel.vfs.createDir(target)
        : kernel.vfs.createFileWithContent(target, '');
    if (ok) {
      onKernelMutated();
      onNotify(
        newItemMode === 'folder' ? 'Folder created' : 'File created',
        target,
      );
    }
    setNewItemMode(null);
    setNewItemName('');
  };

  const submitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renaming || !renameValue.trim()) return;
    const full = normalizePath(renaming, cwd);
    if (kernel.vfs.renamePath(full, renameValue.trim())) {
      setSelected(renameValue.trim());
      onKernelMutated();
    }
    setRenaming(null);
  };

  const deleteSelected = () => {
    if (!selected) return;
    const full = normalizePath(selected, cwd);
    if (kernel.vfs.deletePath(full)) {
      onNotify('Deleted', full);
      setSelected(null);
      onKernelMutated();
    }
  };

  const selectedStat = selected ? kernel.vfs.getStat(normalizePath(selected, cwd)) : null;

  return (
    <div className="flex h-full bg-white dark:bg-[#0f141c] text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <aside className="hidden sm:flex flex-col w-48 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131924] p-2.5 gap-0.5">
        <div className="px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Locations
        </div>
        {SIDEBAR_PLACES.map((p) => {
          const active = cwd === p.path;
          return (
            <button
              key={p.path}
              type="button"
              onClick={() => {
                setCwd(p.path);
                setSelected(null);
              }}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-600 text-white font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {p.path === '/home/harsh' ? (
                <Home className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{p.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Main pane */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#121822]">
          <button
            type="button"
            onClick={goUp}
            disabled={cwd === '/'}
            title="Go up"
            className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>

          {/* Breadcrumbs */}
          <div className="flex-1 min-w-[140px] flex items-center gap-0.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0d121a] overflow-x-auto os-scroll text-xs font-mono">
            {breadcrumbs.map((b, i) => (
              <React.Fragment key={b.path}>
                {i > 1 && <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />}
                <button
                  type="button"
                  onClick={() => {
                    setCwd(b.path);
                    setSelected(null);
                  }}
                  className="hover:text-sky-600 dark:hover:text-sky-400 shrink-0 cursor-pointer"
                >
                  {b.label}
                </button>
              </React.Fragment>
            ))}
          </div>

          <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700/80 rounded-md px-2 py-1 bg-white dark:bg-[#0d121a]">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter..."
              className="w-24 text-xs bg-transparent outline-none"
            />
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setNewItemMode('folder');
                setNewItemName('');
              }}
              title="New Folder"
              className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 text-amber-500" />
            </button>
            <button
              type="button"
              onClick={() => {
                setNewItemMode('file');
                setNewItemName('');
              }}
              title="New File"
              className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FilePlus className="w-4 h-4 text-sky-500" />
            </button>
            <button
              type="button"
              onClick={() => onOpenApp('terminal', { dirPath: cwd })}
              title="Open Terminal Here"
              className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Terminal className="w-4 h-4 text-emerald-500" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              title="Toggle Grid / List"
              className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              {viewMode === 'grid' ? <List className="w-4 h-4" /> : <Grid2X2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Inline creation bar */}
        {newItemMode && (
          <form
            onSubmit={submitNewItem}
            className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-sky-50 dark:bg-sky-950/30 text-xs"
          >
            <span className="font-medium">New {newItemMode}:</span>
            <input
              autoFocus
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              placeholder={newItemMode === 'folder' ? 'Folder name' : 'filename.txt'}
              className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1 rounded bg-sky-600 text-white font-medium cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setNewItemMode(null)}
              className="px-2 py-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Rename bar */}
        {renaming && (
          <form
            onSubmit={submitRename}
            className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-amber-50 dark:bg-amber-950/30 text-xs"
          >
            <span className="font-medium">Rename {renaming} to:</span>
            <input
              autoFocus
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1 rounded bg-amber-600 text-white font-medium cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setRenaming(null)}
              className="px-2 py-1 rounded text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Directory content */}
        <div
          className="os-scroll flex-1 overflow-y-auto p-3"
          onClick={() => setSelected(null)}
        >
          {entries.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2 py-10">
              <Folder className="w-8 h-8 opacity-40" />
              <span>This folder is empty.</span>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
              {entries.map((entry) => {
                const isSel = selected === entry.name;
                return (
                  <button
                    key={entry.inode}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(entry.name);
                    }}
                    onDoubleClick={() => openEntry(entry)}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl text-center transition-colors cursor-pointer ${
                      isSel
                        ? 'bg-sky-500/15 ring-1 ring-sky-500/50'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {entry.fileType === FileType.Directory ? (
                      <Folder className="w-9 h-9 text-amber-500 fill-amber-500/20" />
                    ) : /\.(png|jpg|jpeg|svg)$/i.test(entry.name) ? (
                      <ImageIcon className="w-9 h-9 text-teal-500" />
                    ) : (
                      <FileText className="w-9 h-9 text-sky-500 fill-sky-500/10" />
                    )}
                    <span className="text-xs leading-tight break-all line-clamp-2">
                      {entry.name}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-1.5 px-2 font-medium">Name</th>
                  <th className="py-1.5 px-2 font-medium">Permissions</th>
                  <th className="py-1.5 px-2 font-medium text-right">Size</th>
                  <th className="py-1.5 px-2 font-medium text-right">Modified</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const isSel = selected === entry.name;
                  return (
                    <tr
                      key={entry.inode}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(entry.name);
                      }}
                      onDoubleClick={() => openEntry(entry)}
                      className={`border-b border-slate-100 dark:border-slate-800/60 cursor-pointer ${
                        isSel
                          ? 'bg-sky-500/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="py-2 px-2 flex items-center gap-2">
                        {entry.fileType === FileType.Directory ? (
                          <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                        )}
                        <span className="truncate">{entry.name}</span>
                      </td>
                      <td className="py-2 px-2 font-mono text-slate-500">{entry.permissions}</td>
                      <td className="py-2 px-2 font-mono tabular-nums text-right text-slate-500">
                        {entry.fileType === FileType.Directory ? `${entry.size} items` : `${entry.size} B`}
                      </td>
                      <td className="py-2 px-2 font-mono tabular-nums text-right text-slate-500">
                        {new Date(entry.modifiedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer info & selection actions */}
        <div className="flex items-center justify-between px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121822] text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2 truncate">
            <span>{entries.length} items</span>
            {selectedStat && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono truncate">
                  {selectedStat.name} ({selectedStat.permissions}, inode {selectedStat.inode})
                </span>
              </>
            )}
          </div>
          {selected && (
            <div className="flex items-center gap-1 shrink-0">
              {selectedStat?.fileType === FileType.RegularFile && (
                <button
                  type="button"
                  onClick={downloadSelected}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Download
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRenaming(selected);
                  setRenameValue(selected);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Rename
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Image Preview Overlay */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[9100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-6"
          onClick={() => setPreviewImage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full rounded-2xl overflow-hidden border border-slate-700 bg-slate-900 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 text-xs">
              <span className="font-mono truncate">{previewImage.name}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerHostDownload(previewImage.name, previewImage.src)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Download
                </button>
                <button type="button" onClick={() => setPreviewImage(null)} className="p-1 hover:bg-slate-800 rounded cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-950">
              <img src={previewImage.src} alt={previewImage.name} className="max-h-[70vh] rounded object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
