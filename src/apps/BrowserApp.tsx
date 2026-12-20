import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  Plus,
  RotateCw,
  Search,
  X,
} from 'lucide-react';
import { HarshKernel } from '../kernel/kernel';
import { saveToDownloads } from '../os/downloads';
import { AppId } from '../os/types';

interface BrowserAppProps {
  kernel: HarshKernel;
  onKernelMutated: () => void;
  onOpenApp: (appId: AppId, payload?: { filePath?: string; dirPath?: string }) => void;
  onNotify: (title: string, message: string) => void;
}

interface BrowseBlock {
  type: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'code' | 'blockquote' | 'img';
  text?: string;
  src?: string;
  alt?: string;
}

interface BrowseLink {
  label: string;
  url: string;
}

interface LoadedPage {
  url: string;
  hostname: string;
  title: string;
  description: string;
  blocks: BrowseBlock[];
  links: BrowseLink[];
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

interface BrowserTab {
  id: string;
  title: string;
  history: string[];
  historyIdx: number;
  inputUrl: string;
  loading: boolean;
  error: string | null;
  externalUrl: string | null;
  page: LoadedPage | null;
  searchResults: SearchResult[] | null;
  searchQuery: string | null;
}

const BOOKMARKS = [
  { label: 'Start', url: 'harsh://start' },
  { label: 'GitHub', url: 'https://github.com/H4R5787' },
  { label: 'VirusGuard', url: 'https://virusguard.up.railway.app/' },
  { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Operating_system' },
  { label: 'Rust', url: 'https://www.rust-lang.org' },
  { label: 'Docs', url: 'harsh://docs' },
];

function makeTab(idNum: number): BrowserTab {
  return {
    id: `btab_${Date.now()}_${idNum}`,
    title: 'New Tab',
    history: ['harsh://start'],
    historyIdx: 0,
    inputUrl: 'harsh://start',
    loading: false,
    error: null,
    externalUrl: null,
    page: null,
    searchResults: null,
    searchQuery: null,
  };
}

async function searchWikipediaClient(query: string): Promise<SearchResult[]> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&origin=*&srsearch=${encodeURIComponent(query)}&format=json&srlimit=10`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Wikipedia search unavailable');
  const data = (await res.json()) as {
    query?: { search?: Array<{ title: string; snippet: string }> };
  };
  return (data.query?.search || []).map((item) => ({
    title: item.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`,
    snippet: (item.snippet || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
    source: 'en.wikipedia.org',
  }));
}

async function browseWikipediaClient(rawUrl: string): Promise<LoadedPage | null> {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.endsWith('.wikipedia.org') || !parsed.pathname.startsWith('/wiki/')) {
      return null;
    }
    const slug = parsed.pathname.slice(6);
    if (!slug) return null;
    const summaryRes = await fetch(`https://${parsed.hostname}/api/rest_v1/page/summary/${slug}`);
    if (!summaryRes.ok) return null;
    const summary = (await summaryRes.json()) as {
      title?: string;
      description?: string;
      extract?: string;
      thumbnail?: { source?: string };
    };
    const blocks: BrowseBlock[] = [];
    if (summary.thumbnail?.source) {
      blocks.push({ type: 'img', src: summary.thumbnail.source, alt: summary.title || '' });
    }
    if (summary.extract) {
      blocks.push({ type: 'p', text: summary.extract });
    }
    return {
      url: rawUrl,
      hostname: parsed.hostname,
      title: summary.title || slug,
      description: summary.description || '',
      blocks,
      links: [{ label: 'Read full article on Wikipedia', url: rawUrl }],
    };
  } catch {
    return null;
  }
}

function classifyInput(raw: string): { kind: 'internal' | 'url' | 'search'; value: string } {
  const trimmed = raw.trim();
  if (trimmed.startsWith('harsh://')) return { kind: 'internal', value: trimmed };
  if (trimmed.startsWith('search://')) return { kind: 'search', value: trimmed.slice(9) };
  if (/^https?:\/\//i.test(trimmed)) return { kind: 'url', value: trimmed };
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed) && !trimmed.includes(' ')) {
    return { kind: 'url', value: `https://${trimmed}` };
  }
  return { kind: 'search', value: trimmed };
}

export const BrowserApp: React.FC<BrowserAppProps> = ({
  kernel,
  onKernelMutated,
  onOpenApp,
  onNotify,
}) => {
  const [tabs, setTabs] = useState<BrowserTab[]>(() => [makeTab(1)]);
  const [activeId, setActiveId] = useState<string>(() => tabs[0].id);
  const [startSearch, setStartSearch] = useState('');

  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const currentAddress = activeTab.history[activeTab.historyIdx];

  const patchTab = (id: string, patch: Partial<BrowserTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const loadAddress = async (tabId: string, rawInput: string, pushHistory = true) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    const classified = classifyInput(trimmed);
    const historyTarget =
      classified.kind === 'search' ? `search://${classified.value}` : classified.value;

    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        const nextHist = pushHistory
          ? [...t.history.slice(0, t.historyIdx + 1), historyTarget]
          : t.history;
        const nextIdx = pushHistory ? nextHist.length - 1 : t.historyIdx;
        return {
          ...t,
          history: nextHist,
          historyIdx: nextIdx,
          inputUrl: classified.kind === 'search' ? classified.value : classified.value,
          error: null,
          loading: classified.kind !== 'internal',
        };
      }),
    );

    if (classified.kind === 'internal') {
      const label =
        classified.value === 'harsh://docs'
          ? 'HarshOS Docs'
          : 'New Tab';
      patchTab(tabId, {
        title: label,
        loading: false,
        page: null,
        searchResults: null,
        searchQuery: null,
      });
      return;
    }

    if (classified.kind === 'search') {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(classified.value)}`);
        const isJson = res.headers.get('content-type')?.includes('application/json');
        if (res.ok && isJson) {
          const data = (await res.json()) as { results?: SearchResult[]; error?: string };
          patchTab(tabId, {
            title: `Search: ${classified.value}`,
            loading: false,
            page: null,
            searchQuery: classified.value,
            searchResults: data.results || [],
            error: null,
            externalUrl: null,
          });
          return;
        }
        throw new Error('Backend search unavailable');
      } catch {
        try {
          const wikiResults = await searchWikipediaClient(classified.value);
          patchTab(tabId, {
            title: `Search: ${classified.value}`,
            loading: false,
            page: null,
            searchQuery: classified.value,
            searchResults: wikiResults,
            error: null,
            externalUrl: null,
          });
        } catch (err) {
          patchTab(tabId, {
            title: 'Search Error',
            loading: false,
            page: null,
            searchResults: [],
            searchQuery: classified.value,
            error: err instanceof Error ? err.message : 'Unable to reach search service',
            externalUrl: `https://duckduckgo.com/?q=${encodeURIComponent(classified.value)}`,
          });
        }
      }
      return;
    }

    try {
      const res = await fetch(`/api/browse?url=${encodeURIComponent(classified.value)}`);
      const isJson = res.headers.get('content-type')?.includes('application/json');
      if (isJson) {
        const data = (await res.json()) as LoadedPage & { error?: string };
        if (!res.ok || data.error) {
          patchTab(tabId, {
            title: 'Load Failed',
            loading: false,
            page: null,
            searchResults: null,
            searchQuery: null,
            error: data.error || 'Could not load page',
            externalUrl: classified.value,
          });
          return;
        }
        patchTab(tabId, {
          title: data.title || data.hostname || classified.value,
          inputUrl: data.url || classified.value,
          loading: false,
          page: data,
          searchResults: null,
          searchQuery: null,
          error: null,
          externalUrl: null,
        });
        return;
      }
      const wikiPage = await browseWikipediaClient(classified.value);
      if (wikiPage) {
        patchTab(tabId, {
          title: wikiPage.title,
          inputUrl: wikiPage.url,
          loading: false,
          page: wikiPage,
          searchResults: null,
          searchQuery: null,
          error: null,
          externalUrl: null,
        });
        return;
      }
      throw new Error('This site opens externally when hosted statically on GitHub Pages.');
    } catch (err) {
      patchTab(tabId, {
        title: 'Open Externally',
        loading: false,
        page: null,
        searchResults: null,
        searchQuery: null,
        error: err instanceof Error ? err.message : 'Network request failed',
        externalUrl: classified.value,
      });
    }
  };

  const goBack = () => {
    if (activeTab.historyIdx === 0) return;
    const nextIdx = activeTab.historyIdx - 1;
    const addr = activeTab.history[nextIdx];
    patchTab(activeTab.id, { historyIdx: nextIdx });
    loadAddress(activeTab.id, addr, false);
  };

  const goForward = () => {
    if (activeTab.historyIdx >= activeTab.history.length - 1) return;
    const nextIdx = activeTab.historyIdx + 1;
    const addr = activeTab.history[nextIdx];
    patchTab(activeTab.id, { historyIdx: nextIdx });
    loadAddress(activeTab.id, addr, false);
  };

  const handleSavePage = () => {
    if (!activeTab.page) return;
    const slug = activeTab.page.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'webpage';
    const textContent = [
      activeTab.page.title,
      activeTab.page.url,
      '='.repeat(Math.min(60, activeTab.page.title.length || 10)),
      '',
      ...activeTab.page.blocks
        .filter((b) => b.text)
        .map((b) => (b.type === 'li' ? `- ${b.text}` : b.text!)),
    ].join('\n\n');

    const saved = saveToDownloads(kernel, `${slug}.txt`, textContent, true, 'txt');
    if (saved.ok) {
      onKernelMutated();
      onNotify('Page saved to Downloads', saved.path);
    }
  };

  const addTab = () => {
    const next = makeTab(tabs.length + 1);
    setTabs((prev) => [...prev, next]);
    setActiveId(next.id);
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) return;
    const remaining = tabs.filter((t) => t.id !== id);
    setTabs(remaining);
    if (activeId === id) setActiveId(remaining[remaining.length - 1].id);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0f141c] text-slate-900 dark:text-slate-100">
      {/* Tab Bar */}
      <div className="flex items-center gap-1 px-2 pt-1.5 pb-1 bg-slate-100 dark:bg-[#101620] border-b border-slate-200 dark:border-slate-800 overflow-x-auto os-scroll shrink-0">
        {tabs.map((tab) => {
          const active = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              onClick={() => setActiveId(tab.id)}
              className={`flex items-center gap-2 px-3 py-1 rounded-t-lg text-xs cursor-pointer max-w-[190px] shrink-0 transition-colors ${
                active
                  ? 'bg-white dark:bg-[#171f2d] text-slate-900 dark:text-white border-x border-t border-slate-200 dark:border-slate-700 font-medium'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
              }`}
            >
              <Globe className="w-3 h-3 shrink-0 opacity-70" />
              <span className="truncate">{tab.title}</span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  aria-label="Close tab"
                  className="hover:text-rose-500 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={addTab}
          title="New Tab"
          aria-label="New Tab"
          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Navigation & Address Bar */}
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121822] shrink-0">
        <button type="button" onClick={goBack} disabled={activeTab.historyIdx === 0} aria-label="Back" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer">
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={goForward} disabled={activeTab.historyIdx >= activeTab.history.length - 1} aria-label="Forward" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer">
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => loadAddress(activeTab.id, currentAddress, false)} aria-label="Reload" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer">
          <RotateCw className={`w-3.5 h-3.5 ${activeTab.loading ? 'animate-spin' : ''}`} />
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadAddress(activeTab.id, activeTab.inputUrl);
          }}
          className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d121a] focus-within:border-sky-500"
        >
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={activeTab.inputUrl}
            onChange={(e) => patchTab(activeTab.id, { inputUrl: e.target.value })}
            placeholder="Search the web or enter a URL (e.g. wikipedia.org)"
            className="flex-1 text-xs bg-transparent outline-none font-mono"
          />
        </form>

        {activeTab.page && (
          <button
            type="button"
            onClick={handleSavePage}
            title="Save page to Downloads"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Save
          </button>
        )}
      </div>

      {/* Bookmarks Bar */}
      <div className="flex items-center gap-1 px-3 py-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#101620] text-xs overflow-x-auto os-scroll shrink-0">
        {BOOKMARKS.map((b) => (
          <button
            key={b.url}
            type="button"
            onClick={() => loadAddress(activeTab.id, b.url)}
            className={`px-2.5 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 ${
              currentAddress === b.url ? 'text-sky-600 dark:text-sky-400 font-medium' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Viewport */}
      <div className="os-scroll flex-1 overflow-y-auto">
        {activeTab.loading ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
            <span>Loading {activeTab.inputUrl}...</span>
          </div>
        ) : activeTab.error ? (
          <div className="max-w-lg mx-auto px-6 py-14 text-center space-y-3">
            <div className="text-base font-semibold text-rose-500">Unable to load page</div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{activeTab.error}</p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => loadAddress(activeTab.id, activeTab.inputUrl, false)}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium cursor-pointer"
              >
                Try Again
              </button>
              {activeTab.externalUrl && (
                <a
                  href={activeTab.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                >
                  Open in New Tab <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        ) : activeTab.searchResults !== null ? (
          <div className="max-w-2xl mx-auto px-6 py-6 space-y-5">
            <div className="text-xs text-slate-500">
              {activeTab.searchResults.length} results for <span className="font-semibold text-slate-800 dark:text-slate-200">{activeTab.searchQuery}</span>
            </div>
            {activeTab.searchResults.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No search results found. Try a different query or enter a full URL like wikipedia.org.
              </div>
            ) : (
              activeTab.searchResults.map((r) => (
                <div key={r.url} className="space-y-1 pb-4 border-b border-slate-100 dark:border-slate-800/80">
                  <div className="text-[11px] font-mono text-slate-500 truncate">{r.source}</div>
                  <button
                    type="button"
                    onClick={() => loadAddress(activeTab.id, r.url)}
                    className="text-left text-base font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {r.title}
                  </button>
                  {r.snippet && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{r.snippet}</p>
                  )}
                </div>
              ))
            )}
          </div>
        ) : activeTab.page ? (
          <article className="max-w-3xl mx-auto px-6 py-6 space-y-4">
            <header className="pb-4 border-b border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-mono text-slate-500 truncate">{activeTab.page.url}</div>
              <h1 className="text-2xl font-bold tracking-tight">{activeTab.page.title}</h1>
              {activeTab.page.description && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{activeTab.page.description}</p>
              )}
            </header>

            <div className="space-y-3 text-sm leading-relaxed">
              {activeTab.page.blocks.length === 0 ? (
                <p className="text-slate-500">
                  This page did not return readable text content. Try one of the links below or search for another topic.
                </p>
              ) : (
                activeTab.page.blocks.map((block, i) => {
                  switch (block.type) {
                    case 'h1':
                      return <h2 key={i} className="text-xl font-bold pt-3">{block.text}</h2>;
                    case 'h2':
                      return <h3 key={i} className="text-lg font-semibold pt-2">{block.text}</h3>;
                    case 'h3':
                      return <h4 key={i} className="text-base font-semibold pt-1">{block.text}</h4>;
                    case 'li':
                      return <li key={i} className="ml-5 list-disc text-slate-700 dark:text-slate-300">{block.text}</li>;
                    case 'blockquote':
                      return (
                        <blockquote key={i} className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800/60 italic text-slate-600 dark:text-slate-300">
                          {block.text}
                        </blockquote>
                      );
                    case 'code':
                      return (
                        <pre key={i} className="p-3 rounded-lg bg-slate-100 dark:bg-[#090d14] border border-slate-200 dark:border-slate-800 font-mono text-xs overflow-x-auto os-scroll">
                          {block.text}
                        </pre>
                      );
                    case 'img':
                      return block.src ? (
                        <img
                          key={i}
                          src={block.src}
                          alt={block.alt || ''}
                          referrerPolicy="no-referrer"
                          className="max-h-72 rounded-lg object-contain border border-slate-200 dark:border-slate-800"
                        />
                      ) : null;
                    default:
                      return <p key={i} className="text-slate-700 dark:text-slate-300">{block.text}</p>;
                  }
                })
              )}
            </div>

            {activeTab.page.links.length > 0 && (
              <section className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5" /> Links on this page
                </h3>
                <div className="flex flex-wrap gap-2">
                  {activeTab.page.links.slice(0, 24).map((l) => (
                    <button
                      key={l.url}
                      type="button"
                      onClick={() => loadAddress(activeTab.id, l.url)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-400 text-xs transition-colors cursor-pointer truncate max-w-[260px]"
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </article>
        ) : currentAddress === 'harsh://docs' ? (
          <div className="max-w-2xl mx-auto px-6 py-8 space-y-5 text-sm">
            <h2 className="text-xl font-bold">HarshOS Guide</h2>
            <p className="text-slate-600 dark:text-slate-300">
              HarshOS Browser fetches real web pages and live search results through the built-in server proxy so websites never get blocked by frame restrictions. Click <strong>Save</strong> in the toolbar to store any page straight into <code className="font-mono text-xs">/home/harsh/Downloads</code> and download it to your device.
            </p>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 text-xs font-mono">
              <div className="px-3 py-2 flex justify-between"><span>Ctrl+K / Cmd+K</span><span className="text-slate-500">Spotlight Search</span></div>
              <div className="px-3 py-2 flex justify-between"><span>Ctrl+S / Cmd+S</span><span className="text-slate-500">Save file in Editor</span></div>
              <div className="px-3 py-2 flex justify-between"><span>Tab (Terminal)</span><span className="text-slate-500">Autocomplete command or path</span></div>
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto px-6 py-12 space-y-7">
            <div className="space-y-2 text-center">
              <h2 className="text-2xl font-bold tracking-tight">HarshOS Browser</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Search the live web or open any website directly inside HarshOS.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (startSearch.trim()) {
                  loadAddress(activeTab.id, startSearch);
                  setStartSearch('');
                }
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#141b27] focus-within:border-sky-500"
            >
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={startSearch}
                onChange={(e) => setStartSearch(e.target.value)}
                placeholder="Search Wikipedia, Rust, news, or type a URL..."
                className="flex-1 bg-transparent outline-none text-sm"
              />
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium cursor-pointer">
                Search
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onOpenApp('portfolio')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141b27] text-left hover:border-sky-500/60 transition-colors cursor-pointer"
              >
                <div className="font-semibold text-sm">About Harsh Vishwakarma</div>
                <div className="text-xs text-slate-500 mt-1">Portfolio, TCS experience, projects, certs & resume.</div>
              </button>
              <button
                type="button"
                onClick={() => onOpenApp('arcade')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141b27] text-left hover:border-sky-500/60 transition-colors cursor-pointer"
              >
                <div className="font-semibold text-sm">Arcade Mini-Games</div>
                <div className="text-xs text-slate-500 mt-1">Play Snake, Tic-Tac-Toe, Memory & Reaction Test.</div>
              </button>
              <button
                type="button"
                onClick={() => loadAddress(activeTab.id, 'https://github.com/H4R5787')}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141b27] text-left hover:border-sky-500/60 transition-colors cursor-pointer"
              >
                <div className="font-semibold text-sm">GitHub (@H4R5787)</div>
                <div className="text-xs text-slate-500 mt-1">HarshOS, VirusGuard, StudyMate & Python OS Simulator.</div>
              </button>
              <button
                type="button"
                onClick={() => onOpenApp('files', { dirPath: '/home/harsh/Downloads' })}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141b27] text-left hover:border-sky-500/60 transition-colors cursor-pointer"
              >
                <div className="font-semibold text-sm">Downloads Folder</div>
                <div className="text-xs text-slate-500 mt-1">Open saved web pages, resume & exported files.</div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
