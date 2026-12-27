import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import DateRangePicker from '../DateRangePicker.vue';

vi.mock('@halo-dev/components', async () => {
  const { defineComponent } = await import('vue');
  return {
    VDateRangePickerDropdown: defineComponent({
      name: 'VDateRangePickerDropdown',
      props: [
        'modelValue',
        'locale',
        'presets',
        'numberOfMonths',
        'placement',
        'clearLabel',
      ],
      emits: ['update:modelValue'],
      template: `
        <div class="date-range-dropdown-stub">
          <slot name="trigger" :open="false" />
          <div class="studio-date-presets">
            <button
              v-for="preset in presets"
              :key="preset.label"
              type="button"
              @click="$emit('update:modelValue', typeof preset.value === 'function' ? preset.value() : preset.value)"
            >
              {{ preset.label }}
            </button>
          </div>
          <button
            type="button"
            data-value="manual-range"
            @click="$emit('update:modelValue', { start: '2026-11-03', end: '2026-11-10' })"
          >
            选择范围
          </button>
          <button
            type="button"
            data-value="incomplete-range"
            @click="$emit('update:modelValue', { start: '2026-11-03' })"
          >
            未完成范围
          </button>
        </div>
      `,
    }),
  };
});

function mountPicker(modelValue?: { start: string; end: string }) {
  return mount(
    defineComponent({
      components: { DateRangePicker },
      data: () => ({ range: modelValue }),
      template: '<DateRangePicker v-model="range" />',
    })
  );
}
function presetButton(wrapper: ReturnType<typeof mountPicker>, label: string) {
  return wrapper.findAll('.studio-date-presets button').find((item) => item.text() === label)!;
}
function localDateAtOffset(days: number) {
  const value = new Date();
  value.setDate(value.getDate() + days);
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}
function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('DateRangePicker', () => {
  it('shows the current range or that none is set', () => {
    expect(mountPicker().get('.studio-date-trigger').text()).toBe('不限');
    expect(
      mountPicker({ start: '2026-11-01', end: '2026-11-18' }).get('.studio-date-trigger').text()
    ).toBe('2026-11-01 ~ 2026-11-18');
  });

  it('passes the expected props and presets to the dropdown', () => {
    const wrapper = mountPicker();
    const dropdown = wrapper.findComponent({ name: 'VDateRangePickerDropdown' });

    expect(dropdown.props()).toMatchObject({
      locale: 'zh-CN',
      placement: 'bottom-start',
      clearLabel: '清除',
      numberOfMonths: 2,
    });
    expect(dropdown.props('presets').map((preset: { label: string }) => preset.label)).toEqual([
      '今天',
      '昨天',
      '最近 7 天',
      '最近 30 天',
      '本月',
      '上月',
    ]);
  });

  it('uses one month on narrow screens', () => {
    stubMatchMedia(true);
    const wrapper = mountPicker();

    expect(
      wrapper.findComponent({ name: 'VDateRangePickerDropdown' }).props('numberOfMonths')
    ).toBe(1);
  });

  it('commits a quick range', async () => {
    const wrapper = mountPicker();

    await presetButton(wrapper, '最近 7 天').trigger('click');

    expect(wrapper.vm.range).toEqual({
      start: localDateAtOffset(-6),
      end: localDateAtOffset(0),
    });
  });

  it('commits a complete range and clears an incomplete one', async () => {
    const wrapper = mountPicker({ start: '2026-11-01', end: '2026-11-18' });

    await wrapper.get('[data-value="manual-range"]').trigger('click');
    expect(wrapper.vm.range).toEqual({ start: '2026-11-03', end: '2026-11-10' });

    await wrapper.get('[data-value="incomplete-range"]').trigger('click');
    expect(wrapper.vm.range).toBeUndefined();
    expect(wrapper.get('.studio-date-trigger').text()).toBe('不限');
  });
});
