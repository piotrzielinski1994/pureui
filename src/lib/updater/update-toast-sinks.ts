import type { UpdateToastSink } from "@/lib/updater/show-update-toast";

export const UPDATE_TOAST_ID = "app-update";

const UPDATE_NOW = "Update now";

export type SonnerToastOptions = {
  id: string;
  duration: number;
  closeButton?: boolean;
  action?: { label: string; onClick: () => void };
};

export type SonnerToastLike = ((
  message: string,
  options: SonnerToastOptions,
) => unknown) & {
  error: (message: string, options: SonnerToastOptions) => unknown;
};

export function createSonnerUpdateToastSink(
  toast: SonnerToastLike,
): UpdateToastSink {
  const persistent = { id: UPDATE_TOAST_ID, duration: Infinity };
  return {
    present: ({ message, onUpdateNow }) => {
      toast(message, {
        ...persistent,
        closeButton: true,
        action: { label: UPDATE_NOW, onClick: onUpdateNow },
      });
      return {
        progress: (label) => {
          toast(label, persistent);
        },
        installing: () => {
          toast("Installing…", persistent);
        },
        failed: () => {
          toast.error("Update failed", persistent);
        },
      };
    },
  };
}
