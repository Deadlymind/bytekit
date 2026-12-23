// What lies on the benches while the app is open. Going to another tool and back loses nothing, and
// closing the page forgets it. Whether it is also kept in this browser is a switch: see store.ts.

type Work = { work: unknown; kept: boolean };
const places = new Map<string, Work>();

/** `work` is null when there is nothing of the visitor's own. `kept` says that it would still be there tomorrow. */
export function lay(place: string, work: unknown, kept = false): void {
  if (work === null) places.delete(place);
  else places.set(place, { work, kept });
  // The classic design then opens in a tab of its own, and nothing is lost here.
  window.loadoutOpenWork = [...places.values()].some((one) => !one.kept);
}

export const lies = <T>(place: string): T | null => (places.get(place)?.work as T | undefined) ?? null;

/** Forgets everything, and hands back a way to bring it back. */
export function sweep(): () => void {
  const before = [...places];
  places.clear();
  window.loadoutOpenWork = false;
  return () => {
    for (const [place, { work, kept }] of before) lay(place, work, kept);
  };
}
