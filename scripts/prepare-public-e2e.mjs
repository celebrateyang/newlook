import { createPublicKey, randomUUID, verify } from "node:crypto";
import { appendFile, writeFile } from "node:fs/promises";
const publishable = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
if (!publishable.startsWith("pk_test_")) throw Error("Public smoke checks require a Clerk development instance");
const host = Buffer.from(publishable.slice(8), "base64").toString().replace(/\$$/, "");
if (!/^[a-z0-9-]+\.clerk\.accounts\.dev$/.test(host)) throw Error("Unexpected Clerk development host");
const response = await fetch(`https://${host}/.well-known/jwks.json`, { signal: AbortSignal.timeout(15_000) });
if (!response.ok) throw Error(`Could not fetch Clerk public keys (${response.status})`);
const { keys } = await response.json();
// Clerk can publish several keys; use the one that signs the tokens signed-out visitors receive.
const handshake = await fetch(`https://${host}/v1/client/handshake?${new URLSearchParams({ redirect_url: "http://localhost:3000/en", suffixed_cookies: "false", __clerk_hs_reason: "dev-browser-missing" })}`, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
const location = handshake.headers.get("location");
const token = location && new URL(location).searchParams.get("__clerk_handshake");
if (!token) throw Error(`Clerk returned no signed handshake (${handshake.status})`);
const [header, payload, signature] = token.split(".");
const { kid } = JSON.parse(Buffer.from(header, "base64url").toString());
const candidates = keys.filter(key => key.kid === kid && key.kty === "RSA" && (!key.use || key.use === "sig"));
if (candidates.length !== 1) throw Error(`Expected one published Clerk key for the active signing key, found ${candidates.length}`);
if (!verify("RSA-SHA256", Buffer.from(`${header}.${payload}`), createPublicKey({ key: candidates[0], format: "jwk" }), Buffer.from(signature, "base64url"))) throw Error("The published Clerk key does not verify its own handshake");
const pem = createPublicKey({ key: candidates[0], format: "jwk" }).export({ type: "spki", format: "pem" });
if (process.env.GITHUB_ENV) {
  const delimiter = randomUUID();
  await appendFile(process.env.GITHUB_ENV, `CLERK_JWT_KEY<<${delimiter}\n${pem}\n${delimiter}\n`);
} else if (process.argv[2]) await writeFile(process.argv[2], pem);
else throw Error("Supply an output path for the public verification key");
console.log("Prepared the Clerk development public verification key; no server credential used.");
