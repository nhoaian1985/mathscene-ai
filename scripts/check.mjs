import { readFile } from "node:fs/promises";
import vm from "node:vm";
import assert from "node:assert/strict";

const html = await readFile("src/index.html", "utf8");
const pattern = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;
const scripts = [...html.matchAll(pattern)];

for (const [index, match] of scripts.entries()) {
  new vm.Script(match[1], {
    filename: `src/index.html:script-${index + 1}`
  });
}

console.log(`JavaScript syntax OK: ${scripts.length} script blocks`);

// Fast, DOM-free regression checks for the prompt boundary. These helpers are
// intentionally extracted from the source only for testing; the application
// remains a single-file browser build.
const helperStart = html.indexOf("function aiNormalizeChatPrompt");
const helperEnd = html.indexOf("function aiNormalizePlanStepDimension", helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, "Prompt helpers are missing");
const promptHelpers = new Function(
  `${html.slice(helperStart, helperEnd)}; return { aiNormalizeChatPrompt, aiSplitClauses };`,
)();

assert.equal(
  promptHelpers.aiNormalizeChatPrompt("Hãy giúp tôi vẽ hình vuông ABCD"),
  "vẽ hình vuông ABCD",
);
assert.deepEqual(
  promptHelpers.aiSplitClauses("Hãy vẽ hình vuông ABCD, lấy M là trung điểm AB và nối M với C"),
  ["vẽ hình vuông ABCD", "lấy M là trung điểm AB", "nối M với C"],
);
assert.deepEqual(
  promptHelpers.aiSplitClauses("Vẽ điểm A(1;2)\nVẽ điểm B(3;4)\nNối AB"),
  ["Vẽ điểm A(1;2)", "Vẽ điểm B(3;4)", "Nối AB"],
);
assert.deepEqual(
  promptHelpers.aiSplitClauses("Đường thẳng d: (x;y;z)=(0;0;0)+t(1;0;0)"),
  ["Đường thẳng d: (x;y;z)=(0;0;0)+t(1;0;0)"],
);
console.log("Prompt parser regression checks OK: 4 cases");

const preflightStart = html.indexOf("const AI_PLAN_REQUIRED_FIELDS");
const preflightEnd = html.indexOf("function aiNormalizeChatPrompt", preflightStart);
assert.ok(preflightStart >= 0 && preflightEnd > preflightStart, "Plan preflight is missing");
const preflight = new Function(
  `${html.slice(preflightStart, preflightEnd)}; return aiPlanPreflight;`,
)();
assert.equal(preflight([{ op: "SCENE3D", args: { scene: "cube" } }]).ok, true);
assert.equal(preflight([{ op: "MIDPOINT2D", args: { name: "M" } }]).ok, false);
console.log("Plan preflight regression checks OK: required fields enforced");

// The chat must stay connected to the planner boundary and expose a visible
// mode switch, otherwise future UI refactors can silently bypass the AI path.
assert.match(html, /id="chatAiMode31a"/);
assert.match(html, /async function interpretChatPrompt31a/);
assert.match(html, /mustCoverAllClauses:true/);
console.log("Chat AI orchestration checks OK: mode, planner bridge and coverage contract present");
