import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import { cuisGroupPath, cuisGroups, cuisPath, cuisPollPath, relocatedCuisCalls, retiredCuisSelectors } from './src/data/cuis-calls.ts';

const contentDirectory = fileURLToPath(new URL('./content/', import.meta.url));

export default defineConfig({
  site: 'https://docs.ptos.dev',
  base: '/',
  output: 'static',
  trailingSlash: 'always',
  integrations: [{
    name: 'local-manual-content',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.watcher.add(contentDirectory);
        server.watcher.on('all', (event, file) => {
          if (['add', 'change', 'unlink'].includes(event) && file.startsWith(contentDirectory) && file.endsWith('.html')) {
            void server.restart();
          }
        });
      },
    },
  }],
  redirects: {
    '/abi/cuis/': cuisPath,
    '/subsystems/aes/cuis/': cuisPath,
    ...Object.fromEntries(cuisGroups.map(({ slug }) => [`/subsystems/aes/cuis/${slug}/`, cuisGroupPath(slug)])),
    ...Object.fromEntries(Object.keys(retiredCuisSelectors)
      .map(name => name.toLowerCase().replaceAll('_', '-'))
      .filter(slug => !Object.hasOwn(relocatedCuisCalls, slug))
      .map(slug => [`/reference/${slug}/`, cuisPollPath])),
    '/abi/elf-entry/': '/os-variants/ptos/elf-entry/',
    '/historical/': '/sources/',
    '/subsystems/bios/about-the-bios/': '/subsystems/bios/',
    '/subsystems/gemdos/about-the-gemdos/': '/subsystems/gemdos/',
    '/subsystems/vdi/about-the-vdi/': '/subsystems/vdi/',
    '/subsystems/xbios/about-the-xbios/': '/subsystems/xbios/',
  },
});
