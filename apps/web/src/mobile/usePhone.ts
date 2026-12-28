import { useSyncExternalStore } from "react";

/** An iPhone held upright (the widest is 440 pt), or on its side: a touch screen at most 500 pt tall. */
export const PHONE_QUERY =
  "(max-width: 640px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)";

const subscribe = (cb: () => void) => {
  const m = matchMedia(PHONE_QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** True on a phone-sized screen. Follows rotation and window resizes. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}
