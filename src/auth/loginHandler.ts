import { z } from "zod/v3";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { fetchAccessToken } from "./loginApi.js";
import { runDeviceLogin } from "./mcpDeviceLogin.js";
import type { DeviceVerifyOverride } from "./deviceVerifyUrl.js";
import {
  fetchCurrentUser,
  getTokenFilePath,
  getZytaBeUrl,
  setToken,
  validateToken,
} from "../session.js";
import { jsonResult, toolError } from "../toolResult.js";

export const loginInputSchema = z.object({
  access_token: z.string().optional().describe("JWT manual (alternativa al device flow)."),
  email: z.string().optional().describe("Email Zyta (con password → POST /auth/login)."),
  password: z.string().optional().describe("Contraseña Zyta."),
});

export type LoginInput = z.infer<typeof loginInputSchema>;

export type LoginHandlerOptions = {
  pendingHint?: string;
  successMessage?: string;
  deviceVerify?: DeviceVerifyOverride;
};

export async function executeLogin(
  args: LoginInput,
  options: LoginHandlerOptions = {},
): Promise<CallToolResult> {
  const pendingHint =
    options.pendingHint ??
    " Autorizá en el navegador; si queda pendiente, volvé a llamar zyta_expedientes_login.";
  const successMessage = options.successMessage ?? "Sesión OK. Token guardado.";

  try {
    const baseUrl = getZytaBeUrl();
    const manual =
      args.access_token?.trim() ||
      process.env.KAIRO_API_TOKEN?.trim() ||
      process.env.ZYTA_API_TOKEN?.trim();

    if (manual) {
      if (!(await validateToken(manual))) {
        return toolError(new Error("El token indicado no es válido o expiró."));
      }
      setToken(manual, true);
      const user = await fetchCurrentUser(manual);
      return jsonResult({
        ok: true,
        message: successMessage,
        zytaBeUrl: baseUrl,
        tokenFile: getTokenFilePath(),
        user,
      });
    }

    const email = args.email?.trim();
    const password = args.password;
    if (email || password !== undefined) {
      if (!email || !password) {
        return toolError(new Error("Para login con credenciales indicá email y password juntos."));
      }
      const accessToken = await fetchAccessToken(baseUrl, email, password);
      if (!(await validateToken(accessToken))) {
        return toolError(new Error("Login OK pero el token recibido no es válido."));
      }
      setToken(accessToken, true);
      const user = await fetchCurrentUser(accessToken);
      return jsonResult({
        ok: true,
        message: "Sesión OK (email/contraseña). Token guardado.",
        zytaBeUrl: baseUrl,
        tokenFile: getTokenFilePath(),
        user,
      });
    }

    const result = await runDeviceLogin(baseUrl, options.deviceVerify);
    if (result.ok) {
      setToken(result.accessToken, true);
      return jsonResult({
        ok: true,
        message: successMessage,
        zytaBeUrl: baseUrl,
        tokenFile: getTokenFilePath(),
        user: result.user,
      });
    }

    if (result.pending) {
      return jsonResult({
        ok: false,
        pending: true,
        message: result.message + pendingHint,
        userCode: result.userCode,
        verificationUriComplete: result.verificationUriComplete,
      });
    }

    return toolError(new Error(result.message));
  } catch (e) {
    return toolError(e);
  }
}
