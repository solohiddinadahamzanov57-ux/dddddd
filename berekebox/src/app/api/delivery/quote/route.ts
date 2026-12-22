import { rpc } from "@/lib/api/supabase";
import { distanceKm } from "@/lib/cities";
import { feeFor, MAX_KM, simFee } from "@/lib/delivery";
import { answer, serverSecret } from "@/lib/server/http";
import { price } from "@/lib/server/yandex";
import { ApiError } from "@/lib/types";

export async function POST(req: Request) {
  return answer(async () => {
    const b = await req.json();
    const to = { lat: Number(b.lat), lng: Number(b.lng), address: String(b.address ?? "").trim().slice(0, 160), note: String(b.note ?? "").trim().slice(0, 160) };
    if (to.address.length < 4 || !Number.isFinite(to.lat) || !Number.isFinite(to.lng)) throw new ApiError("bad_input");
    const p_secret = serverSecret();
    const from = await rpc<{ mode: string; lat: number; lng: number; address: string; city: string }>("server_quote_start", { p_secret, p_box: b.boxId, p_ip: req.headers.get("x-real-ip") ?? "" });
    const km = distanceKm(from, to);
    if (km > MAX_KM) throw new ApiError("too_far");
    let fee: number;
    try {
      fee = from.mode === "on" ? feeFor(await price(from, to)) : simFee(km);
    } catch (e) {
      console.error("quote", e);
      throw new ApiError("no_delivery");
    }
    return { id: await rpc<string>("server_quote_save", { p_secret, p_box: b.boxId, p_delivery: to, p_fee: fee }), fee };
  });
}
