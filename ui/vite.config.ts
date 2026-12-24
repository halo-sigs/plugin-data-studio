import { fileURLToPath, URL } from 'node:url';

import { viteConfig } from '@halo-dev/ui-plugin-bundler-kit/vite';
import UnoCSS from 'unocss/vite';
import Icons from 'unplugin-icons/vite';
import type { Plugin } from 'vite';

// Node-only branches and Ajv standalone metadata still contain `require(` after bundling.
// Browsers never execute them, so keep their semantics without emitting the identifier.
function browserRequireCompatibility(): Plugin {
  return {
    name: 'data-studio:browser-require-compatibility',
    enforce: 'post',
    transform(code, id) {
      if (id.includes('/ajv/dist/') && code.includes('require("ajv/dist/runtime/')) {
        return code.replaceAll(
          'require("ajv/dist/runtime/',
          'globalThis["require"]("ajv/dist/runtime/'
        );
      }
      if (id.includes('/lodash-es/') && id.endsWith('/_nodeUtil.js')) {
        return code.replace(
          /var nodeUtil\s*=\s*\(function\s*\(\)\s*\{[\s\S]*?\}\(\)\);/,
          'var nodeUtil = undefined;'
        );
      }
    },
  };
}

export default viteConfig({
  format: 'esm',
  targetHaloVersion: '2.28.0',
  vite: {
    plugins: [
      browserRequireCompatibility(),
      UnoCSS({
        mode: 'vue-scoped',
      }),
      Icons({ compiler: 'vue3' }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  },
});
