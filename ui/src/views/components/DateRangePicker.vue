<script setup lang="ts">
import type { DateRange } from '@/types';
import { formatDateRange } from '@/utils/date-range';
import {
  VDateRangePickerDropdown,
  type DatePickerPreset,
  type DateRangeValue,
} from '@halo-dev/components';
import { useMediaQuery } from '@vueuse/core';
import { computed } from 'vue';
import TablerCalendar from '~icons/tabler/calendar';
import TablerChevronDown from '~icons/tabler/chevron-down';

const model = defineModel<DateRange>();

function formatDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateAtOffset(days: number): Date {
  const value = new Date();
  value.setDate(value.getDate() + days);
  return value;
}
function range(start: Date, end: Date): DateRange {
  return { start: formatDate(start), end: formatDate(end) };
}

const presets: DatePickerPreset<DateRangeValue>[] = [
  { label: '今天', value: () => range(dateAtOffset(0), dateAtOffset(0)) },
  { label: '昨天', value: () => range(dateAtOffset(-1), dateAtOffset(-1)) },
  { label: '最近 7 天', value: () => range(dateAtOffset(-6), dateAtOffset(0)) },
  { label: '最近 30 天', value: () => range(dateAtOffset(-29), dateAtOffset(0)) },
  {
    label: '本月',
    value: () => {
      const now = dateAtOffset(0);
      return range(new Date(now.getFullYear(), now.getMonth(), 1), now);
    },
  },
  {
    label: '上月',
    value: () => {
      const now = dateAtOffset(0);
      return range(
        new Date(now.getFullYear(), now.getMonth() - 1, 1),
        new Date(now.getFullYear(), now.getMonth(), 0)
      );
    },
  },
];

const value = computed<DateRangeValue | undefined>({
  get: () => model.value,
  set: (next) => {
    model.value = next?.start && next.end ? { start: next.start, end: next.end } : undefined;
  },
});
const narrow = useMediaQuery('(max-width: 639px)');
</script>

<template>
  <VDateRangePickerDropdown
    v-model="value"
    locale="zh-CN"
    :presets="presets"
    :number-of-months="narrow ? 1 : 2"
    placement="bottom-start"
    clear-label="清除"
  >
    <template #trigger="{ open }">
      <button
        type="button"
        class="studio-date-trigger"
        :class="{ empty: !model }"
        :aria-expanded="open"
      >
        <TablerCalendar aria-hidden="true" />
        <span class="studio-date-trigger-label">{{ model ? formatDateRange(model) : '不限' }}</span>
        <TablerChevronDown aria-hidden="true" />
      </button>
    </template>
  </VDateRangePickerDropdown>
</template>
