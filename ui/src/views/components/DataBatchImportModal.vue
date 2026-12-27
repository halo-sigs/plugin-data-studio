<script lang="ts" setup>
import type { Scheme } from '@/types';
import { apiErrorMessage, buildBaseApiUrl } from '@/utils/api';
import { axiosInstance } from '@halo-dev/api-client';
import { Toast, VButton, VModal, VSpace } from '@halo-dev/components';
import { useQueryClient } from '@tanstack/vue-query';
import { ref } from 'vue';
import TablerFileCode from '~icons/tabler/file-code';
import TablerUpload from '~icons/tabler/upload';
import TablerX from '~icons/tabler/x';

const props = withDefaults(
  defineProps<{
    scheme: Scheme;
  }>(),
  {}
);

const emit = defineEmits<{
  (event: 'close'): void;
}>();

const queryClient = useQueryClient();
const modal = ref<InstanceType<typeof VModal> | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const isSubmitting = ref(false);
const isDragging = ref(false);
const selectedFiles = ref<File[]>([]);
const importResults = ref<Array<{ name: string; status: 'success' | 'error'; message?: string }>>(
  []
);

function addFiles(files: FileList | File[] | null) {
  if (!files?.length) return;
  const incoming = Array.from(files).filter(
    (file) => file.name.toLowerCase().endsWith('.json') || file.type === 'application/json'
  );
  if (!incoming.length) {
    Toast.warning('请选择 JSON 文件');
    return;
  }
  const existing = new Set(selectedFiles.value.map((file) => `${file.name}:${file.size}`));
  for (const file of incoming) {
    const key = `${file.name}:${file.size}`;
    if (!existing.has(key)) {
      selectedFiles.value.push(file);
      existing.add(key);
    }
  }
}

const handleFileSelect = (event: Event) => {
  const input = event.target as HTMLInputElement;
  addFiles(input.files);
  input.value = '';
};

const handleDrop = (event: DragEvent) => {
  isDragging.value = false;
  addFiles(event.dataTransfer?.files || null);
};

const removeFile = (index: number) => {
  selectedFiles.value.splice(index, 1);
};

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
};

const handleBatchImport = async () => {
  if (!selectedFiles.value.length) {
    Toast.warning('请选择要导入的文件');
    return;
  }

  isSubmitting.value = true;
  importResults.value = [];

  try {
    for (const file of selectedFiles.value) {
      try {
        const content = await file.text();
        const data = JSON.parse(content);

        // 处理单个文件或多条数据的情况
        const dataArray = Array.isArray(data) ? data : [data];

        for (const item of dataArray) {
          try {
            await axiosInstance.post(buildBaseApiUrl(props.scheme), item);
            importResults.value.push({
              name: item?.metadata?.name || file.name,
              status: 'success',
            });
          } catch (error) {
            importResults.value.push({
              name: item?.metadata?.name || file.name,
              status: 'error',
              message: apiErrorMessage(error, '导入失败'),
            });
          }
        }
      } catch {
        importResults.value.push({
          name: file.name,
          status: 'error',
          message: 'JSON 文件格式错误',
        });
      }
    }

    const successCount = importResults.value.filter((r) => r.status === 'success').length;
    const errorCount = importResults.value.filter((r) => r.status === 'error').length;

    if (successCount > 0) {
      void queryClient.invalidateQueries({ queryKey: ['plugin-data-studio:data'] });
    }

    if (errorCount === 0) {
      Toast.success(`成功导入 ${successCount} 条数据`);
      modal.value?.close();
    } else {
      Toast.warning(`导入完成：${successCount} 条成功，${errorCount} 条失败`);
    }
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <VModal
    ref="modal"
    :title="`批量导入 ${scheme.groupVersionKind.kind}`"
    :width="560"
    mount-to-body
    :body-class="['data-studio-scope']"
    @close="emit('close')"
  >
    <div class="studio-modal-body">
      <div class="studio-file-section">
        <div
          class="studio-dropzone"
          :class="{ 'is-dragging': isDragging }"
          role="button"
          tabindex="0"
          aria-label="选择或拖拽 JSON 文件"
          @click="fileInput?.click()"
          @keydown.enter.prevent="fileInput?.click()"
          @keydown.space.prevent="fileInput?.click()"
          @dragover.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop.prevent="handleDrop"
        >
          <input
            ref="fileInput"
            type="file"
            multiple
            accept=".json,application/json"
            class="studio-sr-only"
            @change="handleFileSelect"
          />
          <TablerUpload class="studio-dropzone-icon" aria-hidden="true" />
          <p class="studio-dropzone-title">点击选择或将 JSON 文件拖拽到此处</p>
          <p class="studio-file-hint">
            支持多文件，或单个包含数组对象的 JSON 文件，将导入到
            <code>{{ scheme.groupVersionKind.kind }}</code>
          </p>
        </div>

        <ul v-if="selectedFiles.length" class="studio-file-list">
          <li
            v-for="(file, index) in selectedFiles"
            :key="`${file.name}:${file.size}`"
            class="studio-file-item"
          >
            <TablerFileCode class="studio-file-item-icon" aria-hidden="true" />
            <span class="studio-file-item-name" :title="file.name">{{ file.name }}</span>
            <span class="studio-file-item-size">{{ formatSize(file.size) }}</span>
            <button
              type="button"
              class="studio-export-remove"
              :aria-label="`移除 ${file.name}`"
              :disabled="isSubmitting"
              @click="removeFile(index)"
            >
              <TablerX aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>

      <div v-if="importResults.length > 0" class="studio-result-section">
        <h3 class="studio-result-title">导入结果（共 {{ importResults.length }} 条）</h3>
        <div class="studio-result-list">
          <div
            v-for="(result, index) in importResults"
            :key="index"
            class="studio-result-row"
            :class="result.status"
          >
            <div class="studio-result-row-header">
              <span>{{ result.name }}</span>
              <span>{{ result.status === 'success' ? '成功' : '失败' }}</span>
            </div>
            <div v-if="result.message" class="studio-result-message">{{ result.message }}</div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="studio-modal-footer">
        <VSpace wrap>
          <VButton :disabled="isSubmitting" @click="modal?.close()">关闭</VButton>
          <VButton
            color="neutral"
            variant="solid"
            :loading="isSubmitting"
            :disabled="selectedFiles.length === 0"
            @click="handleBatchImport"
          >
            开始导入
          </VButton>
        </VSpace>
      </div>
    </template>
  </VModal>
</template>
