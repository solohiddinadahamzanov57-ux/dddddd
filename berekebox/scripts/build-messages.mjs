// messages/*.json are generated from messages.tsv so that a translator sees all four languages side by side.
import { readFileSync, writeFileSync } from "node:fs";
const dir = new URL("../", import.meta.url);
const out = { ru: {}, ky: {}, uz: {}, en: {} };
for (const line of readFileSync(new URL("scripts/messages.tsv", dir), "utf8").trim().split("\n")) {
  const [key, ...cells] = line.split("|");
  if (cells.length !== 4 || cells.some((c) => !c.trim())) throw new Error(`Bad row: ${line}`);
  const [ns, name] = key.split(/\.(.*)/s);
  Object.keys(out).forEach((l, i) => {
    out[l][ns] ??= {};
    if (name in out[l][ns]) throw new Error(`Duplicate key: ${key}`);
    out[l][ns][name] = cells[i].replaceAll("'", "’");
  });
}
for (const l in out) writeFileSync(new URL(`messages/${l}.json`, dir), JSON.stringify(out[l], null, 2) + "\n");
