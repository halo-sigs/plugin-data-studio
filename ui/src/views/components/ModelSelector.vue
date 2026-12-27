<script setup lang="ts">
import type { Scheme } from '@/types';
import { VLoading, VPopover } from '@halo-dev/components';
import { computed, nextTick, ref, watch } from 'vue';
import TablerChevronDown from '~icons/tabler/chevron-down';
import TablerChevronRight from '~icons/tabler/chevron-right';
import TablerSearch from '~icons/tabler/search';

interface SchemeGroup {
  name: string;
  label: string;
  schemes: Scheme[];
}

const props = defineProps<{ schemes: Scheme[]; selected?: Scheme; loading: boolean }>();
const emit = defineEmits<{ select: [scheme: Scheme] }>();

const open = ref(false);
const keyword = ref('');
const expandedGroups = ref<Set<string>>(new Set());
const searchInput = ref<HTMLInputElement>();

const groups = computed<SchemeGroup[]>(() => {
  const map = new Map<string, Scheme[]>();
  for (const scheme of props.schemes) {
    const name = scheme.groupVersionKind.group || '';
    const items = map.get(name) || [];
    items.push(scheme);
    map.set(name, items);
  }
  return [...map]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, schemes]) => ({
      name,
      label: name || '核心模型',
      schemes: schemes.sort(
        (left, right) =>
          left.groupVersionKind.kind.localeCompare(right.groupVersionKind.kind) ||
          left.groupVersionKind.version.localeCompare(right.groupVersionKind.version)
      ),
    }));
});

const normalizedKeyword = computed(() => keyword.value.trim().toLowerCase());
const filteredGroups = computed<SchemeGroup[]>(() => {
  if (!normalizedKeyword.value) return groups.value;
  return groups.value
    .map((group) => ({
      ...group,
      schemes: group.schemes.filter((scheme) =>
        [
          scheme.type,
          scheme.groupVersionKind.kind,
          scheme.groupVersionKind.version,
          scheme.groupVersionKind.group || '核心模型',
          group.label,
        ].some((field) => field.toLowerCase().includes(normalizedKeyword.value))
      ),
    }))
    .filter((group) => group.schemes.length > 0);
});

const selectedGroupName = computed(() =>
  props.selected ? props.selected.groupVersionKind.group || '' : undefined
);
const summaryText = computed(() => {
  if (props.loading) return '正在加载模型…';
  if (normalizedKeyword.value) {
    return `匹配 ${filteredGroups.value.reduce((total, group) => total + group.schemes.length, 0)} 个模型`;
  }
  return `共 ${props.schemes.length} 个模型`;
});

function expandSelected() {
  const next = new Set<string>();
  if (selectedGroupName.value !== undefined) next.add(selectedGroupName.value);
  else if (groups.value[0]) next.add(groups.value[0].name);
  expandedGroups.value = next;
}

function toggleGroup(name: string) {
  const next = new Set(expandedGroups.value);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  expandedGroups.value = next;
}

function isGroupExpanded(name: string) {
  return expandedGroups.value.has(name);
}

function focusSearch(event: Event) {
  event.preventDefault();
  nextTick(() => searchInput.value?.focus());
}

function selectScheme(scheme: Scheme) {
  emit('select', scheme);
  open.value = false;
}

watch(
  [selectedGroupName, () => props.schemes.length],
  () => {
    if (!open.value) expandSelected();
  },
  { immediate: true }
);
watch(open, (isOpen) => {
  if (!isOpen) return;
  keyword.value = '';
  expandSelected();
});
watch(keyword, (value) => {
  if (!value.trim()) {
    expandSelected();
    return;
  }
  expandedGroups.value = new Set(filteredGroups.value.map((group) => group.name));
});
</script>

<template>
  <VPopover
    v-model:open="open"
    placement="bottom-start"
    :offset="6"
    content-class="studio-model-popover data-studio-scope"
    @open-auto-focus="focusSearch"
  >
    <button
      type="button"
      class="studio-model-trigger"
      :aria-expanded="open"
      :aria-label="selected ? `切换模型，当前 ${selected.groupVersionKind.kind}` : '选择模型'"
    >
      <span class="studio-model-trigger-text">
        <span class="studio-model-trigger-kind">
          {{ selected?.groupVersionKind.kind || (loading ? '正在加载模型' : '选择模型') }}
        </span>
        <span class="studio-model-trigger-meta">
          {{
            selected
              ? `${selected.groupVersionKind.group || '核心模型'} / ${selected.groupVersionKind.version}`
              : loading
                ? '请稍候'
                : '选择要管理的模型'
          }}
        </span>
      </span>
      <TablerChevronDown class="studio-model-trigger-chevron" aria-hidden="true" />
    </button>

    <template #content>
      <div class="studio-model-panel">
        <div class="studio-model-panel-header">
          <div class="studio-model-search">
            <TablerSearch aria-hidden="true" />
            <input
              ref="searchInput"
              v-model="keyword"
              type="text"
              role="searchbox"
              placeholder="搜索模型、group 或 version"
              aria-label="搜索模型"
              autocomplete="off"
              spellcheck="false"
            />
          </div>
          <p class="studio-model-summary" aria-live="polite">{{ summaryText }}</p>
        </div>

        <div class="studio-model-list">
          <div v-if="loading" class="studio-model-state">
            <VLoading label="正在加载模型" />
          </div>
          <div v-else-if="!filteredGroups.length" class="studio-model-state">
            {{ keyword.trim() ? '没有匹配的模型。' : '当前没有可用模型。' }}
          </div>
          <template v-else>
            <section v-for="group in filteredGroups" :key="group.name" class="studio-model-group">
              <button
                type="button"
                class="studio-model-group-trigger"
                :aria-expanded="isGroupExpanded(group.name)"
                @click="toggleGroup(group.name)"
              >
                <TablerChevronDown
                  v-if="isGroupExpanded(group.name)"
                  class="studio-model-chevron"
                  aria-hidden="true"
                />
                <TablerChevronRight v-else class="studio-model-chevron" aria-hidden="true" />
                <span class="studio-model-group-label">{{ group.label }}</span>
                <span class="studio-model-group-count">{{ group.schemes.length }}</span>
              </button>
              <div v-show="isGroupExpanded(group.name)" class="studio-model-options">
                <button
                  v-for="scheme in group.schemes"
                  :key="scheme.type"
                  type="button"
                  class="studio-model-option"
                  :class="{ selected: scheme.type === selected?.type }"
                  :aria-current="scheme.type === selected?.type ? 'true' : undefined"
                  @click="selectScheme(scheme)"
                >
                  <span class="studio-model-option-kind">{{ scheme.groupVersionKind.kind }}</span>
                  <span class="studio-model-option-version">
                    {{ scheme.groupVersionKind.version }}
                  </span>
                </button>
              </div>
            </section>
          </template>
        </div>
      </div>
    </template>
  </VPopover>
</template>
