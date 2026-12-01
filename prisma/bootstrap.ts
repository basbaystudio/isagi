/**
 * Dağıtım (deploy) sırasında çalışır: veritabanı BOŞSA demo verisini yükler, doluysa hiçbir şey yapmaz.
 * Böylece her yeni dağıtımda gerçek veriler korunur.
 */
import { PrismaClient } from "@prisma/client";
import { execSync } from "node:child_process";

const db = new PrismaClient();
(async () => {
  const users = await db.user.count();
  await db.$disconnect();
  if (users > 0) {
    console.log(`[bootstrap] Veritabanında ${users} kullanıcı var; temel demo verisi yeniden yüklenmedi.`);
    // Ek demo kayıtları (eksikse eklenir, varsa atlanır)
    execSync("tsx prisma/demo-extra.ts", { stdio: "inherit", env: process.env });
    return;
  }
  if (!process.env.SUPER_ADMIN_PASSWORD) {
    console.log("[bootstrap] SUPER_ADMIN_PASSWORD tanımlı değil; demo verisi yüklenmedi.");
    return;
  }
  console.log("[bootstrap] Boş veritabanı: demo verisi yükleniyor…");
  execSync("tsx prisma/seed.ts", { stdio: "inherit", env: { ...process.env, SEED_ALLOW: "1" } });
  execSync("tsx prisma/demo-extra.ts", { stdio: "inherit", env: process.env });
})().catch((e) => {
  console.error("[bootstrap] hata", e);
  process.exit(1);
});
