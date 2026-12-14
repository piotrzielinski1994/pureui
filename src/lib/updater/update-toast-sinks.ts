import type { UpdateToastSink } from "@/lib/updater/show-update-toast";

export const UPDATE_TOAST_ID = "app-update";

const UPDATE_NOW = "Update now";

export type SonnerToastOptions = {
  id: string;
  duration: number;
  closeButton?: boolean;
  action?: {
    label: string;
    onClick: (event?: { preventDefault: () => void }) => void;
  };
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
  const withoutAction = { ...persistent, action: undefined };
  return {
    present: ({ message, onUpdateNow }) => {
      toast(message, {
        ...persistent,
        closeButton: true,
        action: {
          label: UPDATE_NOW,
          onClick: (event) => {
            event?.preventDefault();
            onUpdateNow();
          },
        },
      });
      return {
        progress: (label) => {
          toast(label, withoutAction);
        },
        installing: () => {
          toast("Installing…", withoutAction);
        },
        failed: () => {
          toast.error("Update failed", withoutAction);
        },
      };
    },
  };
}
