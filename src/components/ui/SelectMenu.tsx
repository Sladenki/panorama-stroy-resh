"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./SelectMenu.module.scss";

export type SelectOption = { value: string; label: string };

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
  const [box, setBox] = useState({ top: 0, left: 0, width: 240 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find((item) => item.value === value);

  function place() {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const height = Math.min(options.length, 8) * 38 + 16;
    const width = Math.max(rect.width, 220);
    const top = window.innerHeight - rect.bottom < height && rect.top > height ? rect.top - height - 6 : rect.bottom + 6;
    const left = Math.min(rect.left, Math.max(8, window.innerWidth - width - 8));
    setBox({ top, left, width });
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    place();
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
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
        <div className={styles.list} role="listbox" aria-label={ariaLabel} style={{ top: box.top, left: box.left, width: box.width }}>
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
