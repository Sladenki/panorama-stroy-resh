"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusScreen } from "@/components/layout/StatusScreen";
import styles from "@/components/layout/StatusScreen.module.scss";

/** Old /space/:id/ links are not prebuilt under output:export — send them to the query viewer. */
function spaceRedirectTarget(pathname: string) {
  const match = pathname.match(/^\/space\/([^/]+)\/?$/);
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  if (!id || id === "index") return null;
  return `/space/?room=${encodeURIComponent(id)}`;
}

export default function NotFound() {
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const next = spaceRedirectTarget(window.location.pathname);
    if (!next) return;
    setRedirecting(true);
    window.location.replace(next);
  }, []);

  if (redirecting) {
    return (
      <StatusScreen
        code="…"
        title="Открываем панораму"
        description="Переходим по обновлённой ссылке на помещение."
        actions={<span className={styles.secondary}>Подождите секунду</span>}
      />
    );
  }

  return (
    <StatusScreen
      code="404"
      title="Страница не найдена"
      description="Такого адреса нет. Проверьте ссылку или вернитесь к объектам и панорамам."
      actions={(
        <>
          <Link href="/" className={styles.primary}>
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
