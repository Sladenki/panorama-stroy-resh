"use client";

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
    <main style={{ padding: 24 }}>
      <h1>{title}</h1>
      <p>{message}</p>
      {retry ? <button type="button" onClick={retry}>Повторить</button> : null}
    </main>
  );
}
