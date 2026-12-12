import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import DateRangePicker from '../DateRangePicker.vue';

type Preset = {
  label: string;
  value: { start: string; end: string } | (() => { start: string; end: string });
};

vi.mock('@halo-dev/components', async () => ({
  VDateRangePickerDropdown: defineComponent({
    props: ['modelValue', 'presets', 'locale', 'clearLabel', 'placement'],
    emits: ['update:modelValue'],
    setup(props, { emit, slots }) {
      return () =>
        h('div', [
          slots.trigger?.({ open: false }),
          ...((props.presets ?? []) as Preset[]).map((preset) =>
            h(
              'button',
              {
                type: 'button',
                class: 'preset',
                onClick: () =>
                  emit(
                    'update:modelValue',
                    typeof preset.value === 'function' ? preset.value() : preset.value
                  ),
              },
              preset.label
            )
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'clear',
              onClick: () => emit('update:modelValue', undefined),
            },
            props.clearLabel
          ),
        ]);
    },
  }),
}));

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
  return wrapper.findAll('.preset').find((item) => item.text() === label)!;
}
function format(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
function dateAtOffset(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('DateRangePicker', () => {
  it('shows the current range or that none is set', () => {
    expect(mountPicker().get('.studio-date-trigger').text()).toBe('不限');
    expect(
      mountPicker({ start: '2026-11-01', end: '2026-11-18' }).get('.studio-date-trigger').text()
    ).toBe('2026-11-01 ~ 2026-11-18');
  });

  it('commits a quick range', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 18, 12));
    const wrapper = mountPicker();

    await presetButton(wrapper, '最近 7 天').trigger('click');

    expect(wrapper.vm.range).toEqual({ start: format(dateAtOffset(-6)), end: '2026-11-18' });
  });

  it('clears the range', async () => {
    const wrapper = mountPicker({ start: '2026-11-01', end: '2026-11-18' });

    await wrapper.get('.clear').trigger('click');

    expect(wrapper.vm.range).toBeUndefined();
  });
});
