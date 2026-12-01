/**
 * Duman testi: verilen rolle giriş yapar, sayfaları gezer, HTTP/render hatalarını raporlar.
 * Kullanım: tsx tests/visit.ts <rol: buyer|supplier|admin|staff> <yol1> <yol2> ...
 */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000/isagi";
const creds = fs.readFileSync(".demo-credentials.txt", "utf8");
const find = (label: string) => {
  const line = creds.split("\n").find((l) => l.startsWith(label))!;
  const m = line.match(/:\s*(\S+)\s*\/\s*(\S+)/)!;
  return { email: m[1], password: m[2] };
};
const ROLES: Record<string, { label: string; login: string }> = {
  buyer: { label: "Alıcı firma", login: "/giris?tur=firma" },
  supplier: { label: "Tedarikçi        ", login: "/giris?tur=toptanci" },
  admin: { label: "Süper Admin", login: "/admin/giris" },
  staff: { label: "Admin personeli", login: "/admin/giris" },
};

export async function login(page: import("playwright").Page, role: string) {
  const r = ROLES[role];
  const c = find(r.label.trim());
  await page.goto(BASE + r.login);
  await page.fill('input[name="email"]', c.email);
  await page.fill('input[name="password"]', c.password);
  await Promise.all([page.waitForURL((u) => !u.pathname.includes("giris"), { timeout: 30000 }), page.click('button[type="submit"]')]);
}

async function main() {
  const [role, ...paths] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text().slice(0, 200)}`));
  await login(page, role);
  let fail = 0;
  for (const p of paths) {
    errors.length = 0;
    const res = await page.goto(BASE + p, { waitUntil: "networkidle" });
    const body = await page.locator("body").innerText();
    const bad = !res || res.status() >= 400 || body.includes("Bir hata oluştu") || body.includes("Unhandled Runtime Error") || body.includes("404");
    if (bad || errors.length) fail++;
    console.log(`${bad ? "✗" : errors.length ? "!" : "✓"} ${res?.status()} ${p}${errors.length ? "  " + errors.join(" | ") : ""}`);
    if (bad) console.log("   " + body.slice(0, 400).replace(/\n/g, " "));
  }
  await browser.close();
  process.exit(fail ? 1 : 0);
}
if (process.argv[1]?.endsWith("visit.ts")) main();
