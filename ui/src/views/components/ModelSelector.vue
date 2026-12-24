<script setup lang="ts">
import type { Scheme } from '@/types';
import {
  VFilterDropdown,
  type FilterDropdownItem,
  type FilterDropdownValue,
} from '@halo-dev/components';
import { computed } from 'vue';

const props = defineProps<{ schemes: Scheme[]; selected?: Scheme; loading: boolean }>();
const emit = defineEmits<{ select: [scheme: Scheme] }>();

const options = computed<FilterDropdownItem[]>(() => {
  const groups = new Map<string, Scheme[]>();
  for (const scheme of props.schemes) {
    const group = scheme.groupVersionKind.group || '';
    const items = groups.get(group) || [];
    items.push(scheme);
    groups.set(group, items);
  }
  return [...groups]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([group, items]) => ({
      label: group || '核心模型',
      options: items
        .sort(
          (left, right) =>
            left.groupVersionKind.kind.localeCompare(right.groupVersionKind.kind) ||
            left.groupVersionKind.version.localeCompare(right.groupVersionKind.version)
        )
        .map((scheme) => ({
          label: scheme.groupVersionKind.kind,
          value: scheme.type,
          description: scheme.groupVersionKind.version,
          keywords: [
            scheme.type,
            scheme.groupVersionKind.kind,
            scheme.groupVersionKind.version,
            group || '核心模型',
          ],
        })),
    }));
});

function select(value?: FilterDropdownValue) {
  const scheme = props.schemes.find((item) => item.type === value);
  if (scheme) emit('select', scheme);
}
</script>

<template>
  <VFilterDropdown
    :model-value="selected?.type"
    :options="options"
    :loading="loading"
    :deselectable="false"
    :selected-label="selected?.groupVersionKind.kind"
    label="模型"
    title="选择模型"
    aria-label="选择模型"
    searchable
    search-placeholder="搜索模型、group 或 version"
    empty-text="当前没有可用模型。"
    panel-width="24rem"
    variant="outline"
    @update:model-value="select"
  />
</template>
