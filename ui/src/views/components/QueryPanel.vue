<script setup lang="ts">
import type { DataQuery, DateRange, Scheme } from '@/types';
import { exportFieldPaths } from '@/utils/export';
import { VButton } from '@halo-dev/components';
import { computed, shallowRef, watch } from 'vue';
import TablerX from '~icons/tabler/x';
import DateRangePicker from './DateRangePicker.vue';

const props = defineProps<{ query: DataQuery; scheme?: Scheme }>();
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
const hasDraft = computed(
  () =>
    draft.value.fieldSelectors.length > 0 ||
    draft.value.labelSelectors.length > 0 ||
    draft.value.sorts.length > 0 ||
    !!draft.value.createdRange
);

const suggestedFields = computed(() => {
  if (!props.scheme) return [];
  return exportFieldPaths(props.scheme)
    .filter((path) => path !== 'metadata.labels' && path !== 'metadata.annotations')
    .slice(0, 8);
});

const fieldPlaceholder = computed(() => {
  const firstSpec = suggestedFields.value.find((path) => path.startsWith('spec.'));
  return firstSpec ? `${firstSpec}=value\nmetadata.name=example` : 'metadata.name=example';
});

function appendFieldSuggestion(path: string, event: MouseEvent) {
  if (event.shiftKey) {
    const existing = lines(sortText.value);
    const term = `${path},desc`;
    if (!existing.includes(term)) {
      sortText.value = [...existing, term].join('\n');
    }
    return;
  }
  const existing = lines(fieldText.value);
  const prefix = `${path}=`;
  if (!existing.some((line) => line.startsWith(prefix))) {
    fieldText.value = [...existing, prefix].join('\n');
  }
}

function clearDraft() {
  fieldText.value = '';
  labelText.value = '';
  sortText.value = '';
  createdRange.value = undefined;
}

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
    <div class="studio-query-grid">
      <label class="studio-query-field">
        <span class="studio-query-label">字段筛选 <span class="studio-query-sub">每行一条</span></span>
        <div class="studio-query-input">
          <textarea
            v-model="fieldText"
            rows="2"
            spellcheck="false"
            :placeholder="fieldPlaceholder"
          ></textarea>
        </div>
      </label>
      <label class="studio-query-field">
        <span class="studio-query-label">标签筛选 <span class="studio-query-sub">key=value</span></span>
        <div class="studio-query-input">
          <textarea
            v-model="labelText"
            rows="2"
            spellcheck="false"
            placeholder="app=halo&#10;env!=test"
          ></textarea>
        </div>
      </label>
      <label class="studio-query-field">
        <span class="studio-query-label">排序规则 <span class="studio-query-sub">字段,desc</span></span>
        <div class="studio-query-input">
          <textarea
            v-model="sortText"
            rows="2"
            spellcheck="false"
            placeholder="metadata.creationTimestamp,desc&#10;metadata.name"
          ></textarea>
        </div>
      </label>
    </div>

    <div v-if="suggestedFields.length" class="studio-query-suggestions">
      <span class="studio-query-suggestions-label">常用字段</span>
      <div class="studio-query-suggestions-list">
        <button
          v-for="path in suggestedFields"
          :key="path"
          type="button"
          class="studio-query-chip"
          title="点击加入字段筛选，Shift + 点击加入排序"
          @click="appendFieldSuggestion(path, $event)"
        >
          {{ path }}
        </button>
      </div>
    </div>

    <div class="studio-query-footer">
      <div class="studio-query-panel-row">
        <span class="studio-query-label studio-query-label--inline">创建时间</span>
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
        <VButton v-if="hasDraft" size="sm" variant="ghost" @click="clearDraft">清空</VButton>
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
    </div>
  </form>
</template>
