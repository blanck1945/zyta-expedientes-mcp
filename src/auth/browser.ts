import { existsSync } from "node:fs";
import { spawn } from "node:child_process";

const BRAVE_CANDIDATES = [
  process.env.BRAVE_PATH?.trim(),
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  process.env.LOCALAPPDATA
    ? `${process.env.LOCALAPPDATA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`
    : undefined,
].filter((p): p is string => Boolean(p));

function resolveBraveExe(): string | null {
  for (const candidate of BRAVE_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function openBrowser(url: string): void {
  const brave = resolveBraveExe();
  if (brave) {
    spawn(brave, [url], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      shell: false,
    }).unref();
    return;
  }

  if (process.platform === "win32") {
    spawn("rundll32", ["url.dll,FileProtocolHandler", url], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      shell: false,
    }).unref();
    return;
  }

  if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore", shell: false }).unref();
    return;
  }

  spawn("xdg-open", [url], { detached: true, stdio: "ignore", shell: false }).unref();
}
