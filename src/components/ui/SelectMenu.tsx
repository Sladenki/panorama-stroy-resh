"use client";

import { useLayoutEffect, useRef, useState } from "react";
import styles from "./SelectMenu.module.scss";

export type SelectOption = { value: string; label: string };

const OPTION_HEIGHT = 38;
const LIST_PAD = 16;
const MAX_VISIBLE = 8;
const GAP = 6;
const MARGIN = 8;

export function SelectMenu({
  value,
  options,
  placeholder = "Выберите",
  ariaLabel,
  disabled,
  onChange,
}: {
  value: string;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0, width: 240, maxHeight: 320 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find((item) => item.value === value);

  function place() {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(rect.width, 220);
    const left = Math.min(Math.max(MARGIN, rect.left), Math.max(MARGIN, window.innerWidth - width - MARGIN));
    const preferred = Math.min(Math.max(options.length, 1), MAX_VISIBLE) * OPTION_HEIGHT + LIST_PAD;
    const spaceBelow = window.innerHeight - rect.bottom - GAP - MARGIN;
    const spaceAbove = rect.top - GAP - MARGIN;
    const openUp = spaceBelow < Math.min(preferred, 160) && spaceAbove > spaceBelow;
    const available = Math.max(96, openUp ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(preferred, available, window.innerHeight - MARGIN * 2);
    let top = openUp ? rect.top - maxHeight - GAP : rect.bottom + GAP;
    top = Math.min(Math.max(MARGIN, top), window.innerHeight - maxHeight - MARGIN);
    setBox({ top, left, width, maxHeight });
  }

  useLayoutEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onScroll(event: Event) {
      if (event.target instanceof Node && root.current?.contains(event.target)) return;
      place();
    }
    place();
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, options.length]);

  return (
    <div className={styles.root} ref={root}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => { place(); setOpen((current) => !current); }}
      >
        <span className={selected ? styles.value : styles.placeholder}>{selected?.label || placeholder}</span>
        <i className={styles.chevron} aria-hidden />
      </button>
      {open && (
        <div className={styles.list} role="listbox" aria-label={ariaLabel} style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}>
          {options.map((item) => (
            <button
              key={item.value || "empty"}
              type="button"
              role="option"
              aria-selected={item.value === value}
              className={styles.option}
              onClick={() => { onChange(item.value); setOpen(false); }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
