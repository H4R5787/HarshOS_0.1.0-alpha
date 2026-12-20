# HarshOS Boot Sequence

This document traces the complete initialization pipeline of HarshOS from CPU reset to the interactive shell prompt.

---

## 1. Sequence Overview

```text
Bootloader / QEMU -kernel
       │
       ▼
[arch/x86_64/boot.rs: _start]
       │  - Disable interrupts (CLI)
       │  - Zero BSS segment
       │  - Set up early 64 KiB stack
       │  - Pass boot magic and info pointer
       ▼
[init.rs: kernel_main]
       │
       ├─► Phase 0: Platform Early Console (Serial COM1 + VGA clear)
       ├─► Phase 1: Architecture Core Init (GDT, TSS, IDT exceptions)
       ├─► Phase 2: Memory Discovery & Normalization (BootInfo struct)
       ├─► Phase 3: Physical Memory Manager Init (Bitmap frame allocator)
       ├─► Phase 4: Virtual Memory Validation (Root PML4 / CR3)
       ├─► Phase 5: Kernel Heap Init (4 MiB intrusive free-list)
       ├─► Phase 6: Interrupt Controller & Timers (8259 PIC + 8253 PIT, STI)
       ├─► Phase 7: Device Discovery & Driver Enrollment (Device registry)
       ├─► Phase 8: Virtual Filesystem (Mount RamFS, populate /etc, /bin, /dev)
       ├─► Phase 9: Process Manager & Task Scheduler (Round-robin ready)
       └─► Phase 10: Interactive Shell Execution (Prompt: harshos>)
```

---

## 2. Phase-by-Phase Detail

### Phase 0: Early Platform Console
- Initializes 16550 UART port at 0x3F8 (COM1) to 115200 baud, 8N1.
- Clears the 80x25 Color VGA text buffer at physical address 0xB8000.
- Enables safe `print!` and `println!` diagnostic output immediately.

### Phase 1: Architecture Core Initialization
- Configures 64-bit Flat Segmentation via GDT:
  - Kernel Code selector: `0x08`
  - Kernel Data selector: `0x10`
  - Task State Segment (TSS) with dedicated 16 KiB Double Fault IST stack: `0x28`
- Loads IDT containing 256 gates:
  - Vectors 0..31: CPU exception handlers (Page Fault, GPF, Double Fault)
  - Vectors 32..47: Hardware IRQ assembly trampolines
  - Vector 128 (0x80): System call software trap

### Phase 2: Memory Map Normalization
- Inspects bootloader magic (Multiboot 1 `0x2BADB002`).
- Translates firmware memory map into normalized `BootInfo` structure.
- Marks conventional low memory (0..640 KiB) and high memory (1 MiB..128 MiB) as usable.
- Establishes kernel image bounds (1 MiB..4 MiB).

### Phase 3: Physical Frame Allocation (PMM)
- Initializes `BitmapFrameAllocator` tracking physical memory in 4 KiB frames.
- Reserves low 1 MiB BIOS/VGA memory and the kernel memory range.
- Exposes `allocate_frame()` and `deallocate_frame()`.

### Phase 4: Virtual Memory Management (VMM)
- Inspects root translation table (CR3) and establishes `AddressSpace`.
- Provides architecture-neutral permission mapping (`kernel_rw`, `user_rx`, etc.).

### Phase 5: Dynamic Kernel Heap
- Initializes 4 MiB static heap backing Rust's `#[global_allocator]`.
- Enables block splitting, pointer alignment, and adjacent block coalescing.

### Phase 6: Interrupts and Hardware Timers
- Initializes dual 8259 PIC, remapping IRQ0..15 to vectors 32..47.
- Configures 8253 PIT timer to 1000 Hz (1ms tick interval).
- Unmasks Timer IRQ0 and Keyboard IRQ1.
- Enables CPU-level interrupts via `sti`.

### Phase 7: Device Model & Drivers
- Enrolls discovered hardware in the central `DeviceRegistry`:
  - `UART 16550 Serial (COM1)`
  - `VGA 80x25 Text Display`
  - `8042 PS/2 Keyboard`
  - `8253 PIT System Timer`
  - `In-Memory Block RAMDisk`

### Phase 8: Virtual Filesystem (VFS)
- Mounts RamFS as root filesystem `/`.
- Constructs standard directories: `/bin`, `/etc`, `/dev`, `/sys`.
- Populates initial configuration files: `/etc/motd`, `/etc/os-release`.

### Phase 9: Process Manager and Scheduler
- Initializes `RoundRobinScheduler` with run queues.
- Spawns background task to demonstrate preemptive multitasking.

### Phase 10: Interactive Kernel Shell
- Enters REPL event loop reading keystrokes from PS/2 keyboard or serial input.
- Displays prompt `harshos> ` and processes user commands.
