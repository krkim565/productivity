import { useSyncExternalStore } from "react";

// true in the browser, false during the server render. Lets components read
// localStorage only after hydration, so server and client HTML match.
const noopSubscribe = () => () => {};

export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
