<script lang="ts" setup>
import { VButton, VModal, VSpace } from '@halo-dev/components';
import { useLocalStorage } from '@vueuse/core';
import { onMounted, ref } from 'vue';
import TablerExternalLink from '~icons/tabler/external-link';

const emit = defineEmits<{
  (event: 'close'): void;
}>();

const modal = ref<InstanceType<typeof VModal> | null>(null);
const skipWarning = useLocalStorage('plugin-data-studio:skip-warning', false);
const dontRemind = ref(false);
const warningModalVisible = ref(false);

onMounted(() => {
  setTimeout(() => {
    if (!skipWarning.value) {
      warningModalVisible.value = true;
    }
  }, 300);
});

const handleConfirm = () => {
  if (dontRemind.value) {
    skipWarning.value = true;
  }
  modal.value?.close();
};
</script>

<template>
  <VModal
    v-if="warningModalVisible"
    ref="modal"
    title="操作风险提示"
    :width="520"
    mount-to-body
    :body-class="['data-studio-scope']"
    @close="emit('close')"
  >
    <p class=":uno: text-sm text-foreground-secondary leading-6">
      Data Studio 拥有极高的数据操作灵活度，操作前请务必熟悉 Halo
      的运行机制，避免造成数据异常或不完整。进行关键修改前建议提前备份数据。
    </p>

    <div class="studio-warning-links">
      <h3 class=":uno: text-xs text-foreground-muted font-medium">相关资料</h3>
      <ul class=":uno: text-sm mt-2 space-y-1.5">
        <li>
          <a
            class="studio-external-link"
            href="https://github.com/halo-dev/rfcs/tree/main/extension"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>自定义模型设计</span>
            <TablerExternalLink aria-hidden="true" />
          </a>
        </li>
        <li>
          <a
            class="studio-external-link"
            href="https://docs.halo.run/developer-guide/core/framework"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Halo 架构概览</span>
            <TablerExternalLink aria-hidden="true" />
          </a>
        </li>
      </ul>
    </div>
    <template #footer>
      <div class="studio-modal-footer studio-modal-footer--split">
        <label class="studio-checkbox-label">
          <input v-model="dontRemind" type="checkbox" />
          <span>不再提醒</span>
        </label>
        <VSpace wrap>
          <VButton variant="ghost" @click="$router.push({ name: 'Backup' })">去备份</VButton>
          <VButton @click="$router.back()">返回</VButton>
          <VButton color="neutral" variant="solid" @click="handleConfirm">我已确认</VButton>
        </VSpace>
      </div>
    </template>
  </VModal>
</template>
