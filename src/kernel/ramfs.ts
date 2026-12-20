// Expanded persistent POSIX-style RamFS / VFS for HarshOS Desktop Runtime
import { generateResumeMarkdown, HARSH_PROFILE } from '../os/profile';

export enum FileType {
  RegularFile = 'RegularFile',
  Directory = 'Directory',
}

export interface DirEntry {
  name: string;
  inode: number;
  fileType: FileType;
  size: number;
  permissions: string;
  modifiedAt: number;
}

export interface VfsNodeStat {
  path: string;
  name: string;
  inode: number;
  fileType: FileType;
  size: number;
  permissions: string;
  createdAt: number;
  modifiedAt: number;
}

interface RamInode {
  id: number;
  fileType: FileType;
  content: string;
  permissions: string;
  createdAt: number;
  modifiedAt: number;
  children: Map<string, number>;
}

interface SerializedInode {
  id: number;
  fileType: FileType;
  content: string;
  permissions: string;
  createdAt: number;
  modifiedAt: number;
  children: Array<[string, number]>;
}

export const MAX_INODES = 512;
export const MAX_FILE_SIZE = 256 * 1024;
export const VFS_STORAGE_KEY = 'harshos_vfs_v3';

export function normalizePath(path: string, cwd = '/'): string {
  if (!path) return cwd;
  let combined = path;
  if (combined === '~') {
    combined = '/home/harsh';
  } else if (combined.startsWith('~/')) {
    combined = '/home/harsh/' + combined.slice(2);
  } else if (!combined.startsWith('/')) {
    combined = (cwd === '/' ? '' : cwd) + '/' + combined;
  }

  const stack: string[] = [];
  for (const seg of combined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  return '/' + stack.join('/');
}

export class RamFs {
  private inodes = new Map<number, RamInode>();
  private nextInodeId = 1;

  constructor() {
    this.init();
  }

  public init(): void {
    this.inodes.clear();
    const now = Date.now();
    this.inodes.set(1, {
      id: 1,
      fileType: FileType.Directory,
      content: '',
      permissions: 'drwxr-xr-x',
      createdAt: now,
      modifiedAt: now,
      children: new Map(),
    });
    this.nextInodeId = 2;
  }

  public rootInode(): number {
    return 1;
  }

  public lookup(parent: number, name: string): number | null {
    const node = this.inodes.get(parent);
    if (!node || node.fileType !== FileType.Directory) return null;
    return node.children.get(name) ?? null;
  }

  public create(parent: number, name: string, fileType: FileType): number | null {
    if (!name || name.includes('/') || name.length > 64 || this.inodes.size >= MAX_INODES) {
      return null;
    }
    const parentNode = this.inodes.get(parent);
    if (!parentNode || parentNode.fileType !== FileType.Directory) return null;
    if (parentNode.children.has(name)) return null;

    const now = Date.now();
    const id = this.nextInodeId++;
    this.inodes.set(id, {
      id,
      fileType,
      content: '',
      permissions: fileType === FileType.Directory ? 'drwxr-xr-x' : '-rw-r--r--',
      createdAt: now,
      modifiedAt: now,
      children: new Map(),
    });
    parentNode.children.set(name, id);
    parentNode.modifiedAt = now;
    return id;
  }

  public write(inode: number, content: string): boolean {
    const node = this.inodes.get(inode);
    if (!node || node.fileType !== FileType.RegularFile) return false;
    if (content.length > MAX_FILE_SIZE) return false;
    node.content = content;
    node.modifiedAt = Date.now();
    return true;
  }

  public append(inode: number, content: string): boolean {
    const node = this.inodes.get(inode);
    if (!node || node.fileType !== FileType.RegularFile) return false;
    if (node.content.length + content.length > MAX_FILE_SIZE) return false;
    node.content += content;
    node.modifiedAt = Date.now();
    return true;
  }

  public read(inode: number): string | null {
    const node = this.inodes.get(inode);
    if (!node || node.fileType !== FileType.RegularFile) return null;
    return node.content;
  }

  public getNode(inode: number): RamInode | null {
    return this.inodes.get(inode) ?? null;
  }

  public getNodeType(inode: number): FileType | null {
    return this.inodes.get(inode)?.fileType ?? null;
  }

  public readdir(inode: number): DirEntry[] | null {
    const node = this.inodes.get(inode);
    if (!node || node.fileType !== FileType.Directory) return null;
    const entries: DirEntry[] = [];
    for (const [name, childId] of node.children.entries()) {
      const child = this.inodes.get(childId);
      if (child) {
        entries.push({
          name,
          inode: child.id,
          fileType: child.fileType,
          size: child.fileType === FileType.RegularFile ? child.content.length : child.children.size,
          permissions: child.permissions,
          modifiedAt: child.modifiedAt,
        });
      }
    }
    return entries.sort((a, b) => {
      if (a.fileType !== b.fileType) {
        return a.fileType === FileType.Directory ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
  }

  public remove(parent: number, name: string): boolean {
    const parentNode = this.inodes.get(parent);
    if (!parentNode || parentNode.fileType !== FileType.Directory) return false;
    const targetId = parentNode.children.get(name);
    if (targetId === undefined) return false;

    const deleteRecursive = (id: number) => {
      const n = this.inodes.get(id);
      if (!n) return;
      if (n.fileType === FileType.Directory) {
        for (const childId of n.children.values()) {
          deleteRecursive(childId);
        }
      }
      this.inodes.delete(id);
    };

    deleteRecursive(targetId);
    parentNode.children.delete(name);
    parentNode.modifiedAt = Date.now();
    return true;
  }

  public renameChild(parent: number, oldName: string, newName: string): boolean {
    if (!newName || newName.includes('/') || newName.length > 64) return false;
    const parentNode = this.inodes.get(parent);
    if (!parentNode || parentNode.fileType !== FileType.Directory) return false;
    if (!parentNode.children.has(oldName) || parentNode.children.has(newName)) return false;
    const id = parentNode.children.get(oldName)!;
    parentNode.children.delete(oldName);
    parentNode.children.set(newName, id);
    parentNode.modifiedAt = Date.now();
    return true;
  }

  public inodeCount(): number {
    return this.inodes.size;
  }

  public totalStorageBytes(): number {
    let sum = 0;
    for (const node of this.inodes.values()) {
      if (node.fileType === FileType.RegularFile) {
        sum += node.content.length;
      }
    }
    return sum;
  }

  public serialize(): { nextInodeId: number; inodes: SerializedInode[] } {
    const inodes: SerializedInode[] = [];
    for (const node of this.inodes.values()) {
      inodes.push({
        id: node.id,
        fileType: node.fileType,
        content: node.content,
        permissions: node.permissions,
        createdAt: node.createdAt,
        modifiedAt: node.modifiedAt,
        children: Array.from(node.children.entries()),
      });
    }
    return { nextInodeId: this.nextInodeId, inodes };
  }

  public deserialize(data: { nextInodeId: number; inodes: SerializedInode[] }): boolean {
    if (!data || !Array.isArray(data.inodes) || data.inodes.length === 0) return false;
    this.inodes.clear();
    for (const raw of data.inodes) {
      this.inodes.set(raw.id, {
        id: raw.id,
        fileType: raw.fileType,
        content: raw.content,
        permissions: raw.permissions,
        createdAt: raw.createdAt,
        modifiedAt: raw.modifiedAt,
        children: new Map(raw.children),
      });
    }
    this.nextInodeId = Math.max(data.nextInodeId || 2, 2);
    return this.inodes.has(1);
  }
}

export class VfsManager {
  private rootFs = new RamFs();
  private persistEnabled = true;

  constructor() {
    if (!this.loadFromStorage()) {
      this.seedDefaults();
      this.saveToStorage();
    }
  }

  public init(): void {
    // Preserve user files across soft reboots when storage exists
    if (this.rootFs.inodeCount() <= 1) {
      this.seedDefaults();
      this.saveToStorage();
    }
  }

  public resetToDefaults(): void {
    this.seedDefaults();
    this.saveToStorage();
  }

  private seedDefaults(): void {
    this.rootFs.init();

    const makeDir = (path: string) => this.createDirRaw(path);
    const makeFile = (path: string, content: string) => this.createFileRaw(path, content);

    // Standard UNIX / HarshOS layout
    makeDir('/bin');
    makeDir('/dev');
    makeDir('/etc');
    makeDir('/sys');
    makeDir('/tmp');
    makeDir('/home');
    makeDir('/home/harsh');
    makeDir('/home/harsh/Desktop');
    makeDir('/home/harsh/Documents');
    makeDir('/home/harsh/Downloads');
    makeDir('/home/harsh/Pictures');
    makeDir('/home/harsh/Notes');
    makeDir('/home/harsh/projects');
    makeDir('/home/harsh/certifications');

    // System files from original HarshOS kernel
    makeFile(
      '/etc/motd',
      `Welcome to HarshOS!
Built by ${HARSH_PROFILE.name} (${HARSH_PROFILE.role} @ ${HARSH_PROFILE.company}).
Type 'about', 'skills', 'projects', 'experience', 'certs', 'contact', or 'resume' in the terminal.
`,
    );
    makeFile(
      '/etc/os-release',
      `NAME="HarshOS"
PRETTY_NAME="HarshOS Desktop 1.0 (x86_64)"
VERSION="1.0.0"
KERNEL="0.1.0-alpha"
ARCH="x86_64"
AUTHOR="${HARSH_PROFILE.name} <${HARSH_PROFILE.email}>"
HOME_URL="${HARSH_PROFILE.githubUrl}/HarshOS"
`,
    );
    makeFile('/etc/hosts', '127.0.0.1   localhost harshos.local\n::1         localhost\n');
    makeFile(
      '/etc/passwd',
      `root:x:0:0:root:/root:/bin/hsh\nharsh:x:1000:1000:${HARSH_PROFILE.name}:/home/harsh:/bin/hsh\n`,
    );

    // Harsh Vishwakarma portfolio files
    makeFile(
      '/home/harsh/about.txt',
      [
        `${HARSH_PROFILE.name} (@${HARSH_PROFILE.githubHandle})`,
        `${HARSH_PROFILE.role} @ ${HARSH_PROFILE.company}`,
        `Location : ${HARSH_PROFILE.location} (Hometown: ${HARSH_PROFILE.hometown})`,
        `Tagline  : ${HARSH_PROFILE.tagline}`,
        '',
        ...HARSH_PROFILE.bio.map((p) => `${p}\n`),
        'Stats:',
        ...HARSH_PROFILE.stats.map((s) => `  - ${s.value} | ${s.label} — ${s.sub}`),
        '',
        'Core Interests:',
        ...HARSH_PROFILE.interests.map((it) => `  - ${it.title}: ${it.description}`),
      ].join('\n') + '\n',
    );

    makeFile(
      '/home/harsh/skills.txt',
      HARSH_PROFILE.skills
        .map(
          (cat) =>
            `${cat.category}\n${'='.repeat(cat.category.length)}\n${cat.subtitle}\n  ${cat.items.join(' · ')}\n`,
        )
        .join('\n'),
    );

    makeFile(
      '/home/harsh/experience.txt',
      HARSH_PROFILE.experience
        .map((exp) =>
          [
            `${exp.org} — ${exp.role}`,
            `${exp.type} | ${exp.period} | ${exp.location}`,
            exp.description,
            ...exp.bullets.map((b) => `  - ${b}`),
            `  Skills: ${exp.tags.join(', ')}`,
            exp.url ? `  URL: ${exp.url}` : '',
            '',
          ]
            .filter(Boolean)
            .join('\n'),
        )
        .join('\n'),
    );

    makeFile(
      '/home/harsh/contact.txt',
      [
        `${HARSH_PROFILE.name}`,
        `${HARSH_PROFILE.role} @ ${HARSH_PROFILE.company}`,
        `Location  : ${HARSH_PROFILE.location}`,
        `Email     : ${HARSH_PROFILE.email}`,
        `GitHub    : ${HARSH_PROFILE.githubUrl}`,
        `LinkedIn  : ${HARSH_PROFILE.linkedinUrl}`,
        `TryHackMe : ${HARSH_PROFILE.tryhackmeUrl}`,
      ].join('\n') + '\n',
    );

    makeFile('/home/harsh/Documents/Harsh-Vishwakarma-Resume.md', generateResumeMarkdown());

    for (const pr of HARSH_PROFILE.projects) {
      makeFile(
        `/home/harsh/projects/${pr.slug}.txt`,
        [
          `${pr.title} [${pr.status}]`,
          '='.repeat(Math.min(60, pr.title.length + pr.status.length + 3)),
          '',
          `Problem  : ${pr.problem}`,
          `Approach : ${pr.approach}`,
          `Result   : ${pr.result}`,
          `Tech     : ${pr.tech.join(', ')}`,
          pr.liveUrl ? `Live     : ${pr.liveUrl}` : '',
          pr.githubUrl ? `GitHub   : ${pr.githubUrl}` : '',
        ]
          .filter(Boolean)
          .join('\n') + '\n',
      );
    }

    for (const cert of HARSH_PROFILE.certifications) {
      makeFile(
        `/home/harsh/certifications/${cert.slug}.txt`,
        [
          cert.title,
          `Issuer        : ${cert.issuer}`,
          `Issued        : ${cert.date}`,
          `Credential ID : ${cert.credentialId}`,
          `Skills        : ${cert.skills.join(', ')}`,
          `Verify        : ${cert.url}`,
        ].join('\n') + '\n',
      );
    }

    makeFile(
      `/home/harsh/certifications/${HARSH_PROFILE.honor.slug}.txt`,
      `${HARSH_PROFILE.honor.title}\n${HARSH_PROFILE.honor.description}\n`,
    );

    // User documents and notes
    makeFile(
      '/home/harsh/Documents/welcome.md',
      `# Welcome to HarshOS Desktop

HarshOS brings together the best parts of desktop operating systems in one fast, self-contained workspace:

- **Window Manager**: Drag windows, resize from any edge or corner, snap to halves or quarters, minimize to the dock, or maximize.
- **Persistent Filesystem**: Every file and folder you create in **Files**, **Notes**, **Editor**, or **Terminal** persists across reloads.
- **Terminal Shell**: Supports \`cd\`, \`ls\`, \`mkdir\`, \`touch\`, \`cat\`, \`rm\`, \`cp\`, \`mv\`, \`grep\`, \`find\`, \`neofetch\`, \`open\`, output redirection (\`>\`), and command chaining (\`&&\`).
- **Built-in Apps**: Files, Terminal, Code & Text Editor, System Monitor, Browser, Notes, Calculator, Calendar & Clock, Paint, and Settings.

Try pressing **Ctrl+K** (or **Cmd+K**) to open Spotlight Search anywhere!
`,
    );

    makeFile(
      '/home/harsh/Documents/architecture.txt',
      `HarshOS Layered Architecture
============================
1. Desktop Shell    : Menu Bar, Window Manager, Snap Layouts, Dock, Spotlight
2. Applications     : Files, Terminal, Editor, Monitor, Browser, Notes, Calc, Calendar, Paint, Settings
3. Kernel Services  : Syscall ABI (int 0x80), VFS + RamFS, Round-Robin Scheduler
4. Memory Manager   : 4 KiB Bitmap PMM (128 MiB) + 4 MiB Intrusive Free-List Heap
5. Hardware Layer   : UART 16550, VGA 80x25, PS/2 Keyboard, 8253 PIT, RAMDisk
`,
    );

    makeFile(
      '/home/harsh/Notes/getting-started.md',
      `# Quick Shortcuts & Tips

- Press Ctrl+K / Cmd+K to open Spotlight search.
- Right-click anywhere on the desktop for quick actions.
- Drag a window to the left or right edge to snap side-by-side.
- Open Terminal and run \`neofetch\` or \`ls -l /home/harsh/Documents\`.
- Run \`open /etc/motd\` in Terminal to open a file directly in the Editor.
`,
    );

    makeFile(
      '/home/harsh/Notes/roadmap.md',
      `# HarshOS Notes

- Customize wallpaper and Light/Dark mode in Settings
- Track live CPU, PMM frames, and heap blocks in System Monitor
- Draw diagrams in Paint and export PNG files
- Save drafts here — synced straight to /home/harsh/Notes
`,
    );

    makeFile('/home/harsh/Desktop/readme.txt', 'Double-click any desktop icon to launch an app, or right-click to create new folders and files.\n');
    makeFile('/tmp/boot.log', '[0.000] HarshOS kernel initialized\n[0.006] RamFS mounted at /\n[0.008] Desktop compositor ready\n');
  }

  private splitParentAndChild(path: string): { parentPath: string; name: string } | null {
    const clean = normalizePath(path);
    if (clean === '/') return null;
    const idx = clean.lastIndexOf('/');
    const parentPath = idx === 0 ? '/' : clean.slice(0, idx);
    const name = clean.slice(idx + 1);
    if (!name) return null;
    return { parentPath, name };
  }

  private createDirRaw(path: string): number | null {
    const parts = normalizePath(path).split('/').filter(Boolean);
    let curr = this.rootFs.rootInode();
    for (const part of parts) {
      const existing = this.rootFs.lookup(curr, part);
      if (existing !== null) {
        curr = existing;
      } else {
        const created = this.rootFs.create(curr, part, FileType.Directory);
        if (created === null) return null;
        curr = created;
      }
    }
    return curr;
  }

  private createFileRaw(path: string, content: string): boolean {
    const sp = this.splitParentAndChild(path);
    if (!sp) return false;
    const parentId = this.createDirRaw(sp.parentPath);
    if (parentId === null) return false;
    const existing = this.rootFs.lookup(parentId, sp.name);
    if (existing !== null) return this.rootFs.write(existing, content);
    const id = this.rootFs.create(parentId, sp.name, FileType.RegularFile);
    if (id === null) return false;
    return this.rootFs.write(id, content);
  }

  private loadFromStorage(): boolean {
    try {
      const raw = window.localStorage.getItem(VFS_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return this.rootFs.deserialize(parsed);
    } catch {
      return false;
    }
  }

  private saveToStorage(): void {
    if (!this.persistEnabled) return;
    try {
      window.localStorage.setItem(VFS_STORAGE_KEY, JSON.stringify(this.rootFs.serialize()));
    } catch {
      // Ignore quota errors in ephemeral sandboxes
    }
  }

  public resolvePath(path: string, cwd = '/'): number | null {
    const clean = normalizePath(path, cwd);
    let current = this.rootFs.rootInode();
    if (clean === '/') return current;
    for (const part of clean.split('/')) {
      if (!part) continue;
      const next = this.rootFs.lookup(current, part);
      if (next === null) return null;
      current = next;
    }
    return current;
  }

  public exists(path: string, cwd = '/'): boolean {
    return this.resolvePath(path, cwd) !== null;
  }

  public isDirectory(path: string, cwd = '/'): boolean {
    const id = this.resolvePath(path, cwd);
    return id !== null && this.rootFs.getNodeType(id) === FileType.Directory;
  }

  public getStat(path: string, cwd = '/'): VfsNodeStat | null {
    const clean = normalizePath(path, cwd);
    const id = this.resolvePath(clean);
    if (id === null) return null;
    const node = this.rootFs.getNode(id);
    if (!node) return null;
    const name = clean === '/' ? '/' : clean.slice(clean.lastIndexOf('/') + 1);
    return {
      path: clean,
      name,
      inode: node.id,
      fileType: node.fileType,
      size: node.fileType === FileType.RegularFile ? node.content.length : node.children.size,
      permissions: node.permissions,
      createdAt: node.createdAt,
      modifiedAt: node.modifiedAt,
    };
  }

  public readdir(path: string, cwd = '/'): DirEntry[] | null {
    const inode = this.resolvePath(path, cwd);
    if (inode === null) return null;
    return this.rootFs.readdir(inode);
  }

  public readFile(path: string, cwd = '/'): string | null {
    const inode = this.resolvePath(path, cwd);
    if (inode === null) return null;
    return this.rootFs.read(inode);
  }

  public createDir(path: string, cwd = '/'): boolean {
    const clean = normalizePath(path, cwd);
    if (clean === '/') return false;
    const id = this.createDirRaw(clean);
    if (id !== null) {
      this.saveToStorage();
      return true;
    }
    return false;
  }

  public createFileWithContent(path: string, content: string, cwd = '/'): boolean {
    const clean = normalizePath(path, cwd);
    const sp = this.splitParentAndChild(clean);
    if (!sp) return false;
    const parentInode = this.resolvePath(sp.parentPath);
    if (parentInode === null || this.rootFs.getNodeType(parentInode) !== FileType.Directory) {
      return false;
    }
    const existing = this.rootFs.lookup(parentInode, sp.name);
    let ok = false;
    if (existing !== null) {
      ok = this.rootFs.write(existing, content);
    } else {
      const id = this.rootFs.create(parentInode, sp.name, FileType.RegularFile);
      ok = id !== null && this.rootFs.write(id, content);
    }
    if (ok) this.saveToStorage();
    return ok;
  }

  public appendFile(path: string, content: string, cwd = '/'): boolean {
    const clean = normalizePath(path, cwd);
    const id = this.resolvePath(clean);
    if (id === null) {
      return this.createFileWithContent(clean, content);
    }
    const ok = this.rootFs.append(id, content);
    if (ok) this.saveToStorage();
    return ok;
  }

  public deletePath(path: string, cwd = '/'): boolean {
    const clean = normalizePath(path, cwd);
    if (clean === '/') return false;
    const sp = this.splitParentAndChild(clean);
    if (!sp) return false;
    const parentId = this.resolvePath(sp.parentPath);
    if (parentId === null) return false;
    const ok = this.rootFs.remove(parentId, sp.name);
    if (ok) this.saveToStorage();
    return ok;
  }

  public renamePath(path: string, newName: string, cwd = '/'): boolean {
    const clean = normalizePath(path, cwd);
    const sp = this.splitParentAndChild(clean);
    if (!sp) return false;
    const parentId = this.resolvePath(sp.parentPath);
    if (parentId === null) return false;
    const ok = this.rootFs.renameChild(parentId, sp.name, newName.trim());
    if (ok) this.saveToStorage();
    return ok;
  }

  public copyPath(src: string, dest: string, cwd = '/'): boolean {
    const cleanSrc = normalizePath(src, cwd);
    const content = this.readFile(cleanSrc);
    if (content === null) return false;
    let cleanDest = normalizePath(dest, cwd);
    if (this.isDirectory(cleanDest)) {
      const name = cleanSrc.slice(cleanSrc.lastIndexOf('/') + 1);
      cleanDest = normalizePath(`${cleanDest}/${name}`);
    }
    return this.createFileWithContent(cleanDest, content);
  }

  public movePath(src: string, dest: string, cwd = '/'): boolean {
    const cleanSrc = normalizePath(src, cwd);
    let cleanDest = normalizePath(dest, cwd);
    if (cleanSrc === '/' || cleanSrc === cleanDest) return false;
    if (this.isDirectory(cleanDest)) {
      const name = cleanSrc.slice(cleanSrc.lastIndexOf('/') + 1);
      cleanDest = normalizePath(`${cleanDest}/${name}`);
    }
    if (this.isDirectory(cleanSrc)) return false;
    const content = this.readFile(cleanSrc);
    if (content === null) return false;
    if (!this.createFileWithContent(cleanDest, content)) return false;
    return this.deletePath(cleanSrc);
  }

  public listAllPaths(): Array<{
    path: string;
    name: string;
    fileType: FileType;
    inode: number;
    size: number;
    modifiedAt: number;
  }> {
    const result: Array<{
      path: string;
      name: string;
      fileType: FileType;
      inode: number;
      size: number;
      modifiedAt: number;
    }> = [];
    const walk = (dirPath: string, inode: number) => {
      const entries = this.rootFs.readdir(inode);
      if (!entries) return;
      for (const e of entries) {
        const full = dirPath === '/' ? `/${e.name}` : `${dirPath}/${e.name}`;
        result.push({
          path: full,
          name: e.name,
          fileType: e.fileType,
          inode: e.inode,
          size: e.size,
          modifiedAt: e.modifiedAt,
        });
        if (e.fileType === FileType.Directory) {
          walk(full, e.inode);
        }
      }
    };
    walk('/', this.rootFs.rootInode());
    return result;
  }

  public inodeCount(): number {
    return this.rootFs.inodeCount();
  }

  public totalStorageBytes(): number {
    return this.rootFs.totalStorageBytes();
  }

  public exportSnapshotJson(): string {
    return JSON.stringify(this.rootFs.serialize(), null, 2);
  }
}
