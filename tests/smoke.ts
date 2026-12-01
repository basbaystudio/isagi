/**
 * Duman testi: her rol için kenar menüsündeki TÜM bağlantıları ve her listeden ilk detay sayfasını gezer;
 * HTTP hatası, hata ekranı veya tarayıcı konsol hatası olup olmadığını raporlar.
 * Çalıştırma: npm run test:smoke
 */
import { chromium } from "playwright";
import { login } from "./visit";

const BASE = process.env.BASE_URL || "http://localhost:3000/isagi";
const ORIGIN = new URL(BASE).origin;

async function main() {
  const browser = await chromium.launch();
  let fail = 0;
  let count = 0;
  for (const role of ["buyer", "supplier", "admin", "staff"]) {
    const page = await (await browser.newContext()).newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && !m.text().includes("favicon") && errors.push(m.text().slice(0, 160)));
    await login(page, role);
    const links = await page.locator('nav[aria-label="Panel menüsü"] a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
    const visited = new Set<string>();
    const queue = [...links];
    // Her menü sayfasından ilk detay bağlantısını da ekle
    for (const href of links) {
      const res = await page.goto(ORIGIN + href, { waitUntil: "load" });
      const dl = page.locator("main a.link[href*='/c']");
      const detail = (await dl.count()) ? await dl.first().getAttribute("href") : null;
      if (detail && !queue.includes(detail)) queue.push(detail);
      void res;
    }
    for (const href of queue) {
      if (visited.has(href)) continue;
      visited.add(href);
      errors.length = 0;
      const res = await page.goto(ORIGIN + href, { waitUntil: "load" });
      const text = await page.locator("main").innerText().catch(() => "");
      const bad = !res || res.status() >= 400 || text.includes("Bir hata oluştu") || page.url().includes("/giris");
      count++;
      if (process.env.VERBOSE) console.log(`  ${res?.status()} ${href}`);
      if (bad || errors.length) {
        fail++;
        console.log(`✗ [${role}] ${res?.status()} ${href} ${errors.join(" | ")}`);
      }
    }
    console.log(`✓ [${role}] ${visited.size} sayfa gezildi`);
  }
  await browser.close();
  console.log(`\nToplam ${count} sayfa, ${fail} hatalı`);
  process.exit(fail ? 1 : 0);
}
main();
