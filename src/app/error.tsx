"use client";

import { ErrorFallback } from "@/components/layout/ErrorFallback";

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const message = error instanceof Error ? error.message : undefined;
  return <ErrorFallback message={message} retry={retry} />;
}
