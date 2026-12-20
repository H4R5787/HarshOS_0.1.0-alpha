# HarshOS Architecture Porting Guide

This guide describes how to port HarshOS to a new processor architecture (e.g., ARM64 `aarch64` or RISC-V `riscv64`).

---

## 1. Porting Principles

Because the core kernel subsystems (Physical Frame Allocator, Virtual Memory Manager, Heap Allocator, Virtual Filesystem, Process Manager, Scheduler, Syscalls, and Shell) never interact with hardware registers directly, porting HarshOS requires **zero changes to generic kernel code**.

All architecture-specific logic is confined to:
```text
kernel/src/arch/<arch_name>/
kernel/src/platform/<platform_name>/
```

---

## 2. Required Traits and Interfaces

### Step 1: Implement `crate::hal::arch::Architecture`
Create `kernel/src/arch/<target>/mod.rs` and implement:
```rust
impl Architecture for TargetArch {
    fn name() -> &'static str;
    fn initialize();
    fn halt() -> !;
    fn pause();
    fn enable_interrupts();
    fn disable_interrupts();
    fn interrupts_enabled() -> bool;
    fn memory_barrier();
}
```

### Step 2: Implement Task Context and Context Switching
Define the register state saved across task switches:
```rust
#[repr(C)]
pub struct TargetContext {
    // Callee-saved registers specified by target ABI
}

impl Context for TargetContext {
    fn init(&mut self, entry: usize, stack_top: usize, arg: usize);
    fn as_ptr(&self) -> *const u8;
    fn as_mut_ptr(&mut self) -> *mut u8;
}
```
Provide an assembly routine:
```rust
pub unsafe extern "C" fn target_context_switch(prev_sp: *mut usize, next_sp: usize);
```

### Step 3: Implement Page Table Translation
Provide page table operations (e.g., 48-bit 4-level paging on ARM64 TTBR0 or Sv39/Sv48 on RISC-V):
- Map 4 KiB virtual page to physical frame with permissions (Read, Write, Execute, User).
- Unmap page and flush TLB entry.
- Translate virtual address to physical address.

### Step 4: Implement Platform Drivers
Create a board platform in `kernel/src/platform/<board>/`:
- **Console**: Implement `crate::hal::console::Console` (e.g., PL011 UART for ARM Virt or OpenSBI console for RISC-V).
- **Timer**: Implement `crate::hal::timer::Timer` (e.g., ARM Generic Timer `CNTVCT_EL0` or RISC-V `rdtime`).
- **Interrupt Controller**: Implement `crate::hal::interrupt::InterruptController` (e.g., ARM GICv2/v3 or RISC-V PLIC/CLINT).

### Step 5: Update Architecture Selection
In `kernel/src/arch/mod.rs`:
```rust
#[cfg(target_arch = "x86_64")]
pub use x86_64::X86_64 as CurrentArch;

#[cfg(target_arch = "aarch64")]
pub use aarch64::AArch64 as CurrentArch;

#[cfg(target_arch = "riscv64")]
pub use riscv64::RiscV64 as CurrentArch;
```

---

## 3. Reference Implementation Checklist

| Component | x86_64 Backend | ARM64 Reference | RISC-V 64 Reference |
| :--- | :--- | :--- | :--- |
| **Boot Entry** | `_start` (Multiboot) | `_start` (DeviceTree) | `_start` (OpenSBI) |
| **Privilege** | Ring 0 / Ring 3 | EL1 / EL0 | S-Mode / U-Mode |
| **Traps** | IDT (256 gates) | VBAR_EL1 vectors | `stvec` trap handler |
| **Page Table** | CR3 (PML4) | TTBR0_EL1 / TTBR1_EL1 | `satp` (Sv39 / Sv48) |
| **Timer** | 8253 PIT / APIC | Generic Timer | RISC-V Timer / CLINT |
| **Serial** | 16550 UART (0x3F8) | PL011 PrimeCell | 16550 MMIO / SBI |
| **Interrupts**| Dual 8259 / IO-APIC | GICv2 / GICv3 | PLIC / AIA |
