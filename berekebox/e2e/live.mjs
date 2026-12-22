// The whole journey against the real database: buyer, owner, cashier and admin on separate phones.
// Needs payment mode "test", demo venues and an admin secret. Leaves test orders behind (going live removes them).
// Usage: BASE=... ADMIN_FILE=/path/to/secret [SHARE=<vercel share url>] node e2e/live.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire("/")(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE ?? "http://localhost:3000";
const admin = readFileSync(process.env.ADMIN_FILE, "utf8").trim();
const browser = await chromium.launch();
const errors = [];
async function phone(label) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(`${label}: ${e}`));
  if (process.env.SHARE) await p.goto(process.env.SHARE);
  await p.goto(`${BASE}/ru/terms`);
  await p.evaluate(() => { localStorage.setItem("bb:welcomed", "1"); localStorage.setItem("bb:city", "osh"); });
  return p;
}
const step = (s) => console.log("ok", s);
const VENUE = process.env.VENUE ?? "Маркет «Береке»";

const boss = await phone("admin");
await boss.goto(`${BASE}/ru/admin#${admin}`);
await boss.getByText("Ваша комиссия").waitFor();
assert.ok(!boss.url().includes(admin), "secret stays in the address bar");
await boss.locator("li", { hasText: VENUE }).getByRole("button", { name: "Новая ссылка" }).click();
const ownerLink = (await boss.locator("dialog p").first().textContent()).trim();
step("admin issues venue link");

const owner = await phone("owner");
await owner.goto(ownerLink);
await owner.getByRole("heading", { name: VENUE }).waitFor();
await owner.getByRole("button", { name: "Новый бокс" }).click();
await owner.getByRole("button", { name: "Конкретный товар" }).click();
const name = `Проба ${Date.now() % 100000}`;
await owner.getByLabel("Что продаёте").fill(name);
await owner.getByLabel("Годен до").fill(new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10));
await owner.getByLabel("Цена для покупателя").fill("80");
await owner.getByLabel("Обычная цена").fill("120");
for (let i = 0; i < 2; i++) await owner.getByRole("dialog").getByRole("button", { name: "+1" }).click();
const selects = owner.locator("dialog select");
await selects.nth(0).selectOption("06:00");
await selects.nth(1).selectOption("23:30");
await owner.getByRole("button", { name: "Выставить", exact: true }).click();
await owner.getByText(name).first().waitFor();
await owner.getByRole("tab", { name: "Выплаты" }).click();
await owner.getByRole("button", { name: "Создать ссылку" }).click();
await owner.getByRole("button", { name: "Скопировать" }).waitFor();
const cashierLink = (await owner.locator("dialog p").first().textContent()).trim();
await owner.goto(`${BASE}/ru/terms`); // an open desk would mark bookings as seen
step("owner publishes a product and makes a cashier link");

const buyer = await phone("buyer");
await buyer.goto(`${BASE}/ru`);
await buyer.getByRole("searchbox").fill(name);
await buyer.getByRole("link", { name: new RegExp(name) }).first().click();
await buyer.getByText("Годен до").waitFor();
async function book() {
  await buyer.getByRole("button", { name: /Забронировать/ }).click();
  await buyer.getByLabel("Ваше имя").fill("Проверка");
  await buyer.getByLabel("Телефон").fill("0999 000 000");
  await buyer.getByRole("button", { name: /Оплатить/ }).click();
  await buyer.getByRole("button", { name: "Имитировать оплату" }).click();
  await buyer.getByText("Назовите код на кассе").waitFor();
}
const boxUrl = buyer.url();
await book();
await buyer.getByText("Ждём, когда заведение").waitFor();
const code = (await buyer.locator(".ticket").textContent()).match(/\d{4}/)[0];
step("buyer books and pays (test)");

const till = await phone("cashier");
await till.goto(cashierLink);
await till.getByLabel("Введите код покупателя").waitFor();
assert.equal(await till.getByRole("tab").count(), 0, "cashier has no tabs");
await buyer.reload();
await buyer.getByText("Заведение видит вашу бронь").waitFor();
await till.getByLabel("Введите код покупателя").fill(code);
await till.getByRole("button", { name: "Выдать", exact: true }).click();
await till.getByText("Выдано: Проверка").waitFor();
await buyer.reload();
await buyer.getByRole("button", { name: "5/5" }).click();
await buyer.getByRole("button", { name: "Отправить оценку" }).click();
await buyer.getByText("Спасибо за оценку").waitFor();
await buyer.goto(`${BASE}/ru/orders`);
await buyer.getByText("Вы сэкономили 40 сом").waitFor();
step("cashier hands over, buyer rates");

async function deliver() {
const [eater, desk] = await Promise.all([phone("delivery"), phone("desk")]);
await desk.goto(cashierLink);
await eater.goto(boxUrl);
await eater.getByRole("button", { name: /Забронировать/ }).click();
await eater.getByRole("button", { name: "Доставка" }).click();
await eater.getByLabel("Ваше имя").fill("Проверка");
await eater.getByLabel("Телефон").fill("0999 000 001");
await eater.getByLabel("Адрес доставки").fill("ул. Проверочная, 1");
await eater.locator(".leaflet-container").click({ position: { x: 60, y: 60 } });
await eater.getByRole("button", { name: "Узнать цену доставки" }).click();
await eater.getByText(/Доставка: \d+ сом/).waitFor();
await eater.getByRole("button", { name: /Оплатить/ }).click();
await eater.getByRole("button", { name: "Имитировать оплату" }).click();
await eater.getByRole("status").getByText("Заведение собирает бокс").waitFor();
await desk.reload();
assert.ok(!(await desk.locator("main").textContent()).includes("Проверочная"), "the venue sees the buyer's address");
await desk.getByRole("button", { name: "Собрано, вызвать курьера" }).click();
await desk.getByText("Ищем курьера").waitFor();
await eater.reload();
await eater.getByRole("status").getByText("Доставлено").waitFor({ timeout: 110_000 });
step("delivery is quoted, called by the cashier and tracked to the door (simulated)");
}
const delivered = deliver();
delivered.catch(() => {}); // awaited at the end

await buyer.goto(boxUrl);
await book();
await buyer.getByRole("button", { name: "Мне не выдали бокс" }).click();
await buyer.getByRole("dialog").getByRole("textbox").fill(`Жалоба ${name}`);
await buyer.getByRole("button", { name: "Отправить" }).click();
await buyer.getByText("Разбираемся").waitFor();
await boss.goto(`${BASE}/ru/admin`);
await boss.locator("li", { hasText: `Жалоба ${name}` }).getByRole("button", { name: "Вернуть деньги" }).click();
await boss.getByText(`Жалоба ${name}`).waitFor({ state: "detached" });
await buyer.reload();
await buyer.getByText("Возврат оформляется").waitFor();
step("complaint reaches admin and is refunded");

await delivered;

await owner.goto(`${BASE}/ru/partner/app`);
await owner.locator("article", { hasText: name }).getByRole("button", { name: "Снять с продажи" }).click();
await owner.locator("article", { hasText: name }).getByRole("button").waitFor({ state: "detached" });
await browser.close();
assert.deepEqual(errors, []);
console.log("live ok");
