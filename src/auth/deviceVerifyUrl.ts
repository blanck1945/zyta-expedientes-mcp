export const DEFAULT_EXPEDIENTES_APP_URL = "https://expedientes.zyta.app";

export type DeviceVerifyOverride = {
  verifyBaseUrl?: string;
  verifyPath?: string;
  retryToolName?: string;
};

export function resolveExpedientesAppUrlFromEnv(): string {
  return (
    process.env.ZYTA_EXPEDIENTES_APP_URL?.trim() ||
    process.env.EXPEDIENTES_APP_URL?.trim() ||
    DEFAULT_EXPEDIENTES_APP_URL
  ).replace(/\/+$/, "");
}

export function buildExpedientesDeviceUrl(userCode: string, baseUrl?: string): string {
  const base = (baseUrl ?? resolveExpedientesAppUrlFromEnv()).replace(/\/+$/, "");
  return `${base}/mcp-device?user_code=${encodeURIComponent(userCode)}`;
}

export function buildVerificationUrls(
  userCode: string,
  override: DeviceVerifyOverride,
): { verificationUri: string; verificationUriComplete: string } | null {
  const base = override.verifyBaseUrl?.trim().replace(/\/+$/, "");
  if (!base) return null;
  const pathRaw = (override.verifyPath ?? "/mcp-device").trim() || "/mcp-device";
  const path = pathRaw.startsWith("/") ? pathRaw : `/${pathRaw}`;
  const verificationUri = `${base}${path}`;
  return {
    verificationUri,
    verificationUriComplete: `${verificationUri}?user_code=${encodeURIComponent(userCode)}`,
  };
}

export function applyVerificationOverride(
  pending: {
    userCode: string;
    verificationUri: string;
    verificationUriComplete?: string;
  },
  override?: DeviceVerifyOverride,
): { verificationUri: string; verificationUriComplete: string } {
  const rewritten = override ? buildVerificationUrls(pending.userCode, override) : null;
  if (rewritten) return rewritten;
  return {
    verificationUri: pending.verificationUri,
    verificationUriComplete:
      pending.verificationUriComplete?.trim() || pending.verificationUri,
  };
}
