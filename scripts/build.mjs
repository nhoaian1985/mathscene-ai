import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

await cp(
  path.join(root, "src", "index.html"),
  path.join(dist, "index.html")
);

await cp(
  path.join(root, "public", "scenes"),
  path.join(dist, "scenes"),
  { recursive: true }
);

console.log(`Build completed: ${dist}`);
