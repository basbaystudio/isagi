import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type { FileVisibility } from "@prisma/client";
import { db } from "./db";
import { UserError } from "./errors";
import { withBase } from "./paths";
import { get as blobGet, put as blobPut } from "@vercel/blob";

/**
 * Güvenli dosya depolama.
 * - Dosyalar public klasörü DIŞINDA saklanır, yalnızca /api/files/[id] üzerinden yetki kontrolüyle sunulur.
 * - Uzantıya değil dosya içeriğinin imzasına (magic bytes) göre tür doğrulanır.
 * - Dosya adları rastgele üretilir; kullanıcı dosya adı yalnızca görüntüleme için saklanır.
 * - SVG/HTML gibi betik içerebilecek türler kabul edilmez.
 * Depolama: BLOB_READ_WRITE_TOKEN tanımlıysa (Vercel) dosyalar ÖZEL (private) Vercel Blob deposuna yazılır;
 * aksi halde STORAGE_DIR altındaki yerel diske yazılır. Her iki durumda da istemci yalnızca /api/files/[id] adresini görür.
 */
const USE_BLOB = !!process.env.BLOB_READ_WRITE_TOKEN;

export const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || "./storage/uploads");

const SIGNATURES: { mime: string; ext: string; kind: "image" | "document"; test: (b: Buffer) => boolean }[] = [
  { mime: "image/jpeg", ext: "jpg", kind: "image", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", ext: "png", kind: "image", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/webp", ext: "webp", kind: "image", test: (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  { mime: "application/pdf", ext: "pdf", kind: "document", test: (b) => b.subarray(0, 5).toString() === "%PDF-" },
];

// Vercel fonksiyonlarında istek gövdesi 4,5 MB ile sınırlıdır.
const LIMITS = process.env.VERCEL ? { image: 4 * 1024 * 1024, document: 4 * 1024 * 1024 } : { image: 5 * 1024 * 1024, document: 10 * 1024 * 1024 };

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
  let storageKey = rel;
  if (USE_BLOB) {
    const r = await blobPut(rel.split(path.sep).join("/"), buf, { access: "private", contentType: sig.mime, addRandomSuffix: true });
    storageKey = `blob:${r.pathname}`;
  } else {
    const abs = path.join(STORAGE_DIR, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, buf, { mode: 0o640 });
  }
  return db.storedFile.create({
    data: {
      ownerCompanyId: opts.ownerCompanyId,
      uploadedById: opts.uploadedById,
      purpose: opts.purpose,
      visibility: opts.visibility,
      originalName: file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120),
      mimeType: sig.mime,
      size: buf.length,
      storageKey,
    },
  });
}

export async function readStored(storageKey: string): Promise<Buffer> {
  if (storageKey.startsWith("blob:")) {
    const r = await blobGet(storageKey.slice(5), { access: "private" });
    if (!r || r.statusCode !== 200) throw new Error("not found");
    return Buffer.from(await new Response(r.stream).arrayBuffer());
  }
  const abs = path.resolve(STORAGE_DIR, storageKey);
  if (!abs.startsWith(STORAGE_DIR + path.sep)) throw new Error("invalid path");
  return fs.readFile(abs);
}

export const fileUrl = (id: string | null | undefined) => (id ? withBase(`/api/files/${id}`) : null);
