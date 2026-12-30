import type { ReactNode } from "react";
import type { ActivityId } from "../../core-engine/activities";

const PATHS: Record<ActivityId | "trees" | "wind" | "quiet" | "pause" | "play", ReactNode> = {
  body: <path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" />,
  deep: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 12h.01" /></>,
  create: <><path d="M4 20l1.2-4.6L16.4 4.2a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z" /><path d="M14.5 6.2l3.3 3.3" /></>,
  calm: <path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z" />,
  connect: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19c.5-3.4 2.9-5.2 6-5.2s5.5 1.8 6 5.2M16 5.7a3 3 0 0 1 0 5.7M18 14.3c1.7.7 2.8 2.3 3 4.7" /></>,
  pause: <path d="M9 6v12M15 6v12" />,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  trees: <><path d="M12 21v-8M12 16l3-2.5" /><path d="M8 15.5a4 4 0 0 1-1.5-7.3 5.5 5.5 0 0 1 11 0A4 4 0 0 1 16 15.5z" /></>,
  wind: <path d="M3 9h10.5a2.5 2.5 0 1 0-2.4-3.2M3 13h15a2.5 2.5 0 1 1-2.4 3.2M3 17h7.5a2 2 0 1 1-1.9 2.6" />,
  quiet: <path d="M3 9h7M13.5 9a2.5 2.5 0 1 0-2.4-3.2M3 13h11M18 13a2.5 2.5 0 1 1-2.4 3.2M4 4l16 16" />,
};

/** Small line pictures for buttons without words. The button carries the name. */
export function DockIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="focus-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}
