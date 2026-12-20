// Unified HarshOS kernel instance executing the 10-phase boot sequence
// and a rich POSIX + HarshOS shell supporting 28+ real commands.

import { HARSH_PROFILE } from '../os/profile';
import { DeviceRegistry } from './devices';
import { LinkedListHeap } from './heap';
import { BitmapFrameAllocator, createMultibootInfo } from './memory';
import { FileType, normalizePath, VfsManager } from './ramfs';
import { RoundRobinScheduler } from './scheduler';

export const HARSHOS_COMMANDS = [
  'help',
  'clear',
  'echo',
  'mem',
  'free',
  'df',
  'cpu',
  'ls',
  'cd',
  'cat',
  'mkdir',
  'touch',
  'rm',
  'mv',
  'cp',
  'pwd',
  'mount',
  'devices',
  'tasks',
  'ps',
  'kill',
  'spawn',
  'uptime',
  'info',
  'neofetch',
  'uname',
  'whoami',
  'hostname',
  'date',
  'env',
  'export',
  'grep',
  'find',
  'wc',
  'head',
  'tail',
  'history',
  'calc',
  'open',
  'about',
  'skills',
  'projects',
  'experience',
  'certs',
  'contact',
  'resume',
  'reboot',
  'shutdown',
] as const;

export type PowerState = 'booting' | 'locked' | 'running' | 'halted';

export interface ConsoleLine {
  id: number;
  text: string;
  kind: 'banner' | 'log-info' | 'log-warn' | 'output' | 'prompt' | 'error';
}

export interface CommandExecutionResult {
  lines: Array<{ text: string; kind: ConsoleLine['kind'] }>;
  clear?: boolean;
  action?: 'reboot' | 'shutdown' | 'lock';
  openFile?: string;
  openApp?: string;
}

export interface ShellSession {
  cwd: string;
  history: string[];
  env: Record<string, string>;
}

export const MEMORY_MAP_LAYOUT = [
  { range: '0xFFFFFFFF_FFFFFFFF', label: 'Top of Virtual Address Space', kind: 'boundary' },
  { range: '0x00008000_00000000', label: 'User Space / Direct Physical Map', kind: 'map' },
  { range: '0x00000000_005C2000', label: 'Kernel End (__kernel_end)', kind: 'boundary' },
  { range: '0x00000000_001AD000', label: '4 MiB Dynamic Heap (intrusive free-list)', kind: 'heap' },
  { range: '0x00000000_00115000', label: 'Kernel Data (.data)', kind: 'data' },
  { range: '0x00000000_00111000', label: 'Read-Only (.rodata)', kind: 'rodata' },
  { range: '0x00000000_00101000', label: 'Kernel Code (.text)', kind: 'text' },
  { range: '0x00000000_00100000', label: 'Multiboot (.boot) — 1 MiB Load Base', kind: 'boot' },
  { range: '0x00000000_000B8000', label: 'VGA 80x25 Text Buffer', kind: 'vga' },
  { range: '0x00000000_00000000', label: 'Low RAM / BIOS IVT', kind: 'low' },
] as const;

export function safeEvalMath(expr: string): number | null {
  const cleaned = expr
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\be\b/g, String(Math.E))
    .replace(/\bsqrt\(/gi, 'Math.sqrt(')
    .replace(/\bsin\(/gi, 'Math.sin(')
    .replace(/\bcos\(/gi, 'Math.cos(')
    .replace(/\btan\(/gi, 'Math.tan(')
    .replace(/\blog\(/gi, 'Math.log10(')
    .replace(/\bln\(/gi, 'Math.log(')
    .replace(/\babs\(/gi, 'Math.abs(')
    .replace(/\^/g, '**');

  if (!/^[0-9+\-*/().%\sMathsqrtincotaglb*]+$/.test(cleaned)) {
    return null;
  }
  try {
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict"; return (${cleaned});`)();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export class HarshKernel {
  public readonly pmm = new BitmapFrameAllocator();
  public readonly heap = new LinkedListHeap();
  public readonly vfs = new VfsManager();
  public readonly scheduler = new RoundRobinScheduler();
  public readonly devices = new DeviceRegistry();
  public bootTimestampMs = Date.now();
  public cpuHistory: number[] = Array(24).fill(4);

  constructor() {
    this.boot();
  }

  public createShellSession(username = 'harsh'): ShellSession {
    return {
      cwd: '/home/harsh',
      history: [],
      env: {
        USER: username,
        HOME: '/home/harsh',
        SHELL: '/bin/hsh',
        HOSTNAME: 'harshos',
        PATH: '/bin:/usr/bin',
        TERM: 'harshos-256color',
        OS: 'HarshOS Desktop 1.0',
      },
    };
  }

  public boot(): Array<{ text: string; kind: ConsoleLine['kind'] }> {
    this.bootTimestampMs = Date.now();
    const bootInfo = createMultibootInfo();
    this.pmm.initFromRegions(bootInfo.memoryRegions, bootInfo.kernelStart, bootInfo.kernelEnd);
    this.heap.reset();
    this.devices.initPlatformDrivers();
    this.vfs.init();
    this.scheduler.reset();
    this.scheduler.spawn('kernel_init', 2048, true);
    this.scheduler.spawn('heartbeat', 64, true);
    this.scheduler.spawn('compositor', 8192, true);
    this.scheduler.spawn('vfs_daemon', 1024, true);
    this.scheduler.spawn('shell_srv', 512, false);

    const { usedBytes: usedPhys, totalBytes: totalPhys } = this.pmm.memoryUsage();
    const { usedBytes: usedHeap, totalBytes: totalHeap } = this.heap.usage();

    const fmtLog = (ms: number, level: 'INFO ' | 'WARN ', mod: string, msg: string) => {
      const sec = Math.floor(ms / 1000)
        .toString()
        .padStart(4, ' ');
      const rem = (ms % 1000).toString().padStart(3, '0');
      return `[${sec}.${rem}] [${level}] [${mod}] ${msg}`;
    };

    return [
      { text: '==================================================', kind: 'banner' },
      { text: '      HarshOS Desktop Kernel v1.0 (x86_64)        ', kind: 'banner' },
      { text: '==================================================', kind: 'banner' },
      { text: fmtLog(0, 'INFO ', 'init', 'Phase 0: Early console initialized (Serial COM1 & VGA).'), kind: 'log-info' },
      { text: fmtLog(1, 'INFO ', 'init', 'Phase 1: Initializing architecture [x86_64]...'), kind: 'log-info' },
      { text: fmtLog(1, 'INFO ', 'init', 'Phase 1: GDT, TSS, and IDT exception traps installed.'), kind: 'log-info' },
      { text: fmtLog(2, 'INFO ', 'init', 'Phase 2: Multiboot 1 info structure detected at 0x10000.'), kind: 'log-info' },
      {
        text: fmtLog(
          2,
          'INFO ',
          'init',
          `Phase 2: Physical memory: ${Math.floor(bootInfo.totalMemoryBytes / (1024 * 1024))} MiB total, ${Math.floor(bootInfo.usableMemoryBytes / (1024 * 1024))} MiB usable.`,
        ),
        kind: 'log-info',
      },
      {
        text: fmtLog(
          3,
          'INFO ',
          'init',
          `Phase 3: Bitmap PMM active (${Math.floor(usedPhys / 1024)} KiB / ${Math.floor(totalPhys / 1024)} KiB).`,
        ),
        kind: 'log-info',
      },
      { text: fmtLog(4, 'INFO ', 'init', 'Phase 4: PML4 virtual address space validated at 0x1000.'), kind: 'log-info' },
      {
        text: fmtLog(
          5,
          'INFO ',
          'init',
          `Phase 5: Kernel heap active (${usedHeap} / ${totalHeap} bytes).`,
        ),
        kind: 'log-info',
      },
      { text: fmtLog(5, 'INFO ', 'init', 'Phase 6: Dual 8259 PIC and 8253 PIT (1000 Hz) ready.'), kind: 'log-info' },
      {
        text: fmtLog(6, 'INFO ', 'init', `Phase 7: ${this.devices.count()} hardware devices registered.`),
        kind: 'log-info',
      },
      { text: fmtLog(7, 'INFO ', 'init', "Phase 8: Persistent RamFS mounted at '/'."), kind: 'log-info' },
      { text: fmtLog(8, 'INFO ', 'init', 'Phase 9: Preemptive round-robin scheduler started.'), kind: 'log-info' },
      { text: fmtLog(9, 'INFO ', 'init', 'Phase 10: Launching HarshOS Desktop Compositor...'), kind: 'log-info' },
    ];
  }

  public sampleTelemetry(): void {
    this.scheduler.onTicks(100);
    const nextCpu = Math.min(98, Math.max(2, this.scheduler.getTotalCpuPct() + Math.random() * 6));
    this.cpuHistory = [...this.cpuHistory.slice(1), Number(nextCpu.toFixed(1))];
  }

  public uptimeMs(): number {
    return Math.max(0, Date.now() - this.bootTimestampMs);
  }

  public formatUptime(): string {
    const ms = this.uptimeMs();
    const sec = Math.floor(ms / 1000);
    const min = Math.floor(sec / 60);
    const hrs = Math.floor(min / 60);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(hrs)}h ${pad(min % 60)}m ${pad(sec % 60)}s`;
  }

  private tokenize(input: string): string[] {
    const tokens: string[] = [];
    let current = '';
    let quote: '"' | "'" | null = null;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (quote) {
        if (ch === quote) {
          quote = null;
        } else {
          current += ch;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (/\s/.test(ch)) {
        if (current) {
          tokens.push(current);
          current = '';
        }
      } else {
        current += ch;
      }
    }
    if (current) tokens.push(current);
    return tokens;
  }

  public executeCommand(rawLine: string, session: ShellSession): CommandExecutionResult {
    const trimmed = rawLine.trim();
    if (!trimmed) return { lines: [] };

    if (session.history[session.history.length - 1] !== trimmed) {
      session.history.push(trimmed);
    }

    // Support command chaining with &&
    if (trimmed.includes('&&')) {
      const parts = trimmed.split('&&').map((s) => s.trim()).filter(Boolean);
      const combined: CommandExecutionResult = { lines: [] };
      for (const part of parts) {
        const res = this.executeSingle(part, session);
        combined.lines.push(...res.lines);
        if (res.clear) combined.clear = true;
        if (res.action) combined.action = res.action;
        if (res.openFile) combined.openFile = res.openFile;
        if (res.openApp) combined.openApp = res.openApp;
      }
      return combined;
    }

    return this.executeSingle(trimmed, session);
  }

  private executeSingle(input: string, session: ShellSession): CommandExecutionResult {
    // Handle > and >> redirection
    let redirectMode: 'overwrite' | 'append' | null = null;
    let redirectTarget: string | null = null;
    let commandPart = input;

    const appendIdx = input.indexOf('>>');
    const overwriteIdx = appendIdx === -1 ? input.indexOf('>') : -1;
    if (appendIdx !== -1) {
      commandPart = input.slice(0, appendIdx).trim();
      redirectTarget = input.slice(appendIdx + 2).trim();
      redirectMode = 'append';
    } else if (overwriteIdx !== -1) {
      commandPart = input.slice(0, overwriteIdx).trim();
      redirectTarget = input.slice(overwriteIdx + 1).trim();
      redirectMode = 'overwrite';
    }

    // Expand $VARS
    const expanded = commandPart.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, key) => {
      return session.env[key] ?? '';
    });

    const tokens = this.tokenize(expanded);
    if (tokens.length === 0) return { lines: [] };

    const cmd = tokens[0];
    const args = tokens.slice(1);
    const rest = args.join(' ');
    const out = (text: string, kind: ConsoleLine['kind'] = 'output') => ({ text, kind });

    let result: CommandExecutionResult;

    switch (cmd) {
      case 'help':
        result = {
          lines: [
            out('HarshOS Shell (hsh) — Built-in Commands:'),
            out('  Profile : about, skills, projects, experience, certs, contact, resume'),
            out('  Files   : ls [-l], cd, pwd, cat, mkdir, touch, rm, cp, mv, find, grep, wc, head, tail'),
            out('  System  : mem, free, df, cpu, ps, tasks, spawn, kill, devices, mount, uptime, neofetch'),
            out('  Shell   : echo, env, export, history, date, whoami, hostname, uname, calc, open, clear'),
            out('  Apps    : open portfolio | arcade | files | browser | editor | monitor | notes | paint | settings'),
            out('  Power   : info, reboot, shutdown'),
            out('  Tips    : Use > or >> for redirection, && to chain commands, Tab to autocomplete.'),
          ],
        };
        break;

      case 'clear':
        return { lines: [], clear: true };

      case 'echo':
        result = { lines: [out(rest)] };
        break;

      case 'pwd':
        result = { lines: [out(session.cwd)] };
        break;

      case 'whoami':
        result = {
          lines: [
            out(`${session.env.USER || 'harsh'} — ${HARSH_PROFILE.name} (${HARSH_PROFILE.role} @ ${HARSH_PROFILE.company})`),
          ],
        };
        break;

      case 'hostname':
        result = { lines: [out(session.env.HOSTNAME || 'harshos')] };
        break;

      case 'uname':
        result = {
          lines: [
            out(
              args.includes('-a')
                ? 'HarshOS harshos 0.1.0-alpha #1 SMP PREEMPT x86_64 GNU/HarshOS'
                : 'HarshOS',
            ),
          ],
        };
        break;

      case 'date':
        result = { lines: [out(new Date().toString())] };
        break;

      case 'history':
        result = {
          lines: session.history.map((h, i) => out(`  ${String(i + 1).padStart(3)}  ${h}`)),
        };
        break;

      case 'env':
        result = {
          lines: Object.entries(session.env).map(([k, v]) => out(`${k}=${v}`)),
        };
        break;

      case 'export': {
        for (const a of args) {
          const eq = a.indexOf('=');
          if (eq > 0) {
            session.env[a.slice(0, eq)] = a.slice(eq + 1);
          }
        }
        result = { lines: [] };
        break;
      }

      case 'cd': {
        const target = args[0] || '/home/harsh';
        const resolved = normalizePath(target, session.cwd);
        if (!this.vfs.exists(resolved)) {
          result = { lines: [out(`cd: ${target}: No such file or directory`, 'error')] };
        } else if (!this.vfs.isDirectory(resolved)) {
          result = { lines: [out(`cd: ${target}: Not a directory`, 'error')] };
        } else {
          session.cwd = resolved;
          result = { lines: [] };
        }
        break;
      }

      case 'ls': {
        const longFmt = args.includes('-l') || args.includes('-la') || args.includes('-al');
        const pathArg = args.find((a) => !a.startsWith('-'));
        const target = pathArg ? normalizePath(pathArg, session.cwd) : session.cwd;
        const entries = this.vfs.readdir(target);
        if (!entries) {
          result = { lines: [out(`ls: cannot access '${pathArg || target}': No such directory`, 'error')] };
        } else if (entries.length === 0) {
          result = { lines: [out('(empty directory)')] };
        } else if (longFmt) {
          result = {
            lines: [
              out(`total ${entries.length}`),
              ...entries.map((e) => {
                const d = new Date(e.modifiedAt).toISOString().slice(0, 16).replace('T', ' ');
                const sizeCol = String(e.size).padStart(7);
                const name = e.fileType === FileType.Directory ? `${e.name}/` : e.name;
                return out(`${e.permissions}  harsh  harsh  ${sizeCol}  ${d}  ${name}`);
              }),
            ],
          };
        } else {
          result = {
            lines: [
              out(
                entries
                  .map((e) => (e.fileType === FileType.Directory ? `${e.name}/` : e.name))
                  .join('   '),
              ),
            ],
          };
        }
        break;
      }

      case 'cat': {
        if (!args[0]) {
          result = { lines: [out('Usage: cat <file_path>', 'error')] };
        } else {
          const target = normalizePath(args[0], session.cwd);
          const content = this.vfs.readFile(target);
          if (content === null) {
            result = { lines: [out(`cat: ${args[0]}: No such file or is a directory`, 'error')] };
          } else {
            const rawLines = content.replace(/\n$/, '').split('\n');
            result = { lines: rawLines.map((l) => out(l)) };
          }
        }
        break;
      }

      case 'mkdir': {
        if (!args[0]) {
          result = { lines: [out('Usage: mkdir <dir_name>', 'error')] };
        } else {
          const lines: Array<{ text: string; kind: ConsoleLine['kind'] }> = [];
          for (const a of args) {
            if (!this.vfs.createDir(a, session.cwd)) {
              lines.push(out(`mkdir: cannot create directory '${a}'`, 'error'));
            }
          }
          result = { lines };
        }
        break;
      }

      case 'touch': {
        if (!args[0]) {
          result = { lines: [out('Usage: touch <file_name>', 'error')] };
        } else {
          const lines: Array<{ text: string; kind: ConsoleLine['kind'] }> = [];
          for (const a of args) {
            const target = normalizePath(a, session.cwd);
            if (!this.vfs.exists(target)) {
              if (!this.vfs.createFileWithContent(target, '')) {
                lines.push(out(`touch: cannot create '${a}'`, 'error'));
              }
            }
          }
          result = { lines };
        }
        break;
      }

      case 'rm': {
        const cleanArgs = args.filter((a) => !a.startsWith('-'));
        if (!cleanArgs[0]) {
          result = { lines: [out('Usage: rm <path>', 'error')] };
        } else {
          const lines: Array<{ text: string; kind: ConsoleLine['kind'] }> = [];
          for (const a of cleanArgs) {
            if (!this.vfs.deletePath(a, session.cwd)) {
              lines.push(out(`rm: cannot remove '${a}': No such file or directory`, 'error'));
            }
          }
          result = { lines };
        }
        break;
      }

      case 'cp': {
        if (args.length < 2) {
          result = { lines: [out('Usage: cp <source> <dest>', 'error')] };
        } else if (!this.vfs.copyPath(args[0], args[1], session.cwd)) {
          result = { lines: [out(`cp: failed to copy '${args[0]}' to '${args[1]}'`, 'error')] };
        } else {
          result = { lines: [] };
        }
        break;
      }

      case 'mv': {
        if (args.length < 2) {
          result = { lines: [out('Usage: mv <source> <dest>', 'error')] };
        } else if (!this.vfs.movePath(args[0], args[1], session.cwd)) {
          result = { lines: [out(`mv: failed to move '${args[0]}' to '${args[1]}'`, 'error')] };
        } else {
          result = { lines: [] };
        }
        break;
      }

      case 'find': {
        const base = args[0] ? normalizePath(args[0], session.cwd) : session.cwd;
        const all = this.vfs.listAllPaths().filter((p) => p.path === base || p.path.startsWith(base === '/' ? '/' : base + '/'));
        result = { lines: all.length > 0 ? all.map((p) => out(p.path)) : [out(`find: '${base}': No matches`)] };
        break;
      }

      case 'grep': {
        if (args.length < 2) {
          result = { lines: [out('Usage: grep <pattern> <file>', 'error')] };
        } else {
          const pattern = args[0].toLowerCase();
          const content = this.vfs.readFile(args[1], session.cwd);
          if (content === null) {
            result = { lines: [out(`grep: ${args[1]}: No such file`, 'error')] };
          } else {
            const matched = content
              .split('\n')
              .map((line, idx) => ({ line, idx: idx + 1 }))
              .filter(({ line }) => line.toLowerCase().includes(pattern))
              .map(({ line, idx }) => out(`${idx}: ${line}`));
            result = { lines: matched.length ? matched : [out('(no matches)')] };
          }
        }
        break;
      }

      case 'wc': {
        if (!args[0]) {
          result = { lines: [out('Usage: wc <file>', 'error')] };
        } else {
          const content = this.vfs.readFile(args[0], session.cwd);
          if (content === null) {
            result = { lines: [out(`wc: ${args[0]}: No such file`, 'error')] };
          } else {
            const linesCount = content === '' ? 0 : content.split('\n').length;
            const wordsCount = content.trim() ? content.trim().split(/\s+/).length : 0;
            result = { lines: [out(`  ${linesCount}  ${wordsCount}  ${content.length}  ${args[0]}`)] };
          }
        }
        break;
      }

      case 'head': {
        if (!args[0]) {
          result = { lines: [out('Usage: head <file>', 'error')] };
        } else {
          const content = this.vfs.readFile(args[0], session.cwd);
          if (content === null) {
            result = { lines: [out(`head: ${args[0]}: No such file`, 'error')] };
          } else {
            result = { lines: content.split('\n').slice(0, 10).map((l) => out(l)) };
          }
        }
        break;
      }

      case 'tail': {
        if (!args[0]) {
          result = { lines: [out('Usage: tail <file>', 'error')] };
        } else {
          const content = this.vfs.readFile(args[0], session.cwd);
          if (content === null) {
            result = { lines: [out(`tail: ${args[0]}: No such file`, 'error')] };
          } else {
            const all = content.replace(/\n$/, '').split('\n');
            result = { lines: all.slice(-10).map((l) => out(l)) };
          }
        }
        break;
      }

      case 'mem':
      case 'free': {
        const { usedBytes: usedPhys, totalBytes: totalPhys } = this.pmm.memoryUsage();
        const { usedBytes: usedHeap, totalBytes: totalHeap } = this.heap.usage();
        const physPct = totalPhys > 0 ? Math.floor((usedPhys * 100) / totalPhys) : 0;
        const heapPct = totalHeap > 0 ? Math.floor((usedHeap * 100) / totalHeap) : 0;
        result = {
          lines: [
            out('Memory Statistics:'),
            out(
              `  Physical Frames : ${Math.floor(usedPhys / 1024).toString().padStart(8)} KiB used / ${Math.floor(totalPhys / 1024).toString().padStart(8)} KiB total (${physPct.toString().padStart(3)}%)`,
            ),
            out(
              `  Kernel Heap     : ${Math.floor(usedHeap / 1024).toString().padStart(8)} KiB used / ${Math.floor(totalHeap / 1024).toString().padStart(8)} KiB total (${heapPct.toString().padStart(3)}%)`,
            ),
          ],
        };
        break;
      }

      case 'df': {
        const usedKb = Math.ceil(this.vfs.totalStorageBytes() / 1024);
        const totalKb = 65536;
        result = {
          lines: [
            out('Filesystem      Size    Used   Avail  Use%  Mounted on'),
            out(`ramfs          ${String(totalKb + 'K').padStart(5)}   ${String(usedKb + 'K').padStart(5)}   ${String(totalKb - usedKb + 'K').padStart(5)}    ${Math.max(1, Math.round((usedKb * 100) / totalKb))}%  /`),
          ],
        };
        break;
      }

      case 'cpu':
        result = {
          lines: [
            out('CPU Architecture : x86_64'),
            out('CPU Brand        : HarshOS Virtual x86_64 Core'),
            out('Features         : LongMode, SSE2, APIC, PIT 1000 Hz, Dual 8259 PIC'),
            out(`Current Load     : ${this.cpuHistory[this.cpuHistory.length - 1].toFixed(1)}%`),
          ],
        };
        break;

      case 'mount':
        result = {
          lines: [
            out('Mounted Filesystems:'),
            out('  ramfs on / type ramfs (rw,nosuid,nodev,persistent)'),
          ],
        };
        break;

      case 'devices': {
        const list = this.devices.getDevices();
        result = {
          lines: [
            out(`Registered Hardware Devices (${list.length} total):`),
            ...list.map((d) =>
              out(`  [${String(d.id).padStart(2, '0')}] ${d.name.padEnd(30)} (Type: ${d.deviceType})`),
            ),
          ],
        };
        break;
      }

      case 'tasks':
      case 'ps': {
        const tasks = this.scheduler.getTasks();
        result = {
          lines: [
            out('  PID  NAME              STATE      CPU%    MEM'),
            out('  ---  ----------------  ---------  -----  ------'),
            ...tasks.map((t) =>
              out(
                `  ${String(t.id).padStart(3)}  ${t.name.padEnd(16)}  ${t.state.padEnd(9)}  ${String(t.cpuPct.toFixed(1)).padStart(5)}  ${String(t.memoryKb + 'K').padStart(6)}`,
              ),
            ),
          ],
        };
        break;
      }

      case 'spawn': {
        const name = args[0] || `worker_${Date.now() % 1000}`;
        const t = this.scheduler.spawn(name, 256, false);
        result = t
          ? { lines: [out(`Spawned task [${t.id}] ${t.name}`)] }
          : { lines: [out('spawn: max task limit reached', 'error')] };
        break;
      }

      case 'kill': {
        const id = Number(args[0]);
        if (!Number.isInteger(id)) {
          result = { lines: [out('Usage: kill <pid>', 'error')] };
        } else if (!this.scheduler.kill(id)) {
          result = { lines: [out(`kill: (${id}) - Not found or protected kernel task`, 'error')] };
        } else {
          result = { lines: [out(`Terminated task ${id}`)] };
        }
        break;
      }

      case 'uptime':
        result = {
          lines: [out(`Uptime: ${this.formatUptime()} (${this.uptimeMs()} ms total)`)],
        };
        break;

      case 'info':
        result = {
          lines: [
            out('--------------------------------------------------'),
            out(' HarshOS Desktop Operating System'),
            out(' Version     : 1.0.0 (Kernel 0.1.0-alpha)'),
            out(' Architecture: x86_64'),
            out(' Shell       : hsh (Harsh Shell)'),
            out(' Filesystem  : Persistent RamFS + VFS'),
            out('--------------------------------------------------'),
          ],
        };
        break;

      case 'neofetch': {
        const { usedBytes: usedPhys, totalBytes: totalPhys } = this.pmm.memoryUsage();
        const art = [
          '  _   _                _      ___  ____  ',
          ' | | | | __ _ _ __ ___| |__  / _ \\/ ___| ',
          ' | |_| |/ _` | \'__/ __| \'_ \\| | | \\___ \\ ',
          ' |  _  | (_| | |  \\__ \\ | | | |_| |___) |',
          ' |_| |_|\\__,_|_|  |___/_| |_|\\___/|____/ ',
          '                                         ',
          '                                         ',
          '                                         ',
        ];
        const info = [
          `${session.env.USER || 'harsh'}@${session.env.HOSTNAME || 'harshos'}`,
          '---------------------------',
          `Owner: ${HARSH_PROFILE.name} (@${HARSH_PROFILE.githubHandle})`,
          `Role: ${HARSH_PROFILE.role} @ TCS`,
          'OS: HarshOS Desktop 1.0 x86_64',
          `Uptime: ${this.formatUptime()}`,
          `Tasks: ${this.scheduler.getTasks().length} active`,
          `Memory: ${Math.floor(usedPhys / 1024 / 1024)} MiB / ${Math.floor(totalPhys / 1024 / 1024)} MiB`,
        ];
        result = {
          lines: art.map((a, i) => out(`${a}  ${info[i] || ''}`, i === 0 ? 'banner' : 'output')),
        };
        break;
      }

      case 'about':
        result = {
          lines: [
            out(`${HARSH_PROFILE.name} — ${HARSH_PROFILE.role}`, 'banner'),
            out(`${HARSH_PROFILE.company} · ${HARSH_PROFILE.location}`),
            out(HARSH_PROFILE.tagline),
            out(''),
            ...HARSH_PROFILE.bio.map((b) => out(b)),
          ],
        };
        break;

      case 'skills':
        result = {
          lines: [
            out('Technical Skills', 'banner'),
            ...HARSH_PROFILE.skills.flatMap((cat) => [
              out(`  ${cat.category}:`, 'log-info'),
              out(`    ${cat.items.join(' · ')}`),
            ]),
          ],
        };
        break;

      case 'projects':
        result = {
          lines: [
            out('Featured Projects', 'banner'),
            ...HARSH_PROFILE.projects.flatMap((pr) => [
              out(`  ${pr.title} [${pr.status}]`, 'log-info'),
              out(`    ${pr.result}`),
              out(`    Tech: ${pr.tech.join(', ')}${pr.liveUrl ? ` | Live: ${pr.liveUrl}` : ''}`),
            ]),
            out("Tip: run 'cat ~/projects/virusguard.txt' or 'open portfolio' for full details."),
          ],
        };
        break;

      case 'experience':
        result = {
          lines: [
            out('Experience & Education', 'banner'),
            ...HARSH_PROFILE.experience.flatMap((e) => [
              out(`  ${e.org} — ${e.role}`, 'log-info'),
              out(`    ${e.period} · ${e.location} (${e.type})`),
              out(`    ${e.description}`),
            ]),
          ],
        };
        break;

      case 'certs':
        result = {
          lines: [
            out('Certifications & Honors', 'banner'),
            ...HARSH_PROFILE.certifications.map((c) =>
              out(`  [${c.date}] ${c.title} — ${c.issuer} (ID: ${c.credentialId})`),
            ),
            out(`  [Honor] ${HARSH_PROFILE.honor.title}`, 'log-info'),
          ],
        };
        break;

      case 'contact':
        result = {
          lines: [
            out(`Contact — ${HARSH_PROFILE.name}`, 'banner'),
            out(`  Email     : ${HARSH_PROFILE.email}`),
            out(`  GitHub    : ${HARSH_PROFILE.githubUrl}`),
            out(`  LinkedIn  : ${HARSH_PROFILE.linkedinUrl}`),
            out(`  TryHackMe : ${HARSH_PROFILE.tryhackmeUrl}`),
            out(`  Location  : ${HARSH_PROFILE.location}`),
          ],
        };
        break;

      case 'resume':
        result = {
          lines: [out('Opening /home/harsh/Documents/Harsh-Vishwakarma-Resume.md in Editor...')],
          openFile: '/home/harsh/Documents/Harsh-Vishwakarma-Resume.md',
        };
        break;

      case 'calc': {
        if (!rest) {
          result = { lines: [out('Usage: calc <expression>  (e.g. calc (12 + 8) * 3)', 'error')] };
        } else {
          const val = safeEvalMath(rest);
          result =
            val === null
              ? { lines: [out(`calc: invalid expression '${rest}'`, 'error')] }
              : { lines: [out(String(val))] };
        }
        break;
      }

      case 'open': {
        if (!args[0]) {
          result = { lines: [out('Usage: open <app|file>', 'error')] };
        } else {
          const appNames = ['portfolio', 'arcade', 'files', 'terminal', 'editor', 'monitor', 'browser', 'notes', 'calculator', 'calendar', 'paint', 'settings'];
          const lower = args[0].toLowerCase();
          if (appNames.includes(lower)) {
            result = { lines: [out(`Opening ${lower}...`)], openApp: lower };
          } else {
            const target = normalizePath(args[0], session.cwd);
            if (this.vfs.exists(target) && !this.vfs.isDirectory(target)) {
              result = { lines: [out(`Opening ${target} in Editor...`)], openFile: target };
            } else {
              result = { lines: [out(`open: '${args[0]}': not an app or file`, 'error')] };
            }
          }
        }
        break;
      }

      case 'reboot':
        return { lines: [out('Rebooting HarshOS...', 'log-warn')], action: 'reboot' };

      case 'shutdown':
        return { lines: [out('Powering off system...', 'log-warn')], action: 'shutdown' };

      default:
        result = {
          lines: [out(`hsh: command not found: ${cmd}. Type 'help' for commands.`, 'error')],
        };
    }

    if (redirectTarget && redirectMode) {
      const targetPath = normalizePath(redirectTarget, session.cwd);
      const text = result.lines.map((l) => l.text).join('\n') + (result.lines.length ? '\n' : '');
      const ok =
        redirectMode === 'append'
          ? this.vfs.appendFile(targetPath, text)
          : this.vfs.createFileWithContent(targetPath, text);
      if (!ok) {
        return { lines: [out(`hsh: cannot write to '${redirectTarget}'`, 'error')] };
      }
      return { lines: [] };
    }

    return result;
  }
}
