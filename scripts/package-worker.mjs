// Resolve/bundle once without credentials. Promotion uses no_bundle and these bytes.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { unstable_readConfig } from "wrangler";

const config = unstable_readConfig({ config: "wrangler.jsonc", env: "production" });
rmSync(".release", { recursive: true, force: true });
mkdirSync(".release/worker", { recursive: true });
const result = spawnSync(
  "bun",
  [
    "x",
    "--no-install",
    "wrangler",
    "deploy",
    "--env",
    "production",
    "--dry-run",
    "--outdir",
    ".release/worker",
  ],
  { stdio: "inherit" },
);
if (result.status !== 0) process.exit(result.status || 1);
const main = readdirSync(".release/worker").filter((file) => /\.(mjs|js)$/.test(file));
if (main.length !== 1) throw new Error("Expected one bundled Worker entrypoint");
cpSync(resolve(config.assets.directory), ".release/assets", { recursive: true });
const packaged = {
  name: config.name,
  account_id: config.account_id,
  main: `worker/${main[0]}`,
  no_bundle: true,
  find_additional_modules: true,
  rules: [{ type: "CompiledWasm", globs: ["**/*.wasm"], fallthrough: true }],
  compatibility_date: config.compatibility_date,
  compatibility_flags: config.compatibility_flags,
  workers_dev: config.workers_dev,
  preview_urls: config.preview_urls,
  routes: config.routes,
  observability: config.observability,
  services: config.services,
  r2_buckets: config.r2_buckets,
  ...(config.d1_databases?.length
    ? {
        d1_databases: config.d1_databases.map(({ binding, database_name, database_id }) => ({
          binding,
          database_name,
          database_id,
        })),
      }
    : {}),
  ...(config.send_email?.length
    ? {
        send_email: config.send_email.map(({ name, remote }) => ({
          name,
          ...(remote !== undefined ? { remote } : {}),
        })),
      }
    : {}),
  send_metrics: false,
  assets: { ...config.assets, directory: "assets" },
  vars: {
    ...config.vars,
    NEXT_PUBLIC_CONVEX_URL: JSON.parse(readFileSync("web/production.json", "utf8"))
      .NEXT_PUBLIC_CONVEX_URL,
  },
};
writeFileSync(".release/wrangler.json", JSON.stringify(packaged, null, 2) + "\n");

// Freeze the backend too. Only this dry run may run the module generator.
const backend = unstable_readConfig({ config: "backend/wrangler.jsonc", env: "production" });
const build = spawnSync(
  "../node_modules/.bin/wrangler",
  ["deploy", "--env", "production", "--dry-run", "--outdir", "../.release/backend"],
  { cwd: "backend", stdio: "inherit" },
);
if (build.status !== 0) process.exit(build.status || 1);
const revision = process.env.CHRONDLE_REVISION;
if (!/^[a-f0-9]{40}$/.test(revision ?? "")) throw new Error("Missing backend revision");
writeFileSync(
  ".release/backend/wrangler.json",
  JSON.stringify({
    name: backend.name,
    account_id: backend.account_id,
    main: "worker.js",
    no_bundle: true,
    send_metrics: false,
    compatibility_date: backend.compatibility_date,
    compatibility_flags: backend.compatibility_flags,
    observability: backend.observability,
    limits: backend.limits,
    durable_objects: backend.durable_objects,
    migrations: backend.migrations,
    r2_buckets: backend.r2_buckets,
    vars: { ...backend.vars, REVISION: revision },
  }),
);
