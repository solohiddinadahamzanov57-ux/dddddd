import test from "node:test";
import assert from "node:assert/strict";
import { advance, stateOf, type Job, type Step } from "./yandex.ts";

const job: Job = { id: "o1", try: 1, claimId: null, state: "searching", track: null, since: new Date().toISOString(), mode: "on", fee: 150, qty: 2, amount: 200, name: "Айгерим", phone: "+996700000001", support: "+996700000009", to: { address: "ул. Дом, 5", note: "кв. 3", lat: 40.5, lng: 72.8 }, venue: { name: "Нан", phone: "+996555000001", address: "ул. Тест, 1", lat: 40.51, lng: 72.81 } };
/** Answers calls in order; each entry is [part of the path, status, body]. */
function fake(script: [string, number, object][]) {
  const seen: { url: string; body: any }[] = [];
  globalThis.fetch = (async (url: string, o: RequestInit) => {
    const [part, status, body] = script.shift() ?? assert.fail(`unexpected call ${url}`);
    assert.ok(url.includes(part), `${url} is not ${part}`);
    seen.push({ url, body: o.body && JSON.parse(o.body as string) });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return seen;
}
const ready = (price: string) => ({ status: "ready_for_approval", version: 3, pricing: { currency: "KGS", offer: { price } } });
async function run(j: Job, script: [string, number, object][]) {
  const seen = fake(script);
  const saved: Step[] = [];
  const step = await advance(j, async (s) => void saved.push(s), 0);
  assert.equal(script.length, 0, "every expected call was made");
  return { seen, saved, step };
}
console.error = () => {};

test("creates, waits for the estimate and confirms", async () => {
  const { seen, saved, step } = await run(job, [["claims/create?request_id=o1-1", 200, { id: "c1" }], ["claims/info?claim_id=c1", 200, { status: "estimating" }], ["claims/info", 200, ready("140.0")], ["claims/accept?claim_id=c1", 200, {}]]);
  assert.deepEqual(saved, [{ state: "searching", claim: "c1" }]);
  assert.deepEqual(step, { state: "searching", cost: 140 });
  assert.deepEqual(seen[0].body.route_points[0].address.coordinates, [72.81, 40.51], "longitude first");
  assert.equal(seen[0].body.items[0].cost_value, "100.00");
  assert.deepEqual(seen[3].body, { version: 3 });
});
test("does not confirm a ride far above the quoted price", async () => {
  const { step } = await run({ ...job, claimId: "c1" }, [["claims/info", 200, ready("400")]]);
  assert.equal(step.state, "failed");
});
test("a server error is retried later, a refusal is final", async () => {
  assert.equal((await run(job, [["claims/create", 500, {}]])).step.state, "searching");
  assert.equal((await run(job, [["claims/create", 400, { code: "bad" }]])).step.state, "failed");
  assert.equal((await run({ ...job, claimId: "c1", state: "on_way" }, [["claims/info", 500, {}]])).step.state, "on_way");
});
test("adds the tracking link once a courier is found", async () => {
  const { step } = await run({ ...job, claimId: "c1" }, [["claims/info", 200, { status: "pickuped", pricing: { final_price: "145" } }], ["claims/tracking-links", 200, { route_points: [{ type: "source", sharing_link: "a" }, { type: "destination", sharing_link: "https://t/b" }] }]]);
  assert.deepEqual(step, { state: "on_way", cost: 145, track: "https://t/b", error: undefined });
});
test("every status has a meaning", () => {
  assert.equal(stateOf("performer_not_found"), "failed");
  assert.equal(stateOf("returning"), "returned");
  assert.equal(stateOf("performer_draft"), "searching");
});
