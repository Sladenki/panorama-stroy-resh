"use client";

import { CatalogProvider } from "@/features/catalog/CatalogProvider";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <CatalogProvider>{children}</CatalogProvider>;
}
