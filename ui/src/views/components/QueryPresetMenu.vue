<script setup lang="ts">
import type { DataQuery, ExportConfig, QueryPreset, Scheme } from '@/types';
import {
  apiErrorMessage,
  createQueryPresetName,
  QUERY_PRESET_API,
  schemeApiVersion,
} from '@/utils/api';
import { normalizeExportConfig } from '@/utils/export';
import { axiosInstance } from '@halo-dev/api-client';
import {
  Dialog,
  Toast,
  VBadge,
  VButton,
  VDropdown,
  VDropdownDivider,
  VDropdownItem,
  VModal,
  VSpace,
} from '@halo-dev/components';
import { useQueryClient } from '@tanstack/vue-query';
import { computed, shallowRef } from 'vue';
import TablerBookmark from '~icons/tabler/bookmark';
import TablerChevronDown from '~icons/tabler/chevron-down';
import { QUERY_PRESETS_KEY, useQueryPresets } from '../composables/use-query-presets';

const props = defineProps<{
  scheme: Scheme;
  query: DataQuery;
  active?: string;
  /** When set, saving and updating also store these export settings in the preset. */
  exportConfig?: ExportConfig;
  /** Trigger text when no preset is applied. */
  placeholder?: string;
}>();
const emit = defineEmits<{ select: [preset: QueryPreset]; remove: [preset: QueryPreset] }>();

const queryClient = useQueryClient();
const { presets, isError, refetch } = useQueryPresets(() => props.scheme);
const activePreset = computed(() =>
  presets.value.find((preset) => preset.metadata.name === props.active)
);

function presetQuery(preset: QueryPreset): DataQuery {
  const range = preset.spec.createdRange;
  return {
    fieldSelectors: preset.spec.fieldSelectors || [],
    labelSelectors: preset.spec.labelSelectors || [],
    sorts: preset.spec.sorts || [],
    // The server reorders keys, which would break the JSON comparison below.
    createdRange: range && { start: range.start, end: range.end },
  };
}
const hasConditions = computed(() => {
  const { fieldSelectors, labelSelectors, sorts, createdRange } = props.query;
  return !!(fieldSelectors.length || labelSelectors.length || sorts.length || createdRange);
});
const exportSpec = computed(() =>
  props.exportConfig ? normalizeExportConfig(props.exportConfig) : undefined
);
const canSave = computed(() =>
  exportSpec.value
    ? exportSpec.value.format === 'JSON' || exportSpec.value.columns.length > 0
    : hasConditions.value
);
// A preset without export settings adopts the current ones on update without counting as modified.
const modified = computed(() => {
  const preset = activePreset.value;
  if (!preset) return false;
  if (JSON.stringify(presetQuery(preset)) !== JSON.stringify(props.query)) return true;
  return (
    !!exportSpec.value &&
    !!preset.spec.export &&
    JSON.stringify(normalizeExportConfig(preset.spec.export)) !== JSON.stringify(exportSpec.value)
  );
});
const canUpdate = computed(
  () => modified.value || (!!exportSpec.value && !activePreset.value?.spec.export)
);
// `createdRange` is always set so an update can also clear a stored range.
function specChanges() {
  return {
    ...props.query,
    createdRange: props.query.createdRange,
    ...(exportSpec.value ? { export: exportSpec.value } : {}),
  };
}

const saveModalVisible = shallowRef(false);
const saving = shallowRef(false);
async function create({ displayName }: { displayName: string }) {
  const name = displayName?.trim();
  if (!name) {
    Toast.error('请输入方案名称');
    return;
  }
  if (saving.value) return;
  saving.value = true;
  try {
    const { data } = await axiosInstance.post<QueryPreset>(QUERY_PRESET_API, {
      apiVersion: 'datastudio.halo.run/v1alpha1',
      kind: 'QueryPreset',
      metadata: { name: createQueryPresetName() },
      spec: {
        displayName: name,
        apiVersion: schemeApiVersion(props.scheme),
        kind: props.scheme.groupVersionKind.kind,
        ...specChanges(),
      },
    });
    saveModalVisible.value = false;
    await queryClient.invalidateQueries({ queryKey: QUERY_PRESETS_KEY });
    emit('select', data);
    Toast.success('已保存');
  } catch (error) {
    Toast.error(apiErrorMessage(error, '保存失败'));
  } finally {
    saving.value = false;
  }
}
async function update(preset: QueryPreset) {
  try {
    const { data } = await axiosInstance.put<QueryPreset>(
      `${QUERY_PRESET_API}/${encodeURIComponent(preset.metadata.name)}`,
      { ...preset, spec: { ...preset.spec, ...specChanges() } }
    );
    await queryClient.invalidateQueries({ queryKey: QUERY_PRESETS_KEY });
    emit('select', data);
    Toast.success('已更新');
  } catch (error) {
    Toast.error(apiErrorMessage(error, '更新失败'));
  }
}
function remove(preset: QueryPreset) {
  Dialog.warning({
    title: '删除查询方案',
    description: `确定删除「${preset.spec.displayName}」吗？`,
    confirmType: 'danger',
    async onConfirm() {
      try {
        await axiosInstance.delete(
          `${QUERY_PRESET_API}/${encodeURIComponent(preset.metadata.name)}`
        );
        // Deletion is finalized asynchronously, so a refetch may still return it.
        queryClient.setQueryData<QueryPreset[]>(QUERY_PRESETS_KEY, (items) =>
          items?.filter((item) => item.metadata.name !== preset.metadata.name)
        );
        emit('remove', preset);
        Toast.success('已删除');
      } catch (error) {
        Toast.error(apiErrorMessage(error, '删除失败'));
      }
    },
  });
}
</script>

<template>
  <VDropdown>
    <VButton
      class="studio-preset-trigger"
      :class="{ active: !!activePreset }"
      :color="activePreset ? 'primary' : 'neutral'"
      :variant="activePreset ? 'soft' : 'outline'"
    >
      <span class="studio-preset-trigger-content">
        <TablerBookmark aria-hidden="true" />
        <span class="studio-preset-trigger-name">{{
          activePreset?.spec.displayName || placeholder || '查询方案'
        }}</span>
        <VBadge
          v-if="modified"
          class="studio-preset-modified"
          dot
          color="warning"
          label="方案已修改"
        />
        <TablerChevronDown aria-hidden="true" />
      </span>
    </VButton>
    <template #popper>
      <div class="studio-preset-menu data-studio-scope">
        <VDropdownItem v-if="isError" @click="refetch()">方案加载失败，点击重试</VDropdownItem>
        <VDropdownItem
          v-for="preset in presets"
          :key="preset.metadata.name"
          checkable
          :selected="preset.metadata.name === activePreset?.metadata.name"
          @click="emit('select', preset)"
        >
          {{ preset.spec.displayName }}
        </VDropdownItem>
        <VDropdownDivider v-if="presets.length || isError" />
        <VDropdownItem :disabled="!canSave" @click="saveModalVisible = true"
          >保存为新方案…</VDropdownItem
        >
        <template v-if="activePreset">
          <VDropdownItem v-if="canUpdate" @click="update(activePreset)"
            >更新「{{ activePreset.spec.displayName }}」</VDropdownItem
          >
          <VDropdownItem type="danger" @click="remove(activePreset)"
            >删除「{{ activePreset.spec.displayName }}」</VDropdownItem
          >
        </template>
      </div>
    </template>
  </VDropdown>

  <VModal
    v-if="saveModalVisible"
    title="保存为新方案"
    :width="400"
    mount-to-body
    :body-class="['data-studio-scope']"
    @close="saveModalVisible = false"
  >
    <FormKit
      id="studio-preset-form"
      type="form"
      :actions="false"
      :config="{ validationVisibility: 'submit' }"
      @submit="create"
    >
      <FormKit
        type="text"
        name="displayName"
        label="名称"
        placeholder="例如：已发布文章"
        validation="required|length:0,50"
        :validation-messages="{ required: '请输入方案名称' }"
      />
    </FormKit>
    <template #footer>
      <div class="studio-modal-footer">
        <VSpace wrap>
          <!-- @vue-ignore -->
          <VButton
            color="neutral"
            variant="solid"
            :loading="saving"
            @click="$formkit.submit('studio-preset-form')"
            >保存</VButton
          >
          <VButton @click="saveModalVisible = false">取消</VButton>
        </VSpace>
      </div>
    </template>
  </VModal>
</template>
