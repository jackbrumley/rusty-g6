export type AppRoute = "status" | "profiles" | "sound" | "eq" | "mic" | "device" | "settings";

export const DEFAULT_ROUTE: AppRoute = "status";

const ROUTES: AppRoute[] = ["status", "profiles", "sound", "eq", "mic", "device", "settings"];

/// Earlier page names, so old links still land on the right page.
const RENAMED_ROUTES: Record<string, AppRoute> = {
  main: "status",
  presets: "profiles",
  output: "sound",
  input: "mic",
  microphone: "mic",
  debug: "settings",
};

export const routeFromHash = (hash: string): AppRoute => {
  const name = hash.replace(/^#\/?/, "").split("/")[0].trim().toLowerCase();
  return ROUTES.find((route) => route === name) ?? RENAMED_ROUTES[name] ?? DEFAULT_ROUTE;
};
