import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod/v3";
import { executeLogin, loginInputSchema } from "../auth/loginHandler.js";
import { clearPendingDevice } from "../auth/mcpDeviceLogin.js";
import type { LoadedEnv } from "../env.js";
import {
  clearSession,
  ensureToken,
  fetchCurrentUser,
  getTokenFilePath,
  getTokenSource,
  hasToken,
} from "../session.js";
import { jsonResult, toolError } from "../toolResult.js";

export function registerAuthTools(server: McpServer, env: LoadedEnv): void {
  server.registerTool(
    "zyta_expedientes_login",
    {
      description:
        "Obligatorio antes de otras herramientas si no hay sesión. " +
        "Device flow (prod: dashboard.zyta.app/mcp-device; local: :8892/mcp-device), email+password, o access_token manual.",
      inputSchema: loginInputSchema,
    },
    async (args) =>
      executeLogin(args, {
        deviceVerify: {
          verifyBaseUrl: env.expedientesAppUrl,
          verifyPath: "/mcp-device",
          retryToolName: "zyta_expedientes_login",
        },
        pendingHint:
          " Autorizá en la página de Expedientes; el agente completará la sesión al confirmar.",
      }),
  );

  server.registerTool(
    "zyta_expedientes_disconnect",
    {
      description: "Cierra sesión del agente (~/.zyta-expedientes-mcp/token).",
      inputSchema: z.object({}),
    },
    async () => {
      clearSession();
      clearPendingDevice();
      return jsonResult({
        ok: true,
        message: "Sesión cerrada. Usá zyta_expedientes_login para volver a autorizar.",
      });
    },
  );

  server.registerTool(
    "zyta_expedientes_whoami",
    {
      description: "Usuario del token JWT (GET /users en Zyta-be).",
      inputSchema: z.object({}),
    },
    async () => {
      try {
        const token = await ensureToken();
        const user = await fetchCurrentUser(token);
        return jsonResult({ ok: true, user });
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_auth_status",
    {
      description:
        "Estado de sesión: token, URLs de Zyta-be y expedientes-api. No muestra el token.",
    },
    async () =>
      jsonResult({
        ok: true,
        zytaBeUrl: env.zytaBeUrl,
        expedientesApiUrl: env.expedientesApiUrl,
        expedientesAppUrl: env.expedientesAppUrl,
        tokenSource: getTokenSource(),
        hasToken: hasToken(),
        tokenFileHint:
          getTokenSource() === "none"
            ? "Sin token — llamá a zyta_expedientes_login"
            : `Token en ${getTokenFilePath()}`,
      }),
  );
}
