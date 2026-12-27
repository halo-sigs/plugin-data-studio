<script setup lang="ts">
import WarningModal from '@/components/WarningModal.vue';
import type { DataQuery, QueryPreset, Scheme, Unstructured } from '@/types';
import {
  apiErrorMessage,
  apiErrorStatus,
  buildBaseApiUrl,
  buildListParams,
  fetchRecords,
} from '@/utils/api';
import { formatDateRange, parseDateRange, stringifyDateRange } from '@/utils/date-range';
import { axiosInstance } from '@halo-dev/api-client';
import {
  Dialog,
  Toast,
  VActionBar,
  VButton,
  VCard,
  VDropdown,
  VDropdownItem,
  VEntityContainer,
  VLoading,
  VPageHeader,
  VPageShell,
  VPagination,
} from '@halo-dev/components';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { useLocalStorage } from '@vueuse/core';
import { useRouteQuery } from '@vueuse/router';
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import TablerArrowDown from '~icons/tabler/arrow-down';
import TablerArrowUp from '~icons/tabler/arrow-up';
import TablerCalendar from '~icons/tabler/calendar';
import TablerChevronDown from '~icons/tabler/chevron-down';
import TablerChevronLeft from '~icons/tabler/chevron-left';
import TablerChevronRight from '~icons/tabler/chevron-right';
import TablerDatabaseEdit from '~icons/tabler/database-edit';
import TablerDownload from '~icons/tabler/download';
import TablerFilter from '~icons/tabler/filter';
import TablerPlus from '~icons/tabler/plus';
import TablerRefresh from '~icons/tabler/refresh';
import TablerSearch from '~icons/tabler/search';
import TablerUpload from '~icons/tabler/upload';
import TablerX from '~icons/tabler/x';
import DataBatchImportModal from './components/DataBatchImportModal.vue';
import DataExportModal from './components/DataExportModal.vue';
import DataListItem from './components/DataListItem.vue';
import DataUpdateSection from './components/DataUpdateSection.vue';
import ExportHistoryModal from './components/ExportHistoryModal.vue';
import ModelSelector from './components/ModelSelector.vue';
import QueryPanel from './components/QueryPanel.vue';
import QueryPresetMenu from './components/QueryPresetMenu.vue';
import { useDataImport } from './composables/use-data-import';

const PREFERRED_DEFAULT_KINDS = ['Post', 'SinglePage', 'ConfigMap', 'User', 'Role'];
const LAST_SCHEME_KEY = 'plugin-data-studio:last-scheme';
const DEFAULT_LIST_WIDTH = 348;
const MIN_LIST_WIDTH = 260;
const MAX_LIST_WIDTH = 540;

const queryClient = useQueryClient();
const lastSchemeType = useLocalStorage<string>(LAST_SCHEME_KEY, '');
const listPaneWidth = useLocalStorage<number>('plugin-data-studio:list-width', DEFAULT_LIST_WIDTH);

const {
  data: schemes,
  isLoading: loadingSchemes,
  isError: schemesError,
  refetch: reloadSchemes,
} = useQuery({
  queryKey: ['plugin-data-studio:schemes'],
  queryFn: async () =>
    (await axiosInstance.get<Scheme[]>('/apis/console.api.datastudio.halo.run/v1alpha1/schemes'))
      .data,
});

const selectedSchemeName = useRouteQuery<string>('scheme', '');
const selectedScheme = computed(() =>
  schemes.value?.find((scheme) => scheme.type === selectedSchemeName.value)
);

function pickDefaultScheme(items: Scheme[]): Scheme | undefined {
  if (!items.length) return undefined;
  if (lastSchemeType.value) {
    const remembered = items.find((item) => item.type === lastSchemeType.value);
    if (remembered) return remembered;
  }
  for (const kind of PREFERRED_DEFAULT_KINDS) {
    const matched = items.find((item) => item.groupVersionKind.kind === kind);
    if (matched) return matched;
  }
  return items[0];
}

watch(
  schemes,
  (items) => {
    if (!selectedSchemeName.value && items?.length) {
      const target = pickDefaultScheme(items);
      if (target) selectedSchemeName.value = target.type;
    }
  },
  { immediate: true }
);

watch(selectedSchemeName, (value) => {
  if (value) lastSchemeType.value = value;
});

const page = useRouteQuery<number>('page', 1, { transform: Number });
const size = useRouteQuery<number>('size', 20, { transform: Number });
const keyword = useRouteQuery<string>('keyword', '');
const searchDraft = shallowRef(keyword.value);
watch(keyword, (value) => {
  searchDraft.value = value;
  page.value = 1;
});
function submitSearch() {
  const next = searchDraft.value.trim();
  searchDraft.value = next;
  if (next !== keyword.value) keyword.value = next;
}
function clearSearch() {
  searchDraft.value = '';
  if (keyword.value) keyword.value = '';
}

// Conditions live in the URL so a refresh or shared link keeps the same result set.
const toTerms = (value: string | string[]) => [...new Set([value].flat().filter(Boolean))];
const fieldSelectors = useRouteQuery<string | string[], string[]>('fieldSelector', [], {
  transform: toTerms,
});
const labelSelectors = useRouteQuery<string | string[], string[]>('labelSelector', [], {
  transform: toTerms,
});
const sorts = useRouteQuery<string | string[], string[]>('sort', [], { transform: toTerms });
const createdParam = useRouteQuery<string>('created', '');
const createdRange = computed(() => parseDateRange(createdParam.value));
const activePreset = useRouteQuery<string>('preset', '');
const recordParam = useRouteQuery<string>('name', '');

const appliedQuery = computed<DataQuery>(() => ({
  fieldSelectors: fieldSelectors.value,
  labelSelectors: labelSelectors.value,
  sorts: sorts.value,
  createdRange: createdRange.value,
}));
const queryPanelVisible = shallowRef(false);
const customQueryCount = computed(
  () =>
    fieldSelectors.value.length +
    labelSelectors.value.length +
    sorts.value.length +
    (createdRange.value ? 1 : 0)
);
const hasCustomQuery = computed(() => customQueryCount.value > 0);
function sortTerm(term: string) {
  const [field, direction] = term.split(',');
  return { field, desc: direction?.trim().toLowerCase() === 'desc' };
}

const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
  queryKey: [
    'plugin-data-studio:data',
    selectedScheme,
    page,
    size,
    keyword,
    fieldSelectors,
    labelSelectors,
    sorts,
    createdRange,
  ],
  queryFn: async () => {
    if (!selectedScheme.value) return;
    return fetchRecords(
      selectedScheme.value,
      buildListParams({
        page: page.value,
        size: size.value,
        keyword: keyword.value,
        ...appliedQuery.value,
      })
    );
  },
  refetchInterval: (data) =>
    data?.items.some((item) => !!item.metadata.deletionTimestamp) ? 1000 : false,
  enabled: computed(() => !!selectedScheme.value),
  // A rejected custom condition will fail the same way again.
  retry: (failureCount) => !hasCustomQuery.value && failureCount < 3,
});
const dataError = computed(() => apiErrorMessage(error.value, '数据加载失败'));
// Only rejections of the query itself (500) hint at a missing index.
const indexError = computed(() => hasCustomQuery.value && apiErrorStatus(error.value) === 500);
const hasFilter = computed(() => !!keyword.value || hasCustomQuery.value);
function resetFilters() {
  clearSearch();
  clearQuery();
}
function applyQuery(query: DataQuery) {
  fieldSelectors.value = query.fieldSelectors;
  labelSelectors.value = query.labelSelectors;
  sorts.value = query.sorts;
  createdParam.value = stringifyDateRange(query.createdRange);
  page.value = 1;
}
function applyPreset(preset: QueryPreset) {
  applyQuery({
    fieldSelectors: preset.spec.fieldSelectors || [],
    labelSelectors: preset.spec.labelSelectors || [],
    sorts: preset.spec.sorts || [],
    createdRange: preset.spec.createdRange,
  });
  activePreset.value = preset.metadata.name;
}
function removeTerm(key: 'fieldSelectors' | 'labelSelectors' | 'sorts', index: number) {
  applyQuery({
    ...appliedQuery.value,
    [key]: appliedQuery.value[key].filter((_, i) => i !== index),
  });
}
function presetRemoved(preset: QueryPreset) {
  if (preset.metadata.name === activePreset.value) activePreset.value = '';
}
function clearQuery() {
  applyQuery({ fieldSelectors: [], labelSelectors: [], sorts: [] });
  activePreset.value = '';
}

// The editor owns a snapshot; list refetches must not replace an active draft.
const selectedData = shallowRef<Unstructured>();
const isCreating = shallowRef(false);
const editSession = shallowRef(0);
const editorExpanded = shallowRef(false);
const hasEditor = computed(() => !!selectedData.value || isCreating.value);
const detail = shallowRef<InstanceType<typeof DataUpdateSection>>();
const list = shallowRef<HTMLElement>();
let lastRecordName = '';
let restoringRecord = false;

// Restore deep-linked record (`?name=...`) once the scheme and list are available.
watch(
  [selectedScheme, () => recordParam.value, data],
  async ([scheme, targetName, listData]) => {
    if (!scheme || !targetName || restoringRecord) return;
    if (!isCreating.value && selectedData.value?.metadata.name === targetName) return;
    const fromPage = listData?.items.find((item) => item.metadata.name === targetName);
    if (fromPage) {
      selectedData.value = fromPage;
      isCreating.value = false;
      editSession.value++;
      lastRecordName = targetName;
      return;
    }
    if (!listData) return;
    restoringRecord = true;
    try {
      const response = await axiosInstance.get<Unstructured>(
        `${buildBaseApiUrl(scheme)}/${encodeURIComponent(targetName)}`
      );
      if (recordParam.value === targetName && selectedScheme.value?.type === scheme.type) {
        selectedData.value = response.data;
        isCreating.value = false;
        editSession.value++;
        lastRecordName = targetName;
      }
    } catch {
      if (recordParam.value === targetName) recordParam.value = '';
    } finally {
      restoringRecord = false;
    }
  },
  { immediate: true }
);

async function edit(item?: Unstructured) {
  if (item && !isCreating.value && selectedData.value?.metadata.name === item.metadata.name) return;
  if (detail.value && !(await detail.value.confirmLeave())) return;
  selectedData.value = item;
  isCreating.value = !item;
  editSession.value++;
  if (item) {
    lastRecordName = item.metadata.name;
    recordParam.value = item.metadata.name;
  } else {
    recordParam.value = '';
  }
}
async function selectScheme(scheme: Scheme) {
  if (scheme.type === selectedSchemeName.value) return;
  if (detail.value && !(await detail.value.confirmLeave())) return;
  selectedSchemeName.value = scheme.type;
}
async function closeEditor() {
  selectedData.value = undefined;
  isCreating.value = false;
  editorExpanded.value = false;
  recordParam.value = '';
  await nextTick();
  list.value
    ?.querySelector<HTMLElement>(`[data-record-name="${CSS.escape(lastRecordName)}"]`)
    ?.focus();
}
function saved(item: Unstructured) {
  selectedData.value = item;
  isCreating.value = false;
  lastRecordName = item.metadata.name;
  recordParam.value = item.metadata.name;
}
function handleRecordDeleted(name: string) {
  selectedItems.value.delete(name);
  if (selectedData.value?.metadata.name === name) {
    selectedData.value = undefined;
    isCreating.value = false;
    editorExpanded.value = false;
    recordParam.value = '';
  }
}

const batchImportModalVisible = shallowRef(false);
const exportModalVisible = shallowRef(false);
const exportSelectionNames = shallowRef<string[]>();
const exportHistoryVisible = shallowRef(false);
function openExport(selection?: string[]) {
  exportSelectionNames.value = selection;
  exportModalVisible.value = true;
}
function openExportHistory() {
  exportModalVisible.value = false;
  exportHistoryVisible.value = true;
}
watch(selectedSchemeName, () => {
  selectedData.value = undefined;
  isCreating.value = false;
  editorExpanded.value = false;
  recordParam.value = '';
  clearSearch();
  exportModalVisible.value = false;
  exportHistoryVisible.value = false;
  clearQuery();
});

const { open } = useDataImport(selectedScheme);
const selectedItems = ref(new Set<string>());
const isSelectAll = computed(
  () =>
    !!data.value?.items.length &&
    data.value.items.every((item) => selectedItems.value.has(item.metadata.name))
);
const partiallySelected = computed(() => selectedItems.value.size > 0 && !isSelectAll.value);
watch([selectedSchemeName, page, size, keyword, fieldSelectors, labelSelectors, sorts], () =>
  selectedItems.value.clear()
);
watch(data, (value) => {
  const names = new Set(value?.items.map((item) => item.metadata.name));
  selectedItems.value = new Set([...selectedItems.value].filter((name) => names.has(name)));
});
function selectAll() {
  if (isSelectAll.value) selectedItems.value.clear();
  else data.value?.items.forEach((item) => selectedItems.value.add(item.metadata.name));
}
function selectItem(item: Unstructured) {
  if (selectedItems.value.has(item.metadata.name)) selectedItems.value.delete(item.metadata.name);
  else selectedItems.value.add(item.metadata.name);
}
function deleteSelection() {
  if (!selectedScheme.value) return;
  const url = buildBaseApiUrl(selectedScheme.value);
  const names = [...selectedItems.value];
  Dialog.warning({
    title: '删除数据',
    description: `请确认删除选中的 ${names.length} 条数据，删除后无法恢复。`,
    confirmType: 'danger',
    async onConfirm() {
      try {
        await Promise.all(
          names.map((name) => axiosInstance.delete(`${url}/${encodeURIComponent(name)}`))
        );
        Toast.success('删除成功');
        if (selectedData.value && names.includes(selectedData.value.metadata.name)) {
          selectedData.value = undefined;
          isCreating.value = false;
          recordParam.value = '';
        }
        selectedItems.value.clear();
      } catch {
        Toast.error('部分数据可能未删除，请刷新后重试');
      } finally {
        void queryClient.invalidateQueries({ queryKey: ['plugin-data-studio:data'] });
      }
    },
  });
}

// Resizable split pane drag handling.
const isResizing = shallowRef(false);
let resizeStartX = 0;
let resizeStartWidth = DEFAULT_LIST_WIDTH;

function startResize(event: PointerEvent) {
  isResizing.value = true;
  resizeStartX = event.clientX;
  resizeStartWidth = listPaneWidth.value;
  window.addEventListener('pointermove', onResize);
  window.addEventListener('pointerup', stopResize);
  window.addEventListener('pointercancel', stopResize);
}
function onResize(event: PointerEvent) {
  const delta = event.clientX - resizeStartX;
  const next = Math.min(MAX_LIST_WIDTH, Math.max(MIN_LIST_WIDTH, resizeStartWidth + delta));
  listPaneWidth.value = Math.round(next);
}
function stopResize() {
  isResizing.value = false;
  window.removeEventListener('pointermove', onResize);
  window.removeEventListener('pointerup', stopResize);
  window.removeEventListener('pointercancel', stopResize);
}
function resetSplitWidth() {
  listPaneWidth.value = DEFAULT_LIST_WIDTH;
}
onBeforeUnmount(() => stopResize());

const workspaceStyle = computed(() =>
  hasEditor.value && !editorExpanded.value
    ? { '--studio-list-width': `${listPaneWidth.value}px` }
    : undefined
);
</script>

<template>
  <VPageShell fill class="data-studio-root">
    <template #header>
      <VPageHeader title="Data Studio">
        <template #icon><TablerDatabaseEdit /></template>
        <template #tags>
          <span class="studio-header-divider" aria-hidden="true">/</span>
          <ModelSelector
            :schemes="schemes || []"
            :selected="selectedScheme"
            :loading="loadingSchemes"
            :total="!isError && selectedScheme ? data?.total : undefined"
            @select="selectScheme"
          />
        </template>
        <template #actions>
          <div v-if="selectedScheme" class="studio-header-actions">
            <VButton
              size="sm"
              variant="outline"
              label="刷新数据"
              :disabled="isFetching"
              @click="refetch()"
            >
              <template #icon>
                <TablerRefresh :class="{ 'studio-spin': isFetching }" aria-hidden="true" />
              </template>
            </VButton>
            <VDropdown>
              <VButton size="sm" variant="outline" aria-label="导入">
                <template #icon><TablerUpload aria-hidden="true" /></template>
                <span class="studio-btn-inline">
                  <span>导入</span>
                  <TablerChevronDown class="studio-btn-caret" aria-hidden="true" />
                </span>
              </VButton>
              <template #popper>
                <VDropdownItem @click="open()">导入单条数据</VDropdownItem>
                <VDropdownItem @click="batchImportModalVisible = true">批量导入</VDropdownItem>
              </template>
            </VDropdown>
            <VDropdown>
              <VButton size="sm" variant="outline" aria-label="导出">
                <template #icon><TablerDownload aria-hidden="true" /></template>
                <span class="studio-btn-inline">
                  <span>导出</span>
                  <TablerChevronDown class="studio-btn-caret" aria-hidden="true" />
                </span>
              </VButton>
              <template #popper>
                <VDropdownItem @click="openExport()">导出数据</VDropdownItem>
                <VDropdownItem @click="openExportHistory()">导出记录</VDropdownItem>
              </template>
            </VDropdown>
            <VButton size="sm" color="neutral" variant="solid" @click="edit()">
              <template #icon><TablerPlus aria-hidden="true" /></template>
              新增
            </VButton>
          </div>
        </template>
      </VPageHeader>
    </template>

    <div class="studio-page">
      <VCard flush :body-class="['data-studio-card-body']" overflow="visible" class="studio-card">
        <div v-if="schemesError" class="studio-empty" role="alert">
          <p>模型加载失败</p>
          <VButton size="sm" @click="reloadSchemes()">重试</VButton>
        </div>
        <VLoading v-else-if="loadingSchemes" />
        <div v-else-if="!selectedScheme" class="studio-empty">
          {{ schemes?.length ? '请选择一个模型' : '当前没有可用模型' }}
        </div>
        <div
          v-else
          class="studio-workspace"
          :class="{
            'has-editor': hasEditor,
            'editor-expanded': hasEditor && editorExpanded,
            'is-resizing': isResizing,
          }"
          :style="workspaceStyle"
        >
          <section ref="list" class="studio-records" aria-label="数据列表">
            <div class="studio-records-header">
              <div class="studio-search-row">
                <form class="studio-search" @submit.prevent="submitSearch">
                  <TablerSearch aria-hidden="true" />
                  <input
                    v-model="searchDraft"
                    type="text"
                    aria-label="按名称精确查找"
                    placeholder="按名称精确查找，回车查询…"
                    autocomplete="off"
                    spellcheck="false"
                    @blur="submitSearch"
                  />
                  <button
                    v-if="searchDraft"
                    type="button"
                    class="studio-inline-clear"
                    aria-label="清空查找"
                    @mousedown.prevent
                    @click="clearSearch"
                  >
                    <TablerX aria-hidden="true" />
                  </button>
                </form>
                <div class="studio-query-actions">
                  <VButton
                    class="studio-query-trigger"
                    :color="hasCustomQuery ? 'primary' : 'neutral'"
                    :variant="hasCustomQuery ? 'soft' : 'outline'"
                    :aria-expanded="queryPanelVisible"
                    @click="queryPanelVisible = !queryPanelVisible"
                  >
                    <template #icon><TablerFilter aria-hidden="true" /></template>
                    <span class="studio-query-trigger-content"
                      >查询条件<span v-if="customQueryCount"> · {{ customQueryCount }}</span></span
                    >
                  </VButton>
                  <QueryPresetMenu
                    :scheme="selectedScheme"
                    :query="appliedQuery"
                    :active="activePreset"
                    @select="applyPreset"
                    @remove="presetRemoved"
                  />
                </div>
              </div>
              <QueryPanel
                v-show="queryPanelVisible"
                :key="selectedSchemeName"
                :scheme="selectedScheme"
                :query="appliedQuery"
                @apply="applyQuery"
                @close="queryPanelVisible = false"
              />
              <div v-if="!queryPanelVisible && hasCustomQuery" class="studio-query-summary">
                <span v-if="createdRange" class="studio-query-term" title="创建时间"
                  ><TablerCalendar aria-hidden="true" /><span>{{
                    formatDateRange(createdRange)
                  }}</span
                  ><button
                    type="button"
                    aria-label="移除创建时间"
                    @click="applyQuery({ ...appliedQuery, createdRange: undefined })"
                  >
                    <TablerX aria-hidden="true" /></button
                ></span>
                <span
                  v-for="(term, index) in fieldSelectors"
                  :key="`field:${term}`"
                  class="studio-query-term"
                  title="字段条件"
                  ><span>{{ term }}</span
                  ><button
                    type="button"
                    :aria-label="`移除 ${term}`"
                    @click="removeTerm('fieldSelectors', index)"
                  >
                    <TablerX aria-hidden="true" /></button
                ></span>
                <span
                  v-for="(term, index) in labelSelectors"
                  :key="`label:${term}`"
                  class="studio-query-term label"
                  title="标签条件"
                  ><span>{{ term }}</span
                  ><button
                    type="button"
                    :aria-label="`移除 ${term}`"
                    @click="removeTerm('labelSelectors', index)"
                  >
                    <TablerX aria-hidden="true" /></button
                ></span>
                <span
                  v-for="(term, index) in sorts"
                  :key="`sort:${term}`"
                  class="studio-query-term sort"
                  :title="term"
                  ><component
                    :is="sortTerm(term).desc ? TablerArrowDown : TablerArrowUp"
                    aria-hidden="true" /><span>{{ sortTerm(term).field }}</span
                  ><button
                    type="button"
                    :aria-label="`移除 ${term}`"
                    @click="removeTerm('sorts', index)"
                  >
                    <TablerX aria-hidden="true" /></button
                ></span>
                <button type="button" class="studio-query-clear" @click="clearQuery">清除</button>
              </div>
            </div>
            <div v-if="data?.items.length" class="studio-select-all-row">
              <label class="studio-select-all-label">
                <input
                  type="checkbox"
                  :checked="isSelectAll"
                  :indeterminate="partiallySelected"
                  @change="selectAll"
                />
                <span>{{ selectedItems.size ? `已选 ${selectedItems.size} 条` : '全选本页' }}</span>
              </label>
              <div v-if="hasEditor && selectedItems.size > 0" class="studio-inline-batch">
                <VButton size="xs" variant="outline" @click="openExport([...selectedItems])"
                  >导出</VButton
                >
                <VButton size="xs" color="danger" variant="soft" @click="deleteSelection"
                  >删除</VButton
                >
                <button
                  type="button"
                  class="studio-query-clear"
                  @click="selectedItems.clear()"
                >
                  取消
                </button>
              </div>
              <span v-else-if="!isError" class="studio-list-count">共 {{ data?.total || 0 }} 条</span>
            </div>
            <div class="studio-records-scroll">
              <VLoading v-if="isLoading" />
              <div v-else-if="isError" class="studio-empty" role="alert">
                <p>{{ indexError ? '条件无效或字段未建立索引' : dataError }}</p>
                <div class=":uno: flex gap-2 items-center">
                  <VButton
                    v-if="hasCustomQuery && !queryPanelVisible"
                    size="sm"
                    @click="queryPanelVisible = true"
                    >编辑条件</VButton
                  >
                  <VButton v-if="!indexError" size="sm" @click="refetch()">重试</VButton>
                </div>
              </div>
              <div v-else-if="!data?.items.length" class="studio-empty">
                <p>{{ hasFilter ? '没有匹配的数据' : '此模型当前没有数据' }}</p>
                <VButton v-if="hasFilter" size="sm" @click="resetFilters">清空筛选</VButton>
                <VButton v-else size="sm" @click="edit()">新增数据</VButton>
              </div>
              <VEntityContainer v-else>
                <DataListItem
                  v-for="item in data.items"
                  :key="item.metadata.name"
                  :scheme="selectedScheme"
                  :data="item"
                  :selected-data="selectedData"
                  :compact="hasEditor"
                  @select="edit(item)"
                  @deleted="handleRecordDeleted"
                >
                  <template #checkbox>
                    <input
                      type="checkbox"
                      :checked="selectedItems.has(item.metadata.name)"
                      :aria-label="`选择 ${item.metadata.name}`"
                      @click.stop
                      @keydown.stop
                      @change="selectItem(item)"
                    />
                  </template>
                </DataListItem>
              </VEntityContainer>
            </div>
            <div v-if="hasEditor || data?.total" class="studio-pagination">
              <template v-if="hasEditor">
                <span class="studio-pagination-total">共 {{ data?.total || 0 }} 条</span>
                <VButton
                  size="sm"
                  label="上一页"
                  :disabled="page <= 1 || isLoading"
                  @click="page--"
                >
                  <template #icon><TablerChevronLeft /></template>
                </VButton>
                <span class="studio-pagination-page"
                  >{{ page }} / {{ data?.totalPages || 1 }}</span
                >
                <VButton
                  size="sm"
                  label="下一页"
                  :disabled="!data?.hasNext || isLoading"
                  @click="page++"
                >
                  <template #icon><TablerChevronRight /></template>
                </VButton>
              </template>
              <VPagination
                v-else
                v-model:page="page"
                v-model:size="size"
                :total="data?.total || 0"
                :size-options="[20, 30, 50, 100]"
              />
            </div>
          </section>

          <div
            v-if="hasEditor && !editorExpanded"
            class="studio-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="调整列表宽度"
            title="拖动调整宽度，双击重置"
            @pointerdown="startResize"
            @dblclick="resetSplitWidth"
          />

          <DataUpdateSection
            v-if="hasEditor"
            :key="editSession"
            ref="detail"
            :scheme="selectedScheme"
            :data="selectedData"
            :expanded="editorExpanded"
            @close="closeEditor"
            @saved="saved"
            @toggle-expand="editorExpanded = !editorExpanded"
          />
        </div>
      </VCard>
    </div>

    <WarningModal />
    <DataBatchImportModal
      v-if="batchImportModalVisible && selectedScheme"
      :scheme="selectedScheme"
      @close="batchImportModalVisible = false"
    />
    <DataExportModal
      v-if="exportModalVisible && selectedScheme"
      :scheme="selectedScheme"
      v-model:keyword="keyword"
      :query="appliedQuery"
      :selection="exportSelectionNames"
      :active-preset="activePreset"
      @update:query="applyQuery"
      @select-preset="applyPreset"
      @remove-preset="presetRemoved"
      @close="exportModalVisible = false"
      @created="openExportHistory"
      @history="openExportHistory"
    />
    <ExportHistoryModal
      v-if="exportHistoryVisible && selectedScheme"
      :scheme="selectedScheme"
      @close="exportHistoryVisible = false"
    />
    <VActionBar
      :open="!hasEditor && selectedItems.size > 0"
      :count="selectedItems.size"
      :all-selected="isSelectAll"
      @close="selectedItems.clear()"
      @toggle-select-all="selectAll"
    >
      <VButton size="sm" @click="openExport([...selectedItems])">导出</VButton>
      <VButton size="sm" color="danger" @click="deleteSelection">删除</VButton>
    </VActionBar>
  </VPageShell>
</template>
