import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import { viteConfig } from '@halo-dev/ui-plugin-bundler-kit/vite';
import UnoCSS from 'unocss/vite';
import Icons from 'unplugin-icons/vite';
import type { Plugin } from 'vite';

const layerOrder = [
  '@layer properties, theme, base, halo-plugins, components, utilities;',
  '@layer halo-plugins.data-studio.imports, halo-plugins.data-studio.properties, halo-plugins.data-studio.theme, halo-plugins.data-studio.base, halo-plugins.data-studio.preflights, halo-plugins.data-studio.shortcuts, halo-plugins.data-studio.components, halo-plugins.data-studio.utilities;',
].join('\n');

function haloLayerOrder(): Plugin {
  return {
    name: 'halo-plugin-layer-order',
    enforce: 'post',
    writeBundle(options, bundle) {
      const outDir = options.dir;
      if (!outDir) {
        return;
      }

      for (const item of Object.values(bundle)) {
        if (item.type !== 'asset' || !item.fileName.endsWith('.css')) {
          continue;
        }

        const file = join(outDir, item.fileName);
        const source = readFileSync(file, 'utf8');

        if (source.startsWith(layerOrder)) {
          continue;
        }

        writeFileSync(
          file,
          source.startsWith('@charset')
            ? source.replace(/^(@charset[^;]+;)/, `$1\n${layerOrder}`)
            : `${layerOrder}\n${source}`
        );
      }
    },
  };
}

export default viteConfig({
  vite: {
    plugins: [
      UnoCSS({
        mode: 'vue-scoped',
      }),
      Icons({ compiler: 'vue3' }),
      haloLayerOrder(),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  },
});
