import { createSign, createVerify } from "node:crypto";

/** Finik Web SDK, https://www.finik.kg/en/documentation/web-sdk/ . One request creates a payment page; a signed webhook confirms the money. */
type Env = "beta" | "prod";
const hosts: Record<Env, string> = { beta: "beta.api.acquiring.averspay.kg", prod: "api.acquiring.averspay.kg" };
/** Finik's public keys, from its documentation. */
const keys: Record<Env, string> = {
  prod: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuF/PUmhMPPidcMxhZBPb
BSGJoSphmCI+h6ru8fG8guAlcPMVlhs+ThTjw2LHABvciwtpj51ebJ4EqhlySPyT
hqSfXI6Jp5dPGJNDguxfocohaz98wvT+WAF86DEglZ8dEsfoumojFUy5sTOBdHEu
g94B4BbrJvjmBa1YIx9Azse4HFlWhzZoYPgyQpArhokeHOHIN2QFzJqeriANO+wV
aUMta2AhRVZHbfyJ36XPhGO6A5FYQWgjzkI65cxZs5LaNFmRx6pjnhjIeVKKgF99
4OoYCzhuR9QmWkPl7tL4Kd68qa/xHLz0Psnuhm0CStWOYUu3J7ZpzRK8GoEXRcr8
tQIDAQAB
-----END PUBLIC KEY-----`,
  beta: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwlrlKz/8gLWd1ARWGA/8
o3a3Qy8G+hPifyqiPosiTY6nCHovANMIJXk6DH4qAqqZeLu8pLGxudkPbv8dSyG7
F9PZEAryMPzjoB/9P/F6g0W46K/FHDtwTM3YIVvstbEbL19m8yddv/xCT9JPPJTb
LsSTVZq5zCqvKzpupwlGS3Q3oPyLAYe+ZUn4Bx2J1WQrBu3b08fNaR3E8pAkCK27
JqFnP0eFfa817VCtyVKcFHb5ij/D0eUP519Qr/pgn+gsoG63W4pPHN/pKwQUUiAy
uLSHqL5S2yu1dffyMcMVi9E/Q2HCTcez5OvOllgOtkNYHSv9pnrMRuws3u87+hNT
ZwIDAQAB
-----END PUBLIC KEY-----`,
};

export function finik() {
  const { FINIK_API_KEY: apiKey, FINIK_ACCOUNT_ID: accountId, FINIK_PRIVATE_KEY: pem } = process.env;
  if (!apiKey || !accountId || !pem) return null;
  // Settings pages often flatten line breaks.
  return { apiKey, accountId, privateKey: pem.replaceAll("\\n", "\n"), env: (process.env.FINIK_ENV === "prod" ? "prod" : "beta") as Env };
}

/** The exact text both sides sign: method, path, host and x-api-* headers, body with its top-level keys sorted. */
export function canonical(path: string, host: string, headers: Record<string, string>, body: object) {
  const api = Object.keys(headers).filter((k) => k.toLowerCase().startsWith("x-api-")).sort().map((k) => `${k.toLowerCase()}:${headers[k]}`);
  const sorted = Object.fromEntries(Object.entries(body).sort((a, b) => a[0].localeCompare(b[0])));
  return ["post", path, [`host:${host}`, ...api].join("&"), JSON.stringify(sorted)].join("\n");
}
export const verify = (text: string, signature: string, env: Env) => createVerify("SHA256").update(text).verify(keys[env], signature, "base64");

/** Returns the address of the payment page. */
export async function createPayment(p: { id: string; amount: number; until: string; redirect: string; webhook: string; lang: string; title: string }): Promise<string> {
  const c = finik();
  if (!c) throw new Error("Finik is not configured");
  const host = hosts[c.env];
  const body = {
    Amount: p.amount,
    CardType: "FINIK_QR",
    PaymentId: p.id,
    RedirectUrl: p.redirect,
    Lang: p.lang === "uz" ? "ru" : p.lang, // Finik has ky, ru and en
    Data: { accountId: c.accountId, name_en: "BerekeBox", webhookUrl: p.webhook, description: p.title, endDate: +new Date(p.until) },
  };
  const headers = { "x-api-key": c.apiKey, "x-api-timestamp": String(Date.now()) };
  const signature = createSign("SHA256").update(canonical("/v1/payment", host, headers, body)).sign(c.privateKey, "base64");
  const res = await fetch(`https://${host}/v1/payment`, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", ...headers, signature }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000) });
  const url = res.headers.get("location");
  if (res.status !== 302 || !url?.startsWith("https://")) throw new Error(`Finik ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return url;
}
