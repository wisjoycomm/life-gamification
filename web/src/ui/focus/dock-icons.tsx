import type { ReactNode } from "react";
import type { ActivityId } from "../../core-engine/activities";
import type { SoundId, Weather } from "./weather";

const CLOUD = "M7.5 14.5a3.7 3.7 0 0 1-.4-7.4 5.2 5.2 0 0 1 9.9 1.1 3.2 3.2 0 0 1 .2 6.3z";

const PATHS: Record<ActivityId | Weather | SoundId | "trees" | "seed" | "place" | "auto" | "loud" | "quiet" | "play", ReactNode> = {
  body: <path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" />,
  deep: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 12h.01" /></>,
  create: <><path d="M4 20l1.2-4.6L16.4 4.2a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z" /><path d="M14.5 6.2l3.3 3.3" /></>,
  calm: <path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z" />,
  connect: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19c.5-3.4 2.9-5.2 6-5.2s5.5 1.8 6 5.2M16 5.7a3 3 0 0 1 0 5.7M18 14.3c1.7.7 2.8 2.3 3 4.7" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  trees: <><path d="M12 21v-8M12 16l3-2.5" /><path d="M8 15.5a4 4 0 0 1-1.5-7.3 5.5 5.5 0 0 1 11 0A4 4 0 0 1 16 15.5z" /></>,
  seed: <path d="M12 21v-9M12 14c0-4.2-2.7-6.5-7.5-6.5 0 4.2 2.7 6.5 7.5 6.5zM12 12c0-4.5 2.8-7.5 8-7.5 0 4.5-2.8 7.5-8 7.5zM7 21h10" />,
  place: <><path d="M2.5 19L9 8l4 6.5 2.5-3.5 6 8z" /><circle cx="17.5" cy="6" r="2" /></>,
  wind: <path d="M3 9h10.5a2.5 2.5 0 1 0-2.4-3.2M3 13h15a2.5 2.5 0 1 1-2.4 3.2M3 17h7.5a2 2 0 1 1-1.9 2.6" />,
  clear: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></>,
  mist: <path d="M4 8h12M8 12h12M4 16h9M16 16h4M19 8h1M4 12h1" />,
  rain: <><path d={CLOUD} /><path d="M8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3" /></>,
  cloud: <path d={CLOUD} transform="translate(0 2)" />,
  drizzle: <><path d={CLOUD} /><path d="M8.5 17.5v.8M12 17.5v.8M15.5 17.5v.8M10.2 20.2v.8M13.8 20.2v.8" /></>,
  rainbow: <path d="M3 18a9 9 0 0 1 18 0M6.2 18a5.8 5.8 0 0 1 11.6 0M9.4 18a2.6 2.6 0 0 1 5.2 0" />,
  hail: <><path d={CLOUD} /><path d="M8.5 17.8h.01M12 20.4h.01M15.5 17.8h.01" strokeWidth="2.8" /></>,
  snow: <path d="M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8L4.6 16.2M9.8 5.2L12 7.2l2.2-2M9.8 18.8l2.2-2 2.2 2" />,
  blizzard: <><path d="M3 8h10.5a2.4 2.4 0 1 0-2.3-3M3 12h15a2.4 2.4 0 1 1-2.3 3" /><path d="M5.5 16.5h.01M9.5 18.5h.01M5.5 20.5h.01M13 20.5h.01" strokeWidth="2.6" /></>,
  petals: <><path d="M12 12c-3.4-1.6-3.4-6.4 0-8 3.4 1.6 3.4 6.4 0 8zM12 12c.5-3.7 5-5.2 7.6-2.5-.6 3.7-5.2 5-7.6 2.5zM12 12c3.7.7 5 5 2.5 7.6-3.5-.8-5-5.2-2.5-7.6zM12 12c-.5 3.8-5 5.2-7.6 2.5.6-3.7 5-5 7.6-2.5z" /></>,
  dust: <><path d="M3 8h9a2.2 2.2 0 1 0-2.1-2.8M3 12h13" /><path d="M5 16h.01M9 18.5h.01M13 16h.01M17 18.5h.01M19.5 14.5h.01" strokeWidth="2.4" /></>,
  heat: <><circle cx="12" cy="8.5" r="3.6" /><path d="M12 2.2v.8M5.7 8.5h-.8M19.1 8.5h-.8M7.6 4.1L7 3.5M16.4 4.1l.6-.6M5 20c-1.4-1.6 1.4-2.8 0-4.5M12 21c-1.4-1.6 1.4-3.4 0-5M19 20c-1.4-1.6 1.4-2.8 0-4.5" /></>,
  sandstorm: <path d="M4 4.5h16M6 8.5h13M8.5 12.5h9M7 16.5h7M10.5 20.5h3" />,
  aurora: <path d="M4 16c1.5-3 3-3 4.5-1.5S12 16 13.5 13s3.5-3 6.5-1M5 12V6M9 10.5V4M13 9.5V5M17 8V4M4 20h16" />,
  meteors: <><path d="M9.5 14.5L19 5M6 11l4.5-4.5M13 18l4-4" /><circle cx="7.5" cy="16.5" r="2.3" /></>,
  storm: <><path d={CLOUD} /><path d="M12.8 12.5L10.5 17h3L11.3 21" /></>,
  thunder: <path d="M13.5 3L6 13.5h5L9.8 21 18 10h-5.4z" />,
  stream: <path d="M3 8c2.2 0 2.2 2 4.5 2s2.3-2 4.5-2 2.3 2 4.5 2S18.8 8 21 8M3 15c2.2 0 2.2 2 4.5 2s2.3-2 4.5-2 2.3 2 4.5 2 2.3-2 4.5-2" />,
  falls: <path d="M4 5h16M8 5v9M12 5v11M16 5v9M5 19c1.2-1.3 2.5-1.3 3.7 0 1.2 1.3 2.4 1.3 3.6 0 1.2-1.3 2.5-1.3 3.7 0 1 1 2 1.2 3 .6" />,
  waves: <path d="M3 17c4 0 4.5-9 10-9 3.6 0 5 2.5 5 4.3 0 1.6-1.2 2.5-2.4 2.5-1.3 0-2-.9-2-1.8M3 20h18" />,
  auto: <><path d="M19.5 12a7.5 7.5 0 0 1-13.2 4.9M4.5 12a7.5 7.5 0 0 1 13.2-4.9" /><path d="M18 3v4.3h-4.3M6 21v-4.3h4.3" /></>,
  loud: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11" />,
  quiet: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" />,
};

/** Small line pictures for buttons without words. The button carries the name. */
export function DockIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="focus-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}
