"use client";

import { ErrorFallback } from "@/components/layout/ErrorFallback";

export default function SpaceError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const message = error instanceof Error ? error.message : "Панорама не открылась.";
  return <ErrorFallback title="Ошибка панорамы" message={message} retry={retry} />;
}
