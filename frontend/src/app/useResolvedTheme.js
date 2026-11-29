import { useSyncExternalStore } from "react";
import { resolveTheme, SYSTEM_DARK_QUERY } from "./theme.js";

function subscribe(callback) {
  const query = window.matchMedia(SYSTEM_DARK_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

const systemTheme = () => resolveTheme("system");

export function useResolvedTheme(theme) {
  const system = useSyncExternalStore(subscribe, systemTheme);
  return theme === "system" ? system : theme;
}
