"use client";

import { useEffect, useState } from "react";
import { NotFoundScreen } from "@/components/layout/NotFoundScreen";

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
      <NotFoundScreen
        title="Открываем панораму"
        description="Переходим по обновлённой ссылке на помещение."
        waiting
      />
    );
  }

  return <NotFoundScreen />;
}
