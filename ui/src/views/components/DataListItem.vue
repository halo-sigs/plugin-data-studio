<script lang="ts" setup>
import type { Scheme, Unstructured } from '@/types';
import { buildBaseApiUrl } from '@/utils/api';
import { summarizeResource } from '@/utils/resource';
import { axiosInstance } from '@halo-dev/api-client';
import {
  Dialog,
  Toast,
  VDropdownDivider,
  VDropdownItem,
  VEntity,
  VEntityField,
  VStatusDot,
} from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { useQueryClient } from '@tanstack/vue-query';
import { useClipboard } from '@vueuse/core';
import { computed } from 'vue';
import TablerCheck from '~icons/tabler/check';
import TablerCopy from '~icons/tabler/copy';

const queryClient = useQueryClient();
const emit = defineEmits<{ select: []; deleted: [name: string] }>();

const props = withDefaults(
  defineProps<{
    data: Unstructured;
    scheme: Scheme;
    selectedData?: Unstructured;
    compact?: boolean;
  }>(),
  { selectedData: undefined, compact: false }
);
const summary = computed(() => summarizeResource(props.data));
const createdAt = computed(() =>
  props.data.metadata.creationTimestamp ? utils.date.format(props.data.metadata.creationTimestamp) : ''
);
const isSelected = computed(() => props.data.metadata.name === props.selectedData?.metadata.name);

const { copy, copied } = useClipboard({ copiedDuring: 1500 });

async function handleCopyName() {
  await copy(props.data.metadata.name);
  Toast.success('已复制名称');
}

function handleExport() {
  const blob = new Blob([JSON.stringify(props.data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${props.data.metadata.name}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function handleDelete() {
  const name = props.data.metadata.name;
  Dialog.warning({
    title: '删除数据',
    description: `请确认是否删除「${name}」，删除后无法恢复。`,
    confirmType: 'danger',
    async onConfirm() {
      try {
        await axiosInstance.delete(
          `${buildBaseApiUrl(props.scheme)}/${encodeURIComponent(name)}`
        );
        Toast.success('删除成功');
        emit('deleted', name);
        void queryClient.invalidateQueries({ queryKey: ['plugin-data-studio:data'] });
      } catch {
        Toast.error('删除失败');
      }
    },
  });
}
</script>

<template>
  <VEntity
    class="studio-record-item"
    :class="{ 'is-active': isSelected }"
    :is-selected="isSelected"
    @click="emit('select')"
  >
    <template #checkbox>
      <slot name="checkbox" />
    </template>
    <template #start>
      <VEntityField>
        <template #title>
          <div class="studio-record-title-wrap">
            <button
              type="button"
              class="studio-record-name-btn"
              :data-record-name="data.metadata.name"
              :aria-current="isSelected ? 'true' : undefined"
              @click.stop="emit('select')"
            >
              {{ data.metadata.name }}
            </button>
            <button
              type="button"
              class="studio-record-copy-btn"
              :aria-label="`复制 ${data.metadata.name}`"
              title="复制名称"
              @click.stop="handleCopyName"
            >
              <TablerCheck v-if="copied" class="is-copied" aria-hidden="true" />
              <TablerCopy v-else aria-hidden="true" />
            </button>
          </div>
        </template>
        <template #description>
          <div class=":uno: min-w-0 w-full">
            <span v-if="summary" class="studio-record-summary" :title="summary">{{ summary }}</span>
            <span v-if="createdAt" class="studio-record-date-inline">{{ createdAt }}</span>
          </div>
        </template>
      </VEntityField>
    </template>
    <template #end>
      <VEntityField
        v-if="!compact && createdAt"
        class="studio-record-date-col"
        :description="createdAt"
      />
      <VEntityField v-if="data.metadata.deletionTimestamp">
        <template #description>
          <VStatusDot color="warning" animate label="删除中" />
        </template>
      </VEntityField>
    </template>
    <template #dropdownItems>
      <VDropdownItem @click.stop="handleCopyName()">复制名称</VDropdownItem>
      <VDropdownItem @click.stop="handleExport()">导出 JSON</VDropdownItem>
      <VDropdownDivider />
      <VDropdownItem type="danger" @click.stop="handleDelete()">删除</VDropdownItem>
    </template>
  </VEntity>
</template>
