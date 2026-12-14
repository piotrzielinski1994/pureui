import type { FileMap } from "@/lib/workspace/workspace-fs";

export type DotenvPolicy = "tree-owned" | "user-owned";

export type ReconcileRules = { managedFile: RegExp; dotenv: DotenvPolicy };

export type ReconcilePlan = { write: FileMap; remove: string[] };

const DOTENV_FILE = /(?:^|\/)\.env$/;

const IS_DOTENV_REMOVABLE: Record<
  DotenvPolicy,
  (dir: string, current: FileMap, survivingDirs: ReadonlySet<string>) => boolean
> = {
  "tree-owned": (dir, current) => `${dir}/folder.json` in current,
  "user-owned": (dir, _current, survivingDirs) => !survivingDirs.has(dir),
};

export function parentDir(relPath: string): string | null {
  const slash = relPath.lastIndexOf("/");
  return slash === -1 ? null : relPath.slice(0, slash);
}

function ancestorDirs(relPath: string): string[] {
  const dir = parentDir(relPath);
  return dir === null ? [] : [dir, ...ancestorDirs(dir)];
}

function dirsOf(files: FileMap): Set<string> {
  return new Set(Object.keys(files).flatMap(ancestorDirs));
}

export function planReconcile(
  current: FileMap,
  next: FileMap,
  rules: ReconcileRules,
): ReconcilePlan {
  const write = Object.fromEntries(
    Object.entries(next).filter(([path, content]) => current[path] !== content),
  );
  const survivingDirs = dirsOf(next);
  const isRemovable = (path: string): boolean => {
    if (path in next) {
      return false;
    }
    if (!DOTENV_FILE.test(path)) {
      return rules.managedFile.test(path);
    }
    const dir = parentDir(path);
    return (
      dir !== null &&
      IS_DOTENV_REMOVABLE[rules.dotenv](dir, current, survivingDirs)
    );
  };
  return { write, remove: Object.keys(current).filter(isRemovable) };
}

export function emptyDirsAfterRemoval(
  next: FileMap,
  removed: string[],
): string[] {
  const surviving = dirsOf(next);
  const candidates = new Set(removed.flatMap(ancestorDirs));
  return [...candidates]
    .filter((dir) => !surviving.has(dir))
    .sort((a, b) => b.length - a.length);
}
