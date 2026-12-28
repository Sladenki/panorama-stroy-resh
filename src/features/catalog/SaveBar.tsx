"use client";

import { useState } from "react";
import styles from "./SaveBar.module.scss";
import { useCatalog } from "./CatalogProvider";

export function SaveBar() {
  const catalog = useCatalog();
  const [key, setKey] = useState("");
  const [pending, setPending] = useState(false);

  if (catalog.hosting === "off") return null;

  if (catalog.hosting === "setup") {
    return (
      <div className={styles.bar}>
        <p>Сайт открывается, но пароль записи ещё не задан. Его один раз вписывают в файл save-config.php на хостинге. После этого инженеру не нужен доступ к файлам.</p>
      </div>
    );
  }

  if (!catalog.hasSaveKey) {
    return (
      <div className={styles.modal}>
        <form
          className={styles.dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-key-title"
          onSubmit={async (event) => {
            event.preventDefault();
            setPending(true);
            await catalog.rememberSaveKey(key);
            setPending(false);
          }}
        >
          <header>
            <h3 id="save-key-title">Пароль записи</h3>
          </header>
          <p>Введите пароль записи. Его задают один раз при выкладке сайта. Дальше размеры, подписи и новые панорамы сохраняются сами.</p>
          <label className={styles.field}>
            Пароль
            <input
              type="password"
              value={key}
              autoComplete="current-password"
              autoFocus
              onChange={(event) => setKey(event.target.value)}
            />
          </label>
          {catalog.saveState === "error" && <p className={styles.errorText}>{catalog.saveMessage}</p>}
          <div className={styles.dialogActions}>
            <button type="submit" disabled={pending || !key.trim()}>{pending ? "Проверяем…" : "Запомнить"}</button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className={`${styles.bar} ${catalog.saveState === "error" ? styles.error : styles.ok}`}>
      <p>
        {catalog.saveState === "saving"
          ? (catalog.hostingLocal ? "Пишем панорамы в папку сайта…" : "Сохраняем на сайт…")
          : catalog.saveMessage || (catalog.hostingLocal
            ? "Правки и фото пишутся в папку public — ссылка заказчика берёт файлы оттуда."
            : "Правки сохраняются на сайт сами.")}
      </p>
    </div>
  );
}
