// Port of kernel/src/process/state.rs and kernel/src/scheduler/round_robin.rs

export enum TaskState {
  Created = 'Created',
  Ready = 'Ready',
  Running = 'Running',
  Blocked = 'Blocked',
  Sleeping = 'Sleeping',
  Exited = 'Exited',
}

export interface KernelTask {
  id: number;
  name: string;
  state: TaskState;
  stackSizeBytes: number;
  ticksRun: number;
  cpuPct: number;
  memoryKb: number;
  protected?: boolean;
}

export const MAX_TASKS = 32;
export const TIME_SLICE_TICKS = 10; // 10ms at 1000 Hz PIT

export class RoundRobinScheduler {
  private tasks: KernelTask[] = [];
  private currentIndex = 0;
  private ticksInSlice = 0;
  private nextTaskId = 1;
  private totalContextSwitches = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.tasks = [];
    this.currentIndex = 0;
    this.ticksInSlice = 0;
    this.nextTaskId = 1;
    this.totalContextSwitches = 0;
  }

  public spawn(name: string, memoryKb = 16, isProtected = false): KernelTask | null {
    if (this.tasks.length >= MAX_TASKS) return null;
    const isFirst = this.tasks.length === 0;
    const task: KernelTask = {
      id: this.nextTaskId++,
      name,
      state: isFirst ? TaskState.Running : TaskState.Ready,
      stackSizeBytes: 16 * 1024,
      ticksRun: 0,
      cpuPct: isFirst ? 0.6 : Number((0.2 + Math.random() * 1.4).toFixed(1)),
      memoryKb,
      protected: isProtected,
    };
    this.tasks.push(task);
    return task;
  }

  public kill(id: number): boolean {
    const idx = this.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    if (this.tasks[idx].protected) return false;
    this.tasks.splice(idx, 1);
    if (this.currentIndex >= this.tasks.length) {
      this.currentIndex = Math.max(0, this.tasks.length - 1);
    }
    if (this.tasks.length > 0 && !this.tasks.some((t) => t.state === TaskState.Running)) {
      this.tasks[this.currentIndex].state = TaskState.Running;
    }
    return true;
  }

  public schedule(): void {
    if (this.tasks.length <= 1) return;

    const currIdx = this.currentIndex;
    let nextIdx = (currIdx + 1) % this.tasks.length;
    let found = -1;

    for (let i = 0; i < this.tasks.length; i++) {
      const candidate = this.tasks[nextIdx];
      if (candidate.state === TaskState.Ready || candidate.state === TaskState.Running) {
        found = nextIdx;
        break;
      }
      nextIdx = (nextIdx + 1) % this.tasks.length;
    }

    if (found === -1 || found === currIdx) return;

    if (this.tasks[currIdx].state === TaskState.Running) {
      this.tasks[currIdx].state = TaskState.Ready;
    }
    this.tasks[found].state = TaskState.Running;
    this.currentIndex = found;
    this.ticksInSlice = 0;
    this.totalContextSwitches += 1;
  }

  public onTicks(deltaMs: number): void {
    if (this.tasks.length === 0) return;
    const current = this.tasks[this.currentIndex];
    if (current && current.state === TaskState.Running) {
      current.ticksRun += deltaMs;
    }
    for (const t of this.tasks) {
      const drift = (Math.random() - 0.5) * 0.6;
      const base = t.state === TaskState.Running ? 1.8 : 0.4;
      t.cpuPct = Number(Math.max(0.1, Math.min(28, base + Math.max(0, t.cpuPct * 0.6 + drift))).toFixed(1));
    }
    this.ticksInSlice += deltaMs;
    if (this.ticksInSlice >= TIME_SLICE_TICKS) {
      this.ticksInSlice = 0;
      this.schedule();
    }
  }

  public getTasks(): KernelTask[] {
    return this.tasks.map((t) => ({ ...t }));
  }

  public getContextSwitches(): number {
    return this.totalContextSwitches;
  }

  public getTotalCpuPct(): number {
    const sum = this.tasks.reduce((acc, t) => acc + t.cpuPct, 0);
    return Number(Math.min(100, sum).toFixed(1));
  }
}
