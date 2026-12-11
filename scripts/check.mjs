import { readFile } from "node:fs/promises";
import vm from "node:vm";

const html = await readFile("src/index.html", "utf8");
const pattern = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;
const scripts = [...html.matchAll(pattern)];

for (const [index, match] of scripts.entries()) {
  new vm.Script(match[1], {
    filename: `src/index.html:script-${index + 1}`
  });
}

console.log(`JavaScript syntax OK: ${scripts.length} script blocks`);
