import type { Scheme } from '@/types';
import {
  VFilterDropdown,
  type FilterDropdownGroup,
} from '@halo-dev/components';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ModelSelector from '../ModelSelector.vue';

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

function mountSelector(options: {
  schemes?: Scheme[];
  selected?: Scheme;
  loading?: boolean;
} = {}) {
  return mount(ModelSelector, {
    props: {
      schemes: options.schemes ?? [post, user, page],
      selected: options.selected,
      loading: options.loading ?? false,
    },
  });
}

describe('ModelSelector', () => {
  it('groups models, sorts them and exposes searchable metadata', () => {
    const wrapper = mountSelector({ selected: post });
    const dropdown = wrapper.findComponent(VFilterDropdown);
    const options = (dropdown.props('options') ?? []) as FilterDropdownGroup[];

    expect(options.map((group) => group.label)).toEqual(['核心模型', 'content.halo.run']);
    expect(options.map((group) => group.options.map((item) => item.label))).toEqual([
      ['User'],
      ['Page', 'Post'],
    ]);
    expect(options[1]?.options[1]).toMatchObject({
      label: 'Post',
      value: post.type,
      description: 'v1alpha1',
      keywords: [
        post.type,
        post.groupVersionKind.kind,
        post.groupVersionKind.version,
        post.groupVersionKind.group,
      ],
    });
    expect(dropdown.props()).toMatchObject({
      modelValue: post.type,
      selectedLabel: 'Post',
      label: '模型',
      title: '选择模型',
      searchable: true,
      deselectable: false,
      loading: false,
      variant: 'outline',
      panelWidth: '24rem',
    });
  });

  it('emits the selected model only for known options', async () => {
    const wrapper = mountSelector();
    const dropdown = wrapper.findComponent(VFilterDropdown);

    dropdown.vm.$emit('update:modelValue', post.type);
    dropdown.vm.$emit('update:modelValue', 'unknown');
    dropdown.vm.$emit('update:modelValue', undefined);

    expect(wrapper.emitted('select')).toEqual([[post]]);
  });

  it('passes loading and empty states to the dropdown', () => {
    const wrapper = mountSelector({ schemes: [], loading: true });
    const dropdown = wrapper.findComponent(VFilterDropdown);

    expect(dropdown.props('options')).toEqual([]);
    expect(dropdown.props('loading')).toBe(true);
    expect(dropdown.props('emptyText')).toBe('当前没有可用模型。');
  });
});
