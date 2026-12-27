import { defineConfig, presetWind4, transformerCompileClass } from 'unocss';
import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss';

const haloDesignTokens = {
  ...presetHaloDesignTokens({ preset: 'wind4' }),
  preflights: [],
};

export default defineConfig({
  presets: [
    presetWind4({
      variablePrefix: 'data-studio-',
      dark: { dark: '[data-theme="dark"]' },
      preflights: {
        reset: false,
        theme: false,
        property: { selector: '.data-studio-root, .data-studio-scope' },
      },
    }),
    haloDesignTokens,
  ],
  transformers: [transformerCompileClass()],
  blocklist: ['transform'],
  outputToCssLayers: {
    cssLayerName: (layer) =>
      layer === 'default'
        ? 'halo-plugins.data-studio'
        : `halo-plugins.data-studio.${layer}`,
  },
});
