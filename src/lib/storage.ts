import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type { FileVisibility } from "@prisma/client";
import { db } from "./db";
import { UserError } from "./errors";
import { withBase } from "./paths";

/**
 * Güvenli dosya depolama.
 * - Dosyalar public klasörü DIŞINDA saklanır, yalnızca /api/files/[id] üzerinden yetki kontrolüyle sunulur.
 * - Uzantıya değil dosya içeriğinin imzasına (magic bytes) göre tür doğrulanır.
 * - Dosya adları rastgele üretilir; kullanıcı dosya adı yalnızca görüntüleme için saklanır.
 * - SVG/HTML gibi betik içerebilecek türler kabul edilmez.
 * Üretimde STORAGE_DIR yerine S3 uyumlu bir nesne depolama kullanılabilir (bkz. docs/ARCHITECTURE.md).
 */

export const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || "./storage/uploads");

const SIGNATURES: { mime: string; ext: string; kind: "image" | "document"; test: (b: Buffer) => boolean }[] = [
  { mime: "image/jpeg", ext: "jpg", kind: "image", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", ext: "png", kind: "image", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/webp", ext: "webp", kind: "image", test: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  { mime: "application/pdf", ext: "pdf", kind: "document", test: (b) => b.subarray(0, 5).toString() === "%PDF-" },
];

const LIMITS = { image: 5 * 1024 * 1024, document: 10 * 1024 * 1024 };

export type UploadOpts = {
  purpose: "PRODUCT_IMAGE" | "COMPANY_LOGO" | "COMPANY_DOC" | "TENDER_ATTACHMENT" | "AD_CREATIVE";
  visibility: FileVisibility;
  ownerCompanyId: string | null;
  uploadedById: string;
  accept: ("image" | "document")[];
};

export function isFilled(f: FormDataEntryValue | null): f is File {
  return f instanceof File && f.size > 0 && !!f.name;
}

export async function saveUpload(file: File, opts: UploadOpts) {
  const buf = Buffer.from(await file.arrayBuffer());
  const sig = SIGNATURES.find((s) => s.test(buf));
  if (!sig || !opts.accept.includes(sig.kind)) {
    const allowed = opts.accept.map((a) => (a === "image" ? "JPG, PNG, WEBP" : "PDF")).join(", ");
    throw new UserError(`"${file.name}" desteklenmeyen bir dosya türü. İzin verilen türler: ${allowed}.`);
  }
  if (buf.length > LIMITS[sig.kind]) {
    throw new UserError(`"${file.name}" çok büyük. En fazla ${LIMITS[sig.kind] / 1024 / 1024} MB yükleyebilirsiniz.`);
  }
  const now = new Date();
  const rel = path.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${crypto.randomUUID()}.${sig.ext}`);
  const abs = path.join(STORAGE_DIR, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf, { mode: 0o640 });
  return db.storedFile.create({
    data: {
      ownerCompanyId: opts.ownerCompanyId,
      uploadedById: opts.uploadedById,
      purpose: opts.purpose,
      visibility: opts.visibility,
      originalName: file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120),
      mimeType: sig.mime,
      size: buf.length,
      storageKey: rel,
    },
  });
}

export async function readStored(storageKey: string) {
  const abs = path.resolve(STORAGE_DIR, storageKey);
  if (!abs.startsWith(STORAGE_DIR + path.sep)) throw new Error("invalid path");
  return fs.readFile(abs);
}

export const fileUrl = (id: string | null | undefined) => (id ? withBase(`/api/files/${id}`) : null);
