# HarshOS 🚀

[![CI Build](https://img.shields.io/badge/build-passing-brightgreen.svg?style=for-the-badge&logo=rust)](https://github.com/H4R5787/HarshOS)
[![Language](https://img.shields.io/badge/language-Rust%202021-orange.svg?style=for-the-badge&logo=rust)](https://www.rust-lang.org/)
[![Target Architecture](https://img.shields.io/badge/arch-x86__64%20%7C%20AArch64%20%7C%20RISC--V-blue.svg?style=for-the-badge)](https://github.com/H4R5787/HarshOS)
[![Environment](https://img.shields.io/badge/environment-%23!%5Bno__std%5D-red.svg?style=for-the-badge)](https://doc.rust-lang.org/reference/names.html)
[![License](https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge)](LICENSE)

> **A Modular, Bare-Metal, Future-Proof Operating System Written from Scratch in Rust.**

HarshOS is not an x86-specific operating system retrofitted with wrappers. Instead, it is engineered from first principles as an **architecture-independent operating system framework**. The generic kernel core does not fundamentally depend on a single CPU family, instruction set, firmware interface, or machine word size. The `x86_64` backend serves as the initial reference platform, while clear Hardware Abstraction Layer (HAL) contracts allow seamless expansion to **ARM64**, **RISC-V**, and custom virtual environments.

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [Architecture Overview](#-architecture-overview)
- [Technology Stack](#-technology-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Deep-Dive Subsystem Breakdown](#-deep-dive-subsystem-breakdown)
- [Interactive Shell & Commands](#-interactive-shell--commands)
- [System Call API Reference](#-system-call-api-reference)
- [Memory Layout & Management](#-memory-layout--management)
- [Boot Process Pipeline](#-boot-process-pipeline)
- [Hardware Abstraction Layer (HAL)](#-hardware-abstraction-layer-hal)
- [Prerequisites & Toolchain](#-prerequisites--toolchain)
- [Build & Emulation Guide](#-build--emulation-guide)
- [Bare-Metal Deployment](#-bare-metal-deployment)
- [Testing & Quality Assurance](#-testing--quality-assurance)
- [Security & Concurrency Invariants](#-security--concurrency-invariants)
- [Porting to Other Architectures](#-porting-to-other-architectures)
- [Future Roadmap](#-future-roadmap)
- [Troubleshooting](#-troubleshooting)
- [Contributing](#-contributing)
- [License](#-license)
- [Author & Acknowledgments](#-author--acknowledgments)

---

## 🌟 Overview

HarshOS solves the common problem of architectural entanglement found in educational and hobby kernels. By enforcing strict separation between architecture-specific execution (`arch/`), platform peripherals (`platform/`), abstract interfaces (`hal/`), and portable kernel services (`memory/`, `filesystem/`, `process/`, `scheduler/`), HarshOS provides a solid foundation for modern operating system research and development.

### Core Engineering Principles

1. **Architecture Independence**: Generic subsystems never execute CPU-specific instructions or hardcode register semantics.
2. **Strict Type Safety**: Addresses are strongly typed via `PhysAddr` and `VirtAddr`, preventing pointer arithmetic vulnerabilities.
3. **Contained Unsafe Code**: Every `unsafe` block is documented with preconditions and safety invariants.
4. **Zero Runtime Dependencies**: The kernel is completely self-sufficient and requires zero external crates.
5. **Deterministic Staged Boot**: Bootstrapping occurs in an explicit 10-phase sequence with comprehensive diagnostics.

---

## ✨ Key Features

- **Bare-Metal `#![no_std]` Rust**: High-performance systems programming with strict compile-time ownership, memory safety, and zero garbage collection overhead.
- **Hardware Abstraction Layer (HAL)**: Abstract trait contracts for `Architecture`, `InterruptController`, `Timer`, `Console`, `BlockDevice`, `CharDevice`, and `InputDevice`.
- **Physical Memory Manager (PMM)**: Bitmap frame allocator tracking up to 1 GiB of RAM in 4 KiB units with region classification (usable, reserved, ACPI, kernel).
- **Virtual Memory Manager (VMM)**: Architecture-neutral `AddressSpace` managing 4-level PML4 paging with fine-grained page protections (Read, Write, Execute, User).
- **Dynamic Kernel Heap**: Intrusive free-list allocator featuring power-of-two alignment, block splitting, and adjacent block coalescing backing Rust's `#[global_allocator]`.
- **Preemptive & Cooperative Scheduler**: Priority and time-sliced round-robin scheduler with Task Control Blocks (TCB), dedicated 16 KiB stacks, and context switching.
- **Virtual Filesystem (VFS) & RamFS**: Inode-based filesystem layer with path resolution, file descriptors, and an in-memory hierarchical filesystem (`/bin`, `/etc`, `/dev`, `/sys`).
- **Interrupts & Diagnostics**: 256-gate IDT with full register frame capture and CR2 linear address page fault decoding.
- **Hardware Device Drivers**:
  - 16550 UART Serial driver (COM1: 115200 baud, 8N1).
  - 80x25 Color VGA Text Display with hardware cursor control and auto-scrolling.
  - Dual 8259 PIC remapped to vectors `0x20..0x2F`.
  - 8253 Programmable Interval Timer (PIT) at 1000 Hz (1ms tick granularity).
  - 8042 PS/2 Keyboard with Scancode Set 1 decoding and modifier tracking.
  - In-Memory RAM Disk block device.
- **Interactive Kernel Shell**: Console-driven REPL supporting 15 built-in diagnostic and management commands.

---

## 🏛️ Architecture Overview

The kernel follows a strict multi-tiered hierarchy where control flow and abstractions flow cleanly downward to hardware or upward to user services.

```mermaid
graph TD
    subgraph User & Shell Space
        Shell[Interactive Shell]
        UserApp[User Processes / Tasks]
    end

    subgraph Kernel Services
        Syscall[Syscall Dispatcher]
        VFS[Virtual Filesystem VFS]
        RamFS[In-Memory RamFS]
        Sched[Round-Robin Scheduler]
        Proc[Process & Task Manager]
    end

    subgraph Memory Management
        Heap[Intrusive Free-List Heap]
        VMM[Virtual Memory AddressSpace]
        PMM[Bitmap Frame Allocator]
    end

    subgraph Hardware Abstraction Layer HAL
        H_Arch[Architecture Trait]
        H_Int[InterruptController Trait]
        H_Timer[Timer Trait]
        H_Console[Console Trait]
        H_Dev[Block / Char / Input Traits]
    end

    subgraph Platform Backend PC
        UART[16550 UART Serial]
        VGA[Color VGA Buffer]
        PIC[Dual 8259 PIC]
        PIT[8253 PIT Timer]
        KBD[8042 PS/2 Controller]
    end

    subgraph Architecture Backend x86_64
        GDT[GDT / TSS / IST]
        IDT[IDT & Trap Trampolines]
        Paging[4-Level Page Tables]
        Ctx[x86 Context Switch]
    end

    Shell --> Syscall
    UserApp --> Syscall
    Syscall --> VFS
    Syscall --> Sched
    VFS --> RamFS
    Sched --> Proc
    Proc --> Ctx
    Heap --> PMM
    VMM --> Paging
    PMM --> H_Arch

    VFS --> H_Dev
    Sched --> H_Timer
    Shell --> H_Console

    H_Console --> UART
    H_Console --> VGA
    H_Timer --> PIT
    H_Int --> PIC
    H_Dev --> KBD

    UART --> H_Arch
    VGA --> H_Arch
    PIC --> IDT
    PIT --> IDT
    KBD --> IDT
    Paging --> H_Arch
    GDT --> H_Arch
```

---

## 💻 Technology Stack

| Layer | Technology / Tool | Purpose |
| :--- | :--- | :--- |
| **Language** | Rust (`nightly-2024-05-01`) | Safe bare-metal systems programming |
| **Compiler** | `rustc` with `core`, `alloc`, `compiler_builtins` | Zero runtime dependency compilation |
| **Linker** | `rust-lld` (LLVM LLD) + custom `linker.ld` | Static bare-metal ELF64 binary linkage |
| **Target ABI** | `x86_64-unknown-none` | Freestanding execution without OS runtime |
| **Emulator** | QEMU (`qemu-system-x86_64`) | Full system emulation & debugging |
| **Assembly** | Inline Assembly (`core::arch::asm!`) | Direct instruction & register manipulation |
| **Build System** | Cargo + GNU Make | Reproducible build automation |

---

## 📂 Project Directory Structure

```text
HarshOS/
├── .cargo/
│   └── config.toml             # Cargo bare-metal target and runner settings
├── docs/
│   ├── ARCHITECTURE.md         # Detailed architectural specification
│   ├── BOOT_SEQUENCE.md        # 10-phase boot sequence breakdown
│   └── PORTING_GUIDE.md        # Guide for adding ARM64 and RISC-V ports
├── kernel/
│   ├── Cargo.toml              # Kernel package manifest (zero dependencies)
│   ├── linker.ld               # 64-bit ELF linker script (1 MiB entry)
│   └── src/
│       ├── lib.rs              # Kernel crate root and compiler feature gates
│       ├── init.rs             # Staged 10-phase initialization pipeline
│       ├── panic.rs            # Kernel diagnostic panic handler
│       │
│       ├── hal/                # Hardware Abstraction Layer
│       │   ├── mod.rs          # HAL root module re-exports
│       │   ├── address.rs      # Type-safe PhysAddr and VirtAddr types
│       │   ├── arch.rs         # Architecture and Context traits
│       │   ├── console.rs      # Console abstraction and fmt::Write bridge
│       │   ├── device.rs       # BlockDevice, CharDevice, InputDevice traits
│       │   ├── interrupt.rs    # InterruptController trait
│       │   └── timer.rs        # Hardware Timer trait and uptime counter
│       │
│       ├── arch/               # Architecture backends
│       │   ├── mod.rs          # Dynamic architecture backend selection
│       │   ├── x86_64/         # Active x86_64 processor implementation
│       │   │   ├── mod.rs      # x86_64 Architecture trait implementation
│       │   │   ├── boot.rs     # Multiboot header & _start assembly bootstrap
│       │   │   ├── context.rs  # Callee-saved context & x86_context_switch
│       │   │   ├── cpu.rs      # Port I/O, CR0-CR4, RFLAGS, and CPUID
│       │   │   ├── gdt.rs      # 64-bit GDT, TSS, and IST double-fault stack
│       │   │   ├── idt.rs      # 256-gate IDT & low-level trap handlers
│       │   │   └── paging.rs   # 4-level PML4 page table walker & mapper
│       │   ├── aarch64/
│       │   │   └── mod.rs      # ARM64 architecture porting stub
│       │   └── riscv64/
│       │       └── mod.rs      # RISC-V 64 architecture porting stub
│       │
│       ├── platform/           # Platform & board controller drivers
│       │   ├── mod.rs          # Normalized BootInfo & memory regions
│       │   └── pc/             # IBM PC / QEMU x86_64 motherboard
│       │       ├── mod.rs      # PcPlatform struct aggregating PC devices
│       │       ├── keyboard.rs # 8042 PS/2 controller & ASCII decoder
│       │       ├── pic.rs      # Dual 8259 PIC cascade driver
│       │       ├── pit.rs      # 8253 PIT timer (1000 Hz)
│       │       ├── serial.rs   # 16550 UART COM1 serial driver
│       │       └── vga.rs      # 80x25 16-color VGA text buffer driver
│       │
│       ├── memory/             # Architecture-independent memory management
│       │   ├── mod.rs          # Global FRAME_ALLOCATOR and statistics
│       │   ├── bitmap.rs       # Bitmap physical frame allocator
│       │   ├── frame.rs        # Frame type and FrameAllocator trait
│       │   └── virtual_mem.rs  # Generic AddressSpace and PagePermissions
│       │
│       ├── alloc/              # Kernel heap allocator
│       │   ├── mod.rs          # GlobalAlloc registration and heap_usage()
│       │   └── linked_list.rs  # Intrusive free-list coalescing heap allocator
│       │
│       ├── sync/               # Concurrency & synchronization primitives
│       │   ├── mod.rs          # SpinLock, IrqSafeSpinLock, WaitQueue exports
│       │   ├── irq_safe.rs     # Interrupt-safe spinlock restoring RFLAGS
│       │   ├── spinlock.rs     # Cache-conscious CAS spinlock with RAII guard
│       │   └── wait_queue.rs   # Fixed-capacity task wait queue
│       │
│       ├── interrupts/         # Generic interrupt management
│       │   ├── mod.rs          # Generic interrupt vector dispatcher
│       │   └── handlers.rs     # CPU exception dumps and hardware IRQ routing
│       │
│       ├── device/             # Kernel device tree model
│       │   ├── mod.rs          # Device, Driver, Bus, and DeviceId traits
│       │   └── registry.rs     # Central thread-safe device directory
│       │
│       ├── drivers/            # Concrete hardware drivers
│       │   ├── mod.rs          # Driver discovery and registration
│       │   ├── keyboard.rs     # Interrupt-driven keyboard character queue
│       │   └── ramdisk.rs      # In-memory RAM disk block device
│       │
│       ├── filesystem/         # Virtual Filesystem (VFS)
│       │   ├── mod.rs          # InodeId, FileType, FileSystem trait, VfsError
│       │   ├── ramfs.rs        # In-Memory hierarchical filesystem
│       │   └── vfs.rs          # VfsManager, path resolution, open file table
│       │
│       ├── process/            # Process and task abstractions
│       │   ├── mod.rs          # Process Control Block (PCB) definition
│       │   ├── state.rs        # TaskState enumeration
│       │   └── task.rs         # Task Control Block with 16 KiB kernel stack
│       │
│       ├── scheduler/          # Task scheduling
│       │   ├── mod.rs          # SCHEDULER instance and yield_now()
│       │   └── round_robin.rs  # Preemptive round-robin time-slice scheduler
│       │
│       ├── syscall/            # System call interface
│       │   ├── mod.rs          # Syscall number enumeration and argument types
│       │   └── dispatcher.rs   # Syscall dispatcher handling kernel services
│       │
│       ├── console/            # Console I/O
│       │   ├── mod.rs          # Dual-sink console (Serial + VGA multiplexer)
│       │   └── macros.rs       # print! and println! kernel macros
│       │
│       ├── logging/            # Diagnostic logging
│       │   └── mod.rs          # Timestamped, leveled logging (TRACE..PANIC)
│       │
│       └── shell/              # Interactive user shell
│           ├── mod.rs          # Shell REPL event loop and line editor
│           └── commands.rs     # 15 built-in shell command handlers
│
├── tests/                      # Host-side unit test harness
│   ├── Cargo.toml
│   ├── src/lib.rs              # Testable logic abstractions
│   └── tests/
│       ├── bitmap_test.rs      # Unit tests for bitmap allocator logic
│       ├── scheduler_test.rs   # Unit tests for scheduler state cycling
│       └── vfs_test.rs         # Unit tests for VFS path resolution
│
├── Cargo.toml                  # Root workspace definition
├── Makefile                    # Automation Makefile
├── rust-toolchain.toml         # Pinned nightly Rust toolchain
├── LICENSE                     # MIT License
└── README.md                   # Project documentation
```

---

## 🔍 Deep-Dive Subsystem Breakdown

### 1. Physical Memory Manager (PMM)
The physical frame allocator is implemented as a **Bitmap Frame Allocator** in [`kernel/src/memory/bitmap.rs`](kernel/src/memory/bitmap.rs).
- **Resolution**: 4096 bytes (4 KiB) per frame.
- **Coverage**: Tracks up to 1 GiB of physical memory using a compact static array of 64-bit words.
- **Region Awareness**: Firmware-provided memory maps are normalized at boot. The lower 1 MiB (BIOS, IVT, VGA text buffer) and kernel binary sections are pre-marked as reserved.
- **Allocation Policy**: Two-phase linear search with search cursor caching to minimize fragmentation.

### 2. Kernel Heap Allocator
Dynamic memory allocation is provided by an **Intrusive Free-List Allocator** in [`kernel/src/alloc/linked_list.rs`](kernel/src/alloc/linked_list.rs).
- Backs Rust's global heap allocator via `#[global_allocator]`.
- Implements block splitting: allocations are rounded up to a 16-byte alignment boundary. If a block has surplus capacity exceeding metadata requirements, it is split into allocated and free blocks.
- Implements adjacent coalescing: upon deallocation, adjacent free chunks are merged to prevent heap fragmentation.

### 3. Virtual Filesystem (VFS) & RamFS
The VFS architecture in [`kernel/src/filesystem/`](kernel/src/filesystem/) decouples storage hardware from application queries:
- **`FileSystem` Trait**: Requires `lookup`, `create`, `read`, `write`, `readdir`, `size`, and `unlink`.
- **Path Resolution**: Normalizes absolute paths (e.g., `///etc//./motd/` $\rightarrow$ `["etc", "motd"]`) and walks inode trees hierarchically.
- **RamFS**: A pure in-memory filesystem that pre-populates `/bin`, `/etc`, `/dev`, and `/sys` with system release metadata and welcome notices.

### 4. Scheduler & Multitasking
Preemptive multitasking is orchestrated by [`kernel/src/scheduler/round_robin.rs`](kernel/src/scheduler/round_robin.rs):
- **Task Control Block**: Each task maintains a dedicated 16 KiB kernel stack and preserved register context (`rbx`, `rsp`, `rbp`, `r12`–`r15`, `rip`, `rflags`).
- **Context Switching**: Performed in assembly via [`x86_context_switch`](kernel/src/arch/x86_64/context.rs).
- **Time-Slicing**: The 8253 PIT timer fires every 1ms (1000 Hz). Every 10 ticks (10ms time-slice), the scheduler triggers a task evaluation and preempts running threads.

---

## 🖥️ Interactive Shell & Commands

HarshOS boots directly into an interactive shell over both the serial port and VGA text console:

```text
==================================================
       HarshOS Kernel v0.1.0-alpha Booting        
==================================================
[   0.000] [INFO ] [init] Phase 0: Early console initialized (Serial COM1 & VGA).
[   0.001] [INFO ] [init] Phase 1: Initializing architecture [x86_64]...
[   0.002] [INFO ] [init] Phase 2: Total physical memory: 128 MiB, Usable: 127 MiB.
[   0.003] [INFO ] [init] Phase 3: Physical Memory: 4180 KiB used / 131072 KiB managed.
[   0.004] [INFO ] [init] Phase 5: Initializing Kernel Heap (4 MiB intrusive free-list)...
[   0.005] [INFO ] [init] Phase 6: Initializing PIC and PIT timer (1000 Hz)...
[   0.006] [INFO ] [init] Phase 8: Mounting root filesystem (RamFS) at '/'...
[   0.007] [INFO ] [init] Phase 10: Launching HarshOS interactive shell...

harshos> help
```

### Supported Shell Commands

| Command | Syntax | Description |
| :--- | :--- | :--- |
| **`help`** | `help` | Lists all available shell commands |
| **`clear`** | `clear` | Clears both the VGA display and serial console |
| **`echo`** | `echo <text>` | Prints arguments directly to the active console |
| **`mem`** | `mem` | Displays physical frame usage and dynamic heap allocation statistics |
| **`cpu`** | `cpu` | Displays active CPU architecture and queries CPUID for model and brand |
| **`ls`** | `ls [path]` | Lists directory contents and file metadata (default: `/`) |
| **`cat`** | `cat <path>` | Streams file contents to standard output (e.g. `cat /etc/motd`) |
| **`pwd`** | `pwd` | Prints current working directory |
| **`mount`** | `mount` | Lists all mounted filesystems and mount options |
| **`devices`** | `devices` | Lists all registered hardware devices in the kernel device registry |
| **`tasks`** | `tasks` | Displays active kernel tasks, Task IDs, and execution states |
| **`uptime`** | `uptime` | Reports system uptime in hours, minutes, seconds, and milliseconds |
| **`info`** | `info` | Shows HarshOS release version, compiler target, and core features |
| **`reboot`** | `reboot` | Pulses 8042 keyboard controller reset line to reboot the system |
| **`shutdown`**| `shutdown` | Sends ACPI / QEMU poweroff sequence to halt the machine |

---

## 📡 System Call API Reference

System calls are invoked through software trap vector `128` (`0x80`) or direct kernel dispatch. Arguments are passed through registers and unpacked by the architecture-neutral dispatcher in [`kernel/src/syscall/dispatcher.rs`](kernel/src/syscall/dispatcher.rs).

| Syscall | ID | Argument 1 (`rdi`) | Argument 2 (`rsi`) | Argument 3 (`rdx`) | Return (`rax`) | Description |
| :--- | :---: | :--- | :--- | :--- | :---: | :--- |
| **`SYS_EXIT`** | `1` | `code: i32` | — | — | `0` | Terminates calling task and yields CPU |
| **`SYS_YIELD`**| `2` | — | — | — | `0` | Voluntarily yields remaining time-slice |
| **`SYS_READ`** | `3` | `fd: usize` | `buf: *mut u8` | `count: usize` | `bytes / -1` | Reads bytes from open file descriptor |
| **`SYS_WRITE`**| `4` | `fd: usize` | `buf: *const u8` | `count: usize` | `bytes / -1` | Writes bytes to open file descriptor (1=stdout, 2=stderr) |
| **`SYS_OPEN`** | `5` | `path: *const u8`| `len: usize` | `flags: usize` | `fd / -1` | Opens or creates a file (flags: `1=R`, `2=W`) |
| **`SYS_CLOSE`**| `6` | `fd: usize` | — | — | `0 / -1` | Closes an active file descriptor |
| **`SYS_UPTIME`**| `7`| — | — | — | `uptime_ms` | Returns system uptime in milliseconds |
| **`SYS_INFO`** | `8` | `buf: *mut u8` | `max_len: usize` | — | `len` | Copies kernel version banner into user buffer |

---

## 🗺️ Memory Layout & Management

The memory map is organized according to the linker specification in [`kernel/linker.ld`](kernel/linker.ld):

```text
+-----------------------+ 0xFFFFFFFF_FFFFFFFF  Top of Virtual Address Space
|                       |
|   Future User Space   |
|                       |
+-----------------------+ 0x00008000_00000000
|                       |
|  Direct Physical Map  |
|                       |
+-----------------------+ 0x00000000_005C2000  Kernel End (__kernel_end)
|  4 MiB Dynamic Heap   |
+-----------------------+ 0x00000000_001AD000  BSS Segment (__bss_start)
|  Kernel Data (.data)  |
+-----------------------+ 0x00000000_00115000  Data Segment
|  Read-Only (.rodata)  |
+-----------------------+ 0x00000000_00111000  Read-Only Data
|  Kernel Code (.text)  |
+-----------------------+ 0x00000000_00101000  Executable Code
|  Multiboot (.boot)    |
+-----------------------+ 0x00000000_00100000  1 MiB Conventional Load Base
|  VGA Buffer (0xB8000) |
+-----------------------+ 0x00000000_000A0000  Video Memory Window
|  Low RAM / BIOS IVT   |
+-----------------------+ 0x00000000_00000000  Physical Base
```

---

## 🔄 Boot Process Pipeline

The boot process executes deterministically in 10 isolated phases:

```mermaid
sequenceDiagram
    autonumber
    participant Boot as Bootloader / QEMU
    participant Entry as arch/x86_64/boot.rs
    participant Init as kernel/init.rs
    participant Arch as Architecture (GDT/IDT)
    participant Mem as Memory (PMM/VMM/Heap)
    participant Dev as Drivers & VFS
    participant Sched as Task Scheduler
    participant Shell as Interactive Shell

    Boot->>Entry: Jump to _start (CLI, EAX=Magic, EBX=BootInfo)
    Entry->>Entry: Set up 64 KiB early stack & zero BSS
    Entry->>Init: Hand over to kernel_main(magic, boot_info_ptr)
    Init->>Dev: Phase 0: Init 16550 UART (COM1) & clear VGA
    Init->>Arch: Phase 1: Load 64-bit GDT, TSS (IST1), & 256-gate IDT
    Init->>Mem: Phase 2-3: Normalize memory map & init Bitmap PMM
    Init->>Mem: Phase 4-5: Validate PML4 & init 4 MiB free-list heap
    Init->>Arch: Phase 6: Configure 8259 PIC, 8253 PIT (1000 Hz), & STI
    Init->>Dev: Phase 7-8: Register device tree & mount RamFS on '/'
    Init->>Sched: Phase 9: Initialize scheduler & spawn background task
    Init->>Shell: Phase 10: Launch interactive shell REPL
```

---

## 🔌 Hardware Abstraction Layer (HAL)

Any new processor architecture or board platform port implements the core contracts defined in [`kernel/src/hal/`](kernel/src/hal/):

```rust
// Core processor contract
pub trait Architecture {
    fn name() -> &'static str;
    fn initialize();
    fn halt() -> !;
    fn pause();
    fn enable_interrupts();
    fn disable_interrupts();
    fn interrupts_enabled() -> bool;
    fn memory_barrier();
}

// Hardware timer contract
pub trait Timer: Send + Sync {
    fn initialize(&mut self, frequency_hz: u32);
    fn ticks(&self) -> u64;
    fn tick(&mut self);
    fn frequency(&self) -> u32;
    fn uptime_ms(&self) -> u64;
}

// Console streaming sink contract
pub trait Console: Send + Sync {
    fn write_byte(&mut self, byte: u8);
    fn write_string(&mut self, s: &str);
    fn clear(&mut self);
}
```

---

## 🛠️ Prerequisites & Toolchain

### Required Software

1. **Rust Nightly Compiler** (`nightly-2024-05-01` or newer) with standard library sources:
   ```bash
   rustup toolchain install nightly
   rustup component add rust-src --toolchain nightly
   rustup component add llvm-tools-preview --toolchain nightly
   rustup target add x86_64-unknown-none --toolchain nightly
   ```

2. **QEMU System Emulator**:
   - **Windows**: `winget install SoftwareFreedomConservancy.QEMU` or via [qemu.org](https://www.qemu.org/download/#windows)
   - **Ubuntu / Debian**: `sudo apt-get install qemu-system-x86`
   - **macOS**: `brew install qemu`

3. **GNU Make**:
   - **Windows**: Available through Chocolatey (`choco install make`), winget, or MSYS2.
   - **Linux / macOS**: Pre-installed or via package manager.

---

## 🚀 Build & Emulation Guide

All actions are automated through the root [`Makefile`](Makefile):

### 1. Compile Kernel Binary
Builds the static ELF64 kernel executable:
```bash
# Debug profile
make build

# Optimized release profile
make build BUILD_MODE=release
```
Artifacts are generated at:
- `target/x86_64-unknown-none/debug/harshos-kernel`
- `target/x86_64-unknown-none/release/harshos-kernel`

### 2. Run in QEMU (Serial Output in Terminal)
Launches QEMU headless with standard terminal I/O attached directly to UART COM1:
```bash
make run
```

### 3. Run in QEMU (With VGA Display Window)
Launches QEMU with a graphical window displaying the 80x25 color VGA text buffer alongside serial output:
```bash
make run-display
```

### 4. GDB Kernel Debugging
Launches QEMU in suspended mode waiting for a remote GDB session:
```bash
make debug
```
In another terminal, connect with GDB:
```bash
gdb target/x86_64-unknown-none/debug/harshos-kernel
(gdb) target remote localhost:1234
(gdb) break kernel_main
(gdb) continue
```

---

## 💾 Bare-Metal Deployment

To boot HarshOS on real physical hardware:

1. **Multiboot USB Creation**:
   Format a USB drive with GRUB2 and copy `harshos-kernel` to `/boot/`:
   ```text
   menuentry "HarshOS" {
       multiboot /boot/harshos-kernel
       boot
   }
   ```
2. **UEFI Bootloaders**:
   HarshOS is compatible with modern staging loaders like **Limine** or **iPXE** using direct ELF loading.

---

## 🧪 Testing & Quality Assurance

HarshOS features a dedicated host-side testing crate [`tests/`](tests/) that verifies core kernel algorithms without needing emulator virtualization:

- **Bitmap Frame Allocator Tests**: Validates boundary indexing, page frame exhaustion, and reclamation logic.
- **VFS Path Parsing Tests**: Validates root directories, redundant slashes, and hierarchical traversal.
- **Scheduler Cycling Tests**: Validates round-robin task queue state transitions.

Run the test suite:
```bash
make test
# Or directly via cargo:
cargo test --package harshos-tests
```

---

## 🔒 Security & Concurrency Invariants

- **Deadlock Prevention**: The kernel implements [`IrqSafeSpinLock`](kernel/src/sync/irq_safe.rs). Critical sections disable local CPU interrupts prior to acquiring locks and restore original RFLAGS states on release, preventing interrupt handler deadlocks.
- **Double Fault Isolation**: Dedicated Task State Segment (TSS) Interrupt Stack Table (IST1) ensures kernel double faults execute on an uncontaminated stack even during stack overflow conditions.
- **Strict Pointer Invariants**: Raw pointer arithmetic is completely quarantined inside low-level architecture modules; higher-level code operates exclusively on typed addresses.

---

## 🌐 Porting to Other Architectures

HarshOS makes adding a new CPU architecture straightforward:

1. Create `kernel/src/arch/<arch_name>/`
2. Implement the [`Architecture`](kernel/src/hal/arch.rs) trait.
3. Define the saved register context and provide an assembly context switch routine.
4. Implement the [`Timer`](kernel/src/hal/timer.rs) and [`InterruptController`](kernel/src/hal/interrupt.rs) traits for your target SoC.
5. Refer to [`docs/PORTING_GUIDE.md`](docs/PORTING_GUIDE.md) for full architectural checklists for **ARM64** and **RISC-V**.

---

## 🗺️ Future Roadmap

- [x] Bare-metal x86_64 ELF64 bootstrap
- [x] Staged 10-phase initialization pipeline
- [x] Dual-sink serial & color VGA console
- [x] Bitmap physical frame allocator
- [x] 4 MiB intrusive free-list heap
- [x] 256-gate IDT with CR2 page fault diagnostics
- [x] 8259 PIC and 8253 PIT timer drivers
- [x] 8042 PS/2 keyboard driver with ASCII decoding
- [x] Hierarchical In-Memory RamFS & VFS path resolution
- [x] Preemptive round-robin scheduler
- [x] Interactive kernel shell with 15 commands
- [ ] User-space Ring 3 task execution & privilege separation
- [ ] PCI Bus scanning and AHCI SATA / NVMe storage drivers
- [ ] FAT32 and ext2 filesystem implementations
- [ ] Multicore SMP bring-up via ACPI MADT and Local APIC / I/O APIC
- [ ] Native ARM64 (`aarch64`) QEMU Virt platform port

---

## ❓ Troubleshooting

| Issue | Likely Cause | Solution |
| :--- | :--- | :--- |
| `linker link.exe not found` | Building host test without MSVC tools | Use `cargo build --package harshos-kernel --target x86_64-unknown-none` |
| `qemu-system-x86_64: command not found` | QEMU is not installed in system PATH | Install QEMU via `winget install SoftwareFreedomConservancy.QEMU` and add to PATH |
| Triple fault on QEMU launch | Incorrect memory base or linker entry | Ensure `kernel/linker.ld` starts at 1 MiB (`. = 1M;`) and `_start` is entry point |
| Keyboard characters not showing in shell | Unmasked IRQ or missing focus | Click into the QEMU graphical display window or use `make run` for direct terminal stdio |

---

## 🤝 Contributing

Contributions to HarshOS are warmly welcomed!

1. Fork the repository on GitHub.
2. Create a feature branch: `git checkout -b feature/arm64-backend`
3. Commit your changes with descriptive commit messages.
4. Ensure the kernel builds with zero warnings: `cargo check --target x86_64-unknown-none`
5. Submit a Pull Request.

---

## 📄 License

HarshOS is licensed under the **MIT License**. See [LICENSE](LICENSE) for details.

---

## 👤 Author & Acknowledgments

- **Lead Architect & Developer**: [Harsh](https://github.com/H4R5787)
- **Repository**: [https://github.com/H4R5787/HarshOS](https://github.com/H4R5787/HarshOS)

*Built with passion for high-assurance, bare-metal systems programming in Rust.*
