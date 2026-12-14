"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useIsClient } from "@/app/hooks/useIsClient";
import { clearSetup, loadSetup, type GoalSetup } from "@/lib/storage/storage";
import GoalSetupForm from "./GoalSetupForm";

/**
 * Renders the form, restoring whatever was saved on this device.
 * The form remounts, re-reading storage, after hydration (empty -> saved data), on "Start over",
 * and on every fresh navigation here. Next.js keeps visited pages alive (cacheComponents), so
 * without that last one the form would still show goals that "Set new goals" just cleared.
 * Browser back/forward keeps the same bfcacheId, so in-progress edits survive those.
 */
export default function SavedGoalSetupForm({ onSubmit }: { onSubmit?: (setup: GoalSetup) => void }) {
  const isClient = useIsClient();
  const { bfcacheId } = useRouter();
  const [resets, setResets] = useState(0);
  const saved = isClient ? loadSetup() : null;

  return (
    <GoalSetupForm
      key={`${isClient}-${resets}-${bfcacheId}`}
      initial={saved}
      onSubmit={onSubmit}
      onReset={() => {
        clearSetup();
        setResets((n) => n + 1);
      }}
    />
  );
}
