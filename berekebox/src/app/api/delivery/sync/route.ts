import { rpc } from "@/lib/api/supabase";
import { simState } from "@/lib/delivery";
import { answer, serverSecret } from "@/lib/server/http";
import { advance, type Job, type Step } from "@/lib/server/yandex";

export const maxDuration = 60;

/** Brings every running delivery up to date. Takes no input and reveals nothing, so pages, the database clock and Yandex may all call it. */
export async function POST() {
  return answer(async () => {
    const p_secret = serverSecret();
    const jobs = await rpc<Job[]>("server_deliveries", { p_secret });
    await Promise.all(jobs.map(async (j) => {
      const save = (s: Step) => rpc("server_delivery_set", { p_secret, p_order: j.id, p_try: j.try, p_state: s.state, p_claim: s.claim ?? null, p_track: s.track ?? null, p_cost: s.cost ? Math.round(s.cost) : null, p_error: s.error ?? null });
      await save(j.mode === "test" ? { state: simState(j.since) } : await advance(j, save)).catch((e) => console.error("delivery not saved", j.id, e));
    }));
    return { ok: true };
  });
}
