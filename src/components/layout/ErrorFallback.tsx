"use client";

import Link from "next/link";
import { StatusScreen } from "./StatusScreen";
import styles from "./StatusScreen.module.scss";

export function ErrorFallback({
  title = "Не удалось открыть страницу",
  message = "Произошла ошибка. Обновите страницу и попробуйте ещё раз.",
  retry,
}: {
  title?: string;
  message?: string;
  retry?: () => void;
}) {
  return (
    <StatusScreen
      code="Ошибка"
      title={title}
      description={message}
      actions={(
        <>
          {retry ? (
            <button type="button" className={styles.primary} onClick={retry}>
              Повторить
            </button>
          ) : null}
          <Link href="/" className={styles.secondary}>
            На главную
          </Link>
          <Link href="/admin/" className={styles.secondary}>
            Рабочее место
          </Link>
        </>
      )}
    />
  );
}
