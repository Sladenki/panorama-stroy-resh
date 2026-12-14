"use client";

import { ErrorFallback } from "@/components/layout/ErrorFallback";

export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const message = error instanceof Error ? error.message : "Рабочее место не открылось.";
  return <ErrorFallback title="Ошибка рабочего места" message={message} retry={retry} />;
}
