import { useEffect, useRef } from "react";

/** A panel at the foot of the garden: the reader hears its heading first, again when it goes to another `step`, and Escape closes it. */
export function usePanel(onClose: () => void, step?: string) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [step]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return heading;
}
