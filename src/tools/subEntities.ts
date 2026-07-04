import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod/v3";
import type { ExpedientesApiClient } from "../expedientesClient.js";
import { jsonResult, toolError } from "../toolResult.js";

const expedienteIdSchema = z.string().uuid().describe("UUID del expediente");
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const pageLimit = {
  page: z.number().int().min(1).optional().describe("Página (default 1)"),
  limit: z.number().int().min(1).max(100).optional().describe("Por página (default 20)"),
};

function subPath(expedienteId: string, segment: string, suffix = ""): string {
  return `/judicial/expedientes/${encodeURIComponent(expedienteId)}/${segment}${suffix}`;
}

export function registerSubEntityTools(server: McpServer, api: ExpedientesApiClient): void {
  server.registerTool(
    "zyta_expedientes_honorarios_list",
    {
      description: "Lista honorarios de un expediente. GET …/honorarios",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        estado: z.enum(["pendiente", "facturado", "cobrado", "incobrable"]).optional(),
        ...pageLimit,
      },
    },
    async (args) => {
      try {
        const qs = new URLSearchParams();
        if (args.estado) qs.set("estado", args.estado);
        if (args.page) qs.set("page", String(args.page));
        if (args.limit) qs.set("limit", String(args.limit));
        const q = qs.toString();
        return jsonResult(
          await api.get<unknown>(`${subPath(args.expedienteId, "honorarios")}${q ? `?${q}` : ""}`),
        );
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_honorarios_create",
    {
      description: "Registra honorarios en un expediente. POST …/honorarios",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        concepto: z.string().min(1).max(300),
        tipo: z.enum(["regulacion", "acuerdo", "estimacion"]),
        monto: z.number().min(0),
        fecha: ymd,
        currency: z.string().max(3).optional(),
        porcentaje: z.number().min(0).optional(),
        estado: z.enum(["pendiente", "facturado", "cobrado", "incobrable"]).optional(),
        descripcion: z.string().optional(),
        formaPago: z.enum(["contado", "cuotas"]).optional(),
        cuotasCantidad: z.number().int().min(2).optional(),
        cuotasPrimeraFecha: ymd.optional(),
        cuotasPeriodicidad: z.enum(["semanal", "quincenal", "mensual"]).optional(),
      },
    },
    async (args) => {
      try {
        const { expedienteId, ...body } = args;
        return jsonResult(await api.post<unknown>(subPath(expedienteId, "honorarios"), body));
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_honorarios_update",
    {
      description: "Actualiza un honorario (ej. marcar cobrado). PATCH …/honorarios/:id",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        honorarioId: z.string().uuid(),
        concepto: z.string().min(1).max(300).optional(),
        tipo: z.enum(["regulacion", "acuerdo", "estimacion"]).optional(),
        monto: z.number().min(0).optional(),
        fecha: ymd.optional(),
        porcentaje: z.number().min(0).optional(),
        estado: z.enum(["pendiente", "facturado", "cobrado", "incobrable"]).optional(),
        descripcion: z.string().optional(),
        formaPago: z.enum(["contado", "cuotas"]).optional(),
        cuotasCantidad: z.number().int().min(2).optional(),
        cuotasPrimeraFecha: ymd.optional(),
        cuotasPeriodicidad: z.enum(["semanal", "quincenal", "mensual"]).optional(),
      },
    },
    async (args) => {
      try {
        const { expedienteId, honorarioId, ...body } = args;
        return jsonResult(
          await api.patch<unknown>(subPath(expedienteId, "honorarios", `/${honorarioId}`), body),
        );
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_honorarios_delete",
    {
      description: "Elimina un honorario. DELETE …/honorarios/:id",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        honorarioId: z.string().uuid(),
      },
    },
    async (args) => {
      try {
        await api.delete<unknown>(
          subPath(args.expedienteId, "honorarios", `/${args.honorarioId}`),
        );
        return jsonResult({ ok: true, id: args.honorarioId });
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_tareas_list",
    {
      description: "Lista vencimientos/tareas de un expediente. GET …/tareas",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        estado: z.enum(["pendiente", "en_progreso", "completada", "cancelada"]).optional(),
        prioridad: z.enum(["alta", "media", "baja"]).optional(),
        ...pageLimit,
      },
    },
    async (args) => {
      try {
        const qs = new URLSearchParams();
        if (args.estado) qs.set("estado", args.estado);
        if (args.prioridad) qs.set("prioridad", args.prioridad);
        if (args.page) qs.set("page", String(args.page));
        if (args.limit) qs.set("limit", String(args.limit));
        const q = qs.toString();
        return jsonResult(
          await api.get<unknown>(`${subPath(args.expedienteId, "tareas")}${q ? `?${q}` : ""}`),
        );
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_tareas_create",
    {
      description: "Crea vencimiento/tarea en un expediente. POST …/tareas",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        titulo: z.string().min(1).max(300),
        descripcion: z.string().optional(),
        fechaVencimiento: ymd.optional(),
        prioridad: z.enum(["alta", "media", "baja"]).optional(),
        estado: z.enum(["pendiente", "en_progreso", "completada", "cancelada"]).optional(),
      },
    },
    async (args) => {
      try {
        const { expedienteId, ...body } = args;
        return jsonResult(await api.post<unknown>(subPath(expedienteId, "tareas"), body));
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_tareas_update",
    {
      description: "Actualiza tarea (ej. completada). PATCH …/tareas/:id",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        tareaId: z.string().uuid(),
        titulo: z.string().min(1).max(300).optional(),
        descripcion: z.string().optional(),
        fechaVencimiento: ymd.optional(),
        prioridad: z.enum(["alta", "media", "baja"]).optional(),
        estado: z.enum(["pendiente", "en_progreso", "completada", "cancelada"]).optional(),
      },
    },
    async (args) => {
      try {
        const { expedienteId, tareaId, ...body } = args;
        return jsonResult(
          await api.patch<unknown>(subPath(expedienteId, "tareas", `/${tareaId}`), body),
        );
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_tareas_delete",
    {
      description: "Elimina una tarea. DELETE …/tareas/:id",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        tareaId: z.string().uuid(),
      },
    },
    async (args) => {
      try {
        await api.delete<unknown>(subPath(args.expedienteId, "tareas", `/${args.tareaId}`));
        return jsonResult({ ok: true, id: args.tareaId });
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_alertas_list",
    {
      description: "Lista alarmas de un expediente. GET …/alertas",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        estado: z.enum(["pendiente", "resuelta", "descartada"]).optional(),
        prioridad: z.enum(["alta", "media", "baja"]).optional(),
        venceAntesDe: ymd.optional().describe("Solo alertas que vencen en o antes de esta fecha"),
        ...pageLimit,
      },
    },
    async (args) => {
      try {
        const qs = new URLSearchParams();
        if (args.estado) qs.set("estado", args.estado);
        if (args.prioridad) qs.set("prioridad", args.prioridad);
        if (args.venceAntesDe) qs.set("venceAntesDe", args.venceAntesDe);
        if (args.page) qs.set("page", String(args.page));
        if (args.limit) qs.set("limit", String(args.limit));
        const q = qs.toString();
        return jsonResult(
          await api.get<unknown>(`${subPath(args.expedienteId, "alertas")}${q ? `?${q}` : ""}`),
        );
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_alertas_create",
    {
      description: "Crea alarma/recordatorio en un expediente. POST …/alertas",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        titulo: z.string().min(1).max(300),
        fechaVencimiento: ymd,
        descripcion: z.string().optional(),
        prioridad: z.enum(["alta", "media", "baja"]).optional(),
        estado: z.enum(["pendiente", "resuelta", "descartada"]).optional(),
      },
    },
    async (args) => {
      try {
        const { expedienteId, ...body } = args;
        return jsonResult(await api.post<unknown>(subPath(expedienteId, "alertas"), body));
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_alertas_update",
    {
      description: "Actualiza alarma (ej. resuelta). PATCH …/alertas/:id",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        alertaId: z.string().uuid(),
        titulo: z.string().min(1).max(300).optional(),
        descripcion: z.string().optional(),
        fechaVencimiento: ymd.optional(),
        prioridad: z.enum(["alta", "media", "baja"]).optional(),
        estado: z.enum(["pendiente", "resuelta", "descartada"]).optional(),
      },
    },
    async (args) => {
      try {
        const { expedienteId, alertaId, ...body } = args;
        return jsonResult(
          await api.patch<unknown>(subPath(expedienteId, "alertas", `/${alertaId}`), body),
        );
      } catch (e) {
        return toolError(e);
      }
    },
  );

  server.registerTool(
    "zyta_expedientes_alertas_delete",
    {
      description: "Elimina una alarma. DELETE …/alertas/:id",
      inputSchema: {
        expedienteId: expedienteIdSchema,
        alertaId: z.string().uuid(),
      },
    },
    async (args) => {
      try {
        await api.delete<unknown>(subPath(args.expedienteId, "alertas", `/${args.alertaId}`));
        return jsonResult({ ok: true, id: args.alertaId });
      } catch (e) {
        return toolError(e);
      }
    },
  );
}
