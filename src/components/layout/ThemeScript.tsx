"use client";

import { useServerInsertedHTML } from "next/navigation";

const THEME_BOOT = "try{if(localStorage.getItem('panorama-theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}";

export function ThemeScript() {
  useServerInsertedHTML(() => <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />);
  return null;
}
