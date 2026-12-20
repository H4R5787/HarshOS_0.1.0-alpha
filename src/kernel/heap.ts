// Port of kernel/src/alloc/mod.rs and intrusive free-list allocator

export const KERNEL_HEAP_SIZE = 4 * 1024 * 1024; // 4 MiB
const ALIGNMENT = 16;

interface HeapBlock {
  offset: number;
  size: number;
  free: boolean;
  label?: string;
}

export class LinkedListHeap {
  private readonly total = KERNEL_HEAP_SIZE;
  private blocks: HeapBlock[] = [];
  private nextAllocId = 1;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.blocks = [{ offset: 0, size: this.total, free: true }];
    this.nextAllocId = 1;
  }

  private alignUp(size: number): number {
    return Math.ceil(size / ALIGNMENT) * ALIGNMENT;
  }

  public allocate(size: number, label?: string): number | null {
    const aligned = this.alignUp(Math.max(size, ALIGNMENT));
    for (let i = 0; i < this.blocks.length; i++) {
      const blk = this.blocks[i];
      if (blk.free && blk.size >= aligned) {
        const allocOffset = blk.offset;
        const remainder = blk.size - aligned;
        const allocLabel = label ?? `alloc_${this.nextAllocId++}`;
        if (remainder >= ALIGNMENT) {
          this.blocks.splice(
            i,
            1,
            { offset: allocOffset, size: aligned, free: false, label: allocLabel },
            { offset: allocOffset + aligned, size: remainder, free: true },
          );
        } else {
          blk.free = false;
          blk.label = allocLabel;
        }
        return allocOffset;
      }
    }
    return null;
  }

  public deallocateLast(): HeapBlock | null {
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      if (!this.blocks[i].free) {
        const freed = { ...this.blocks[i] };
        this.blocks[i].free = true;
        delete this.blocks[i].label;
        this.coalesce();
        return freed;
      }
    }
    return null;
  }

  private coalesce(): void {
    for (let i = 0; i < this.blocks.length - 1; ) {
      const curr = this.blocks[i];
      const next = this.blocks[i + 1];
      if (curr.free && next.free) {
        curr.size += next.size;
        this.blocks.splice(i + 1, 1);
      } else {
        i++;
      }
    }
  }

  public usage(): { usedBytes: number; totalBytes: number } {
    const usedBytes = this.blocks
      .filter((b) => !b.free)
      .reduce((sum, b) => sum + b.size, 0);
    return { usedBytes, totalBytes: this.total };
  }

  public getBlocks(): HeapBlock[] {
    return this.blocks.map((b) => ({ ...b }));
  }

  public allocationCount(): number {
    return this.blocks.filter((b) => !b.free).length;
  }
}
