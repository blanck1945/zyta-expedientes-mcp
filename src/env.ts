import { bootstrapSession, getTokenFilePath, getTokenSource, hasToken } from "./session.js";

export type { TokenSource } from "./session.js";

export interface LoadedEnv {
  zytaBeUrl: string;
  expedientesApiUrl: string;
  expedientesAppUrl: string;
  tokenSource: ReturnType<typeof getTokenSource>;
  hasToken: boolean;
  tokenFilePath: string;
}

function normalizeBase(url: string): string {
  return url.replace(/\/+$/, "");
}

export function resolveExpedientesAppUrl(): string {
  return normalizeBase(
    process.env.ZYTA_EXPEDIENTES_APP_URL?.trim() ||
      process.env.EXPEDIENTES_APP_URL?.trim() ||
      "http://localhost:8892",
  );
}

export function loadEnv(): LoadedEnv {
  const zytaBeRaw =
    process.env.KAIRO_API_BASE_URL?.trim() ||
    process.env.ZYTA_API_BASE_URL?.trim();
  if (!zytaBeRaw) {
    throw new Error(
      "Falta KAIRO_API_BASE_URL o ZYTA_API_BASE_URL (Zyta-be, sin barra final).",
    );
  }

  const expedientesApiRaw =
    process.env.EXPEDIENTES_API_BASE_URL?.trim() ||
    process.env.VITE_EXPEDIENTES_API_URL?.trim() ||
    "http://localhost:8788";

  bootstrapSession(zytaBeRaw);

  return {
    zytaBeUrl: normalizeBase(zytaBeRaw),
    expedientesApiUrl: normalizeBase(expedientesApiRaw),
    expedientesAppUrl: resolveExpedientesAppUrl(),
    tokenSource: getTokenSource(),
    hasToken: hasToken(),
    tokenFilePath: getTokenFilePath(),
  };
}
