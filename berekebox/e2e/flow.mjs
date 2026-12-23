// Clicks through buyer, venue and admin on a phone-sized screen with on-device demo data.
// Usage: BASE=http://localhost:3000 SHOTS=/some/dir node e2e/flow.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire("/")(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE ?? "http://localhost:3000";
const browser = await chromium.launch();
const errors = [];
async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", timezoneId: "Asia/Seoul", ...opts });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date("2026-12-22T12:45:00Z") }); // 18:45 in Bishkek
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/tile|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  return page;
}
const shot = async (p, n, full) => process.env.SHOTS && (await p.waitForTimeout(400), await p.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: full }));

async function buyer() {
const p = await open();
await p.goto(`${BASE}/ru`);
await shot(p, "01-welcome");
await p.getByRole("button", { name: "Показать боксы" }).click();
await p.getByText("Все боксы").waitFor();
await shot(p, "02-home");
await p.getByRole("button", { name: "Установить приложение" }).click();
await p.getByText("Откройте меню браузера").waitFor();
await p.getByRole("button", { name: "Закрыть" }).last().click();
await p.evaluate(() => dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => { window.asked = true; }, userChoice: Promise.resolve({ outcome: "accepted" }) })));
await p.getByRole("button", { name: "Установить приложение" }).click();
assert.ok(await p.evaluate(() => window.asked), "the browser's install dialog was not opened");
await p.getByRole("button", { name: "Карта" }).click();
await p.locator(".pin").first().click();
await shot(p, "03-map");
await p.getByRole("button", { name: "Список" }).click();
await p.getByRole("link", { name: /Кондитерская «Пахлава»/ }).first().click();
await p.getByText("Что может быть внутри").waitFor();
await shot(p, "04-box", true);
await p.getByRole("button", { name: "В любимые" }).click();
await p.getByRole("button", { name: /Забронировать/ }).click();
await p.getByRole("button", { name: /Оплатить/ }).click();
await p.getByText("Введите номер целиком").first().waitFor();
await p.getByLabel("Ваше имя").fill("Тест");
await p.getByLabel("Телефон").fill("0555 123 456");
await shot(p, "05-checkout");
await p.getByRole("button", { name: "Оплатить 250 сом" }).click();
await p.getByRole("button", { name: "Имитировать оплату" }).click();
await p.getByText("Назовите код на кассе").waitFor();
await shot(p, "06-ticket");
await p.getByRole("button", { name: "Отменить бронь" }).click();
await p.getByRole("dialog").getByRole("button", { name: "Отменить бронь" }).click();
await p.getByText("Возврат оформляется").waitFor();
await p.goto(`${BASE}/ru/orders`);
await p.getByText("Прошлые").waitFor();
await shot(p, "07-orders");
await p.goto(`${BASE}/ru`);
await p.getByRole("button", { name: "Любимые" }).click();
await p.getByText("Ош-Палоо").waitFor({ state: "detached" });
await p.getByText("Кондитерская «Пахлава»").first().waitFor();
await p.goto(`${BASE}/ru/box/b7`);
await p.getByText("Годен до 24.12").waitFor();
await shot(p, "08a-item");
await p.getByRole("button", { name: /Забронировать/ }).click();
await p.getByRole("button", { name: /Оплатить/ }).click();
await p.getByRole("button", { name: "Имитировать оплату" }).click();
await p.getByText("Ждём, когда заведение").waitFor();
await p.getByRole("button", { name: "Мне не выдали бокс" }).click();
await p.getByRole("dialog").getByRole("textbox").fill("Закрыто");
await p.getByRole("button", { name: "Отправить" }).click();
await p.getByText("Разбираемся").waitFor();
await shot(p, "08b-problem");
await p.goto(`${BASE}/ru/admin`);
await p.getByText("Закрыто").waitFor();
await p.getByRole("button", { name: "Вернуть деньги" }).click();
await p.getByRole("button", { name: "Возврат сделан" }).first().waitFor();
await p.goto(`${BASE}/ru/profile`);
await shot(p, "08-profile", true);
}

async function venueAndAdmin() {
const p = await open();
await p.goto(`${BASE}/ru/partner`);
await p.waitForTimeout(500);
await shot(p, "09-join", true);
await p.goto(`${BASE}/ru/partner/app`);
await p.getByRole("button", { name: /Выставить как вчера/ }).click();
await p.getByText("Забронировано 0 из 6").waitFor();
await shot(p, "10-desk");
await p.getByRole("button", { name: "Новый бокс" }).click();
await shot(p, "11-newbox");
await p.getByRole("button", { name: "Конкретный товар" }).click();
await p.getByLabel("Что продаёте").fill("Кефир 2,5%");
await p.getByLabel("Годен до").fill("2026-12-23");
await p.getByLabel("Цена для покупателя").fill("80");
await p.getByLabel("Обычная цена").fill("90");
await p.getByRole("button", { name: "Выставить", exact: true }).click();
await p.getByText("Скидка должна быть").waitFor();
await p.getByLabel("Обычная цена").fill("120");
assert.ok(await p.evaluate(() => document.querySelector("dialog[open]").getBoundingClientRect().top) >= 0, "sheet runs off the top");
await shot(p, "11b-newitem");
await p.getByRole("button", { name: "Выставить", exact: true }).click();
await p.getByText("Кефир 2,5%").first().waitFor();
await p.getByRole("tab", { name: /Брони/ }).click();
await p.getByLabel("Введите код покупателя").fill("0000");
await p.getByRole("button", { name: "Выдать", exact: true }).click();
await p.getByText("Код не найден").waitFor();
await p.getByLabel("Введите код покупателя").fill("4821");
await p.getByRole("button", { name: "Выдать", exact: true }).click();
await p.getByText("Выдано: Айгерим").waitFor();
await p.getByRole("button", { name: "Не можем выдать" }).first().click();
await p.getByRole("dialog").getByRole("button", { name: "Отменить бронь" }).click();
await p.getByText("Отменён").waitFor();
await shot(p, "12-bookings");
await p.getByRole("tab", { name: "Выплаты" }).click();
await p.getByRole("button", { name: "Создать ссылку" }).click();
await p.getByRole("button", { name: "Скопировать" }).waitFor();
await p.getByRole("button", { name: "Закрыть" }).click();
await shot(p, "12b-money", true);
await p.goto(`${BASE}/ru/admin`);
await p.getByRole("button", { name: "Одобрить" }).click();
await p.getByText("Ссылка на кабинет").waitFor();
await p.getByRole("button", { name: "Закрыть" }).click();
await shot(p, "13-admin");
}

async function delivery() {
const p = await open({ permissions: ["geolocation"], geolocation: { latitude: 40.52, longitude: 72.8 } });
await p.goto(`${BASE}/ru/terms`);
await p.evaluate(() => localStorage.setItem("bb:welcomed", "1"));
await p.goto(`${BASE}/ru/box/b1`);
await p.getByRole("button", { name: /Забронировать/ }).click();
await p.getByRole("button", { name: "Доставка" }).click();
await p.getByLabel("Ваше имя").fill("Курьерова");
await p.getByLabel("Телефон").fill("0555 777 888");
await p.getByRole("button", { name: "Узнать цену доставки" }).click();
await p.getByText("Проверьте выделенные поля").waitFor();
await p.getByLabel("Адрес доставки").fill("ул. Масалиева, 10");
await p.getByRole("button", { name: "Я сейчас здесь" }).click();
await p.locator(".leaflet-interactive").waitFor();
await p.getByRole("button", { name: "Узнать цену доставки" }).click();
await p.getByText(/Доставка: \d+ сом/).waitFor();
await shot(p, "40-delivery");
await p.getByRole("button", { name: /Оплатить/ }).scrollIntoViewIfNeeded();
await shot(p, "41-delivery-sum");
await p.getByRole("button", { name: /Оплатить/ }).click();
await p.getByRole("button", { name: "Имитировать оплату" }).click();
await p.getByRole("status").getByText("Заведение собирает бокс").waitFor();
await shot(p, "42-ticket-delivery");
const ticket = p.url();
await p.goto(`${BASE}/ru/partner/app`);
await p.getByRole("tab", { name: /Брони/ }).click();
await p.getByRole("button", { name: "Собрано, вызвать курьера" }).click();
await p.getByText("Ищем курьера").waitFor();
await shot(p, "43-desk-delivery");
await p.clock.fastForward(40_000);
await p.goto(ticket);
await p.getByRole("status").getByText("Курьер едет к вам").waitFor();
await p.clock.fastForward(40_000);
await p.reload();
await p.getByRole("heading", { name: "Доставлено" }).waitFor();
await p.getByText("Как вам бокс?").waitFor();
await shot(p, "44-delivered");
await p.goto(`${BASE}/ru/admin`);
await p.getByText("Запуск", { exact: true }).scrollIntoViewIfNeeded();
await shot(p, "45-launch", true);
}

// Transfer to the platform's own QR code, checked by the admin. Demo data lives in one browser context.
async function transfer() {
  const p = await open();
  const png = Buffer.from(await (await import("qr")).default("https://bank.example/qr/#0002010102", "gif", { scale: 8 }));
  await p.goto(`${BASE}/ru/admin`);
  await p.evaluate(() => { localStorage.setItem("bb:welcomed", "1"); localStorage.setItem("bb:city", "osh"); });
  await p.getByLabel("Скриншот QR из приложения банка").setInputFiles({ name: "qr.gif", mimeType: "image/gif", buffer: png });
  await p.getByLabel("Номер телефона в MBank").fill("0700 000 999");
  await p.getByLabel("Имя получателя в банке").fill("Тест Т.");
  await p.getByRole("button", { name: "Перевод мне" }).click();
  await p.getByRole("button", { name: "Сохранить", exact: true }).click();
  await p.getByRole("button", { name: "Сохранено" }).waitFor();
  await shot(p, "50-launch-qr", true);
  for (const ok of [true, false]) {
    await p.goto(`${BASE}/ru/box/b1`);
    await p.getByRole("button", { name: /Забронировать/ }).click();
    await p.getByLabel("Ваше имя").fill("Айгерим");
    await p.getByLabel("Телефон").fill("0555 123 45" + (ok ? 6 : 7));
    await p.getByRole("button", { name: /Оплатить/ }).click();
    await p.getByText("Получатель: Тест Т.").waitFor();
    assert.equal(await p.getByRole("link", { name: "Открыть в приложении банка" }).getAttribute("href"), "https://bank.example/qr/#0002010102");
    await p.getByText("+996 700 000 999").waitFor();
    if (ok) await shot(p, "51-qr-pay");
    await p.getByLabel("Имя отправителя в банке").fill("Айгерим К.");
    await p.getByRole("button", { name: "Я оплатил(а)" }).click();
    await p.waitForURL(/orders/);
    await p.getByText("Проверяем перевод", { exact: true }).waitFor();
    if (ok) await shot(p, "52-qr-checking");
    const ticket = p.url();
    await p.goto(`${BASE}/ru/admin`);
    await p.getByText(/Айгерим К\./).waitFor();
    if (ok) await shot(p, "53-qr-admin");
    await p.getByRole("button", { name: ok ? "Деньги пришли" : "Перевода нет" }).click();
    await p.getByText("Новых переводов нет").waitFor();
    await p.goto(ticket);
    await p.getByText(ok ? "Назовите код на кассе" : "Перевод не найден").waitFor();
  }
  await p.goto(`${BASE}/ru/partner/app`);
  await p.getByRole("tab", { name: "Выплаты" }).click();
  await p.getByText("Ваш баланс").waitFor();
  await shot(p, "54-balance");
}

async function iphone() {
  const p = await open({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" });
  await p.goto(`${BASE}/ru/profile`);
  await p.evaluate(() => localStorage.setItem("bb:welcomed", "1"));
  await p.reload();
  await shot(p, "60-profile-install");
  await p.getByRole("button", { name: "Установить приложение" }).click();
  await p.getByText("На экран «Домой»").waitFor();
  await shot(p, "61-install-ios");
}

async function language(l) {
  const p = await open();
  await p.goto(`${BASE}/${l}`);
  await p.evaluate(() => localStorage.setItem("bb:welcomed", "1"));
  for (const path of ["", "/profile", "/partner/app", "/box/b1", "/admin", "/terms"]) {
    await p.goto(`${BASE}/${l}${path}`);
    await p.waitForTimeout(500);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 0, `${l}${path} overflows by ${over}px`);
    if (path === "" || path === "/box/b1") await shot(p, `20-${l}${path.replaceAll("/", "-")}`);
  }
}

async function desktop() {
const d = await open({ viewport: { width: 1360, height: 850 }, colorScheme: "dark" });
await d.goto(`${BASE}/en`);
await d.getByRole("button", { name: "Show boxes" }).click();
await d.getByText("All boxes").waitFor();
await shot(d, "30-desktop-dark");
}

await Promise.all([buyer(), venueAndAdmin(), delivery(), transfer(), iphone(), language("ky"), language("uz"), language("en"), desktop()]);
await browser.close();
assert.deepEqual([...new Set(errors)], []);
console.log("flow ok");
