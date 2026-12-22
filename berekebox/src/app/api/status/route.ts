import { rpc } from "@/lib/api/supabase";
import { finik } from "@/lib/server/finik";
import { serverSecret } from "@/lib/server/http";
import { yandexReady } from "@/lib/server/yandex";

export const dynamic = "force-dynamic";

/** Which services have their keys, for the admin's launch checklist. Never the keys. */
export async function GET() {
  const server = await rpc<boolean>("server_ping", { p_secret: serverSecret() }).catch(() => false);
  return Response.json({ server, finik: finik()?.env ?? null, yandex: yandexReady() });
}
