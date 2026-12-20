# HarshOS Architecture Specification

HarshOS is an operating system designed from first principles with a strict separation between **architecture-independent kernel services** and **platform-dependent backends**.

---

## 1. Architectural Philosophy

Traditional hobby and educational operating systems frequently intertwine x86-specific concepts (such as 4-level PML4 paging, x86 I/O port instructions `inb`/`outb`, 8259 PIC controllers, and legacy VGA text buffer addresses) into generic subsystems like the scheduler, virtual filesystem, and process manager.

HarshOS rejects this coupling:
1. **Word-Size and Address Agnostic**: Addresses are encapsulated in `PhysAddr` and `VirtAddr` types rather than raw unsigned integers.
2. **HAL Isolation**: The generic kernel communicates with the hardware exclusively through traits defined in `crate::hal`:
   - `Architecture`: CPU initialization, halt, barrier, interrupt enable/disable.
   - `InterruptController`: Masking, unmasking, EOI signalling.
   - `Timer`: Monotonic tick counter, frequency, and uptime calculation.
   - `Console`: Abstract text streaming sink.
   - `BlockDevice` & `CharDevice`: Abstract I/O.
3. **Replaceable Subsystems**: Allocators, schedulers, and filesystems implement abstract contracts and can be swapped without modifying dependent subsystems.

---

## 2. Layer Diagram

```
+-----------------------------------------------------------------------+
|                          Interactive Shell                            |
+-----------------------------------------------------------------------+
|  VFS (RamFS)  |  Process / Threads  |  Scheduler  |  Syscall Dispatch |
+-----------------------------------------------------------------------+
|  Bitmap PMM   |  Virtual Memory     |  Intrusive Heap Allocator       |
+-----------------------------------------------------------------------+
|  Device Registry  |  Keyboard Driver  |  RamDisk Block Driver         |
+-----------------------------------------------------------------------+
|             Hardware Abstraction Layer (HAL Traits)                   |
|      (Architecture, InterruptController, Timer, Console, Device)       |
+-----------------------------------------------------------------------+
|           Platform Layer (IBM PC / QEMU x86_64)                       |
|   16550 UART COM1  |  80x25 VGA  |  8259 PIC  |  8253 PIT  |  8042 PS/2|
+-----------------------------------------------------------------------+
|           Architecture Layer (arch/x86_64)                            |
|   GDT / TSS  |  IDT & Traps  |  4-Level Paging  |  Context Switch     |
+-----------------------------------------------------------------------+
|             Bare-Metal Hardware / Hypervisor (QEMU)                   |
+-----------------------------------------------------------------------+
```

---

## 3. Subsystem Breakdown

### 3.1 Hardware Abstraction Layer (`hal/`)
- `address.rs`: Strongly typed `PhysAddr` and `VirtAddr` wrappers with alignment helpers.
- `arch.rs`: Core CPU operations trait and task context contract.
- `interrupt.rs`: Abstract interrupt routing and End-of-Interrupt (EOI) interface.
- `timer.rs`: Periodic and one-shot timer interface.
- `console.rs`: Generic character and string output interface.
- `device.rs`: Standard I/O interfaces (`BlockDevice`, `CharDevice`, `InputDevice`).

### 3.2 Architecture Layer (`arch/`)
- `x86_64`:
  - `boot.rs`: Multiboot header and assembly `_start` entry point.
  - `cpu.rs`: Safe abstractions over inline assembly for CR0, CR2, CR3, RFLAGS, port I/O, and CPUID.
  - `gdt.rs`: 64-bit flat segmentation table and Task State Segment with double-fault IST stack.
  - `idt.rs`: 256 interrupt gates mapping CPU exceptions and IRQs 32..47 to assembly trampolines.
  - `paging.rs`: 4-level page table management (PML4, PDPT, PD, PT).
  - `context.rs`: Task context preservation and assembly `x86_context_switch`.
- `aarch64` & `riscv64`:
  - Porting interface definitions and register context structures ready for expansion.

### 3.3 Platform Layer (`platform/`)
- `pc/`:
  - `serial.rs`: 16550 UART driver (COM1 0x3F8, 115200 8N1).
  - `vga.rs`: 80x25 16-color text buffer (0xB8000) with cursor tracking and scrolling.
  - `pic.rs`: Dual 8259 PIC initialization, vector remapping (0x20..0x2F), and EOI signaling.
  - `pit.rs`: 8253 PIT timer generating periodic interrupts at 1000 Hz.
  - `keyboard.rs`: 8042 PS/2 controller driver with scancode set 1 ASCII decoding.

### 3.4 Memory Management (`memory/` and `alloc/`)
- `frame.rs`: Physical `Frame` abstraction and `FrameAllocator` trait.
- `bitmap.rs`: Bitmap-based physical memory frame allocator tracking up to 1 GiB in 4 KiB increments.
- `virtual_mem.rs`: Page permission flags and architecture-neutral `AddressSpace`.
- `alloc/linked_list.rs`: Intrusive free-list kernel heap allocator with block splitting and adjacent block coalescing.
- `alloc/mod.rs`: Rust `#[global_allocator]` registration.

### 3.5 Synchronization Primitives (`sync/`)
- `spinlock.rs`: Cache-conscious atomic Compare-And-Swap spinlock with RAII `SpinLockGuard`.
- `irq_safe.rs`: `IrqSafeSpinLock` that disables CPU interrupts before acquisition and restores previous RFLAGS state on release.
- `wait_queue.rs`: Non-allocating fixed-capacity wait queue for thread sleep/wakeup.

### 3.6 Virtual Filesystem (`filesystem/`)
- `mod.rs`: `InodeId`, `FileType`, `DirEntry`, `FileSystem` trait, `FileDescriptor`.
- `vfs.rs`: Mount manager, absolute path resolver, and global open file descriptor table.
- `ramfs.rs`: Complete in-memory filesystem with hierarchical directories, files, read, write, and readdir.

### 3.7 Process & Scheduler (`process/` and `scheduler/`)
- `state.rs`: `TaskState` (Created, Ready, Running, Blocked, Sleeping, Exited).
- `task.rs`: Task Control Block with dedicated 16 KiB kernel stack and saved context pointer.
- `round_robin.rs`: Preemptive and cooperative round-robin scheduler with time slicing driven by PIT timer ticks.

### 3.8 System Call Subsystem (`syscall/`)
- Architecture-independent syscall numbers (`SYS_READ`, `SYS_WRITE`, `SYS_OPEN`, `SYS_CLOSE`, `SYS_YIELD`, `SYS_EXIT`, `SYS_UPTIME`, `SYS_INFO`).
- Unpacks register arguments and routes to kernel services.

### 3.9 Interactive Shell (`shell/`)
- Built-in command interpreter supporting: `help`, `clear`, `echo`, `mem`, `cpu`, `ls`, `cat`, `pwd`, `mount`, `devices`, `tasks`, `uptime`, `info`, `reboot`, `shutdown`.
