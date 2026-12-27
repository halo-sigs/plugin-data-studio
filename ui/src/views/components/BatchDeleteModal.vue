<script lang="ts" setup>
import type { Scheme } from '@/types';
import { apiErrorMessage, buildBaseApiUrl } from '@/utils/api';
import { axiosInstance } from '@halo-dev/api-client';
import { Toast, VButton, VModal, VSpace } from '@halo-dev/components';
import { useQueryClient } from '@tanstack/vue-query';
import { ref } from 'vue';

const props = withDefaults(
  defineProps<{
    scheme: Scheme;
    selectedItems: Set<string>;
  }>(),
  {}
);

const emit = defineEmits<{
  (event: 'close'): void;
  (event: 'deleted'): void;
}>();

const queryClient = useQueryClient();
const modal = ref<InstanceType<typeof VModal> | null>(null);
const isDeleting = ref(false);
const deleteResults = ref<Array<{ name: string; status: 'success' | 'error'; message?: string }>>(
  []
);

const handleBatchDelete = async () => {
  if (!props.selectedItems.size) {
    Toast.warning('请选择要删除的数据');
    return;
  }

  isDeleting.value = true;
  deleteResults.value = [];

  try {
    for (const name of props.selectedItems) {
      try {
        await axiosInstance.delete(`${buildBaseApiUrl(props.scheme)}/${name}`);
        deleteResults.value.push({
          name: name,
          status: 'success',
        });
      } catch (error) {
        deleteResults.value.push({
          name: name,
          status: 'error',
          message: apiErrorMessage(error, '删除失败'),
        });
      }
    }

    const successCount = deleteResults.value.filter((r) => r.status === 'success').length;
    const errorCount = deleteResults.value.filter((r) => r.status === 'error').length;

    if (errorCount === 0) {
      Toast.success(`成功删除 ${successCount} 条数据`);
      queryClient.invalidateQueries({ queryKey: ['plugin-data-studio:data'] });
      emit('deleted');
      modal.value?.close();
    } else {
      Toast.warning(`删除完成：${successCount} 条成功，${errorCount} 条失败`);
    }
  } finally {
    isDeleting.value = false;
  }
};
</script>

<template>
  <VModal
    ref="modal"
    title="批量删除数据"
    mount-to-body
    :body-class="['data-studio-scope']"
    @close="emit('close')"
  >
    <div class="studio-modal-body">
      <p class="studio-modal-description">
        确定要删除选中的 {{ selectedItems.size }} 条数据吗？此操作不可恢复。
      </p>

      <div v-if="deleteResults.length > 0" class="studio-result-section">
        <h3 class="studio-result-title">删除结果：</h3>
        <div class="studio-result-list">
          <div
            v-for="(result, index) in deleteResults"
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
          <VButton color="danger" :loading="isDeleting" @click="handleBatchDelete">
            确认删除
          </VButton>
          <VButton @click="modal?.close()">取消</VButton>
        </VSpace>
      </div>
    </template>
  </VModal>
</template>
