<script setup lang="ts">
// Pick a day, then a time. Times show in the person's own time zone.
import type { FormField, ScheduleValue } from "#shared/forms/types";
import { dayIn, possibleSlots, type Slot } from "#shared/forms/schedule";
import { browserTimeZone, timeZones } from "#shared/forms/time";
import { RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [ScheduleValue | null] }>();
const run = inject(RUN)!;
const value = computed(() => (props.modelValue && typeof props.modelValue === "object" ? (props.modelValue as ScheduleValue) : null));
const zone = ref(value.value?.timezone ?? props.field.schedule?.timezone ?? "UTC");
const slots = ref<Slot[]>([]);
const status = ref<"loading" | "ready" | "error">("loading");
const message = ref("");
const day = ref("");
const month = ref("");

async function load() {
  if (run.static) {
    slots.value = possibleSlots(props.field.schedule!).map((s) => ({ start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString() }));
    status.value = "ready";
    return;
  }
  try {
    slots.value = (await $fetch<{ slots: Slot[] }>(`/api/f/${run.slug}/slots/${props.field.id}${run.preview ? "?preview=1" : ""}`, { headers: run.headers() })).slots;
    status.value = "ready";
  } catch (e) {
    status.value = "error";
    message.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? "Couldn't load the times";
  }
}
onMounted(async () => {
  if (!value.value && !run.static) zone.value = browserTimeZone();
  await load();
  const first = value.value?.start ?? slots.value[0]?.start;
  if (first) {
    day.value = dayIn(Date.parse(first), zone.value);
    month.value = day.value.slice(0, 7);
  }
});
watch(() => run.static && JSON.stringify(props.field.schedule), () => run.static && load());
// Someone else may have taken the slot between picking and sending.
watch(
  () => props.invalid,
  async (bad) => {
    if (!bad || run.static || !value.value) return;
    await load();
    if (!slots.value.some((s) => s.start === value.value?.start)) emit("update:modelValue", null);
  },
);

const byDay = computed(() => {
  const out = new Map<string, Slot[]>();
  for (const s of slots.value) {
    const d = dayIn(Date.parse(s.start), zone.value);
    out.set(d, [...(out.get(d) ?? []), s]);
  }
  return out;
});
const months = computed(() => [...new Set([...byDay.value.keys()].map((d) => d.slice(0, 7)))].sort());
const monthAt = computed(() => months.value.indexOf(month.value));
watch(months, (m) => m.length && !m.includes(month.value) && (month.value = m[0]!));
const cells = computed(() => {
  if (!month.value) return [];
  const first = new Date(`${month.value}-01T00:00:00Z`);
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return [...Array.from({ length: first.getUTCDay() }, () => null), ...Array.from({ length }, (_, i) => `${month.value}-${String(i + 1).padStart(2, "0")}`)];
});
const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(`${d}T00:00:00Z`));
const fmtTime = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone.value, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const zones = computed(() => [...new Set([zone.value, ...(import.meta.client ? timeZones() : [])])]);
const pick = (s: Slot) => !props.disabled && emit("update:modelValue", { ...s, timezone: zone.value });
function setZone(z: string) {
  zone.value = z;
  if (value.value) {
    emit("update:modelValue", { ...value.value, timezone: z });
    day.value = dayIn(Date.parse(value.value.start), z);
  } else if (!byDay.value.has(day.value)) day.value = [...byDay.value.keys()][0] ?? "";
}
</script>

<template>
  <div :id="inputId" class="fw-schedule" :aria-invalid="invalid">
    <p v-if="status !== 'ready' || !slots.length" class="fw-schedule-empty">{{ status === "loading" ? "Finding free times" : status === "error" ? message : "No times are open right now" }}</p>
    <template v-else>
      <div class="fw-cal">
        <div class="fw-cal-head">
          <strong>{{ month && fmtDay(`${month}-01`, { month: "long", year: "numeric" }) }}</strong>
          <button type="button" aria-label="Previous month" :disabled="monthAt <= 0" @click="month = months[monthAt - 1]!"><UIcon name="i-lucide-chevron-left" /></button>
          <button type="button" aria-label="Next month" :disabled="monthAt >= months.length - 1" @click="month = months[monthAt + 1]!"><UIcon name="i-lucide-chevron-right" /></button>
        </div>
        <div class="fw-cal-grid">
          <span v-for="d in ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']" :key="d" aria-hidden="true">{{ d }}</span>
          <template v-for="(d, i) in cells" :key="d ?? `x${i}`">
            <i v-if="!d" />
            <button v-else type="button" :disabled="!byDay.has(d) || disabled" :aria-pressed="day === d" :aria-label="fmtDay(d, { weekday: 'long', month: 'long', day: 'numeric' })" @click="day = d">{{ Number(d.slice(8)) }}</button>
          </template>
        </div>
      </div>
      <div class="fw-times">
        <strong>{{ day && fmtDay(day, { weekday: "long", month: "short", day: "numeric" }) }}</strong>
        <div role="radiogroup" aria-label="Times">
          <button v-for="s in byDay.get(day) ?? []" :key="s.start" type="button" role="radio" :aria-checked="value?.start === s.start" :disabled="disabled" @click="pick(s)">{{ fmtTime(s.start) }}</button>
        </div>
      </div>
      <label class="fw-schedule-zone"><UIcon name="i-lucide-globe" /><select :value="zone" aria-label="Time zone" @change="setZone(($event.target as HTMLSelectElement).value)"><option v-for="z in zones" :key="z" :value="z">{{ z.replace(/_/g, " ") }}</option></select></label>
    </template>
  </div>
</template>
