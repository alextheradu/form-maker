import { FIELDS } from "../shared/forms/fields";
import { test } from "node:test";
import assert from "node:assert/strict";
import { runFormula, formulaError } from "../shared/forms/calc";
import { walk, validateAnswers, interpolate, sanitizeDefinition, definitionProblems, pickEnding, prefillAnswers, pruneDraft, sanitizeSettings, withoutPasswords } from "../shared/forms/logic";
import { busyTimes } from "../server/utils/ical";
import { toMarkdown } from "../app/components/form/richtext";
import { defaultSchedule, openSlots, possibleSlots, toIcs } from "../shared/forms/schedule";
import { combineScores, publicDefinition, scoredFields, scoringOf, withScoring } from "../shared/forms/scoring";
import { socialLink } from "../shared/forms/social";
import { canDropBeside, moveField, removeField, toRows, toSections } from "../shared/forms/rows";
import { displayAnswer } from "../shared/forms/fields";
import { fromTemplate } from "../shared/forms/templates";
import { DEFAULT_THEME, sanitizeTheme, sanitizeCss } from "../shared/theme/schema";
import { googleFontHrefs, scopeCss, themeVars } from "../shared/theme/css";
import { droppedQuestions, fromPlain, toPlain } from "../shared/ai/convert";
import { asTheme, themePrompt } from "../shared/ai/theme";
import { readReply } from "../shared/ai/schema";
import { contrast, over } from "../shared/theme/contrast";
import { tidyCss, tidyTheme } from "../shared/theme/tidy";
import { answerLookup, messageTokens, missingAnswers, renderMessage, renderPlain } from "../shared/forms/messages";
import { PRESETS } from "../shared/theme/presets";
import { renderMarkdown, stripMarkdown } from "../shared/forms/markdown";
import type { FormField, Respondent } from "../shared/forms/types";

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
  for (const key of ["ysws", "application", "signup", "survey", "contact", "quiz", "order"]) {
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
  assert.equal(ending?.title, "Nailed it!");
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
  assert.equal(t.colors.primary, DEFAULT_THEME.colors.primary);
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

test("new block types validate and display", () => {
  const def = sanitizeDefinition({
    pages: [
      {
        id: "p_a",
        fields: [
          { id: "f_tags", type: "multi_select", label: "Tags", width: "quarter", options: [{ id: "o_a", label: "A" }, { id: "o_b", label: "B" }] },
          { id: "f_when", type: "datetime", label: "When", minDate: "2026-01-01" },
          { id: "f_stay", type: "date_range", label: "Stay" },
          { id: "f_loc", type: "location", label: "Where" },
          { id: "f_tbl", type: "table", label: "People", columns: [{ id: "o_n", label: "Name", kind: "text" }, { id: "o_s", label: "Size", kind: "select", choices: ["S", "M"] }] },
          { id: "f_html", type: "html", label: "x", html: "<b>hi</b>" },
        ],
      },
      { id: "p_r", kind: "review", fields: [{ id: "f_no", type: "email", label: "dropped" }] },
    ],
  });
  assert.equal(def.pages[1]!.kind, "review");
  assert.equal(def.pages[1]!.fields.length, 0);
  assert.equal(def.pages[0]!.fields[0]!.width, "quarter");
  const good = {
    f_tags: ["o_a", "o_b"],
    f_when: "2026-03-04T10:30",
    f_stay: { start: "2026-05-01", end: "2026-05-03" },
    f_loc: { lat: 44.47, lng: -73.21 },
    f_tbl: { rows: [{ o_n: "Ada", o_s: "M", junk: "x" }, {}] },
  };
  const r = validateAnswers(def, good, anon);
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.answers.f_tbl, { rows: [{ o_n: "Ada", o_s: "M" }] });
  const show = (id: string) => displayAnswer(def.pages[0]!.fields.find((f) => f.id === id)!, r.answers[id]);
  assert.equal(show("f_tags"), "A, B");
  assert.equal(show("f_stay"), "2026-05-01 to 2026-05-03");
  assert.equal(show("f_tbl"), "Name: Ada, Size: M");
  const bad = validateAnswers(def, { f_when: "2025-12-31T10:00", f_stay: { start: "2026-05-03", end: "2026-05-01" }, f_loc: { lat: 100, lng: 0 }, f_tbl: { rows: [{ o_s: "XL" }] } }, anon);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["f_loc", "f_stay", "f_tbl", "f_when"]);
  assert.deepEqual(pruneDraft(def, good).f_tbl, { rows: [{ o_n: "Ada", o_s: "M", junk: "x" }, {}] });
  assert.deepEqual(pruneDraft(def, good).f_loc, { lat: 44.47, lng: -73.21 });
});

test("rows: columns form, rebalance and close up", () => {
  const f = (id: string, extra: Partial<FormField> = {}): FormField => ({ id: `f_${id}`, type: "short_text", label: id, ...extra });
  const shape = (fields: FormField[]) => toRows(fields).map((r) => r.map((x) => `${x.id.slice(2)}:${x.width ?? "full"}`).join(" "));
  let page = [f("a"), f("b"), f("c")];
  page = moveField(page, "f_c", { beside: "f_a", side: "right" });
  assert.deepEqual(shape(page), ["a:half c:half", "b:full"]);
  page = moveField(page, "f_b", { beside: "f_a", side: "left" });
  assert.deepEqual(shape(page), ["b:third a:third c:third"]);
  page = moveField(page, "f_a", { row: 1 });
  assert.deepEqual(shape(page), ["b:half c:half", "a:full"]);
  page = moveField(page, "f_a", { row: 0 });
  assert.deepEqual(shape(page), ["a:full", "b:half c:half"]);
  page = moveField(page, "f_a", { row: 2 });
  assert.deepEqual(shape(page), ["b:half c:half", "a:full"]);
  assert.deepEqual(shape(removeField(page, "f_b")), ["c:full", "a:full"]);
  assert.equal(canDropBeside(page, f("m", { type: "matrix" }), "f_a"), false);
  const four = ["w", "x", "y", "z"].map((id) => f(id, { width: "quarter" }));
  assert.equal(canDropBeside(four, f("n"), "f_w"), false);
  assert.equal(canDropBeside(four, four[0]!, "f_z"), true);
});

test("schedule: zones, clock changes, bookings and busy time", () => {
  const c = { ...defaultSchedule("America/New_York"), duration: 60, notice: 0, days: 3, hours: { 0: ["09:00", "12:00"] as [string, string] } };
  // Sunday 8 March 2026: New York clocks jump from UTC-5 to UTC-4 at 2am.
  const now = Date.parse("2026-03-07T12:00:00Z");
  const iso = (xs: { start: number }[]) => xs.map((s) => new Date(s.start).toISOString().slice(0, 16));
  assert.deepEqual(iso(possibleSlots(c, now)), ["2026-03-08T13:00", "2026-03-08T14:00", "2026-03-08T15:00"]);
  const at = (h: number, len = 1) => ({ start: Date.parse(`2026-03-08T${h}:00:00Z`), end: Date.parse(`2026-03-08T${h + len}:00:00Z`) });
  assert.deepEqual(iso(openSlots(c, [at(14)], [], now)), ["2026-03-08T13:00", "2026-03-08T15:00"]);
  assert.deepEqual(iso(openSlots({ ...c, capacity: 2 }, [at(14)], [], now)).length, 3);
  assert.deepEqual(iso(openSlots(c, [], [{ start: Date.parse("2026-03-08T13:30Z"), end: Date.parse("2026-03-08T14:30Z") }], now)), ["2026-03-08T15:00"]);
  assert.deepEqual(iso(openSlots({ ...c, buffer: 30 }, [at(13)], [], now)), ["2026-03-08T14:30"]);
  assert.match(toIcs({ uid: "a", title: "Chat; now", start: "2026-03-08T13:00:00.000Z", end: "2026-03-08T14:00:00.000Z" }), /DTSTART:20260308T130000Z\r\nDTEND:20260308T140000Z\r\nSUMMARY:Chat\\; now/);
});

test("social links, pickers, payments, passwords", () => {
  assert.equal(socialLink("github", "@zrl"), "https://github.com/zrl");
  assert.equal(socialLink("instagram", "https://instagram.com/starthackclub"), "https://instagram.com/starthackclub");
  assert.equal(socialLink("instagram", "https://evil.example/starthackclub"), null);
  assert.equal(socialLink("website", "hackclub.com"), "https://hackclub.com/");
  assert.equal(socialLink("website", "javascript:alert(1)"), null);
  const def = sanitizeDefinition({
    variables: [{ id: "v_t", name: "total", formula: "qty * 5" }],
    pages: [
      {
        id: "p_a",
        fields: [
          { id: "f_q", type: "number", label: "Qty", ref: "qty" },
          { id: "f_pay", type: "payment", label: "Pay", required: true, payment: { currency: "usd", variable: "v_t", connectionId: "nope" } },
          { id: "f_pw", type: "password", label: "Code", secret: "frog" },
          { id: "f_pick", type: "submission_picker", label: "Team", picker: { formId: "00000000-0000-4000-8000-000000000000", labelField: "f_x" } },
          { id: "f_s", type: "section", label: "More", collapsed: true },
          { id: "f_r", type: "rich_text", label: "Bio" },
          { id: "f_d", type: "divider", label: "" },
          { id: "f_e", type: "email", label: "Email" },
        ],
      },
    ],
  });
  const by = (id: string) => def.pages[0]!.fields.find((f) => f.id === id)!;
  assert.equal(by("f_pay").payment!.connectionId, undefined);
  assert.deepEqual(toSections(def.pages[0]!.fields).map((g) => [g.section?.id ?? null, g.fields.map((f) => f.id)]), [[null, ["f_q", "f_pay", "f_pw", "f_pick"]], ["f_s", ["f_r"]], [null, ["f_d", "f_e"]]]);
  // Nothing to pay, nothing required; then a total appears.
  assert.deepEqual(validateAnswers(def, {}, anon).errors, {});
  assert.deepEqual(Object.keys(validateAnswers(def, { f_q: 2 }, anon).errors), ["f_pay"]);
  assert.deepEqual(validateAnswers(def, { f_q: 2 }, anon, {}, { skipPayments: true }).errors, {});
  const shown = publicDefinition(def).pages[0]!.fields;
  assert.ok(!JSON.stringify(shown).includes("frog") && !shown.some((f) => f.picker));
  assert.deepEqual(withoutPasswords(def, { f_pw: "frog", f_q: 1 }, true), { f_pw: true, f_q: 1 });
  assert.equal(pruneDraft(def, { f_pw: "frog" }).f_pw, undefined);
  assert.equal(displayAnswer(by("f_pay"), { id: "pi_123456", amount: 1050, currency: "usd" }), "$10.50");
});

test("rich text round trip stays safe", () => {
  const p = (...content: object[]) => ({ type: "paragraph", content });
  const t = (text: string, ...marks: object[]) => ({ type: "text", text, marks });
  const md = toMarkdown({
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [t("Hi")] },
      p(t("a "), t("bold ", { type: "bold" }), t("5*3 <b>x</b> "), t("site", { type: "link", attrs: { href: "https://hackclub.com" } })),
      { type: "orderedList", content: [{ type: "listItem", content: [p(t("one"))] }, { type: "listItem", content: [p(t("two"))] }] },
      p(t("- not a list")),
    ],
  });
  assert.equal(md, "## Hi\n\na **bold** 5\\*3 <b>x</b> [site](https://hackclub.com)\n\n1. one\n2. two\n\n\\- not a list");
  assert.equal(renderMarkdown(md), '<h3>Hi</h3><p>a <strong>bold</strong> 5*3 &lt;b&gt;x&lt;/b&gt; <a href="https://hackclub.com" target="_blank" rel="noopener noreferrer">site</a></p><ol><li>one</li><li>two</li></ol><p>- not a list</p>');
  assert.equal(stripMarkdown(md), "Hi\n\na bold 5*3 <b>x</b> site\n\n1. one\n2. two\n\n- not a list");
});

test("calendar feeds: time zones, repeats, exceptions, free and all-day events", () => {
  const event = (...lines: string[]) => ["BEGIN:VEVENT", "DTSTAMP:20260101T000000Z", ...lines, "END:VEVENT"].join("\r\n");
  const feed = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//t//t//EN",
    "BEGIN:VTIMEZONE\r\nTZID:America/New_York\r\nBEGIN:STANDARD\r\nDTSTART:20251102T020000\r\nTZOFFSETFROM:-0400\r\nTZOFFSETTO:-0500\r\nEND:STANDARD\r\nEND:VTIMEZONE",
    event("UID:standup", "DTSTART;TZID=America/New_York:20260105T090000", "DTEND;TZID=America/New_York:20260105T093000", "RRULE:FREQ=DAILY;COUNT=4", "EXDATE;TZID=America/New_York:20260106T090000", "SUMMARY:Standup"),
    event("UID:standup", "RECURRENCE-ID;TZID=America/New_York:20260107T090000", "DTSTART;TZID=America/New_York:20260107T110000", "DTEND;TZID=America/New_York:20260107T113000", "SUMMARY:Moved"),
    event("UID:lunch", "DTSTART:20260105T170000Z", "DTEND:20260105T180000Z", "TRANSP:TRANSPARENT", "SUMMARY:Free"),
    event("UID:off", "DTSTART;VALUE=DATE:20260109", "DTEND;VALUE=DATE:20260110", "SUMMARY:Day off"),
    "END:VCALENDAR",
  ].join("\r\n");
  const busy = busyTimes(feed, Date.parse("2026-01-01"), Date.parse("2026-02-01"), "America/New_York").map((b) => `${new Date(b.start).toISOString().slice(5, 16)} ${(b.end - b.start) / 60000}`);
  assert.deepEqual(busy, ["01-05T14:00 30", "01-07T16:00 30", "01-08T14:00 30", "01-09T05:00 1440"]);
});

test("AI themes: broken CSS is dropped, text stays readable, good themes are left alone", () => {
  // What the designer once wrote for a real form.
  const css = `.fw-chrome-bar{background:linear-gradient(180deg,#525252 0%,#000 100%);border-bottom:2px solid #797979;}
.fw-card{box-shadow:inset 0 0 10px #0000006d,0 0 12px #000;}
.fw-header{background:repeating-linear-gradient(0deg,#d7d7d7 0,#9f9f9f 7px);margin:-28px -28px 16px;padding:16px 28px;border-bottom:12px solid #dedede;}
.fw-title,.fw-description{text-shadow:1px 1px 5px #000;}
.fw-label{font-weight:700;}
.fw-input:focus{outline:none;border-color:#000;box-shadow:0 0 0 1px #000;}
.fw-btn{background:linear-gradient(180deg,#f2f2f2 0%,#ddd 56%);color:#000;position:absolute}
.fw-btn-primary{background:#111;color:#222}
.fw-choice[data-selected]{background:#000}
.fw-root::before{content:"";position:fixed;inset:0;background:#000}
@media (max-width:600px){.fw-title{font-size:99px;font-style:italic}}
.fw-card{background:url(data:image/png;base64,AA==)}`;
  const light = sanitizeTheme({ colors: { card: "#ffffff", text: "#000000" }, layout: { mode: "classic" }, chrome: { kind: "window", barText: "#ffffff" } });
  const out = tidyCss(css, light);
  assert.ok(!/margin|padding|position|inset|text-shadow|fw-header|fw-root|data:|font-size/.test(out), out);
  assert.match(out, /box-shadow: 0 0 12px #000;/);
  assert.ok(!/outline: none/.test(out) && /\.fw-input:focus \{\n {2}border-color: #000;/.test(out));
  assert.match(tidyCss('.fw-progress{background:#ddd}', light), /^\.fw-progress-track \{/);
  assert.equal(tidyCss('.fw-choice{border:1px solid #797979;border-left:4px solid red}', light), '.fw-choice {\n  border-color: #797979;\n}');
  assert.match(out, /\.fw-chrome-bar \{\n {2}background: linear-gradient\(180deg,#525252 0%,#000 100%\);\n {2}border-bottom/);
  assert.match(out, /\.fw-btn \{[^}]*color: #000/);
  assert.match(out, /\.fw-btn-primary \{[^}]*color: #[89a-f]/);
  assert.ok(!out.includes("data-selected"));
  assert.match(out, /@media \(max-width:600px\) \{\n\.fw-title \{\n {2}font-style: italic;/);

  const bad = tidyTheme(sanitizeTheme({ layout: { mode: "minimal" }, colors: { text: "#777777", primary: "#ffee00", onPrimary: "#ffffff", inputBg: "#222222", inputText: "#333333" }, background: { type: "image", image: { url: "https://x.y/z.png" } }, header: { style: "band", color: "#000000", text: "#111111" } }));
  assert.ok(bad.background.overlay.opacity >= 0.6);
  const c = (a: string, b: string) => contrast(over(a, [0, 0, 0]), over(b, [0, 0, 0]));
  assert.ok(c(bad.colors.onPrimary, bad.colors.primary) >= 3.5 && c(bad.colors.inputText, bad.colors.inputBg) >= 4.5 && c(bad.header.text, bad.header.color) >= 4.5);
  assert.deepEqual(sanitizeTheme(bad), bad);
  for (const p of PRESETS) assert.equal(tidyTheme(p.theme).colors.primary, p.theme.colors.primary, p.key);
});

test("fonts without a bold file also ask Google for one", () => {
  const font = (weight: number) => sanitizeTheme({ typography: { headingFont: "Fira Sans", bodyFont: "Fira Sans", customFonts: [{ family: "Fira Sans", url: "https://x.y/f.ttf", weight }] } });
  assert.equal(googleFontHrefs(font(400)).length, 2);
  assert.equal(googleFontHrefs(font(700)).length, 0);
});

test("replies from someone's own AI", () => {
  const theme = '{"layout":{"mode":"classic"},"colors":{"text":"#111111",},}';
  for (const reply of [theme, `Sure! Here you go:\n\`\`\`json\n${theme}\n\`\`\`\nWant it {darker}?`, `Here: ${theme}`, theme.replace(/"/g, "\u201d")]) assert.ok(asTheme(readReply(reply)), reply);
  assert.ok(asTheme(readReply('{"theme":{"layout":{},"colors":{}}}')));
  assert.equal(asTheme(readReply('{"pages":[]}')), null);
  assert.equal(readReply("I can't open that repository."), null);
  const prompt = themePrompt({ repo: "hackclub/disposition", prompt: "Match it" });
  assert.match(prompt, /https:\/\/github\.com\/hackclub\/disposition/);
  assert.match(prompt, /REQUEST: Match it/);
});

test("scoring: averages per question across reviewers, then by weight; settings win over old versions", () => {
  const def = sanitizeDefinition({ pages: [{ id: "p_a", fields: [{ id: "f_a", type: "long_text", label: "Why", scored: true }, { id: "f_b", type: "long_text", label: "What" }, { id: "f_c", type: "email", label: "Email" }] }] });
  assert.deepEqual(scoringOf(def, { scoring: null }), { f_a: { weight: 1 } });
  const { scoring } = sanitizeSettings({ scoring: { f_a: { weight: 1 }, f_b: { weight: 3, rubric: " Detail " }, "bad id": {}, f_c: null, f_gone: { weight: 9 } } });
  assert.deepEqual(scoring, { f_a: { weight: 1 }, f_b: { weight: 3, rubric: "Detail" }, f_gone: { weight: 1 } });
  const now = withScoring(def, { scoring });
  assert.deepEqual(scoredFields(now).map((f) => f.id), ["f_a", "f_b"]);
  // Ada rated both, Bo only the first: the missing one doesn't count as zero.
  assert.deepEqual(combineScores(now, [{ score: 1, parts: { f_a: 5, f_b: 2 } }, { score: 1, parts: { f_a: 3 } }]), { total: 2.5, parts: { f_a: 4, f_b: 2 }, reviewers: 2 });
  assert.deepEqual(combineScores(now, [{ score: 4, parts: {} }, { score: 3 }]), { total: 3.5, parts: {}, reviewers: 2 });
  assert.equal(combineScores(now, []).total, null);
  assert.deepEqual(scoredFields(withScoring(def, { scoring: {} })), []);
  assert.ok(!JSON.stringify(publicDefinition(now)).includes("Detail"));
});

test("messages: fill-ins, Slack names, and nothing people type gets expanded", () => {
  const def = sanitizeDefinition({ pages: [{ id: "p_a", fields: [{ id: "f_a", type: "short_text", label: "What should we **call** you?", ref: "nick" }, { id: "f_p", type: "password", label: "Code", ref: "code" }] }] });
  const old = sanitizeDefinition({ pages: [{ id: "p_a", fields: [{ id: "f_a", type: "short_text", label: "Name", ref: "before" }] }] });
  const c = { name: "Ada Lovelace", email: "a@b.co", slackId: "U1", form: "Crew *A*", reviewerSlackId: null, reviewerName: "Bo", note: "Nice {link} $& <!here>", link: "https://x.y/f", answer: answerLookup(def, old, { f_a: "<!channel> {email} $1", f_p: true }) };
  assert.equal(renderMessage("Hey {slack}! {answer.nick}{note}", c), "Hey <@U1>! &lt;!channel&gt; {email} $1\n> Nice {link} $&amp; &lt;!here&gt;");
  assert.equal(renderPlain("*Hey* {slack}, {name}, {full_name}: {form} by {reviewer}. {nope} {answer.gone}", c), "Hey there, Ada, Ada Lovelace: Crew *A* by Bo. {nope}");
  assert.equal(renderPlain("{slack}", { ...c, slackName: "ada.l" }), "@ada.l");
  assert.equal(renderPlain("{answer.before}|{answer.code}", c), "<!channel> {email} $1|");
  assert.deepEqual(missingAnswers("{answer.nick} {answer.gone} {answer.code}", def), ["{answer.gone}", "{answer.code}"]);
  const tokens = messageTokens(def, { decision: false });
  assert.equal(tokens[0]!.token, "{slack}");
  assert.deepEqual(tokens.at(-1), { token: "{answer.nick}", label: "What should we call you?", help: "Their answer" });
  assert.ok(!tokens.some((t) => t.token === "{note}"));
});

test("links: one, or several when allowed", () => {
  const check = (raw: string, multiple = false) => FIELDS.url.validate(raw, { id: "f_a", type: "url", label: "", ...(multiple ? { multiple } : {}) }, {});
  assert.deepEqual(check(" github.com/ada "), { value: "https://github.com/ada" });
  assert.deepEqual(check("https://a.co/x,y"), { value: "https://a.co/x,y" });
  for (const two of ["https://a.co https://b.co", "a.co, b.co", "https://a.co,https://b.co"]) assert.match((check(two) as { error: string }).error, /one link/);
  assert.match((check("my site") as { error: string }).error, /full link/);
  assert.deepEqual(check("a.co\nhttps://b.co, a.co ", true), { value: "https://a.co\nhttps://b.co" });
  assert.match((check("a.co and b.co", true) as { error: string }).error, /"and" isn't a link/);
  assert.deepEqual(check("  ", true), { value: null });
  assert.equal(sanitizeDefinition({ pages: [{ id: "p_a", fields: [{ id: "f_a", type: "url", label: "x", multiple: true }, { id: "f_b", type: "email", label: "y", multiple: true }] }] }).pages[0]!.fields.filter((f) => f.multiple).length, 1);
});

test("AI edits: questions keep what the AI wasn't told about", () => {
  const def = sanitizeDefinition({
    pages: [
      { id: "p_a", title: "One", jumps: [], fields: [{ id: "f_a", type: "single_choice", label: "Snack", ref: "snack", required: true, help: "Pick", options: [{ id: "o_x", label: "Chips" }, { id: "o_y", label: "Fruit" }] }, { id: "f_b", type: "short_text", label: "Why", showIf: { match: "all", conditions: [{ source: "f_a", op: "equals", value: "o_x" }] } }] },
      { id: "p_b", kind: "review", fields: [] },
    ],
    endings: [{ id: "e_a", title: "Bye", body: "Done", showPdf: true }],
  });
  assert.deepEqual(sanitizeDefinition(fromPlain(toPlain(def), def)), def);
  const next = sanitizeDefinition(
    fromPlain({ endingTitle: "Thanks", pages: [{ id: "p_a", title: "", fields: [{ id: "f_b", label: "Tell us why" }, { id: "f_a", help: "", options: ["Fruit", "Nuts"] }, { type: "email", label: "Email", ref: "Your Email" }, { id: "f_b", type: "url", label: "Copy" }, { type: "payment", label: "Pay" }, null, { type: "nope" }] }, { id: "p_b" }] }, def),
  );
  const [b, a, email, copy, ...rest] = next.pages[0]!.fields;
  assert.equal(b!.label, "Tell us why");
  assert.equal(b!.showIf?.conditions[0]?.source, "f_a");
  assert.deepEqual([a!.label, a!.ref, a!.required, a!.help, a!.options?.map((o) => o.label), a!.options?.[0]?.id], ["Snack", "snack", true, undefined, ["Fruit", "Nuts"], "o_y"]);
  assert.deepEqual([email!.type, email!.ref], ["email", "your_email"]);
  assert.ok(copy!.type === "url" && copy!.id !== "f_b" && !rest.length);
  assert.equal(next.pages[0]!.title, undefined);
  assert.equal(next.pages[1]!.kind, "review");
  assert.deepEqual([next.endings?.[0]?.title, next.endings?.[0]?.body, next.endings?.[0]?.showPdf], ["Thanks", "Done", true]);
  assert.deepEqual(droppedQuestions(def, sanitizeDefinition(fromPlain({ pages: [{ id: "p_a", fields: [{ id: "f_a" }] }] }, def))), ["Why"]);
  assert.equal(fromPlain({ pages: "x" }).pages.length, 1);
});
