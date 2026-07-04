import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod/v3";
import type { ExpedientesApiClient } from "../expedientesClient.js";
import { jsonResult, toolError } from "../toolResult.js";

const portalSchema = z.enum(["pjn", "scba", "caba", "sin_portal"]);
const syncPortalSchema = z.enum(["pjn", "scba", "caba"]);

const sinPortalFieldsSchema = {
  numeroExpediente: z.string().min(1).describe("Número o identificador de la causa"),
  caratula: z.string().min(1).describe("Carátula / título de la causa"),
  juzgado: z.string().optional().describe("Juzgado (opcional)"),
  fuero: z.string().optional().describe("Fuero (opcional)"),
  estado: z.string().optional().describe("Estado procesal (opcional)"),
  humanKey: z
    .string()
    .optional()
    .describe("Clave legible única (opcional, ej. guzman-osde)"),
};

export function registerExpedientesTools(server: McpServer, api: ExpedientesApiClient): void {
  server.registerTool(
    "zyta_expedientes_portales_status",
    {
      description:
        "Estado de conexión PJN, MEV (scba), CABA e INPI. GET /portales/status en expedientes-api.",
    },
    async () => {
      try {
        return jsonResult(await api.get<unknown>("/portales/status"));
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_list",
    {
      description:
        "Lista expedientes del usuario. Filtro opcional por portal(s). GET /judicial/expedientes",
      inputSchema: {
        portal: portalSchema
          .optional()
          .describe("Un solo portal: pjn, scba, caba o sin_portal"),
        portals: z
          .array(portalSchema)
          .optional()
          .describe("Varios portales (unión). Ej: [pjn, scba, caba]"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .optional()
          .describe("Recorte local del resultado (default: todos)"),
      },
    },
    async (args) => {
      try {
        const selected = args.portals?.length
          ? args.portals
          : args.portal
            ? [args.portal]
            : [];
        const qs =
          selected.length > 0
            ? `?${selected.map((p) => `portal=${encodeURIComponent(p)}`).join("&")}`
            : "";
        const data = await api.get<unknown[]>(`/judicial/expedientes${qs}`);
        const list = Array.isArray(data) ? data : [];
        const limit = args.limit ?? list.length;
        return jsonResult({
          total: list.length,
          returned: Math.min(limit, list.length),
          expedientes: list.slice(0, limit),
        });
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_get",
    {
      description:
        "Lee un expediente con actuaciones. GET /judicial/expedientes/:id (cualquier portal).",
      inputSchema: {
        id: z.string().min(1).describe("UUID del expediente"),
      },
    },
    async (args) => {
      try {
        return jsonResult(await api.get<unknown>(`/judicial/expedientes/${encodeURIComponent(args.id)}`));
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_create",
    {
      description:
        "Crea una causa sin portal (fichero propio). POST /judicial/expedientes. " +
        "Cuenta para el cupo del plan. No aplica a causas PJN/MEV/CABA.",
      inputSchema: sinPortalFieldsSchema,
    },
    async (args) => {
      try {
        const body: Record<string, string> = {
          numeroExpediente: args.numeroExpediente.trim(),
          caratula: args.caratula.trim(),
        };
        if (args.juzgado?.trim()) body.juzgado = args.juzgado.trim();
        if (args.fuero?.trim()) body.fuero = args.fuero.trim();
        if (args.estado?.trim()) body.estado = args.estado.trim();
        if (args.humanKey?.trim()) body.humanKey = args.humanKey.trim();
        return jsonResult(await api.post<unknown>("/judicial/expedientes", body));
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_update",
    {
      description:
        "Edita una causa sin portal. PATCH /judicial/expedientes/:id. " +
        "Solo portal sin_portal. Opcional enSeguimiento → PATCH …/seguimiento.",
      inputSchema: {
        id: z.string().uuid().describe("UUID de la causa sin portal"),
        numeroExpediente: z.string().min(1).optional(),
        caratula: z.string().min(1).optional(),
        juzgado: z.string().optional(),
        fuero: z.string().optional(),
        estado: z.string().optional(),
        humanKey: z.string().optional(),
        enSeguimiento: z
          .boolean()
          .optional()
          .describe("Marcar o quitar seguimiento activo en el fichero"),
      },
    },
    async (args) => {
      try {
        const { id, enSeguimiento, ...fields } = args;
        const patch: Record<string, string> = {};
        if (fields.numeroExpediente?.trim()) patch.numeroExpediente = fields.numeroExpediente.trim();
        if (fields.caratula?.trim()) patch.caratula = fields.caratula.trim();
        if (fields.juzgado !== undefined) patch.juzgado = fields.juzgado.trim();
        if (fields.fuero !== undefined) patch.fuero = fields.fuero.trim();
        if (fields.estado !== undefined) patch.estado = fields.estado.trim();
        if (fields.humanKey !== undefined) patch.humanKey = fields.humanKey.trim();

        let updated: unknown = null;
        if (Object.keys(patch).length > 0) {
          updated = await api.patch<unknown>(
            `/judicial/expedientes/${encodeURIComponent(id)}`,
            patch,
          );
        }
        if (enSeguimiento !== undefined) {
          const seg = await api.patch<unknown>(
            `/judicial/expedientes/${encodeURIComponent(id)}/seguimiento`,
            { enSeguimiento },
          );
          updated = seg;
        }
        if (updated === null) {
          return toolError(new Error("Indicá al menos un campo para actualizar"));
        }
        if (Object.keys(patch).length > 0 && enSeguimiento !== undefined) {
          return jsonResult(
            await api.get<unknown>(`/judicial/expedientes/${encodeURIComponent(id)}`),
          );
        }
        return jsonResult(updated);
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_delete",
    {
      description:
        "Elimina una causa sin portal y sus actuaciones (cascada). DELETE /judicial/expedientes/:id. " +
        "No borra causas sincronizadas desde PJN/MEV/CABA.",
      inputSchema: {
        id: z.string().uuid().describe("UUID de la causa sin portal"),
      },
    },
    async (args) => {
      try {
        return jsonResult(
          await api.delete<unknown>(`/judicial/expedientes/${encodeURIComponent(args.id)}`),
        );
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_sync",
    {
      description:
        "Sincroniza expedientes desde portales conectados. POST /portales/sync o /portales/sync/:portal. " +
        "No expone credenciales — solo dispara sync con sesión ya conectada en la app.",
      inputSchema: {
        portal: syncPortalSchema
          .optional()
          .describe("pjn, scba o caba. Omitido = todos los portales conectados"),
      },
    },
    async (args) => {
      try {
        const path = args.portal ? `/portales/sync/${args.portal}` : "/portales/sync";
        return jsonResult(await api.post<unknown>(path, {}));
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_registrar_actuacion",
    {
      description:
        "Registra actuación en causa sin portal (IA elige causa si no hay expedienteId). " +
        "POST /judicial/cursor/registrar-actuacion",
      inputSchema: {
        message: z.string().min(1).describe("Texto de la tarea o novedad"),
        link: z.string().optional().describe("URL opcional (Sheets, etc.)"),
        expedienteId: z.string().uuid().optional().describe("UUID causa sin portal"),
      },
    },
    async (args) => {
      try {
        const body: { message: string; link?: string; expedienteId?: string } = {
          message: args.message,
        };
        if (args.link?.trim()) body.link = args.link.trim();
        if (args.expedienteId?.trim()) body.expedienteId = args.expedienteId.trim();
        return jsonResult(await api.post<unknown>("/judicial/cursor/registrar-actuacion", body));
      } catch (e) {
        return toolError(e);
      }
    },
  );
}
