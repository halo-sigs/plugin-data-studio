<script setup lang="ts">
import type { Scheme } from '@/types';
import { VLoading, VPopover } from '@halo-dev/components';
import { computed, nextTick, ref, watch } from 'vue';
import TablerCheck from '~icons/tabler/check';
import TablerChevronDown from '~icons/tabler/chevron-down';
import TablerChevronRight from '~icons/tabler/chevron-right';
import TablerClock from '~icons/tabler/clock';
import TablerSearch from '~icons/tabler/search';
import TablerX from '~icons/tabler/x';

interface SchemeGroup {
  name: string;
  label: string;
  schemes: Scheme[];
}

const RECENT_STORAGE_KEY = 'plugin-data-studio:recent-schemes';
const MAX_RECENT = 5;

const props = defineProps<{
  schemes: Scheme[];
  selected?: Scheme;
  loading: boolean;
  total?: number;
}>();
const emit = defineEmits<{ select: [scheme: Scheme] }>();

const open = ref(false);
const keyword = ref('');
const expandedGroups = ref<Set<string>>(new Set());
const searchInput = ref<HTMLInputElement>();
const activeIndex = ref(-1);

function loadRecentTypes(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveRecentType(type: string) {
  const next = [type, ...recentTypes.value.filter((item) => item !== type)].slice(0, MAX_RECENT);
  recentTypes.value = next;
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

const recentTypes = ref<string[]>(loadRecentTypes());

const recentSchemes = computed(() => {
  if (!recentTypes.value.length) return [];
  const byType = new Map(props.schemes.map((scheme) => [scheme.type, scheme]));
  return recentTypes.value
    .map((type) => byType.get(type))
    .filter((scheme): scheme is Scheme => !!scheme);
});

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

const visibleOptions = computed<Scheme[]>(() => {
  const list: Scheme[] = [];
  for (const group of filteredGroups.value) {
    if (isGroupExpanded(group.name)) {
      list.push(...group.schemes);
    }
  }
  return list;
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
  saveRecentType(scheme.type);
  emit('select', scheme);
  open.value = false;
}

function handleSearchKeydown(event: KeyboardEvent) {
  const options = visibleOptions.value;
  if (!options.length) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    activeIndex.value = activeIndex.value < options.length - 1 ? activeIndex.value + 1 : 0;
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    activeIndex.value = activeIndex.value > 0 ? activeIndex.value - 1 : options.length - 1;
  } else if (event.key === 'Enter') {
    const target = options[activeIndex.value >= 0 ? activeIndex.value : 0];
    if (target) {
      event.preventDefault();
      selectScheme(target);
    }
  }
}

function isHighlighted(scheme: Scheme) {
  const highlighted = visibleOptions.value[activeIndex.value];
  return highlighted?.type === scheme.type;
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
  activeIndex.value = -1;
  expandSelected();
});
watch(keyword, (value) => {
  if (!value.trim()) {
    activeIndex.value = -1;
    expandSelected();
    return;
  }
  expandedGroups.value = new Set(filteredGroups.value.map((group) => group.name));
  activeIndex.value = 0;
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
        <span class="studio-model-trigger-primary">
          <span class="studio-model-trigger-kind">
            {{ selected?.groupVersionKind.kind || (loading ? '正在加载模型' : '选择模型') }}
          </span>
          <span v-if="selected && total !== undefined" class="studio-model-trigger-count">
            {{ total }}
          </span>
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
              placeholder="搜索模型、group 或 version…"
              aria-label="搜索模型"
              autocomplete="off"
              spellcheck="false"
              @keydown="handleSearchKeydown"
            />
            <button
              v-if="keyword"
              type="button"
              class="studio-inline-clear"
              aria-label="清空搜索"
              @click="keyword = ''"
            >
              <TablerX aria-hidden="true" />
            </button>
          </div>
          <div class="studio-model-summary-row">
            <p class="studio-model-summary" aria-live="polite">{{ summaryText }}</p>
            <span class="studio-model-kbd-hint">↑↓ 选择 · ↵ 切换</span>
          </div>
        </div>

        <div class="studio-model-list">
          <div v-if="loading" class="studio-model-state">
            <VLoading label="正在加载模型" />
          </div>
          <div v-else-if="!filteredGroups.length" class="studio-model-state">
            {{ keyword.trim() ? '没有匹配的模型。' : '当前没有可用模型。' }}
          </div>
          <template v-else>
            <div v-if="!normalizedKeyword && recentSchemes.length" class="studio-model-recent">
              <div class="studio-model-recent-title">
                <TablerClock aria-hidden="true" />
                <span>最近使用</span>
              </div>
              <div class="studio-model-recent-chips">
                <button
                  v-for="scheme in recentSchemes"
                  :key="`recent:${scheme.type}`"
                  type="button"
                  class="studio-model-recent-chip"
                  :class="{ selected: scheme.type === selected?.type }"
                  :title="`${scheme.groupVersionKind.group || '核心模型'} / ${scheme.groupVersionKind.version}`"
                  @click="selectScheme(scheme)"
                >
                  {{ scheme.groupVersionKind.kind }}
                </button>
              </div>
            </div>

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
                  :class="{
                    selected: scheme.type === selected?.type,
                    highlighted: isHighlighted(scheme),
                  }"
                  :aria-current="scheme.type === selected?.type ? 'true' : undefined"
                  @click="selectScheme(scheme)"
                >
                  <span class="studio-model-option-main">
                    <span class="studio-model-option-kind">{{ scheme.groupVersionKind.kind }}</span>
                    <TablerCheck
                      v-if="scheme.type === selected?.type"
                      class="studio-model-option-check"
                      aria-hidden="true"
                    />
                  </span>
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
