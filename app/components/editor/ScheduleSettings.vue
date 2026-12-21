<script setup lang="ts">
import type { FormField } from "#shared/forms/types";
import { defaultSchedule, type ScheduleConfig, type Weekday } from "#shared/forms/schedule";
import { browserTimeZone, timeZones } from "#shared/forms/time";

const props = defineProps<{ field: FormField }>();
const editor = useEditor();
const c = computed(() => props.field.schedule ?? defaultSchedule());
const set = (patch: Partial<ScheduleConfig>) => editor.patchField(props.field.id, { schedule: { ...c.value, ...patch } });
const DAYS: { key: Weekday; label: string }[] = [
  { key: 1, label: "Mon" },
  { key: 2, label: "Tue" },
  { key: 3, label: "Wed" },
  { key: 4, label: "Thu" },
  { key: 5, label: "Fri" },
  { key: 6, label: "Sat" },
  { key: 0, label: "Sun" },
];
const TIMES = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const timeItems = TIMES.map((value) => ({ value, label: value === "24:00" ? "Midnight" : new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(`2026-01-01T${value}:00Z`)) }));
const setDay = (day: Weekday, hours: [string, string] | undefined) => {
  const { [day]: _, ...rest } = c.value.hours;
  set({ hours: hours ? { ...rest, [day]: hours } : rest });
};
const zones = [...new Set([browserTimeZone(), ...timeZones()])];
</script>

<template>
  <div class="grid grid-cols-2 gap-3">
    <UFormField label="Length"><PanelNum :model-value="c.duration" :min="5" :max="480" :step="5" suffix="min" @update:model-value="set({ duration: $event ?? 30 })" /></UFormField>
    <UFormField label="Gap between"><PanelNum :model-value="c.buffer" :min="0" :max="240" :step="5" suffix="min" @update:model-value="set({ buffer: $event ?? 0 })" /></UFormField>
    <UFormField label="Earliest notice"><PanelNum :model-value="c.notice" :min="0" :max="720" :step="1" suffix="hours" @update:model-value="set({ notice: $event ?? 0 })" /></UFormField>
    <UFormField label="Days ahead"><PanelNum :model-value="c.days" :min="1" :max="180" :step="1" suffix="days" @update:model-value="set({ days: $event ?? 14 })" /></UFormField>
    <UFormField label="People per slot"><PanelNum :model-value="c.capacity" :min="1" :max="1000" :step="1" @update:model-value="set({ capacity: $event ?? 1 })" /></UFormField>
  </div>
  <UFormField label="Time zone"><USelectMenu :model-value="c.timezone" :items="zones" @update:model-value="set({ timezone: $event as string })" /></UFormField>
  <!-- Not a UFormField: that would give every control in here the same id. -->
  <fieldset>
    <legend class="mb-1.5 text-xs font-medium">Hours</legend>
    <div class="grid gap-1.5">
      <div v-for="d in DAYS" :key="d.key" class="flex h-8 items-center gap-2">
        <UCheckbox :model-value="!!c.hours[d.key]" :label="d.label" size="sm" class="w-14 shrink-0" @update:model-value="setDay(d.key, $event ? ['09:00', '17:00'] : undefined)" />
        <template v-if="c.hours[d.key]">
          <USelect size="sm" class="min-w-0 flex-1" :model-value="c.hours[d.key]![0]" :items="timeItems.slice(0, -1)" :aria-label="`${d.label} from`" @update:model-value="setDay(d.key, [$event, $event < c.hours[d.key]![1] ? c.hours[d.key]![1] : '24:00'])" />
          <USelect size="sm" class="min-w-0 flex-1" :model-value="c.hours[d.key]![1]" :items="timeItems.filter((t) => t.value > c.hours[d.key]![0])" :aria-label="`${d.label} until`" @update:model-value="setDay(d.key, [c.hours[d.key]![0], $event])" />
        </template>
        <span v-else class="text-xs text-muted">Closed</span>
      </div>
    </div>
  </fieldset>
  <UFormField label="Where" description="A room, an address or a call link. Goes in the calendar invite."><UInput :model-value="c.location ?? ''" @update:model-value="set({ location: String($event) })" /></UFormField>
  <UFormField label="Skip times when I'm busy"><EditorConnectionSelect :model-value="c.calendarId" type="calendar" optional @update:model-value="set({ calendarId: $event })" /></UFormField>
</template>
