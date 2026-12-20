import React, { useState } from 'react';
import { Cpu, Layers, Plus, Trash2 } from 'lucide-react';
import { HarshKernel, MEMORY_MAP_LAYOUT } from '../kernel/kernel';
import { SYSCALL_TABLE } from '../kernel/syscalls';

interface MonitorAppProps {
  kernel: HarshKernel;
  revision: number;
  onKernelMutated: () => void;
}

type MonitorTab = 'overview' | 'processes' | 'memory' | 'hardware';

export const MonitorApp: React.FC<MonitorAppProps> = ({
  kernel,
  revision: _revision,
  onKernelMutated,
}) => {
  const [tab, setTab] = useState<MonitorTab>('overview');
  const [newTaskName, setNewTaskName] = useState('worker');

  const phys = kernel.pmm.memoryUsage();
  const heap = kernel.heap.usage();
  const physPct = phys.totalBytes > 0 ? (phys.usedBytes * 100) / phys.totalBytes : 0;
  const heapPct = heap.totalBytes > 0 ? (heap.usedBytes * 100) / heap.totalBytes : 0;
  const tasks = kernel.scheduler.getTasks();
  const devices = kernel.devices.getDevices();
  const latestCpu = kernel.cpuHistory[kernel.cpuHistory.length - 1] ?? 0;

  const sparkPoints = kernel.cpuHistory
    .map((val, idx) => {
      const x = (idx / Math.max(1, kernel.cpuHistory.length - 1)) * 300;
      const y = 76 - Math.min(72, (val / 100) * 72);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const spawn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskName.trim()) return;
    kernel.scheduler.spawn(newTaskName.trim(), 256, false);
    setNewTaskName(`worker_${tasks.length + 1}`);
    onKernelMutated();
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0f141c] text-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121822]">
        {(
          [
            ['overview', 'Overview'],
            ['processes', 'Processes'],
            ['memory', 'Memory & Heap'],
            ['hardware', 'Devices & Syscalls'],
          ] as Array<[MonitorTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              tab === id
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="os-scroll flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {tab === 'overview' && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]">
                <div className="text-slate-500 dark:text-slate-400">CPU Load</div>
                <div className="text-xl font-semibold font-mono tabular-nums mt-1">{latestCpu.toFixed(1)}%</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]">
                <div className="text-slate-500 dark:text-slate-400">Physical RAM</div>
                <div className="text-xl font-semibold font-mono tabular-nums mt-1">
                  {Math.floor(phys.usedBytes / 1024 / 1024)} MiB
                </div>
                <div className="text-[11px] text-slate-500 font-mono">of {Math.floor(phys.totalBytes / 1024 / 1024)} MiB</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]">
                <div className="text-slate-500 dark:text-slate-400">Active Tasks</div>
                <div className="text-xl font-semibold font-mono tabular-nums mt-1">{tasks.length}</div>
                <div className="text-[11px] text-slate-500 font-mono">{kernel.scheduler.getContextSwitches()} switches</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]">
                <div className="text-slate-500 dark:text-slate-400">Uptime</div>
                <div className="text-lg font-semibold font-mono tabular-nums mt-1">{kernel.formatUptime()}</div>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131a26]">
              <div className="flex items-center justify-between mb-3">
                <span className="font-semibold flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-sky-500" />
                  x86_64 Processor Activity
                </span>
                <span className="font-mono text-slate-500 tabular-nums">1000 Hz PIT</span>
              </div>
              <svg viewBox="0 0 300 80" className="w-full h-32">
                <line x1="0" y1="20" x2="300" y2="20" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
                <line x1="0" y1="40" x2="300" y2="40" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
                <line x1="0" y1="60" x2="300" y2="60" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
                <polyline
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="2"
                  points={sparkPoints}
                />
              </svg>
            </div>
          </>
        )}

        {tab === 'processes' && (
          <div className="space-y-3">
            <form onSubmit={spawn} className="flex items-center gap-2">
              <input
                type="text"
                value={newTaskName}
                onChange={(e) => setNewTaskName(e.target.value)}
                placeholder="New task name"
                className="flex-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d121a] font-mono outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Spawn Task
              </button>
              <button
                type="button"
                onClick={() => {
                  kernel.scheduler.schedule();
                  onKernelMutated();
                }}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Yield CPU
              </button>
            </form>

            <table className="w-full border-collapse">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 px-2">PID</th>
                  <th className="py-2 px-2">Process</th>
                  <th className="py-2 px-2">State</th>
                  <th className="py-2 px-2 text-right">CPU %</th>
                  <th className="py-2 px-2 text-right">Memory</th>
                  <th className="py-2 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 dark:border-slate-800/60 font-mono">
                    <td className="py-2 px-2 tabular-nums">{t.id}</td>
                    <td className="py-2 px-2 text-slate-900 dark:text-slate-100">{t.name}</td>
                    <td className="py-2 px-2">
                      <span className={t.state === 'Running' ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-sky-600 dark:text-sky-400'}>
                        {t.state}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums">{t.cpuPct.toFixed(1)}%</td>
                    <td className="py-2 px-2 text-right tabular-nums">{t.memoryKb} KiB</td>
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        disabled={t.protected}
                        onClick={() => {
                          kernel.scheduler.kill(t.id);
                          onKernelMutated();
                        }}
                        className="text-rose-500 hover:underline disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {t.protected ? 'System' : 'End'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'memory' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between font-semibold">
                <span className="flex items-center gap-2"><Layers className="w-4 h-4 text-sky-500" /> Bitmap Frame Allocator (4 KiB)</span>
                <span className="font-mono font-normal text-slate-500 tabular-nums">
                  {kernel.pmm.allocatedFrames()} / {kernel.pmm.totalFrames()} frames
                </span>
              </div>
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                <div className="h-full bg-sky-500 transition-all" style={{ width: `${Math.min(100, Math.max(2, physPct))}%` }} />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { kernel.pmm.allocateFrame(); onKernelMutated(); }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Allocate 4 KiB Frame
                </button>
                <button
                  type="button"
                  disabled={kernel.pmm.userAllocatedCount() === 0}
                  onClick={() => { kernel.pmm.deallocateLastFrame(); onKernelMutated(); }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Free Last Frame
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between font-semibold">
                <span>Kernel Heap (4 MiB Intrusive Free-List)</span>
                <span className="font-mono font-normal text-slate-500 tabular-nums">
                  {Math.floor(heap.usedBytes / 1024)} / {Math.floor(heap.totalBytes / 1024)} KiB
                </span>
              </div>
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, heapPct)}%` }} />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { kernel.heap.allocate(64 * 1024); onKernelMutated(); }}
                  className="px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Alloc 64 KiB
                </button>
                <button
                  type="button"
                  onClick={() => { kernel.heap.allocate(256 * 1024); onKernelMutated(); }}
                  className="px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Alloc 256 KiB
                </button>
                <button
                  type="button"
                  disabled={kernel.heap.allocationCount() === 0}
                  onClick={() => { kernel.heap.deallocateLast(); onKernelMutated(); }}
                  className="px-3 py-1.5 rounded-md bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Free Last
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <h4 className="font-semibold mb-2">Linker Address Layout (linker.ld)</h4>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[11px]">
                {MEMORY_MAP_LAYOUT.map((row) => (
                  <div key={row.range} className="px-3 py-1.5 flex items-center justify-between gap-3">
                    <span className="text-sky-600 dark:text-sky-400 shrink-0">{row.range}</span>
                    <span className="text-slate-600 dark:text-slate-400 truncate">{row.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'hardware' && (
          <div className="space-y-5">
            <div>
              <h4 className="font-semibold mb-2">Registered Hardware Devices ({devices.length})</h4>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                {devices.map((d) => (
                  <div key={d.id} className="px-3 py-2 flex items-center justify-between">
                    <span>[{String(d.id).padStart(2, '0')}] {d.name}</span>
                    <span className="text-slate-500">{d.deviceType}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Syscall ABI Table (int 0x80)</h4>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[11px]">
                {SYSCALL_TABLE.map((s) => (
                  <div key={s.id} className="px-3 py-2 flex items-start justify-between gap-4">
                    <div>
                      <div className="font-semibold text-amber-600 dark:text-amber-400">#{s.id} {s.name}</div>
                      <div className="text-slate-500 dark:text-slate-400 font-sans mt-0.5">{s.description}</div>
                    </div>
                    <span className="text-slate-400 shrink-0">{s.ret}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
