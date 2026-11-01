import { readFile } from "node:fs/promises";
import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
export const statePath = "e2e/.state/users.json";
export type TestUser = { id: string; email: string };
export type TestState = { runId: string; users: TestUser[]; temporaryAdminId?: string };
export function guard() {
  if (process.env.E2E_LIVE !== "1" || process.env.E2E_ALLOW_TEST_DATA !== "1") throw Error("Explicit development test-data opt-in required");
  if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")) throw Error("Only Clerk development instances allowed");
  if (!process.env.CONVEX_DEPLOYMENT?.startsWith("dev:")) throw Error("Only an explicitly named Convex development deployment allowed");
  const expected = process.env.E2E_CONVEX_URL;
  if (!expected || expected !== process.env.NEXT_PUBLIC_CONVEX_URL) throw Error("Explicit development Convex URL must match the application");
  if (expected !== `https://${process.env.CONVEX_DEPLOYMENT.slice(4)}.convex.cloud`) throw Error("Convex URL must match the named development deployment");
}
export async function clerkApi(path: string, method = "GET", body?: unknown) {
  guard();
  const response = await fetch(`https://api.clerk.com/v1${path}`, { method, headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (response.status === 404) return null;
  if (!response.ok) throw Error(`Clerk test API failed (${response.status})`);
  return response.json();
}
export async function state(): Promise<TestState> { return JSON.parse(await readFile(statePath, "utf8")); }
export async function removeTestUser(user: TestUser, runId: string) {
  const record = await clerkApi(`/users/${encodeURIComponent(user.id)}`);
  if (!record) return;
  if (record.private_metadata?.newselfE2ERun !== runId || !record.email_addresses?.some((e: { email_address: string }) => e.email_address === user.email)) throw Error("Refusing to delete an unmarked account");
  await clerkApi(`/users/${encodeURIComponent(user.id)}`, "DELETE");
}

// Test-only admin is added to the existing development whitelist and removed
// afterwards without discarding any other administrator entries.
export function setTestAdmin(id: string, add: boolean) {
  guard();
  if ((add && process.env.E2E_MARKETPLACE_FLOW !== "1") || !/^user_[A-Za-z0-9]+$/.test(id)) throw Error("Invalid temporary test administrator");
  const cli = resolve("node_modules/convex/bin/main.js");
  const env = { ...process.env };
  delete env.CONVEX_DEPLOY_KEY;
  delete env.CONVEX_SELF_HOSTED_URL;
  delete env.CONVEX_SELF_HOSTED_ADMIN_KEY;
  const result = spawnSync(process.execPath, [cli, "env", "get", "--deployment", "dev", "MARKETPLACE_ADMIN_CLERK_IDS"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env });
  if (result.error || result.status !== 0 || (result.stderr.trim() && !/Environment variable .* not found/.test(result.stderr))) throw Error("Could not safely read the development administrator configuration");
  const entries = /Environment variable .* not found/.test(result.stderr) ? [] : result.stdout.trim().split(",").map(value => value.trim()).filter(Boolean);
  if (entries.some(value => !/^user_[A-Za-z0-9]+$/.test(value))) throw Error("Unexpected administrator configuration; refusing to change it");
  const retained = entries.filter(value => value !== id);
  if (add) retained.push(id);
  execFileSync(process.execPath, [cli, "env", "set", "--deployment", "dev", "MARKETPLACE_ADMIN_CLERK_IDS", retained.join(",")], { stdio: "pipe", env });
}
