<script setup lang="ts">
import { presetTheme } from "#shared/theme/presets";

definePageMeta({ layout: "blank" });
const { load } = useMe();
const { meta, load: loadMeta } = useMeta();
const [me] = await Promise.all([load(true).catch(() => null), loadMeta().catch(() => null)]);
if (me?.user) await navigateTo("/dashboard", { replace: true });
const appName = computed(() => meta.value?.appName ?? "Formwork");
useHead({
  title: () => `${appName.value}: forms for Hack Club`,
  meta: [{ name: "description", content: "A free, open form builder for Hack Club. Logic, calculations, uploads, reviewing, Hack Club sign-in and fully custom designs, with no paywalls." }],
});

const heroThemes = [
  { theme: presetTheme("hackclub"), title: "Ship your project" },
  { theme: presetTheme("retroOs"), title: "Join the club" },
  { theme: presetTheme("glass"), title: "Hackathon sign-up" },
  { theme: presetTheme("terminal"), title: "> apply.sh" },
  { theme: presetTheme("brutalist"), title: "Order stickers" },
];

const FEATURES = [
  { icon: "⑂", title: "Logic that keeps up", body: "Show and hide questions, skip pages, branch to different endings, and pipe answers into later questions with {{name}}." },
  { icon: "∑", title: "Calculations & quizzes", body: "Formulas for totals, scores and anything else. Quiz scoring with points per option and a results page." },
  { icon: "✓", title: "Review like cont.d", body: "Accept, ask for more info or reject, with Slack DMs. Rubrics, weighted star scores, blind review, comments and undo." },
  { icon: "⚑", title: "Hack Club sign-in", body: "Require sign-in, limit to verified or YSWS-eligible Hack Clubbers, and prefill name, email, Slack ID and address." },
  { icon: "◐", title: "Any look you want", body: "Classic cards, one question at a time, split screens, chat. Gradients, patterns, images, animated backgrounds, custom CSS." },
  { icon: "✦", title: "AI themes", body: "Point it at a GitHub repo, a website or a few screenshots and get a form that looks like it belongs there." },
  { icon: "⇪", title: "Every field type", body: "Uploads, signatures, ratings, NPS, matrices, ranking, addresses, GitHub repos, time zones, weekly availability and more." },
  { icon: "⚡", title: "Pipes everywhere", body: "Webhooks with signatures, Slack channel posts, email notifications and confirmations, CSV and JSON exports." },
  { icon: "▦", title: "Analytics", body: "Views, starts, completion rate, where people drop off, and per-question charts for every answer." },
];

const FREE = ["Unlimited forms and responses", "Conditional logic & jumps", "Calculations & quizzes", "File uploads & signatures", "Partial responses", "Custom backgrounds, fonts & CSS", "Remove branding", "Webhooks & Slack", "Collaborators", "Embeds & popups"];
</script>

<template>
  <div class="landing">
    <header class="ld-nav">
      <NuxtLink to="/" class="brand">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="var(--accent)" /><path d="M8 8.5h8M8 12h8M8 15.5h5" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
        <span>{{ appName }}</span>
      </NuxtLink>
      <div class="grow" />
      <NuxtLink to="/login?next=/dashboard" class="btn btn-sm">Sign in</NuxtLink>
    </header>

    <section class="ld-hero">
      <div class="ld-hero-copy">
        <span class="ld-kicker">Made for Hack Club · free and open source</span>
        <h1>Forms that look like <span class="ld-hl">your</span> project, not someone else's.</h1>
        <p class="ld-lead">Everything the paid form builders lock behind a plan (logic, calculations, uploads, partial responses, custom designs) plus reviewing, Hack Club sign-in and an AI that designs your theme from a repo or a screenshot.</p>
        <div class="row row-wrap" style="gap: 10px">
          <a :href="loginUrl('/dashboard')" class="btn btn-primary btn-lg">Sign in with Hack Club</a>
          <a href="#features" class="btn btn-lg btn-ghost">See what it does ↓</a>
        </div>
      </div>
      <div class="ld-stack" aria-hidden="true">
        <div v-for="(h, i) in heroThemes" :key="i" class="ld-stack-item" :style="{ '--i': i }">
          <DesignThemeSwatch :theme="h.theme" :title="h.title" :height="210" />
        </div>
      </div>
    </section>

    <section id="features" class="ld-section">
      <h2 class="ld-h2">Everything, without the paywall</h2>
      <div class="ld-features">
        <article v-for="f in FEATURES" :key="f.title" class="ld-feature">
          <span class="ld-feature-icon" aria-hidden="true">{{ f.icon }}</span>
          <h3>{{ f.title }}</h3>
          <p class="text-2">{{ f.body }}</p>
        </article>
      </div>
    </section>

    <section class="ld-section ld-ai">
      <div class="ld-ai-copy">
        <span class="ld-kicker">AI designer</span>
        <h2 class="ld-h2" style="text-align: left">“Make it look like hackclub/disposition.”</h2>
        <p class="text-2">Give the designer a GitHub repo and it reads the stylesheets, components, fonts and wallpapers. Give it a website or screenshots and it studies those. You get a complete theme you can apply in one click and fine-tune by hand: colors, type, card shapes, window chrome, backgrounds and custom CSS.</p>
      </div>
      <div class="ld-ai-demo">
        <div class="ld-ai-input"><span class="muted">GitHub repo</span><strong>hackclub/disposition</strong></div>
        <div class="ld-ai-arrow" aria-hidden="true">↓</div>
        <DesignThemeSwatch :theme="presetTheme('retroOs')" title="Disposition sign-up" :height="200" style="border-radius: 12px; border: 1px solid var(--border)" />
      </div>
    </section>

    <section class="ld-section">
      <h2 class="ld-h2">Free. All of it.</h2>
      <ul class="ld-free">
        <li v-for="f in FREE" :key="f"><span aria-hidden="true">✓</span>{{ f }}</li>
      </ul>
      <div class="ld-cta">
        <a :href="loginUrl('/dashboard')" class="btn btn-primary btn-lg">Build a form</a>
        <p class="muted small">Sign in with your Hack Club account. No credit card, no trial, no limits.</p>
      </div>
    </section>

    <footer class="ld-foot muted small">{{ appName }} · a free form builder for Hack Club</footer>
  </div>
</template>

<style>
.landing {
  min-height: 100vh;
  background:
    radial-gradient(1000px 520px at 85% -5%, #ffe1e6 0, transparent 60%),
    radial-gradient(800px 480px at -10% 30%, #ffefdf 0, transparent 60%),
    var(--bg);
  overflow-x: hidden;
}
.ld-nav {
  display: flex;
  align-items: center;
  max-width: 1180px;
  margin: 0 auto;
  padding: 18px 24px;
}
.ld-hero {
  max-width: 1180px;
  margin: 0 auto;
  padding: 40px 24px 72px;
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  gap: 40px;
  align-items: center;
}
.ld-kicker {
  display: inline-block;
  font-size: 12px;
  font-weight: 650;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 4px 10px;
  border-radius: 99px;
  margin-bottom: 18px;
}
.ld-hero h1 {
  font-size: clamp(34px, 5vw, 56px);
  line-height: 1.05;
  letter-spacing: -0.03em;
  font-weight: 800;
}
.ld-hl {
  background: linear-gradient(120deg, var(--red), var(--orange));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.ld-lead {
  font-size: 17px;
  line-height: 1.6;
  color: var(--text-2);
  margin: 20px 0 28px;
  max-width: 560px;
}
.ld-stack {
  position: relative;
  height: 400px;
}
.ld-stack-item {
  position: absolute;
  width: 300px;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: var(--shadow-lg);
  border: 1px solid rgba(0, 0, 0, 0.06);
  left: calc(var(--i) * 42px);
  top: calc(var(--i) * 34px);
  transform: rotate(calc((var(--i) - 2) * 3deg));
  transition: transform 0.3s;
  animation: ld-float 6s ease-in-out infinite;
  animation-delay: calc(var(--i) * -1.1s);
}
.ld-stack-item:hover {
  transform: rotate(0) translateY(-8px) scale(1.03);
  z-index: 10;
}
@keyframes ld-float {
  50% {
    translate: 0 -6px;
  }
}
.ld-section {
  max-width: 1180px;
  margin: 0 auto;
  padding: 56px 24px;
}
.ld-h2 {
  font-size: clamp(24px, 3vw, 34px);
  letter-spacing: -0.02em;
  text-align: center;
  margin-bottom: 32px;
}
.ld-features {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}
.ld-feature {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ld-feature-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 800;
  margin-bottom: 6px;
}
.ld-ai {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 48px;
  align-items: center;
}
.ld-ai-copy p {
  font-size: 16px;
  line-height: 1.6;
  margin-top: -12px;
}
.ld-ai-demo {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--surface);
  padding: 18px;
  border-radius: 18px;
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
}
.ld-ai-input {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  font-family: var(--mono);
  font-size: 13px;
}
.ld-ai-arrow {
  text-align: center;
  color: var(--accent);
  font-weight: 800;
}
.ld-free {
  list-style: none;
  padding: 0;
  margin: 0 auto;
  max-width: 760px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 28px;
  font-size: 15px;
}
.ld-free li {
  display: flex;
  gap: 10px;
  align-items: center;
}
.ld-free li span {
  color: var(--success);
  font-weight: 800;
}
.ld-cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  margin-top: 40px;
}
.ld-foot {
  text-align: center;
  padding: 24px;
  border-top: 1px solid var(--border);
}
@media (max-width: 900px) {
  .ld-hero,
  .ld-ai {
    grid-template-columns: 1fr;
  }
  .ld-stack {
    height: 360px;
  }
  .ld-features {
    grid-template-columns: 1fr 1fr;
  }
}
@media (max-width: 600px) {
  .ld-features,
  .ld-free {
    grid-template-columns: 1fr;
  }
  .ld-stack-item {
    width: 240px;
    left: calc(var(--i) * 20px);
  }
}
</style>
