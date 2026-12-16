"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SpaceScreen } from "@/features/viewer/SpaceScreen";
import { readQuery } from "@/lib/query";

export default function SpaceQueryPage() {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setRoomId(readQuery().get("room") || "");
    setReady(true);
  }, []);

  if (!ready) return <main style={{ padding: 24 }}>Открываем панораму…</main>;
  if (!roomId) {
    return (
      <main style={{ padding: 24 }}>
        <h1>Не указано помещение</h1>
        <p>Откройте ссылку вида <code>/space/?room=zao-01</code> или QR-код помещения.</p>
        <Link href="/">На главную</Link>
      </main>
    );
  }
  return <SpaceScreen roomId={roomId} />;
}
