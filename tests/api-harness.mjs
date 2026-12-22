// Runs the real API route handlers against an in-memory Postgres (PGlite), with Clerk stubbed.
// Nothing here reaches a real database or a real Clerk instance.
// Setup: npm install --prefix node_modules/complex-verification --no-save --ignore-scripts @electric-sql/pglite@0.6.3
import { createRequire, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const requireHere = createRequire(import.meta.url);
const loadTestDependency = createRequire(
  new URL("../node_modules/complex-verification/package.json", import.meta.url)
);
const { PGlite } = loadTestDependency("@electric-sql/pglite");

process.env.DATABASE_URL = "postgres://test:test@in-memory.invalid/test";
process.env.CLERK_SECRET_KEY = "sk_test_harness";
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_harness";
process.env.ADMIN_EMAIL = "founder@example.test";

export const db = new PGlite();

/** Same surface as the Neon HTTP driver: a lazy tagged template plus `transaction`. */
function createSql() {
  const run = async (client, q) => (await client.query(q.text, q.params)).rows;
  const sql = (strings, ...params) => {
    const text = strings.reduce((out, part, i) => out + (i ? `$${i}` : "") + part, "");
    const q = { text, params };
    let started = null;
    const start = () => (started ??= run(db, q));
    return {
      q,
      then: (ok, bad) => start().then(ok, bad),
      catch: (bad) => start().catch(bad),
      finally: (fn) => start().finally(fn),
    };
  };
  sql.transaction = (queries) =>
    db.transaction(async (tx) => {
      const results = [];
      for (const query of queries) results.push(await run(tx, query.q));
      return results;
    });
  return sql;
}

export const sql = createSql();
globalThis.__harness = { sql, users: new Map(), currentUserId: null };

const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const STUBS = {
  "@neondatabase/serverless": stub("export const neon = () => globalThis.__harness.sql;"),
  "@clerk/nextjs/server": stub(`
    const h = globalThis.__harness;
    export const auth = async () => ({ userId: h.currentUserId });
    export const currentUser = async () => h.users.get(h.currentUserId) ?? null;
    export const clerkClient = async () => ({ users: { getUser: async (id) => {
      if (!h.users.has(id)) throw new Error("not found");
      return h.users.get(id);
    } } });
  `),
  "next/server": pathToFileURL(requireHere.resolve("next/server")).href,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
    return nextResolve(specifier, context);
  },
});

/** Registers a Clerk user. `emails` entries are verified unless given as { email, verified: false }. */
export function addUser(id, emails, name = id) {
  const emailAddresses = emails.map((entry, i) => {
    const { email, verified } = typeof entry === "string" ? { email: entry, verified: true } : entry;
    return {
      id: `${id}-e${i}`,
      emailAddress: email,
      verification: { status: verified ? "verified" : "unverified" },
    };
  });
  globalThis.__harness.users.set(id, {
    id,
    fullName: name,
    firstName: name,
    lastName: "",
    primaryEmailAddressId: emailAddresses[0]?.id ?? null,
    emailAddresses,
  });
  return id;
}

export async function as(userId, fn) {
  const previous = globalThis.__harness.currentUserId;
  globalThis.__harness.currentUserId = userId;
  try {
    return await fn();
  } finally {
    globalThis.__harness.currentUserId = previous;
  }
}

const ORIGIN = "https://app.example.test";

/** Calls a route handler as a user and returns { status, body, headers }. */
export async function call(userId, route, method, { path = "/", params, body, headers } = {}) {
  const request = new Request(ORIGIN + path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await as(userId, () =>
    route[method](request, { params: Promise.resolve(params ?? {}) })
  );
  const type = response.headers.get("content-type") ?? "";
  return {
    status: response.status,
    headers: response.headers,
    body: type.includes("json") ? await response.json() : Buffer.from(await response.arrayBuffer()),
  };
}

const failures = [];
let passed = 0;
/** Runs one named check without stopping the rest, so a run shows every broken rule at once. */
export async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${String(error?.message ?? error).split("\n").slice(0, 6).join("\n     ")}`);
  }
}

export async function finish() {
  console.log(`\n${passed} passed, ${failures.length} failed`);
  await db.close();
  if (failures.length) process.exitCode = 1;
}
