<script lang="ts" setup>
import { VButton, VModal, VSpace } from '@halo-dev/components';
import { useLocalStorage } from '@vueuse/core';
import { onMounted, ref } from 'vue';

const emit = defineEmits<{
  (event: 'close'): void;
}>();

const modal = ref<InstanceType<typeof VModal> | null>(null);
const skipWarning = useLocalStorage('plugin-data-studio:skip-warning', false);

const warningModalVisible = ref();

onMounted(() => {
  setTimeout(() => {
    if (!skipWarning.value) {
      warningModalVisible.value = true;
    }
  }, 300);
});

const handleSkip = () => {
  skipWarning.value = true;
  modal.value?.close();
};
</script>

<template>
  <VModal
    v-if="warningModalVisible"
    ref="modal"
    title="警告"
    :width="520"
    mount-to-body
    :body-class="['data-studio-scope']"
    @close="emit('close')"
  >
    <p class=":uno: text-sm text-foreground-secondary leading-6">
      此功能拥有极高的数据操作灵活度，在进行操作之前请务必熟悉 Halo
      的运行机制，避免造成数据异常或者不完整。在进行某些数据修改前也请尽可能提前备份数据。
    </p>

    <h3 class=":uno: text-sm text-foreground font-medium mt-5">相关资料：</h3>
    <ol class=":uno: text-sm mt-2 list-decimal list-inside space-y-1">
      <li>
        <a
          class=":uno: text-link"
          href="https://github.com/halo-dev/rfcs/tree/main/extension"
          target="_blank"
          >自定义模型设计</a
        >
      </li>
      <li>
        <a
          class=":uno: text-link"
          href="https://docs.halo.run/developer-guide/core/framework"
          target="_blank"
          >Halo 架构概览</a
        >
      </li>
    </ol>
    <template #footer>
      <div class="studio-modal-footer">
        <VSpace wrap>
          <VButton @click="$router.back()">返回</VButton>
          <VButton @click="handleSkip">不再提醒</VButton>
          <VButton @click="$router.push({ name: 'Backup' })">去备份</VButton>
          <VButton color="neutral" variant="solid" @click="modal?.close()">我已确认</VButton>
        </VSpace>
      </div>
    </template>
  </VModal>
</template>
