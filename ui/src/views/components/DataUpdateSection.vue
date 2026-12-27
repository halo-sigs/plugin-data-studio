<script setup lang="ts">
import type { Scheme, Unstructured } from '@/types';
import { buildBaseApiUrl } from '@/utils/api';
import { axiosInstance } from '@halo-dev/api-client';
import { Toast, VBadge, VButton, VLoading, VModal, VSpace } from '@halo-dev/components';
import { useQueryClient } from '@tanstack/vue-query';
import { useClipboard } from '@vueuse/core';
import { isAxiosError } from 'axios';
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import TablerArrowLeft from '~icons/tabler/arrow-left';
import TablerCheck from '~icons/tabler/check';
import TablerCopy from '~icons/tabler/copy';
import TablerMaximize from '~icons/tabler/maximize';
import TablerMinimize from '~icons/tabler/minimize';
import TablerX from '~icons/tabler/x';

const DataEditor = defineAsyncComponent({
  loader: () => import('@/components/DataEditor.vue'),
  loadingComponent: VLoading,
});
const props = withDefaults(
  defineProps<{ data?: Unstructured; scheme: Scheme; expanded?: boolean }>(),
  { data: undefined, expanded: false }
);
const emit = defineEmits<{ close: []; saved: [data: Unstructured]; 'toggle-expand': [] }>();
const queryClient = useQueryClient();
const source = shallowRef(props.data);
watch(
  () => props.data,
  (value) => {
    source.value = value;
  }
);
const dataEditor = shallowRef<InstanceType<typeof DataEditor>>();
const isSubmitting = shallowRef(false);
const saveError = shallowRef('');
const dirty = computed(() => dataEditor.value?.dirty ?? false);
const canSave = computed(() => !isSubmitting.value && (!source.value || dirty.value));
const leaveDialogVisible = shallowRef(false);
let resolveLeave: ((leave: boolean) => void) | undefined;

const { copy, copied } = useClipboard({ copiedDuring: 1500 });

async function copyRecordName() {
  if (!source.value?.metadata.name) return;
  await copy(source.value.metadata.name);
  Toast.success('已复制名称');
}

async function save(): Promise<boolean> {
  if (isSubmitting.value) return false;
  dataEditor.value?.flush?.();
  if (source.value && !dirty.value) return false;
  const value = dataEditor.value?.getData?.();
  if (!value) return false;
  try {
    isSubmitting.value = true;
    saveError.value = '';
    const response = source.value
      ? await axiosInstance.put<Unstructured>(
          `${buildBaseApiUrl(props.scheme)}/${encodeURIComponent(source.value.metadata.name)}`,
          value
        )
      : await axiosInstance.post<Unstructured>(buildBaseApiUrl(props.scheme), value);
    source.value = response.data;
    emit('saved', response.data);
    Toast.success('保存成功');
    void queryClient.invalidateQueries({ queryKey: ['plugin-data-studio:data'] });
    return true;
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    saveError.value =
      status === 409
        ? '数据已被其他操作更新。当前草稿已保留，请确认最新数据后再保存。'
        : status === 404
          ? '此记录已不存在。当前草稿已保留，可复制 JSON 后重新创建。'
          : status === 403
            ? '没有保存此模型的权限。当前草稿已保留。'
            : '保存失败，当前草稿已保留。请检查网络或数据后重试。';
    return false;
  } finally {
    isSubmitting.value = false;
  }
}

function resolveNavigation(leave: boolean) {
  leaveDialogVisible.value = false;
  resolveLeave?.(leave);
  resolveLeave = undefined;
}
function confirmLeave(): Promise<boolean> {
  dataEditor.value?.flush?.();
  if (isSubmitting.value || resolveLeave) return Promise.resolve(false);
  if (!dirty.value) return Promise.resolve(true);
  leaveDialogVisible.value = true;
  return new Promise((resolve) => {
    resolveLeave = resolve;
  });
}
async function saveAndLeave() {
  if (await save()) resolveNavigation(true);
  else resolveNavigation(false);
}
async function close() {
  if (await confirmLeave()) emit('close');
}
function beforeUnload(event: BeforeUnloadEvent) {
  dataEditor.value?.flush?.();
  if (!dirty.value && !isSubmitting.value) return;
  event.preventDefault();
  event.returnValue = '';
}
onBeforeRouteLeave(() => confirmLeave());
onBeforeRouteUpdate((to, from) => (to.query.scheme === from.query.scheme ? true : confirmLeave()));
onMounted(() => window.addEventListener('beforeunload', beforeUnload));
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload);
  resolveLeave?.(false);
});
defineExpose({ confirmLeave });
</script>

<template>
  <section
    class="studio-detail"
    aria-label="编辑记录"
    @keydown.ctrl.s.capture.prevent="save"
    @keydown.meta.s.capture.prevent="save"
  >
    <div class="studio-detail-header">
      <div class="studio-detail-title-group">
        <VButton
          class="studio-detail-back"
          size="sm"
          variant="ghost"
          label="返回列表"
          :disabled="isSubmitting"
          @click="close"
        >
          <template #icon><TablerArrowLeft aria-hidden="true" /></template>
        </VButton>
        <h2 class="studio-detail-title" :title="source?.metadata.name || '新增数据'">
          {{ source?.metadata.name || `新增 ${scheme.groupVersionKind.kind}` }}
        </h2>
        <button
          v-if="source?.metadata.name"
          type="button"
          class="studio-detail-copy-btn"
          :aria-label="`复制 ${source.metadata.name}`"
          title="复制名称"
          @click="copyRecordName"
        >
          <TablerCheck v-if="copied" class="is-copied" aria-hidden="true" />
          <TablerCopy v-else aria-hidden="true" />
        </button>
        <VBadge
          v-if="dirty"
          class="studio-update-badge"
          color="warning"
          variant="soft"
          size="sm"
          label="未保存"
        >
          <template #content>未保存</template>
        </VBadge>
      </div>
      <div class="studio-detail-actions">
        <VButton
          class="studio-detail-expand"
          size="sm"
          variant="ghost"
          :label="expanded ? '退出全宽编辑' : '全宽编辑'"
          @click="emit('toggle-expand')"
        >
          <template #icon>
            <TablerMinimize v-if="expanded" aria-hidden="true" />
            <TablerMaximize v-else aria-hidden="true" />
          </template>
        </VButton>
        <VButton
          class="studio-detail-close"
          size="sm"
          variant="ghost"
          label="关闭编辑器"
          :disabled="isSubmitting"
          @click="close"
        >
          <template #icon><TablerX aria-hidden="true" /></template>
        </VButton>
        <VButton
          size="sm"
          color="neutral"
          variant="solid"
          title="Ctrl / ⌘ + S"
          :loading="isSubmitting"
          :disabled="!canSave"
          @click="save"
          >保存</VButton
        >
      </div>
    </div>
    <div v-if="saveError" class="studio-editor-errors" role="alert">{{ saveError }}</div>
    <DataEditor ref="dataEditor" :inert="isSubmitting" :scheme="scheme" :data="source" />
  </section>
  <VModal
    v-if="leaveDialogVisible"
    title="有尚未保存的更改"
    :width="480"
    mount-to-body
    :body-class="['data-studio-scope']"
    :layer-closable="false"
    @close="resolveNavigation(false)"
  >
    <p class=":uno: text-sm text-foreground-secondary">离开当前记录前，是否保存更改？</p>
    <template #footer>
      <div class="studio-modal-footer">
        <VSpace wrap>
          <VButton :disabled="isSubmitting" @click="resolveNavigation(false)">继续编辑</VButton>
          <VButton :disabled="isSubmitting" color="danger" @click="resolveNavigation(true)"
            >放弃修改</VButton
          >
          <VButton
            color="neutral"
            variant="solid"
            :loading="isSubmitting"
            @click="saveAndLeave"
            >保存并离开</VButton
          >
        </VSpace>
      </div>
    </template>
  </VModal>
</template>
