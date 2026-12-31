import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function sealKey(): Buffer {
  const material =
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
    process.env.RELAYER_PRIVATE_KEY?.trim() ||
    "veto-dev-session-seal";
  return createHash("sha256").update(material).digest();
}

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("hex")}.${tag.toString("hex")}.${encrypted.toString("hex")}`;
}

export function openSecret(sealed: string): string {
  const [version, ivHex, tagHex, dataHex] = sealed.split(".");
  if (version !== "v1" || !ivHex || !tagHex || !dataHex) throw new Error("Bad sealed session key");
  const decipher = createDecipheriv("aes-256-gcm", sealKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}
