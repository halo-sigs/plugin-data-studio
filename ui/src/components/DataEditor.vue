<script setup lang="ts">
import type { Scheme, Unstructured } from '@/types';
import { isJsonEqual, isJsonObject } from '@/utils/json';
import { createResourceTemplate } from '@/utils/resource';
import {
  Toast,
  VButton,
  VSegmentedControl,
  type SegmentedControlOption,
} from '@halo-dev/components';
import { useClipboard } from '@vueuse/core';
import { computed, resolveComponent, shallowRef, watch } from 'vue';
import TablerBraces from '~icons/tabler/braces';
import TablerCheck from '~icons/tabler/check';
import TablerCopy from '~icons/tabler/copy';
import TablerRotate from '~icons/tabler/rotate';
import TreeEditor from './TreeEditor.vue';

type EditorMode = 'visual' | 'json';

const props = defineProps<{ data?: Unstructured; scheme: Scheme }>();
const CodeEditor = resolveComponent('VCodemirror');
const schemaEditor = shallowRef<InstanceType<typeof TreeEditor>>();
const mode = shallowRef<EditorMode>('json');
const ready = shallowRef(false);
const schemaError = shallowRef('');
const notice = shallowRef('');
const errors = shallowRef<string[]>([]);
const hasInlineDraft = shallowRef(false);

const modeOptions = computed<SegmentedControlOption<EditorMode>[]>(() => [
  { value: 'visual', label: '可视化', disabled: !ready.value || !!schemaError.value },
  { value: 'json', label: 'JSON' },
]);
const initialValue = computed(() => props.data ?? createResourceTemplate(props.scheme));
const text = shallowRef(JSON.stringify(initialValue.value, null, 2));
const baseline = shallowRef(initialValue.value);
const parsed = computed(() => {
  try {
    const value: unknown = JSON.parse(text.value);
    if (!isJsonObject(value)) return { error: '资源必须是 JSON 对象。' };
    return { value, error: '' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'JSON 语法错误' };
  }
});
const dirty = computed(
  () => hasInlineDraft.value || !!parsed.value.error || !isJsonEqual(parsed.value.value, baseline.value)
);
const statusLabel = computed(() => {
  if (!props.data) return '尚未创建';
  return dirty.value ? '有未保存更改' : '已同步';
});

const { copy, copied } = useClipboard({ copiedDuring: 1500 });

watch(
  () => props.data,
  () => {
    baseline.value = initialValue.value;
    text.value = JSON.stringify(initialValue.value, null, 2);
    hasInlineDraft.value = false;
    errors.value = [];
    notice.value = '';
    if (mode.value === 'visual') {
      try {
        if (!schemaEditor.value?.prepare(initialValue.value)) mode.value = 'json';
      } catch {
        mode.value = 'json';
      }
    }
  }
);
watch(text, () => {
  errors.value = [];
});

function handleTreeChange(value: unknown) {
  hasInlineDraft.value = false;
  text.value = JSON.stringify(value, null, 2);
}

function flush() {
  if (mode.value === 'visual' && ready.value) {
    hasInlineDraft.value = false;
    text.value = JSON.stringify(schemaEditor.value?.getValue(), null, 2);
  }
}

async function copyJson() {
  flush();
  await copy(text.value);
  Toast.success('已复制 JSON');
}

function resetDraft() {
  hasInlineDraft.value = false;
  text.value = JSON.stringify(baseline.value, null, 2);
  errors.value = [];
  notice.value = '';
  if (mode.value === 'visual') {
    try {
      schemaEditor.value?.prepare(baseline.value);
    } catch {
      mode.value = 'json';
    }
  }
}

function switchMode(next: string | number) {
  if (next !== 'visual' && next !== 'json') return;
  if (next === mode.value) return;
  notice.value = '';
  if (next === 'visual') {
    if (!ready.value || schemaError.value) return;
    if (parsed.value.error) {
      notice.value = '请先修复 JSON 语法错误，再切换到可视化。当前内容已保留。';
      return;
    }
    try {
      if (!schemaEditor.value?.prepare(parsed.value.value)) {
        notice.value = '可视化编辑器尚未就绪，请继续使用 JSON 编辑。';
        return;
      }
    } catch {
      notice.value = '此数据暂时无法用可视化编辑器打开，请继续使用 JSON 编辑。';
      return;
    }
  }
  flush();
  mode.value = next;
}

function getData(): Unstructured | undefined {
  flush();
  if (!ready.value || schemaError.value) {
    errors.value = [schemaError.value || '正在加载模型定义，请稍后再保存。'];
    return;
  }
  if (parsed.value.error || !parsed.value.value) {
    errors.value = [parsed.value.error];
    return;
  }
  const value = parsed.value.value;
  if (
    props.data &&
    (value.kind !== props.data.kind ||
      value.apiVersion !== props.data.apiVersion ||
      !isJsonObject(value.metadata) ||
      value.metadata.name !== props.data.metadata.name)
  ) {
    errors.value = ['编辑已有记录时不能更改 apiVersion、kind 或 metadata.name。'];
    return;
  }
  errors.value = (schemaEditor.value?.validate(value) ?? []).map(
    (error) => `${error.path.join('.') || 'root'}: ${error.message}`
  );
  if (errors.value.length) return;
  return value as unknown as Unstructured;
}

defineExpose({ getData, dirty, flush, resetDraft });
</script>

<template>
  <div class="studio-editor">
    <div class="studio-editor-toolbar">
      <VSegmentedControl
        :model-value="mode"
        :options="modeOptions"
        size="sm"
        aria-label="编辑模式"
        @update:model-value="switchMode"
      />
      <div class="studio-editor-toolbar-actions">
        <VButton v-if="dirty && props.data" size="sm" variant="ghost" @click="resetDraft">
          <template #icon><TablerRotate aria-hidden="true" /></template>还原
        </VButton>
        <VButton size="sm" variant="ghost" @click="copyJson">
          <template #icon>
            <TablerCheck v-if="copied" class=":uno: text-success-strong" aria-hidden="true" />
            <TablerCopy v-else aria-hidden="true" />
          </template>
          {{ copied ? '已复制' : '复制' }}
        </VButton>
        <VButton
          v-if="mode === 'json'"
          size="sm"
          variant="outline"
          :disabled="!!parsed.error"
          @click="text = JSON.stringify(parsed.value, null, 2)"
        >
          <template #icon><TablerBraces aria-hidden="true" /></template>格式化
        </VButton>
      </div>
    </div>
    <div v-if="notice || schemaError" class="studio-editor-message" role="status">
      {{ schemaError || notice }}
    </div>
    <div v-if="errors.length" class="studio-editor-errors" role="alert">
      <p class=":uno: font-medium">无法保存，请检查以下内容：</p>
      <ul>
        <li v-for="error in errors" :key="error">{{ error }}</li>
      </ul>
    </div>
    <div v-show="mode === 'json'" class="studio-editor-code" aria-label="JSON 编辑器">
      <component :is="CodeEditor" v-model="text" language="json" height="100%" />
    </div>
    <div v-show="mode === 'visual'" class="studio-editor-form">
      <TreeEditor
        ref="schemaEditor"
        :scheme="scheme"
        :initial-value="initialValue"
        :active="mode === 'visual'"
        @ready="ready = true"
        @error="schemaError = $event"
        @change="handleTreeChange"
        @inline-input="hasInlineDraft = true"
      />
    </div>
    <div class="studio-editor-status" :class="{ invalid: !!parsed.error }" role="status">
      <span class=":uno: flex gap-2 min-w-0 items-center">
        <TablerCheck v-if="!parsed.error" class=":uno: text-success-strong shrink-0" />
        {{
          parsed.error ||
          (mode === 'json' ? 'JSON 语法有效' : '可视化编辑 · 双击编辑，右键添加或删除字段')
        }}
      </span>
      <span class=":uno: shrink-0">{{ statusLabel }}</span>
    </div>
  </div>
</template>
