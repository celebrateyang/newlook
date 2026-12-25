import "server-only";
import { randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function newOutTradeNo() {
  return `ns${Array.from(randomBytes(24), byte => ALPHABET[byte % ALPHABET.length]).join("")}`;
}
