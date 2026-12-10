/**
 * Analytics shim. Events are the factory's main product signal:
 *   demo_view, demo_interact, quiz_answer, stub_vote, related_click
 * Forwards to Plausible/Umami if present on the page; otherwise no-op
 * (in dev, logs to console.debug).
 */
type Props = Record<string, string | number | boolean>;

declare global {
  interface Window {
    plausible?: (event: string, opts?: { props?: Props }) => void;
    umami?: { track: (event: string, data?: Props) => void };
  }
}

export function track(event: string, props: Props = {}): void {
  if (typeof window === 'undefined') return;
  const slug = document.body?.dataset.slug;
  const payload = slug ? { slug, ...props } : props;
  try {
    if (window.plausible) window.plausible(event, { props: payload });
    else if (window.umami) window.umami.track(event, payload);
    else if (import.meta.env.DEV) console.debug('[track]', event, payload);
  } catch {
    /* analytics must never break a demo */
  }
}
