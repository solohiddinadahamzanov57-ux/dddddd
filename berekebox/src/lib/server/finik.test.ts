import test from "node:test";
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { canonical, createPayment, verify } from "./finik.ts";

// The signed example from Finik's own webhook documentation.
const body = { fields: { amount: 1, webhook_url: "https://huntpro.kg/finik-callback", paymentId: "141fc797-0366-480e-8ba7-2982632b2b2c", success_redirect_url: "https://api.acquiring.averspay.kg/v1/redirect?paymentId=141fc797-0366-480e-8ba7-2982632b2b2c&clientId=1295102413&status=succeeded", name: "HuntPro", qrTransactionId: "aaa76e79-f808-4ac5-b88e-76a9b4055832" }, amount: 1, transactionDate: 1781697937466, clientId: "25c1aabe-fc4a-4968-85d9-90600466e9a5", id: "320259584_aaa76e79-f808-4ac5-b88e-76a9b4055832_DEBIT", status: "succeeded", transactionId: "141fc797-0366-480e-8ba7-2982632b2b2c", data: { accountId: "8d4e1d11-e50c-4278-a5e2-4e55de196c6a", description: "Order 2606", webhookUrl: "https://huntpro.kg/finik-callback", name_en: "HuntPro" } };
const signature = "jS1a8HW4BTIea8iCmoW/EF7FXUA0JSsHe/kSRBfCYdxFwvyrMe0SOfU9pAKzOOO0bIsa9FW+WqAzqxExHjcscmG8k/vwgB+dCMcM04K91vTL6eZAVOE/Hcx2iALNZnG6UVnP/jnUt8MjK+xwBhamwFktxdUovf+cVFZ2io10RAT1pOEIHtZceXbQeg7XlhcPuTAKmOuF1B4gGoksRtGglGwwyvYaa9ml8OPMP3uoCaauYqT0aUKLTNsJdFfO0Q3Dvsy9uyWvuVa5t6adbIm+SHlbz9VGSZ2xrwgETUBVj86dfA3oiAgERLKhQTBSMTxRYlUKhPVHGfR3kjAhD3g4JQ==";
const check = (b: object) => (["beta", "prod"] as const).map((env) => verify(canonical("/finik-callback", "huntpro.kg", { "x-api-timestamp": "1781763261255" }, b), signature, env));

test("Finik's documented webhook signature is accepted by one of its keys", () => assert.ok(check(body).includes(true), String(check(body))));
test("a changed amount is not", () => assert.deepEqual(check({ ...body, amount: 100 }), [false, false]));
test("a payment request is signed over exactly what is sent", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  Object.assign(process.env, { FINIK_API_KEY: "k", FINIK_ACCOUNT_ID: "acc", FINIK_PRIVATE_KEY: privateKey.replaceAll("\n", "\\n") });
  let sent: { url: string; init: RequestInit } | undefined;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent = { url, init };
    return new Response(null, { status: 302, headers: { location: "https://qr.finik/x" } });
  }) as typeof fetch;
  const url = await createPayment({ id: "p1", amount: 250, until: "2026-12-22T13:00:00Z", redirect: "https://a.b/ru/orders/back", webhook: "https://a.b/api/finik", lang: "ru", title: "Нан" });
  assert.equal(url, "https://qr.finik/x");
  assert.equal(sent!.url, "https://beta.api.acquiring.averspay.kg/v1/payment");
  const { signature, ...headers } = sent!.init.headers as Record<string, string>;
  const body = JSON.parse(sent!.init.body as string);
  assert.equal(body.Amount, 250);
  assert.ok(createVerify("SHA256").update(canonical("/v1/payment", "beta.api.acquiring.averspay.kg", headers, body)).verify(publicKey, signature, "base64"));
});
