// Port of kernel/src/memory/bitmap.rs and kernel/src/memory/mod.rs

export const PAGE_SIZE = 4096;
export const MAX_MANAGED_FRAMES = 262_144; // 1 GiB

export enum MemoryRegionType {
  Usable = 'Usable',
  Reserved = 'Reserved',
  AcpiReclaimable = 'AcpiReclaimable',
  Kernel = 'Kernel',
}

export interface MemoryRegion {
  base: number;
  length: number;
  regionType: MemoryRegionType;
}

export interface BootInfo {
  memoryRegions: MemoryRegion[];
  kernelStart: number;
  kernelEnd: number;
  totalMemoryBytes: number;
  usableMemoryBytes: number;
}

function alignDown(addr: number, align: number): number {
  return Math.floor(addr / align) * align;
}

function alignUp(addr: number, align: number): number {
  return Math.ceil(addr / align) * align;
}

export class BitmapFrameAllocator {
  // 1 bit per 4 KiB frame (1 = allocated/reserved, 0 = free)
  private bitmap: Uint32Array;
  private totalFramesCount = 0;
  private allocatedFramesCount = 0;
  private lastSearchIndex = 0;
  private userAllocatedFrames: number[] = [];

  constructor() {
    // 262,144 / 32 = 8,192 u32 words
    this.bitmap = new Uint32Array(MAX_MANAGED_FRAMES / 32);
    this.bitmap.fill(0xffffffff);
  }

  public markFree(frameIdx: number): void {
    if (frameIdx < 0 || frameIdx >= this.totalFramesCount) return;
    const wordIdx = Math.floor(frameIdx / 32);
    const bitIdx = frameIdx % 32;
    const mask = 1 << bitIdx;
    if ((this.bitmap[wordIdx] & mask) !== 0) {
      this.bitmap[wordIdx] &= ~mask;
      this.allocatedFramesCount = Math.max(0, this.allocatedFramesCount - 1);
    }
  }

  public markAllocated(frameIdx: number): void {
    if (frameIdx < 0 || frameIdx >= this.totalFramesCount) return;
    const wordIdx = Math.floor(frameIdx / 32);
    const bitIdx = frameIdx % 32;
    const mask = 1 << bitIdx;
    if ((this.bitmap[wordIdx] & mask) === 0) {
      this.bitmap[wordIdx] |= mask;
      this.allocatedFramesCount += 1;
    }
  }

  public isAllocated(frameIdx: number): boolean {
    if (frameIdx < 0 || frameIdx >= this.totalFramesCount) return true;
    const wordIdx = Math.floor(frameIdx / 32);
    const bitIdx = frameIdx % 32;
    return (this.bitmap[wordIdx] & (1 << bitIdx)) !== 0;
  }

  public initFromRegions(
    regions: MemoryRegion[],
    kernelStart: number,
    kernelEnd: number,
  ): void {
    this.bitmap.fill(0xffffffff);
    this.userAllocatedFrames = [];
    this.lastSearchIndex = 0;

    let maxAddr = 0;
    for (const r of regions) {
      const end = r.base + r.length;
      if (end > maxAddr) maxAddr = end;
    }

    const maxFrame = Math.min(Math.floor(maxAddr / PAGE_SIZE), MAX_MANAGED_FRAMES);
    this.totalFramesCount = maxFrame;
    this.allocatedFramesCount = maxFrame;

    for (const r of regions) {
      if (r.regionType === MemoryRegionType.Usable) {
        const startFrame = Math.floor(alignUp(r.base, PAGE_SIZE) / PAGE_SIZE);
        const endFrame = Math.min(Math.floor((r.base + r.length) / PAGE_SIZE), maxFrame);
        for (let idx = startFrame; idx < endFrame; idx++) {
          this.markFree(idx);
        }
      }
    }

    // Reserve low 1 MiB (BIOS / IVT / VGA 0xB8000 area)
    const lowMemFrames = Math.floor(0x100000 / PAGE_SIZE);
    for (let idx = 0; idx < lowMemFrames; idx++) {
      this.markAllocated(idx);
    }

    // Reserve kernel image (kernelStart ..= kernelEnd)
    const kStartFrame = Math.floor(alignDown(kernelStart, PAGE_SIZE) / PAGE_SIZE);
    const kEndFrame = Math.floor(alignUp(kernelEnd, PAGE_SIZE) / PAGE_SIZE);
    for (let idx = kStartFrame; idx <= kEndFrame; idx++) {
      this.markAllocated(idx);
    }
  }

  public allocateFrame(): number | null {
    const totalWords = Math.ceil(this.totalFramesCount / 32);
    if (totalWords === 0) return null;

    const startWord = this.lastSearchIndex % totalWords;
    for (let i = 0; i < totalWords; i++) {
      const wordIdx = (startWord + i) % totalWords;
      const word = this.bitmap[wordIdx] >>> 0;
      if (word !== 0xffffffff) {
        for (let bitIdx = 0; bitIdx < 32; bitIdx++) {
          const frameIdx = wordIdx * 32 + bitIdx;
          if (frameIdx >= this.totalFramesCount) break;
          if (((word >>> bitIdx) & 1) === 0) {
            this.bitmap[wordIdx] |= 1 << bitIdx;
            this.allocatedFramesCount += 1;
            this.lastSearchIndex = wordIdx;
            this.userAllocatedFrames.push(frameIdx);
            return frameIdx;
          }
        }
      }
    }
    return null;
  }

  public deallocateLastFrame(): number | null {
    const frameIdx = this.userAllocatedFrames.pop();
    if (frameIdx === undefined) return null;
    this.markFree(frameIdx);
    return frameIdx;
  }

  public totalFrames(): number {
    return this.totalFramesCount;
  }

  public allocatedFrames(): number {
    return this.allocatedFramesCount;
  }

  public userAllocatedCount(): number {
    return this.userAllocatedFrames.length;
  }

  public memoryUsage(): { usedBytes: number; totalBytes: number } {
    return {
      usedBytes: this.allocatedFramesCount * PAGE_SIZE,
      totalBytes: this.totalFramesCount * PAGE_SIZE,
    };
  }
}

export function createMultibootInfo(): BootInfo {
  const regions: MemoryRegion[] = [
    { base: 0, length: 640 * 1024, regionType: MemoryRegionType.Usable },
    { base: 0x100000, length: 127 * 1024 * 1024, regionType: MemoryRegionType.Usable },
  ];
  const totalMemoryBytes = regions.reduce((sum, r) => sum + r.length, 0);
  const usableMemoryBytes = regions
    .filter((r) => r.regionType === MemoryRegionType.Usable)
    .reduce((sum, r) => sum + r.length, 0);

  return {
    memoryRegions: regions,
    kernelStart: 0x100000,
    kernelEnd: 0x400000,
    totalMemoryBytes,
    usableMemoryBytes,
  };
}
