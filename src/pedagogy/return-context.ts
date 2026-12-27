import type { Progress } from "../storage/progress";

/** Optional UI metadata only; old schema1 context is readable but cannot revive a stale return button. */
export function isSupportContext(context: Progress["returnContext"], route: string) {
  if (!context || typeof context.targetRoute !== "string") return false;
  if (!/^(practice\/[^/]+(?:\/(?:study|(?:after-a|full|topic|mixed|diagnostic|reserve)(?:-study)?))?|exam(?:\/[^/]+(?:\/(?:course-check(?:\/full)?|diagnostic|comprehensive|variant-a|variant-b))?)?|exam\/FINAL\/x20\/(?:0[1-9]|10))$/.test(context.route)) return false;
  if (!/^(learn|formulas|review)\//.test(context.targetRoute) && !/^sheets\/FINAL\/sheet-[1-3]$/.test(context.targetRoute)) return false;
  const base = (value: string) => value.split("/").slice(0, 2).join("/");
  return context.targetRoute.startsWith("sheets/") ? route === context.targetRoute : base(route) === base(context.targetRoute);
}

export function isSupportTransition(context: Progress["returnContext"], from: string, to: string) {
  const samePractice = from.startsWith("practice/") &&
    from.replace(/(?:\/study|-study)$/, "") === context?.route.replace(/(?:\/study|-study)$/, "");
  return isSupportContext(context, to) && (from === context?.route || samePractice || isSupportContext(context, from));
}
