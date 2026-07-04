import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { openBrowser } from "./browser.js";
import {
  applyVerificationOverride,
  buildExpedientesDeviceUrl,
  type DeviceVerifyOverride,
} from "./deviceVerifyUrl.js";
import { pollDeviceTokenOnce, startDeviceAuthorization, type DeviceFlowOptions } from "./deviceFlow.js";
import { userLabelFromProfile, writeDeviceAuthComplete } from "./cursorNotify.js";

const DEVICE_POLL_BUDGET_MS = 120_000;
const PENDING_DIR = ".zyta-expedientes-mcp";

export type PendingDevice = {
  baseUrl: string;
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete?: string;
  expiresAt: number;
  intervalSec: number;
};

export type DeviceLoginResult =
  | { ok: true; accessToken: string; user: unknown | null }
  | { ok: false; pending: true; message: string; verificationUriComplete: string; userCode: string }
  | { ok: false; pending: false; message: string };

function pendingPath(): string {
  return path.join(os.homedir(), PENDING_DIR, "device-pending.json");
}

function readPending(): PendingDevice | null {
  try {
    const raw = fs.readFileSync(pendingPath(), "utf8");
    const data = JSON.parse(raw) as PendingDevice;
    if (data.expiresAt <= Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function writePending(pending: PendingDevice): void {
  fs.mkdirSync(path.dirname(pendingPath()), { recursive: true });
  fs.writeFileSync(pendingPath(), JSON.stringify(pending, null, 2), "utf8");
}

export function clearPendingDevice(): void {
  try {
    fs.unlinkSync(pendingPath());
  } catch {
    /* ignore */
  }
}

function buildFlowOptions(baseUrl: string): DeviceFlowOptions {
  return { baseUrl };
}

async function fetchUserProfile(baseUrl: string, token: string): Promise<unknown | null> {
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/users`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function pollWithBudget(
  flowOpts: DeviceFlowOptions,
  pending: PendingDevice,
): Promise<
  | { ok: true; accessToken: string }
  | { ok: false; pending: true }
  | { ok: false; pending: false; message: string }
> {
  const deadline = Date.now() + DEVICE_POLL_BUDGET_MS;
  let intervalMs = Math.max(pending.intervalSec, 1) * 1000;
  let first = true;

  while (Date.now() < deadline) {
    if (!first) await new Promise((r) => setTimeout(r, intervalMs));
    first = false;

    const result = await pollDeviceTokenOnce(flowOpts, pending.deviceCode);
    if (result.status === "ok") return { ok: true, accessToken: result.accessToken };
    if (result.status === "pending") continue;
    if (result.status === "slow_down") {
      intervalMs += 5000;
      continue;
    }
    clearPendingDevice();
    return { ok: false, pending: false, message: result.error };
  }

  return { ok: false, pending: true };
}

function buildPendingResult(pending: PendingDevice): DeviceLoginResult {
  const minutesLeft = Math.max(1, Math.round((pending.expiresAt - Date.now()) / 60000));
  const verificationUriComplete =
    pending.verificationUriComplete?.trim() || pending.verificationUri;
  return {
    ok: false,
    pending: true,
    message:
      `Autorizá en el navegador: ${verificationUriComplete} (código ${pending.userCode}). ` +
      `Expira en ~${minutesLeft} min. Cuando confirmes, volvé al chat y volvé a llamar zyta_expedientes_login.`,
    verificationUriComplete,
    userCode: pending.userCode,
  };
}

export async function runDeviceLogin(
  baseUrl: string,
  verifyOverride?: DeviceVerifyOverride,
): Promise<DeviceLoginResult> {
  const flowOpts = buildFlowOptions(baseUrl);
  let pending = readPending();
  const isResume = Boolean(pending && pending.baseUrl === baseUrl && pending.expiresAt > Date.now());

  if (!isResume) {
    const session = await startDeviceAuthorization(flowOpts);
    const urls = applyVerificationOverride(
      {
        userCode: session.userCode,
        verificationUri: session.verificationUri,
        verificationUriComplete: session.verificationUriComplete,
      },
      verifyOverride,
    );
    pending = {
      baseUrl,
      deviceCode: session.deviceCode,
      userCode: session.userCode,
      verificationUri: urls.verificationUri,
      verificationUriComplete: urls.verificationUriComplete,
      expiresAt: Date.now() + session.expiresIn * 1000,
      intervalSec: session.intervalSec,
    };
    writePending(pending);

    const appBase = verifyOverride?.verifyBaseUrl;
    const toOpen = appBase
      ? buildExpedientesDeviceUrl(pending.userCode, appBase)
      : pending.verificationUriComplete?.trim() || pending.verificationUri;
    openBrowser(toOpen);

    return buildPendingResult(pending);
  }

  if (verifyOverride?.verifyBaseUrl) {
    const urls = applyVerificationOverride(pending!, verifyOverride);
    pending = { ...pending!, ...urls };
    writePending(pending);
    openBrowser(buildExpedientesDeviceUrl(pending.userCode, verifyOverride.verifyBaseUrl));
  }

  const poll = await pollWithBudget(flowOpts, pending!);

  if (poll.ok) {
    clearPendingDevice();
    const user = await fetchUserProfile(baseUrl, poll.accessToken);
    const { userName, userEmail } = userLabelFromProfile(user);
    writeDeviceAuthComplete({
      authorizedAt: new Date().toISOString(),
      userName,
      userEmail,
      clientLabel: process.env.ZYTA_MCP_CLIENT_LABEL?.trim() || "Agente MCP Expedientes",
      source: "mcp",
    });
    return { ok: true, accessToken: poll.accessToken, user };
  }

  if (poll.pending) return buildPendingResult(pending!);
  return { ok: false, pending: false, message: poll.message };
}
