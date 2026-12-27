import type { Scheme } from '@/types';
import { VLoading } from '@halo-dev/components';
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import ModelSelector from '../ModelSelector.vue';

vi.mock('@halo-dev/components', async (importOriginal) => {
  const { defineComponent } = await import('vue');
  return {
    ...(await importOriginal<typeof import('@halo-dev/components')>()),
    VPopover: defineComponent({
      name: 'VPopover',
      props: {
        open: Boolean,
        placement: String,
        offset: Number,
        contentClass: [String, Array, Object],
      },
      emits: ['update:open', 'open-auto-focus'],
      template: `
        <div class="v-popover-stub">
          <div class="v-popover-trigger-stub" @click="$emit('update:open', !open)">
            <slot :open="open" />
          </div>
          <template v-if="open">
            <slot name="content" :open="open" />
          </template>
        </div>
      `,
    }),
  };
});

function scheme(
  group: string,
  version: string,
  kind: string,
  plural = `${kind.toLowerCase()}s`
): Scheme {
  return {
    type: `${group ? `${group}.` : ''}${version}.${kind}`,
    plural,
    singular: kind.toLowerCase(),
    groupVersionKind: { group, version, kind },
    openApiSchema: {},
  };
}

const user = scheme('', 'v1alpha1', 'User');
const page = scheme('content.halo.run', 'v1alpha1', 'Page');
const post = scheme('content.halo.run', 'v1alpha1', 'Post');

function mountSelector(
  options: {
    schemes?: Scheme[];
    selected?: Scheme;
    loading?: boolean;
  } = {}
) {
  return mount(ModelSelector, {
    props: {
      schemes: options.schemes ?? [post, user, page],
      selected: options.selected,
      loading: options.loading ?? false,
    },
  });
}

async function openSelector(wrapper: ReturnType<typeof mountSelector>) {
  await wrapper.find('.studio-model-trigger').trigger('click');
  await nextTick();
  await flushPromises();
}

describe('ModelSelector', () => {
  it('renders the selected model and grouped counts', async () => {
    const wrapper = mountSelector({ selected: post });
    const trigger = wrapper.find('.studio-model-trigger');

    expect(trigger.text()).toContain('Post');
    expect(trigger.text()).toContain('content.halo.run / v1alpha1');
    expect(trigger.attributes('aria-expanded')).toBe('false');

    await openSelector(wrapper);

    expect(wrapper.find('.studio-model-summary').text()).toBe('共 3 个模型');
    const groups = wrapper.findAll('.studio-model-group');
    expect(groups.map((group) => group.find('.studio-model-group-label').text())).toEqual([
      '核心模型',
      'content.halo.run',
    ]);
    expect(groups.map((group) => group.find('.studio-model-group-count').text())).toEqual([
      '1',
      '2',
    ]);
    expect(
      groups.map((group) => group.find('.studio-model-group-trigger').attributes('aria-expanded'))
    ).toEqual(['false', 'true']);
    expect(wrapper.find('.studio-model-option.selected').text()).toContain('Post');
    expect(wrapper.find('.studio-model-option.selected').text()).toContain('v1alpha1');
  });

  it('toggles groups and filters models with search', async () => {
    const wrapper = mountSelector({ selected: post });
    await openSelector(wrapper);

    const groupHeaders = wrapper.findAll('.studio-model-group-trigger');
    await groupHeaders[0]!.trigger('click');
    expect(groupHeaders[0]!.attributes('aria-expanded')).toBe('true');
    await groupHeaders[0]!.trigger('click');
    expect(groupHeaders[0]!.attributes('aria-expanded')).toBe('false');

    const search = wrapper.find('input[role="searchbox"]');
    await search.setValue('page');
    expect(wrapper.find('.studio-model-summary').text()).toBe('匹配 1 个模型');
    expect(wrapper.findAll('.studio-model-group-label').map((label) => label.text())).toEqual([
      'content.halo.run',
    ]);
    expect(wrapper.find('.studio-model-group-count').text()).toBe('1');
    expect(
      wrapper
        .findAll('.studio-model-option')
        .map((option) => [
          option.find('.studio-model-option-kind').text(),
          option.find('.studio-model-option-version').text(),
        ])
    ).toEqual([['Page', 'v1alpha1']]);

    await search.setValue('v1alpha1');
    expect(wrapper.find('.studio-model-summary').text()).toBe('匹配 3 个模型');
    expect(wrapper.findAll('.studio-model-group-count').map((count) => count.text())).toEqual([
      '1',
      '2',
    ]);

    await search.setValue('missing');
    expect(wrapper.find('.studio-model-state').text()).toBe('没有匹配的模型。');

    await search.setValue('');
    expect(wrapper.find('.studio-model-summary').text()).toBe('共 3 个模型');
    expect(wrapper.findAll('.studio-model-group-trigger')[1]!.attributes('aria-expanded')).toBe(
      'true'
    );
  });

  it('emits the selected model and closes the popover', async () => {
    const wrapper = mountSelector({ selected: post });
    await openSelector(wrapper);

    const pageOption = wrapper
      .findAll('.studio-model-option')
      .find((option) => option.text().includes('Page'));
    await pageOption!.trigger('click');
    await nextTick();

    expect(wrapper.emitted('select')).toEqual([[page]]);
    expect(wrapper.find('.studio-model-panel').exists()).toBe(false);
    expect(wrapper.find('.studio-model-trigger').attributes('aria-expanded')).toBe('false');
  });

  it('shows loading and empty states', async () => {
    const wrapper = mountSelector({ schemes: [], loading: true });
    expect(wrapper.find('.studio-model-trigger').text()).toContain('正在加载模型');
    await openSelector(wrapper);

    expect(wrapper.find('.studio-model-summary').text()).toBe('正在加载模型…');
    expect(wrapper.findComponent(VLoading).exists()).toBe(true);

    await wrapper.setProps({ loading: false });
    expect(wrapper.find('.studio-model-summary').text()).toBe('共 0 个模型');
    expect(wrapper.find('.studio-model-state').text()).toBe('当前没有可用模型。');
  });

  it('supports keyboard navigation and Enter selection while searching', async () => {
    const wrapper = mountSelector({ selected: user });
    await openSelector(wrapper);

    const search = wrapper.find('input[role="searchbox"]');
    await search.setValue('content.halo.run');
    await search.trigger('keydown', { key: 'ArrowDown' });
    await search.trigger('keydown', { key: 'Enter' });
    await nextTick();

    expect(wrapper.emitted('select')).toEqual([[post]]);
    expect(wrapper.find('.studio-model-panel').exists()).toBe(false);
  });
});
