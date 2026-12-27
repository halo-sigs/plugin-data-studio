<script setup lang="ts">
import type { DataQuery, DateRange } from '@/types';
import { VButton } from '@halo-dev/components';
import { computed, shallowRef, watch } from 'vue';
import TablerX from '~icons/tabler/x';
import DateRangePicker from './DateRangePicker.vue';

const props = defineProps<{ query: DataQuery }>();
const emit = defineEmits<{ apply: [query: DataQuery]; close: [] }>();

function lines(value: string): string[] {
  return [
    ...new Set(
      value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    ),
  ];
}

const fieldText = shallowRef('');
const labelText = shallowRef('');
const sortText = shallowRef('');
const createdRange = shallowRef<DateRange>();
// Route updates can recreate equal arrays; only a real change may replace the draft.
watch(
  () => JSON.stringify(props.query),
  () => {
    const { query } = props;
    fieldText.value = query.fieldSelectors.join('\n');
    labelText.value = query.labelSelectors.join('\n');
    sortText.value = query.sorts.join('\n');
    createdRange.value = query.createdRange;
  },
  { immediate: true }
);
const draft = computed<DataQuery>(() => ({
  fieldSelectors: lines(fieldText.value),
  labelSelectors: lines(labelText.value),
  sorts: lines(sortText.value),
  createdRange: createdRange.value,
}));
const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(props.query));

function apply() {
  if (dirty.value) emit('apply', draft.value);
}
</script>

<template>
  <form
    class="studio-query-panel"
    @submit.prevent="apply"
    @keydown.enter.meta.prevent="apply"
    @keydown.enter.ctrl.prevent="apply"
    @keydown.esc.stop="emit('close')"
  >
    <label>
      <span class="studio-query-label">字段</span>
      <div class="studio-query-input">
        <textarea
          v-model="fieldText"
          rows="2"
          spellcheck="false"
          placeholder="spec.slug=hello&#10;metadata.name=post-1"
        ></textarea>
      </div>
    </label>
    <label>
      <span class="studio-query-label">标签</span>
      <div class="studio-query-input">
        <textarea
          v-model="labelText"
          rows="2"
          spellcheck="false"
          placeholder="app=halo&#10;env!=test"
        ></textarea>
      </div>
    </label>
    <label>
      <span class="studio-query-label">排序</span>
      <div class="studio-query-input">
        <textarea
          v-model="sortText"
          rows="2"
          spellcheck="false"
          placeholder="metadata.creationTimestamp,desc&#10;metadata.name"
        ></textarea>
      </div>
    </label>
    <div class="studio-query-panel-row">
      <span>创建时间</span>
      <div class="studio-query-panel-range">
        <DateRangePicker v-model="createdRange" />
        <button
          v-if="createdRange"
          type="button"
          class="studio-query-panel-clear"
          aria-label="清除创建时间"
          @click="createdRange = undefined"
        >
          <TablerX aria-hidden="true" />
        </button>
      </div>
    </div>
    <div class="studio-query-panel-actions">
      <VButton size="sm" @click="emit('close')">收起</VButton>
      <VButton
        size="sm"
        color="neutral"
        variant="solid"
        :disabled="!dirty"
        title="Ctrl / ⌘ + Enter"
        @click="apply"
        >应用</VButton
      >
    </div>
  </form>
</template>
