import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const testFile = path.resolve(scriptDir, "../tests/security.test.ts");
const tempDir = await mkdtemp(path.join(scriptDir, ".security-tests-"));
const bundledTest = path.join(tempDir, "security.test.mjs");

try {
  await build({
    entryPoints: [testFile],
    outfile: bundledTest,
    bundle: true,
    platform: "node",
    format: "esm",
    sourcemap: "inline",
    external: ["express"],
  });

  const result = spawnSync(process.execPath, ["--test", bundledTest], {
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
