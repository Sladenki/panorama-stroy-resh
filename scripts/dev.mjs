import { spawn } from "node:child_process";
import { listenSaveServer } from "./local-save.mjs";

const port = process.env.PANORAMA_SAVE_PORT || "3847";
process.env.PANORAMA_SAVE_PORT = port;

const server = await listenSaveServer();
const child = spawn("npx", ["--no-install", "next", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: true,
  env: process.env,
});

function shutdown(code = 0) {
  server.close();
  process.exit(code);
}

child.on("exit", (code) => shutdown(code ?? 0));
process.on("SIGINT", () => {
  child.kill("SIGINT");
});
process.on("SIGTERM", () => {
  child.kill("SIGTERM");
});
