"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isDeskSession } from "@/lib/data";
import styles from "./NotFoundScreen.module.scss";

export function NotFoundScreen({
  title = "Страница не найдена",
  description = "К сожалению, запрашиваемая страница не существует или была перемещена.",
  waiting = false,
}: {
  title?: string;
  description?: string;
  waiting?: boolean;
}) {
  const [desk, setDesk] = useState(false);

  useEffect(() => {
    setDesk(isDeskSession());
  }, []);

  return (
    <main className={styles.page}>
      <img
        className={styles.art}
        src="/images/404-illustration.svg"
        width={789}
        height={388}
        alt=""
      />
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.copy}>{description}</p>
      {waiting ? (
        <p className={styles.wait}>Подождите секунду</p>
      ) : (
        <div className={styles.actions}>
          <Link href="/" className={styles.primary}>Вернуться на главную</Link>
          {desk ? <Link href="/admin/" className={styles.objects}>Перейти к объектам</Link> : null}
        </div>
      )}
    </main>
  );
}
