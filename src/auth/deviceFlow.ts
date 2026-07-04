/**
 * Cliente OAuth 2.0 Device Authorization (RFC 8628) contra Zyta-be.
 */

function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${b}${p}`;
}

function readField(obj: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) {
    if (k in obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
}

function readString(obj: Record<string, unknown>, ...keys: string[]): string {
  const v = readField(obj, ...keys);
  if (typeof v !== "string" || !v.length) {
    throw new Error(`Campo requerido ausente o inválido: ${keys.join(" / ")}`);
  }
  return v;
}

function readNumber(obj: Record<string, unknown>, ...keys: string[]): number {
  const v = readField(obj, ...keys);
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^\d+$/.test(v)) return Number.parseInt(v, 10);
  throw new Error(`Número requerido: ${keys.join(" / ")}`);
}

export interface DeviceAuthorizationSession {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete?: string;
  expiresIn: number;
  intervalSec: number;
}

export interface DeviceFlowOptions {
  baseUrl: string;
  deviceAuthPath?: string;
  deviceTokenPath?: string;
  clientId?: string;
}

const DEFAULT_AUTH_PATH = "/auth/mcp/device-authorization";
const DEFAULT_TOKEN_PATH = "/auth/mcp/token";

export async function startDeviceAuthorization(
  opts: DeviceFlowOptions,
): Promise<DeviceAuthorizationSession> {
  const path = opts.deviceAuthPath ?? DEFAULT_AUTH_PATH;
  const url = joinUrl(opts.baseUrl, path);
  const body: Record<string, unknown> = {};
  if (opts.clientId) body.clientId = opts.clientId;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`device-authorization: respuesta no JSON (${res.status})`);
  }

  if (!res.ok) {
    const msg = typeof data.message === "string" ? data.message : text.slice(0, 500);
    throw new Error(`device-authorization falló (${res.status}): ${msg}`);
  }

  const verificationUriComplete = readField(
    data,
    "verificationUriComplete",
    "verification_uri_complete",
  );

  let intervalSec = 5;
  const intervalRaw = readField(data, "interval", "interval_sec");
  if (typeof intervalRaw === "number" && intervalRaw > 0) intervalSec = intervalRaw;

  return {
    deviceCode: readString(data, "deviceCode", "device_code"),
    userCode: readString(data, "userCode", "user_code"),
    verificationUri: readString(data, "verificationUri", "verification_uri"),
    verificationUriComplete:
      typeof verificationUriComplete === "string" ? verificationUriComplete : undefined,
    expiresIn: readNumber(data, "expiresIn", "expires_in"),
    intervalSec,
  };
}

function parseTokenResponse(data: Record<string, unknown>): string {
  const token = readField(data, "accessToken", "access_token");
  if (typeof token === "string" && token.length > 0) return token;
  throw new Error("Respuesta token sin accessToken");
}

export type DevicePollResult =
  | { status: "ok"; accessToken: string }
  | { status: "pending" }
  | { status: "slow_down" }
  | { status: "error"; error: string };

export async function pollDeviceTokenOnce(
  opts: DeviceFlowOptions,
  deviceCode: string,
): Promise<DevicePollResult> {
  const path = opts.deviceTokenPath ?? DEFAULT_TOKEN_PATH;
  const url = joinUrl(opts.baseUrl, path);

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      device_code: deviceCode,
    }),
  });

  const text = await res.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { status: "error", error: `token: respuesta no JSON (${res.status})` };
  }

  if (res.ok) {
    return { status: "ok", accessToken: parseTokenResponse(data) };
  }

  const oauthErr = typeof data.error === "string" ? data.error : "";
  const errMsg =
    oauthErr || (typeof data.message === "string" ? data.message : "") || text.slice(0, 200);
  const normalized = oauthErr.toLowerCase().replace(/\s+/g, "_");

  if (oauthErr === "authorization_pending" || normalized === "authorization_pending") {
    return { status: "pending" };
  }
  if (oauthErr === "slow_down" || normalized === "slow_down") {
    return { status: "slow_down" };
  }

  return { status: "error", error: errMsg };
}
