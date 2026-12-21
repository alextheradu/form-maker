import { test } from "node:test";
import assert from "node:assert/strict";
import { runFormula, formulaError } from "../shared/forms/calc";
import { walk, validateAnswers, interpolate, sanitizeDefinition, definitionProblems, pickEnding, prefillAnswers, sanitizeSettings } from "../shared/forms/logic";
import { fromTemplate } from "../shared/forms/templates";
import { sanitizeTheme, sanitizeCss } from "../shared/theme/schema";
import { scopeCss, themeVars } from "../shared/theme/css";
import { PRESETS } from "../shared/theme/presets";
import { renderMarkdown } from "../shared/forms/markdown";
import type { Respondent } from "../shared/forms/types";

const anon: Respondent = { signedIn: false, hca: {} };

test("formulas", () => {
  const vars: Record<string, any> = { a: 2, b: "3", name: "Ada" };
  const L = (n: string) => vars[n] ?? null;
  assert.equal(runFormula("a * b + 1", L), 7);
  assert.equal(runFormula("if(a > 1, 'big', 'small')", L), "big");
  assert.equal(runFormula("concat(name, '!')", L), "Ada!");
  assert.equal(runFormula("round(10 / 3, 2)", L), 3.33);
  assert.equal(runFormula("2 ^ 3 ^ 2", L), 512);
  assert.equal(runFormula("a = 2 && b != 4", L), true);
  assert.equal(runFormula("1/0", L), 0);
  assert.ok(formulaError("1 +"));
  assert.ok(formulaError("alert(1)"));
  assert.equal(formulaError("sum(1,2)"), null);
});

test("templates sanitize cleanly and have no problems", () => {
  for (const key of ["blank", "ysws", "application", "signup", "survey", "contact", "quiz", "order"]) {
    const t = fromTemplate(key);
    const clean = sanitizeDefinition(JSON.parse(JSON.stringify(t.definition)));
    assert.deepEqual(definitionProblems(clean), [], key);
    assert.equal(clean.pages.length, t.definition.pages.length, key);
  }
});

test("quiz score, endings and piping", () => {
  const t = fromTemplate("quiz");
  const def = sanitizeDefinition(t.definition);
  const [q1, q2, q3] = def.pages[0]!.fields;
  const answers = { [q1!.id]: q1!.options![0]!.id, [q2!.id]: [q2!.options![0]!.id, q2!.options![1]!.id, q2!.options![3]!.id], [q3!.id]: 7 };
  const { answers: clean, errors, walk: w } = validateAnswers(def, answers, anon);
  assert.deepEqual(errors, {});
  assert.equal(w.env.score, 2);
  const ending = pickEnding(def, w);
  assert.equal(ending?.title, "Nailed it! 🎉");
  assert.equal(interpolate(ending?.body, w.env), "You scored **2 / 3**.");
  assert.equal(clean[q3!.id], 7);
});

test("calculated variables pipe into text", () => {
  const def = sanitizeDefinition(fromTemplate("order").definition);
  const fields = def.pages[0]!.fields;
  const shirts = fields.find((f) => f.ref === "shirts")!;
  const stickers = fields.find((f) => f.ref === "stickers")!;
  const w = walk(def, { [shirts.id]: 2, [stickers.id]: 3 }, anon);
  assert.equal(w.env.variables.total, 55);
  assert.equal(interpolate("Total {{v.total}}", w.env), "Total 55");
});

test("conditional visibility drops hidden answers", () => {
  const def = sanitizeDefinition(fromTemplate("survey").definition);
  const [nps, , why, fix] = def.pages[0]!.fields;
  const r1 = validateAnswers(def, { [nps!.id]: 9, [fix!.id]: "stuff" }, anon);
  assert.equal(r1.answers[fix!.id], undefined);
  const r2 = validateAnswers(def, { [nps!.id]: 3, [fix!.id]: "stuff", [why!.id]: "meh" }, anon);
  assert.equal(r2.answers[fix!.id], "stuff");
});

test("jumps skip pages and only go forward", () => {
  const raw = {
    pages: [
      { id: "p_a", fields: [{ id: "f_q", type: "yes_no", label: "Skip?" }], jumps: [{ match: "all", conditions: [{ source: "f_q", op: "equals", value: "yes" }], to: "p_c" }] },
      { id: "p_b", fields: [{ id: "f_b", type: "short_text", label: "B", required: true }] },
      { id: "p_c", fields: [{ id: "f_c", type: "short_text", label: "C" }], jumps: [{ conditions: [], to: "p_a" }] },
    ],
  };
  const def = sanitizeDefinition(raw);
  assert.deepEqual(walk(def, { f_q: "yes" }, anon).steps.map((s) => s.page.id), ["p_a", "p_c"]);
  assert.deepEqual(walk(def, { f_q: "no" }, anon).steps.map((s) => s.page.id), ["p_a", "p_b", "p_c"]);
  // required field on a skipped page doesn't block
  assert.deepEqual(validateAnswers(def, { f_q: "yes" }, anon).errors, {});
  assert.ok(validateAnswers(def, { f_q: "no" }, anon).errors.f_b);
  assert.ok(definitionProblems(def).some((p) => p.includes("backwards")));
});

test("prefill from url and hca", () => {
  const def = sanitizeDefinition(fromTemplate("ysws").definition);
  const resp: Respondent = { signedIn: true, hca: { name: "Ada Lovelace", email: "ada@example.com", slack_id: "U123" } };
  const { answers, locked } = prefillAnswers(def, resp, { project: "Engine" });
  const name = def.pages[0]!.fields.find((f) => f.ref === "name")!;
  const project = def.pages[1]!.fields.find((f) => f.ref === "project")!;
  assert.equal(answers[name.id], "Ada Lovelace");
  assert.ok(locked.has(name.id));
  assert.equal(answers[project.id], "Engine");
});

test("themes: presets valid, junk clamped, css safe", () => {
  assert.ok(PRESETS.length >= 10);
  for (const p of PRESETS) assert.deepEqual(sanitizeTheme(p.theme), p.theme, p.key);
  const t = sanitizeTheme({ colors: { primary: "red;}</style><script>" }, background: { image: { url: "javascript:alert(1)" } }, shape: { cardRadius: 9999 } });
  assert.equal(t.colors.primary, "#ec3750");
  assert.equal(t.background.image.url, "");
  assert.equal(t.shape.cardRadius, 48);
  assert.ok(!sanitizeCss("</style><script>x</script>").includes("</style"));
  assert.ok(!sanitizeCss("a{background:url(javascript:alert(1))}").includes("javascript"));
  assert.ok(!sanitizeCss("@import url(https://x.y/z.css); a{}").includes("@import"));
  const scoped = scopeCss("body{color:red} .fw-card, h1{x:y} @media (max-width:600px){.a{b:c}} @keyframes k{from{a:b}}", ".S");
  assert.match(scoped, /^\.S\{color:red\}/);
  assert.match(scoped, /\.S \.fw-card, \.S h1\{x:y\}/);
  assert.match(scoped, /@media \(max-width:600px\)\{\.S \.a\{b:c\}/);
  assert.match(scoped, /@keyframes k\{from\{a:b\}\}/);
  assert.equal(themeVars(t)["--fw-card-radius"], "48px");
});

test("markdown escapes html", () => {
  const html = renderMarkdown("<img src=x onerror=alert(1)> **hi** [x](javascript:alert(1)) [ok](https://a.b)");
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes('href="javascript'));
  assert.ok(html.includes("<strong>hi</strong>"));
  assert.ok(html.includes('href="https://a.b"'));
});

test("settings sanitize", () => {
  const s = sanitizeSettings({ access: "nope", allowlist: ["A@B.com", "a@b.com"], slackWebhookUrl: "https://evil.com", webhooks: [{ url: "https://x.y" }] });
  assert.equal(s.access, "public");
  assert.deepEqual(s.allowlist, ["a@b.com"]);
  assert.equal(s.slackWebhookUrl, "");
  assert.equal(s.webhooks[0]!.events[0], "response.submitted");
});
