import { timingSafeEqual } from "node:crypto";
import { rpc } from "@/lib/api/supabase";

/** Telegram webhook: "/start <venue code>" connects a chat to a venue. The reply travels in the response, so no bot token is needed here. */
export async function POST(req: Request) {
  const secret = Buffer.from(process.env.TELEGRAM_WEBHOOK_SECRET ?? "");
  const given = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? "");
  if (!secret.length || secret.length !== given.length || !timingSafeEqual(secret, given)) return new Response(null, { status: 404 });
  const { message } = await req.json().catch(() => ({}));
  const code = /^\/start ([0-9a-f]{32})$/.exec(message?.text ?? "")?.[1];
  if (!code) return new Response(null);
  const name = await rpc<string | null>("telegram_link", { p_code: code, p_chat: message.chat.id }).catch(() => null);
  return Response.json({ method: "sendMessage", chat_id: message.chat.id, text: name ? `✅ ${name}` : "❌" });
}
