<script setup lang="ts">
// One bar per day. Hover or focus a day to read it.
const props = defineProps<{ days: { day: string; n: number }[]; noun: string }>();
const top = computed(() => Math.max(1, ...props.days.map((d) => d.n)));
const ticks = computed(() => (top.value === 1 ? [1, 0] : [top.value, Math.round(top.value / 2), 0]));
const label = (day: string) => fmtDate(`${day}T12:00:00`, { month: "short", day: "numeric" });
</script>

<template>
  <figure class="grid grid-cols-[auto_1fr] gap-x-3 text-xs text-muted">
    <div class="flex h-44 flex-col justify-between text-right tabular-nums"><span v-for="t in ticks" :key="t" class="-my-2">{{ t }}</span></div>
    <div class="relative flex h-44 items-end gap-0.5 border-b border-accented">
      <i class="absolute inset-x-0 top-0 border-t border-default" /><i v-if="ticks.length > 2" class="absolute inset-x-0 top-1/2 border-t border-default" />
      <UTooltip v-for="d in days" :key="d.day" :delay-duration="0" :text="`${label(d.day)}: ${plural(d.n, noun)}`">
        <button type="button" class="group relative flex h-full flex-1 items-end outline-none" :aria-label="`${label(d.day)}: ${plural(d.n, noun)}`"><i class="mx-auto block w-full max-w-6 rounded-t bg-primary group-hover:bg-primary/75 group-focus-visible:bg-primary/75" :style="{ height: d.n ? `max(3px, ${(d.n / top) * 100}%)` : '0' }" /></button>
      </UTooltip>
    </div>
    <span />
    <div class="mt-2 flex justify-between"><span>{{ label(days[0]!.day) }}</span><span>{{ label(days.at(-1)!.day) }}</span></div>
  </figure>
</template>
