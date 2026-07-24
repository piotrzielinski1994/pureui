import { useEffect, useState } from "react";

import { Button } from "@/components/button/button";
import {
  showUpdateToast,
  type UpdateToastSink,
} from "@/lib/updater/show-update-toast";
import type { UpdateController } from "@/lib/updater/update-controller";
import { cn } from "@/lib/utils";

export type UpdateNotify = {
  info: (message: string) => void;
  error: (message: string) => void;
};

export type UpdatesSectionProps = {
  controller: UpdateController;
  getVersion: () => Promise<string>;
  sink: UpdateToastSink;
  notify: UpdateNotify;
  className?: string;
};

export function UpdatesSection({
  controller,
  getVersion,
  sink,
  notify,
  className,
}: UpdatesSectionProps) {
  const [version, setVersion] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    let active = true;
    getVersion().then((v) => {
      if (active) {
        setVersion(v);
      }
    });
    return () => {
      active = false;
    };
  }, [getVersion]);

  const check = () => {
    if (isChecking) {
      return;
    }
    setIsChecking(true);
    controller
      .check()
      .then((update) => {
        if (update === null) {
          notify.info("You're on the latest version");
          return;
        }
        showUpdateToast(sink, update);
      })
      .catch(() => notify.error("Update check failed"))
      .finally(() => setIsChecking(false));
  };

  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <h2 className="text-lg font-medium">Updates</h2>
      <p className="text-sm text-muted-foreground">
        Current version: {version ?? "…"}
      </p>
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={isChecking}
          onClick={check}
        >
          {isChecking ? "Checking…" : "Check for updates"}
        </Button>
      </div>
    </section>
  );
}
