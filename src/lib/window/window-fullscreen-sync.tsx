import { useWindowFullscreenSync } from "@/lib/window/use-window-fullscreen-sync";

export function WindowFullscreenSync(
  props: Parameters<typeof useWindowFullscreenSync>[0],
) {
  useWindowFullscreenSync(props);
  return null;
}
