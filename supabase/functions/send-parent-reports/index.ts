// @ts-nocheck
// Edge Function: send-parent-reports (nov 2026)
// Envía a cada acudiente el informe de su hijo al terminar una Clase en Vivo.
//
// POST /functions/v1/send-parent-reports
//   body: { session_id, reports: [{ participant_id, html }] }
// Lo invoca el DOCENTE que dio la clase (live_sessions.host_id) o un admin,
// desde el informe de cierre (LiveHost → "📧 Enviar informe a padres").
//
// Seguridad: el cliente NUNCA elige destinatarios. Por cada participant_id el
// servidor comprueba que sea de esa sesión, toma su user_id y el correo del
// acudiente en student_guardians (lo carga el admin por Excel). El asunto
// también lo pone el servidor, con el nombre real del estudiante.
// Requiere el secret RESEND_API_KEY (el mismo de send-reminders).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const RESEND_URL = "https://api.resend.com/emails";
const MAX_REPORTS = 80;          // un curso grande; evita usos masivos
const MAX_HTML = 120_000;        // bytes por correo

Deno.serve(async (req) => {
  const H = corsHeaders(req);
  if (req.method === "OPTIONS") return ok(H);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization" }, 401, H);
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Not authenticated" }, 401, H);

  let body;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400, H); }
  const sessionId = body?.session_id;
  const reports = Array.isArray(body?.reports) ? body.reports : [];
  if (!sessionId || !reports.length) return json({ error: "Faltan session_id o reports" }, 400, H);
  if (reports.length > MAX_REPORTS) return json({ error: `Máximo ${MAX_REPORTS} informes por envío` }, 400, H);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // ¿Es quien dio la clase, o un admin?
  const [{ data: sess }, { data: prof }] = await Promise.all([
    admin.from("live_sessions").select("id, host_id, title, status").eq("id", sessionId).single(),
    admin.from("profiles").select("role").eq("id", user.id).single(),
  ]);
  if (!sess) return json({ error: "Sesión no encontrada" }, 404, H);
  if (sess.host_id !== user.id && prof?.role !== "admin") return json({ error: "Solo el docente de la clase puede enviar" }, 403, H);
  if (sess.status !== "ended") return json({ error: "La clase aún no ha terminado" }, 409, H);

  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) return json({ error: "RESEND_API_KEY not configured" }, 500, H);

  const ids = [...new Set(reports.map(r => r.participant_id).filter(Boolean))];
  const { data: parts } = await admin.from("live_participants")
    .select("id, user_id, nombre, apellido").eq("session_id", sessionId).in("id", ids);
  const byPart = Object.fromEntries((parts || []).map(p => [p.id, p]));
  const userIds = (parts || []).map(p => p.user_id).filter(Boolean);
  const { data: guardians } = userIds.length
    ? await admin.from("student_guardians").select("student_id, email, name").in("student_id", userIds)
    : { data: [] };
  const { data: profs } = userIds.length
    ? await admin.from("profiles").select("id, name").in("id", userIds)
    : { data: [] };
  const guardianOf = Object.fromEntries((guardians || []).map(g => [g.student_id, g]));
  const nameOf = Object.fromEntries((profs || []).map(p => [p.id, p.name]));

  let sent = 0;
  const sinCorreo: string[] = [], fallidos: string[] = [];
  for (const r of reports) {
    const p = byPart[r.participant_id];
    if (!p) continue;                                   // no es de esta sesión
    const nombre = (p.user_id && nameOf[p.user_id]) || [p.nombre, p.apellido].filter(Boolean).join(" ") || "Estudiante";
    const g = p.user_id ? guardianOf[p.user_id] : null;
    if (!g?.email) { sinCorreo.push(nombre); continue; }
    const html = String(r.html || "");
    if (!html || html.length > MAX_HTML) { fallidos.push(nombre); continue; }
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Experia CEINFES <noreply@ceinfes.com>",
        to: [g.email],
        subject: `Informe de la clase en vivo de ${nombre} — ${sess.title || "Experia"}`,
        html,
      }),
    });
    if (res.ok) sent++; else fallidos.push(nombre);
  }
  return json({ sent, sin_correo: sinCorreo, fallidos }, 200, H);
});

function ok(H: Record<string, string> = {}) { return new Response("ok", { headers: H }); }
function json(body: unknown, status = 200, H: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...H } });
}
// Allowlist de orígenes: producción + previews de Cloudflare Pages + dev local.
function allowOrigin(req: Request): string {
  const origin = req.headers.get("Origin") || "";
  const ok =
    origin === "https://experia-app.pages.dev" ||
    /^https:\/\/[a-z0-9-]+\.experia-app\.pages\.dev$/.test(origin) ||
    /^http:\/\/localhost:(5173|4173)$/.test(origin);
  return ok ? origin : "https://experia-app.pages.dev";
}
function corsHeaders(req: Request) {
  return {
    "Access-Control-Allow-Origin": allowOrigin(req),
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}
