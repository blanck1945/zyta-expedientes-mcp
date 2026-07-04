#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadEnv } from "./env.js";
import { ExpedientesApiClient } from "./expedientesClient.js";
import { registerAuthTools } from "./tools/auth.js";
import { registerExpedientesTools } from "./tools/expedientes.js";
import { registerSubEntityTools } from "./tools/subEntities.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const api = new ExpedientesApiClient(env.expedientesApiUrl);

  const server = new McpServer(
    { name: "zyta-expedientes-mcp", version: "0.2.0" },
    {
      instructions:
        "Herramientas Clio (Expedientes): portales PJN/MEV/CABA y fichero sin portal. " +
        "Auth: zyta_expedientes_login (device flow; prod: dashboard.zyta.app/mcp-device). " +
        "CRUD causas sin portal + honorarios, tareas (vencimientos) y alertas por expediente. " +
        "Datos en expedientes-api; JWT emitido por Zyta-be. " +
        "No expone credenciales de portales judiciales al modelo.",
    },
  );

  registerAuthTools(server, env);
  registerExpedientesTools(server, api);
  registerSubEntityTools(server, api);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((e) => {
  console.error("[zyta-expedientes-mcp]", e instanceof Error ? e.message : e);
  process.exit(1);
});
