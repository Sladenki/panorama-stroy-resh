"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { STATUS_LABEL, type ProjectStatus } from "@/lib/types";

type DeskStatus = Exclude<ProjectStatus, "demo">;
const STATUSES: DeskStatus[] = ["active", "review", "done"];

export function StatusMenu({ value, onChange }: { value: ProjectStatus; onChange: (status: DeskStatus) => void }) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0, width: 196 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function place() {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const height = STATUSES.length * 34 + 8;
    const width = Math.max(rect.width, 196);
    const top = window.innerHeight - rect.bottom < height && rect.top > height ? rect.top - height - 4 : rect.bottom + 4;
    const left = Math.min(rect.left, window.innerWidth - width - 8);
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
  }, [open]);

  return (
    <div className={styles.statusMenu} ref={root}>
      <button
        ref={trigger}
        type="button"
        className={`${styles.status} ${styles[value]} ${styles.statusTrigger}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Статус объекта"
        onClick={() => { place(); setOpen((current) => !current); }}
      >
        {STATUS_LABEL[value as DeskStatus] ?? value}
        <span className={styles.chevron} />
      </button>
      {open && (
        <div className={styles.statusList} role="listbox" aria-label="Статус объекта" style={{ top: box.top, left: box.left, width: box.width }}>
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              role="option"
              aria-selected={status === value}
              className={styles.statusOption}
              onClick={() => { onChange(status); setOpen(false); }}
            >
              <span className={`${styles.swatch} ${styles[status]}`} />
              {STATUS_LABEL[status]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
