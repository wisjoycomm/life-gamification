"use client";

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

/** The width of one number. focus.css has the same. */
const STEP = 48;
const useSync = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Props = { values: readonly number[]; value: number; label: string; unit: string; valueText: string; disabled?: boolean; onChange: (value: number) => void };

/** Numbers in a row that one swipes, turns with the mouse wheel, drags or changes with the arrow keys. The one in the middle counts. */
export function TimeWheel({ values, value, label, unit, valueText, disabled, onChange }: Props) {
  const row = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const index = Math.max(0, values.indexOf(value));
  const middle = () => Math.max(0, Math.min(values.length - 1, Math.round((row.current?.scrollLeft ?? 0) / STEP)));
  const roll = (to: number) => row.current?.scrollTo({
    left: Math.max(0, Math.min(values.length - 1, to)) * STEP,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });

  // A choice that came from elsewhere, such as the saved one.
  useSync(() => {
    if (row.current && middle() !== index) row.current.scrollLeft = index * STEP;
  }, [index]);

  // React listens to the mouse wheel passively, and then the page could not be kept from scrolling.
  useEffect(() => {
    const box = row.current;
    if (!box || disabled) return;
    let last = 0;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      if (event.timeStamp - last < 70) return;
      last = event.timeStamp;
      box.scrollTo({ left: (Math.round(box.scrollLeft / STEP) + Math.sign(event.deltaY)) * STEP });
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [disabled]);

  const onKeyDown = (event: KeyboardEvent) => {
    const to = { ArrowRight: index + 1, ArrowUp: index + 1, ArrowLeft: index - 1, ArrowDown: index - 1, PageUp: index + 3, PageDown: index - 3, Home: 0, End: values.length - 1 }[event.key];
    if (to === undefined || disabled) return;
    event.preventDefault();
    onChange(values[Math.max(0, Math.min(values.length - 1, to))]);
  };
  // A finger scrolls the row by itself. A mouse has to drag it.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, from: event.currentTarget.scrollLeft, moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now || (!now.moved && Math.abs(event.clientX - now.x) < 4)) return;
    now.moved = true;
    event.currentTarget.dataset.drag = "true";
    event.currentTarget.scrollLeft = now.from + now.x - event.clientX;
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const moved = drag.current?.moved, dragged = drag.current !== null;
    drag.current = null;
    if (!dragged) return;
    if (!moved) {
      // A click on a number beside the middle.
      const box = event.currentTarget.getBoundingClientRect();
      if (event.type === "pointerup") roll(middle() + Math.round((event.clientX - box.left - box.width / 2) / STEP));
      return;
    }
    const to = middle();
    delete event.currentTarget.dataset.drag;
    roll(to);
  };

  return (
    <div className="focus-wheel" data-disabled={disabled || undefined}>
      <div
        ref={row}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled}
        aria-valuemin={values[0]}
        aria-valuemax={values.at(-1)}
        aria-valuenow={value}
        aria-valuetext={valueText}
        onScroll={() => { const next = values[middle()]; if (!disabled && next !== value) onChange(next); }}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {values.map((item, i) => (
          // The slider itself speaks for the row; a tap on a number only rolls it to the middle.
          <span key={item} aria-hidden="true" data-on={item === value || undefined} onClick={() => { if (!disabled) roll(i); }}>{item}</span>
        ))}
      </div>
      <small aria-hidden="true">{unit}</small>
    </div>
  );
}
