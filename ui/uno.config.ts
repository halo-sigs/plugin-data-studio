import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss';
import { defineConfig, presetWind4, transformerCompileClass } from 'unocss';

const haloDesignTokens = presetHaloDesignTokens({ preset: 'wind4' });

export default defineConfig({
  presets: [
    presetWind4({
      dark: {
        dark: '[data-theme="dark"]',
      },
      preflights: {
        reset: false,
        theme: false,
      },
      variablePrefix: 'data-studio-',
    }),
    {
      ...haloDesignTokens,
      preflights: [],
    },
  ],
  transformers: [transformerCompileClass()],
  blocklist: ['transform'],
  outputToCssLayers: {
    cssLayerName: (layer) =>
      layer === 'default'
        ? 'halo-plugins.data-studio.utilities'
        : `halo-plugins.data-studio.${layer}`,
  },
});
