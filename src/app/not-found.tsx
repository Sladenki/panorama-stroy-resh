"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Old /space/:id/ links are not prebuilt under output:export — send them to the query viewer. */
function spaceRedirectTarget(pathname: string) {
  const match = pathname.match(/^\/space\/([^/]+)\/?$/);
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  if (!id || id === "index") return null;
  return `/space/?room=${encodeURIComponent(id)}`;
}

export default function NotFound() {
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    const next = spaceRedirectTarget(window.location.pathname);
    if (next) {
      setTarget(next);
      window.location.replace(next);
    }
  }, []);

  if (target) {
    return <main style={{ padding: 24 }}>Переходим к панораме…</main>;
  }

  return (
    <main style={{ padding: 24 }}>
      <h1>Страница не найдена</h1>
      <p>
        <Link href="/">На главную</Link>
      </p>
    </main>
  );
}
