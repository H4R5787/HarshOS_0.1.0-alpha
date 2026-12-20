// Port of kernel/src/syscall/mod.rs

export interface SyscallSpec {
  id: number;
  name: string;
  arg1: string;
  arg2: string;
  arg3: string;
  ret: string;
  description: string;
}

export const SYSCALL_TABLE: SyscallSpec[] = [
  { id: 1, name: 'SYS_EXIT', arg1: 'code: i32', arg2: '—', arg3: '—', ret: '0', description: 'Terminates calling task and yields CPU' },
  { id: 2, name: 'SYS_YIELD', arg1: '—', arg2: '—', arg3: '—', ret: '0', description: 'Voluntarily yields remaining time-slice' },
  { id: 3, name: 'SYS_READ', arg1: 'fd: usize', arg2: 'buf: *mut u8', arg3: 'count: usize', ret: 'bytes / -1', description: 'Reads bytes from open file descriptor' },
  { id: 4, name: 'SYS_WRITE', arg1: 'fd: usize', arg2: 'buf: *const u8', arg3: 'count: usize', ret: 'bytes / -1', description: 'Writes bytes to open file descriptor (1=stdout, 2=stderr)' },
  { id: 5, name: 'SYS_OPEN', arg1: 'path: *const u8', arg2: 'len: usize', arg3: 'flags: usize', ret: 'fd / -1', description: 'Opens or creates a file (flags: 1=R, 2=W)' },
  { id: 6, name: 'SYS_CLOSE', arg1: 'fd: usize', arg2: '—', arg3: '—', ret: '0 / -1', description: 'Closes an active file descriptor' },
  { id: 7, name: 'SYS_UPTIME', arg1: '—', arg2: '—', arg3: '—', ret: 'uptime_ms', description: 'Returns system uptime in milliseconds' },
  { id: 8, name: 'SYS_INFO', arg1: 'buf: *mut u8', arg2: 'max_len: usize', arg3: '—', ret: 'len', description: 'Copies kernel version banner into user buffer' },
];
