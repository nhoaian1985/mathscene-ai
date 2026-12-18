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
assert.equal(preflight([{ op: "FRUSTUM3D", args: {} }]).ok, true);
console.log("Plan preflight regression checks OK: required fields enforced");

const frustumPlanStart = html.indexOf("function aiFrustumPlan3");
const frustumPlanEnd = html.indexOf("// ---------- Chat interpreter", frustumPlanStart);
assert.ok(frustumPlanStart >= 0 && frustumPlanEnd > frustumPlanStart, "Frustum planner is missing");
const frustumPlan = new Function(
  "aiFoldVN",
  "parseBaseSpecFromText3",
  "baseSpec3",
  "baseTypeLabel3",
  "aiStep",
  `${html.slice(frustumPlanStart, frustumPlanEnd)}; return aiFrustumPlan3;`,
)(
  (value) => String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim(),
  (value) => /hinh\s+vuong/.test(value) ? { type: "square", n: 4, regular: true } : null,
  (type, n, regular) => ({ type, n, regular }),
  (spec) => spec.type,
  (op, args, dsl, desc) => ({ op, args, dsl, desc }),
);
const defaultFrustum = frustumPlan("Vẽ hình chóp cụt");
assert.equal(defaultFrustum?.[0]?.op, "FRUSTUM3D");
const squareFrustum = frustumPlan("Vẽ hình chóp cụt đều có đáy là hình vuông");
assert.equal(squareFrustum?.[0]?.args?.baseSpec?.type, "square");
assert.equal(squareFrustum?.[0]?.args?.baseSpec?.regular, true);
const sizedFrustum = frustumPlan("Vẽ hình chóp cụt đáy lớn cạnh 4, đáy nhỏ cạnh 2, chiều cao 3");
assert.equal(sizedFrustum?.[0]?.args?.bottomScale, 2);
assert.equal(sizedFrustum?.[0]?.args?.topScale, 1);
assert.equal(sizedFrustum?.[0]?.args?.height, 3);

const frustumMeshStart = html.indexOf("function polygonAreaXY3");
const frustumMeshEnd = html.indexOf("function frustumMesh(){", frustumMeshStart);
const frustumMesh = new Function(
  "baseSpec3",
  "polygonVertexNames3",
  "baseCoords3",
  "baseTypeLabel3",
  "mesh",
  `${html.slice(frustumMeshStart, frustumMeshEnd)}; return frustumMeshByBase;`,
)(
  (type, n, regular) => ({ type, n, regular }),
  (n) => ["A", "B", "C", "D"].slice(0, n),
  (_spec, z) => [[-1, -1, z], [1, -1, z], [1, 1, z], [-1, 1, z]],
  (spec) => spec.type,
  (name, v, e, f, meta) => ({ name, v, e, f, meta }),
);
const frustumGeometry = frustumMesh({ type: "square", n: 4, regular: true }, { bottomScale: 1, topScale: .5, height: 2 });
assert.equal(Object.keys(frustumGeometry.v).length, 8);
assert.equal(frustumGeometry.e.length, 12);
assert.equal(frustumGeometry.f.length, 6);
assert.ok(frustumGeometry.meta.volume > 0);
console.log("Frustum regression checks OK: prompt, dimensions and mesh topology");

const scenePlanStart = html.indexOf("function aiScenePlan3");
const scenePlanEnd = html.indexOf("function aiBuildScene3", scenePlanStart);
assert.ok(scenePlanStart >= 0 && scenePlanEnd > scenePlanStart, "Unified 3D scene planner is missing");
const scenePlan = new Function(
  "aiFoldVN",
  "parseBaseSpecFromText3",
  "baseSpec3",
  "baseTypeLabel3",
  "aiStep",
  `${html.slice(scenePlanStart, scenePlanEnd)}; return aiScenePlan3;`,
)(
  (value) => String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim(),
  () => null,
  (type, n, regular) => ({ type, n, regular }),
  (spec) => spec.type,
  (op, args, dsl, desc) => ({ op, args, dsl, desc }),
);
const scenePromptMatrix = [
  ["Vẽ hình lập phương", "cube"],
  ["Dựng hình hộp chữ nhật", "cuboid"],
  ["Vẽ tứ diện", "tetra"],
  ["Vẽ tứ diện đều", "regularTetra"],
  ["Vẽ bát diện đều", "octa"],
  ["Vẽ lăng trụ tam giác", "prism"],
  ["Vẽ hình chóp", "pyramid"],
  ["Vẽ hình trụ", "cylinder"],
  ["Vẽ hình nón", "cone"],
  ["Vẽ mặt cầu", "sphere"],
  ["Vẽ khối cầu", "sphere"],
  ["Vẽ mặt phẳng", "plane"],
  ["Vẽ mặt tròn xoay", "revolution"],
];
for (const [prompt, scene] of scenePromptMatrix) assert.equal(scenePlan(prompt)?.[0]?.args?.scene, scene, prompt);
assert.equal(scenePlan("Vẽ hình chóp, dựng đường cao"), null);
console.log(`Unified 3D scene planner checks OK: ${scenePromptMatrix.length} native prompt families`);

const interpretSource = html.slice(html.indexOf("function interpret(raw)"), html.indexOf("// v2.1.104", html.indexOf("function interpret(raw)")));
assert.ok(interpretSource.indexOf("frustumEarly") < interpretSource.indexOf("MathSceneSemantic37.route"), "Frustum must win over the semantic pyramid route");
assert.match(html, /function dragFrustumSolid3\(id,d\)/);
assert.match(html, /meta\.solidType==='frustum'/);
console.log("Frustum routing/drag constraint checks OK: square base preserved and semantic hijack blocked");

// The chat must stay connected to the planner boundary and expose a visible
// mode switch, otherwise future UI refactors can silently bypass the AI path.
assert.match(html, /id="chatAiMode31a"/);
assert.match(html, /async function interpretChatPrompt31a/);
assert.match(html, /canonicalNativeShapePlan31a/);
assert.match(html, /mustCoverAllClauses:true/);
console.log("Chat AI orchestration checks OK: mode, planner bridge and coverage contract present");
