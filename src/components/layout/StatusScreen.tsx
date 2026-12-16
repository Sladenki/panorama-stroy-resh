"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./StatusScreen.module.scss";

export function StatusScreen({
  code,
  title,
  description,
  detail,
  actions,
}: {
  code: string;
  title: string;
  description: string;
  detail?: string;
  actions: ReactNode;
}) {
  return (
    <main className={styles.screen}>
      <div className={styles.grid} aria-hidden />
      <div className={styles.orb} aria-hidden />
      <div className={styles.panel}>
        <Link href="/" className={styles.brand}>
          <span className={styles.logo}>360</span>
          <span className={styles.brandText}>
            <strong>Панорама</strong>
            <small>Строительные решения</small>
          </span>
        </Link>
        <p className={styles.code}>{code}</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.copy}>{description}</p>
        {detail ? <p className={styles.detail}>{detail}</p> : null}
        <div className={styles.actions}>{actions}</div>
      </div>
    </main>
  );
}
