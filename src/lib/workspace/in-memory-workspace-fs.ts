import { planReconcile, type ReconcileRules } from "@/lib/workspace/reconcile";
import type {
  FileMap,
  ReadResult,
  WorkspaceFs,
  WriteResult,
} from "@/lib/workspace/workspace-fs";

export function createInMemoryWorkspaceFs(
  workspaces: Record<string, FileMap>,
  rules: ReconcileRules,
): WorkspaceFs {
  return {
    readWorkspace: (rootPath): Promise<ReadResult> => {
      const files = workspaces[rootPath];
      if (!files) {
        return Promise.resolve({
          ok: false,
          error: `No workspace at ${rootPath}`,
        });
      }
      return Promise.resolve({ ok: true, files });
    },
    writeWorkspace: (rootPath, files): Promise<WriteResult> => {
      const current = workspaces[rootPath] ?? {};
      const plan = planReconcile(current, files, rules);
      workspaces[rootPath] = {
        ...Object.fromEntries(
          Object.entries(current).filter(
            ([path]) => !plan.remove.includes(path),
          ),
        ),
        ...plan.write,
      };
      return Promise.resolve({ ok: true });
    },
    writeEnv: (rootPath, content): Promise<WriteResult> => {
      workspaces[rootPath] = { ...workspaces[rootPath], ".env": content };
      return Promise.resolve({ ok: true });
    },
  };
}
