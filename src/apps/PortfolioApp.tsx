import React, { useEffect, useState } from 'react';
import {
  Award,
  Briefcase,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FolderGit2,
  Home,
  Mail,
  MapPin,
  ShieldCheck,
  Terminal,
  Trophy,
  User,
} from 'lucide-react';
import { HarshKernel } from '../kernel/kernel';
import { downloadUrlAsFile, saveToDownloads } from '../os/downloads';
import { generateResumeMarkdown, HARSH_PROFILE } from '../os/profile';
import { AppId } from '../os/types';

interface PortfolioAppProps {
  kernel: HarshKernel;
  onKernelMutated: () => void;
  onOpenApp: (appId: AppId, payload?: { filePath?: string; dirPath?: string; url?: string }) => void;
  onNotify: (title: string, message: string) => void;
}

type SectionId = 'home' | 'about' | 'skills' | 'projects' | 'experience' | 'certifications' | 'contact';

const NAV_ITEMS: Array<{ id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Overview', icon: Home },
  { id: 'about', label: 'About', icon: User },
  { id: 'skills', label: 'Skills', icon: Code2 },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'experience', label: 'Experience', icon: Briefcase },
  { id: 'certifications', label: 'Certifications', icon: Award },
  { id: 'contact', label: 'Contact', icon: Mail },
];

export const PortfolioApp: React.FC<PortfolioAppProps> = ({
  kernel,
  onKernelMutated,
  onOpenApp,
  onNotify,
}) => {
  const [section, setSection] = useState<SectionId>('home');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [istTime, setIstTime] = useState('');

  useEffect(() => {
    const updateClock = () => {
      try {
        setIstTime(
          new Date().toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          }),
        );
      } catch {
        setIstTime(new Date().toLocaleTimeString());
      }
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleDownloadResume = () => {
    const md = generateResumeMarkdown();
    const saved = saveToDownloads(kernel, 'Harsh-Vishwakarma-Resume.md', md, true, 'md');
    if (saved.ok) {
      onKernelMutated();
      onNotify('Resume downloaded', saved.path);
    } else {
      onNotify('Download failed', 'Could not write resume to Downloads.');
    }
  };

  const handleDownloadPdf = async () => {
    const ok =
      (await downloadUrlAsFile(HARSH_PROFILE.resumePdfUrl, 'Harsh_Vishwakarma_Cyber_Security.pdf')) ||
      (await downloadUrlAsFile('/api/resume-pdf', 'Harsh_Vishwakarma_Cyber_Security.pdf'));
    if (ok) {
      onNotify('Resume PDF downloaded', 'Harsh_Vishwakarma_Cyber_Security.pdf');
    } else {
      onNotify('Download failed', 'Could not download resume PDF.');
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(HARSH_PROFILE.email);
      setCopiedEmail(true);
      onNotify('Email copied', HARSH_PROFILE.email);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      onNotify('Copy unavailable', HARSH_PROFILE.email);
    }
  };

  const p = HARSH_PROFILE;

  return (
    <div className="flex h-full bg-white dark:bg-[#0d1219] text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <aside className="w-48 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101620] flex flex-col">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-sky-600 text-white font-semibold text-sm flex items-center justify-center shrink-0">
              {p.initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{p.name}</div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">@{p.githubHandle}</div>
            </div>
          </div>
        </div>

        <nav aria-label="Portfolio sections" className="flex-1 p-2 space-y-0.5 overflow-y-auto os-scroll">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Resume (.pdf)
          </button>
          <button
            type="button"
            onClick={handleDownloadResume}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Resume (.md)
          </button>
          <button
            type="button"
            onClick={() => onOpenApp('terminal', { dirPath: '/home/harsh' })}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" />
            Open Terminal
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="os-scroll flex-1 overflow-y-auto px-6 py-6 sm:px-8">
        <div className="max-w-3xl space-y-6">
          {section === 'home' && (
            <>
              <header className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span>{p.handle}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {p.location}
                  </span>
                </div>
                <h1 className="text-3xl font-bold tracking-tight">{p.name}</h1>
                <p className="text-sm font-medium text-sky-600 dark:text-sky-400">
                  {p.role} · {p.company}
                </p>
                <p className="text-base font-medium text-slate-800 dark:text-slate-200">{p.tagline}</p>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{p.lede}</p>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadPdf()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Resume (PDF)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('projects')}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    View Projects ({p.projects.length})
                  </button>
                  <a
                    href={p.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    GitHub <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>
                  <a
                    href={p.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    LinkedIn <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>
                  <a
                    href={p.tryhackmeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                  >
                    TryHackMe <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>
                </div>
              </header>

              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {p.stats.map((st) => (
                  <div
                    key={st.label}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]"
                  >
                    <div className="text-lg font-bold tabular-nums tracking-tight">{st.value}</div>
                    <div className="text-xs font-medium mt-0.5">{st.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">{st.sub}</div>
                  </div>
                ))}
              </section>

              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Core Focus Areas</h2>
                  <button
                    type="button"
                    onClick={() => setSection('about')}
                    className="text-xs text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Read full bio
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {p.interests.slice(0, 4).map((it) => (
                    <div
                      key={it.title}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]"
                    >
                      <div className="text-xs font-semibold">{it.title}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{it.description}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-start gap-3">
                <Trophy className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold">{p.honor.title}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{p.honor.description}</p>
                </div>
              </section>
            </>
          )}

          {section === 'about' && (
            <>
              <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-2xl font-bold tracking-tight">About Me</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {p.role} at {p.company} · Based in {p.location} (from {p.hometown})
                </p>
              </header>

              <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {p.bio.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              <section className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold">What I Focus On</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {p.interests.map((it) => (
                    <div
                      key={it.title}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]"
                    >
                      <div className="text-xs font-semibold">{it.title}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">{it.description}</p>
                    </div>
                  ))}
                </div>
              </section>

              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenApp('editor', { filePath: '/home/harsh/about.txt' })}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                >
                  Inspect ~/about.txt
                </button>
                <button
                  type="button"
                  onClick={() => onOpenApp('editor', { filePath: '/home/harsh/Documents/Harsh-Vishwakarma-Resume.md' })}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                >
                  Open Resume in Editor
                </button>
              </div>
            </>
          )}

          {section === 'skills' && (
            <>
              <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-2xl font-bold tracking-tight">Technical Skills</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {p.skills.reduce((sum, cat) => sum + cat.items.length, 0)} tools, domains, and languages across {p.skills.length} categories
                </p>
              </header>

              <div className="space-y-4">
                {p.skills.map((cat) => (
                  <section
                    key={cat.category}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] space-y-2.5"
                  >
                    <div>
                      <h3 className="text-sm font-semibold">{cat.category}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{cat.subtitle}</p>
                    </div>
                    <div className="flex flex-wrap gap-x-2 gap-y-1.5 text-xs font-mono text-slate-700 dark:text-slate-200">
                      {cat.items.map((item) => (
                        <span
                          key={item}
                          className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219]"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}

          {section === 'projects' && (
            <>
              <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-2xl font-bold tracking-tight">Projects</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Security tooling, systems engineering, AI pipelines, and language design.
                </p>
              </header>

              <div className="space-y-4">
                {p.projects.map((pr) => (
                  <article
                    key={pr.slug}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-bold">{pr.title}</h3>
                      <span
                        className={`text-[11px] font-mono shrink-0 ${
                          pr.status === 'Live'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : pr.status === 'Ongoing'
                              ? 'text-sky-600 dark:text-sky-400 font-semibold'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {pr.status}
                      </span>
                    </div>

                    <div className="grid gap-2 text-xs leading-relaxed">
                      <div>
                        <span className="font-semibold text-slate-500 dark:text-slate-400">Problem: </span>
                        <span className="text-slate-700 dark:text-slate-300">{pr.problem}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500 dark:text-slate-400">Approach: </span>
                        <span className="text-slate-700 dark:text-slate-300">{pr.approach}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500 dark:text-slate-400">Result: </span>
                        <span className="text-slate-700 dark:text-slate-300">{pr.result}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {pr.tech.join(' · ')}
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onOpenApp('editor', { filePath: `/home/harsh/projects/${pr.slug}.txt` })}
                          className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                        >
                          Open file
                        </button>
                        {pr.liveUrl && (
                          <a
                            href={pr.liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium hover:underline"
                          >
                            Live <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {pr.githubUrl && (
                          <a
                            href={pr.githubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-medium hover:underline"
                          >
                            Source <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {section === 'experience' && (
            <>
              <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-2xl font-bold tracking-tight">Experience & Education</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Enterprise AppSec engineering, offensive security internship, and B.Sc. Computer Science.
                </p>
              </header>

              <div className="space-y-4">
                {p.experience.map((exp) => (
                  <section
                    key={`${exp.org}-${exp.period}`}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold flex items-center gap-2">
                          <span>{exp.org}</span>
                          {exp.url && (
                            <a
                              href={exp.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Visit ${exp.org}`}
                              className="text-sky-600 dark:text-sky-400 hover:opacity-80"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </h3>
                        <div className="text-xs font-medium text-sky-600 dark:text-sky-400">{exp.role}</div>
                      </div>
                      <div className="text-right text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        <div>{exp.period}</div>
                        <div>{exp.location} · {exp.type}</div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{exp.description}</p>

                    {exp.bullets.length > 0 && (
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc ml-4">
                        {exp.bullets.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    )}

                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                      {exp.tags.join(' · ')}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}

          {section === 'certifications' && (
            <>
              <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-2xl font-bold tracking-tight">Certifications & Honors</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Verified Credly credentials from Google Cloud Security, Cisco, and Coursera.
                </p>
              </header>

              <section className="p-4 rounded-xl border border-amber-500/35 bg-amber-500/5 flex items-start gap-3">
                <Trophy className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold">{p.honor.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{p.honor.description}</p>
                </div>
              </section>

              <div className="space-y-3">
                {p.certifications.map((cert) => (
                  <article
                    key={cert.slug}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <div>
                          <h3 className="text-sm font-semibold">{cert.title}</h3>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {cert.issuer} · Issued {cert.date}
                          </div>
                        </div>
                      </div>
                      <a
                        href={cert.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                      >
                        Verify <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                      Credential ID: {cert.credentialId}
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      {cert.skills.join(' · ')}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {section === 'contact' && (
            <>
              <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-2xl font-bold tracking-tight">Contact</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Open to cybersecurity, AppSec, DevOps, and systems engineering conversations.
                </p>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] space-y-2 sm:col-span-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Email</div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={`mailto:${p.email}`}
                      className="text-sm font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline break-all"
                    >
                      {p.email}
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                    >
                      {copiedEmail ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedEmail ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <a
                  href={p.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] hover:border-sky-500/60 transition-colors"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">GitHub</div>
                  <div className="text-sm font-semibold mt-1 flex items-center justify-between">
                    <span>@{p.githubHandle}</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                  </div>
                </a>

                <a
                  href={p.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] hover:border-sky-500/60 transition-colors"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">LinkedIn</div>
                  <div className="text-sm font-semibold mt-1 flex items-center justify-between">
                    <span>{p.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                  </div>
                </a>

                <a
                  href={p.tryhackmeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26] hover:border-sky-500/60 transition-colors"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">TryHackMe</div>
                  <div className="text-sm font-semibold mt-1 flex items-center justify-between">
                    <span>{p.githubHandle}</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                  </div>
                </a>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Local Time (IST)</div>
                  <div className="text-sm font-mono font-semibold tabular-nums mt-1">{istTime}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.location}</div>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
