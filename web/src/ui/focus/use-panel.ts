import { useEffect, useRef } from "react";

/** A panel at the foot of the garden: the reader hears its heading first, and Escape closes it. */
export function usePanel(onClose: () => void) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return heading;
}
