import crypto from "crypto";

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function folderCode() {
  return `VAULT-${crypto.randomInt(100000, 1000000)}`;
}

export function generatePasscode(length = 12) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length }, () => alphabet[crypto.randomInt(alphabet.length)]).join("");
}

export function normalizePasscode(passcode) {
  return String(passcode).trim().toUpperCase();
}

export function hashPasscode(passcode) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(normalizePasscode(passcode))
    .digest("hex");
}
