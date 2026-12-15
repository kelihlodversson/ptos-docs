import { manualChildren, manualPage } from './manual-articles';
import { cuisGroupPath, cuisGroups } from './cuis-calls';

export const elfEntryPath = '/os-variants/ptos/elf-entry/';
export const externalFilesystemsPath = '/subsystems/gemdos/support-for-alternative-file-systems/';
export const systemVariablesPath = '/subsystems/bios/the-system-variables/';
export const cookieJarPath = '/subsystems/bios/cookie-jar/';
export const cookieKeysPath = `${cookieJarPath}cookie-and-xbra-list/`;
export const argvProcedurePath = '/conventions/protocols/argv-procedure/';

const areas = [
  {
    slug: 'subsystems', name: 'Subsystems', description: 'pt/OS interfaces for programs, graphics, devices and storage.',
    chapters: ['bios', 'xbios', 'gemdos', 'aes', 'vdi', 'cuis', 'line-a', 'xhdi'],
  },
  {
    slug: 'os-variants', name: 'OS variants and extensions', description: 'TOS-compatible systems, desktop environments and emulators.',
    chapters: ['ptos', 'magic', 'n-aes', 'xaaes', 'emulators', 'tos-list'],
  },
  {
    slug: 'conventions', name: 'Conventions and misc.', description: 'Programming guidelines, protocols, character codes and development tools.',
    chapters: ['programming-guidelines', 'protocols', 'ascii-table', 'keyboard-scancodes', 'development-systems'],
  },
];

type Area = Omit<typeof areas[number], 'chapters'> & { href: string };
export type ManualTopic = {
  slug: string;
  name: string;
  href: string;
  standalone?: boolean;
};
export type ManualChapter = ManualTopic & { area: Area; sections: ManualTopic[] };

export const extensionDirectories: Record<string, { topic: ManualTopic; description: string; slugs: string[] }> = {
  aes: {
    topic: { slug: 'extensions', name: 'AES extensions', href: '/subsystems/aes/extensions/' },
    description: 'Additional AES libraries for MagiC, Geneva, FreeGEM, GEM XM and other implementations. Check each function’s availability for the target system.',
    slugs: [
      'print-dialogs', 'editable-object-functions', 'window-dialogs', 'extended-file-selectors', 'geneva-library',
      'list-boxes', 'magic-library', 'process-library', 'property-library', 'extended-graphics-library',
      'extended-shell-library', 'font-selection-fnts',
    ],
  },
  gemdos: {
    topic: { slug: 'legacy-extensions', name: 'Legacy extensions', href: '/subsystems/gemdos/legacy-extensions/' },
    description: 'Historical GEMDOS extensions for older network drivers, multitasking libraries and add-on hardware.',
    slugs: ['network-functions', 'c-task-royal', 'nap-bionet100', 'powerdos', 'tekbios'],
  },
  xbios: {
    topic: { slug: 'platform-extensions', name: 'Platform extensions', href: '/subsystems/xbios/platform-extensions/' },
    description: 'Additional XBIOS functions provided by drivers, hardware expansions and emulator builds.',
    slugs: [
      'metados', 'centscreen-xbios-extension', 'crazy-dots-xbios-extension', 'ct60-xbios-extension',
      'hatari-dhs-xbios-extension', 'matrix-xbios-extension', 'overscan-xbios-extension', 'pci-bios', 'vidix-xbios-extension',
    ],
  },
};

export const chapterOverviewGroups: Record<string, { name: string; slugs: string[] }[]> = {
  bios: [
    { name: 'System calls', slugs: [] },
    { name: 'Programming notes', slugs: [
      'the-input-output-channels-of-the-bios', 'the-system-variables', 'the-system-vectors', 'cookie-jar',
      'vt-52-terminal', 'xbra-procedure', 'hooking-into-the-reset-vector',
    ] },
    { name: 'Legacy extensions', slugs: ['bsim-bios-extension'] },
    { name: 'Reference indexes', slugs: ['bios-function-list', 'bios-structures', 'bios-error-messages'] },
  ],
  xbios: [
    { name: 'System calls', slugs: [
      'screen-functions', 'sound-routines', 'keyboard-functions', 'drive-functions', 'date-time-and-timer',
      'interrupt-functions', 'interface-programming', 'printer-functions', 'dsp-programming', 'special-commands',
    ] },
    { name: 'Programming notes', slugs: ['xbios-trap'] },
    { name: 'Platform compatibility', slugs: [extensionDirectories.xbios.topic.slug] },
    { name: 'Reference indexes', slugs: ['xbios-function-list', 'xbios-structures', 'xbios-error-messages'] },
  ],
  gemdos: [
    { name: 'System calls', slugs: [
      'file-functions', 'directory-functions', 'character-input-output', 'date-and-time',
      'process-functions', 'memory-management', 'system-functions', 'network',
    ] },
    { name: 'Program formats and notes', slugs: [
      'the-program-format', 'program-launch-and-tpa', 'hosted-runtime', 'signals', 'support-for-alternative-file-systems',
      'pipes-test-for', 'gemdos-trap',
    ] },
    { name: 'Legacy compatibility', slugs: [extensionDirectories.gemdos.topic.slug] },
    { name: 'Reference indexes', slugs: ['gemdos-function-list', 'gemdos-structures', 'gemdos-error-messages'] },
  ],
  aes: [
    { name: 'Function groups', slugs: [
      'application-library', 'event-library', 'window-library', 'menu-library', 'object-library',
      'form-library', 'graphics-library', 'file-selector-library', 'resource-library', 'scrap-library', 'shell-library',
    ] },
    { name: 'Programming notes', slugs: ['aes-fundamentals', 'native-messaging', 'native-redraw'] },
    { name: 'Extensions', slugs: [extensionDirectories.aes.topic.slug] },
    { name: 'Reference indexes', slugs: ['aes-function-list', 'aes-structures'] },
  ],
  vdi: [
    { name: 'Function groups', slugs: [
      'control-functions', 'attribute-functions', 'output-functions', 'raster-functions',
      'colour-table-functions', 'input-functions', 'inquire-functions', 'escape-functions',
    ] },
    { name: 'Programming notes', slugs: ['native-display', 'native-callbacks', 'vdi-fundamentals', 'vdi-bindings'] },
    { name: 'Extensions', slugs: ['tc-vdi-functions'] },
    { name: 'Reference indexes', slugs: ['vdi-functions-list', 'vdi-structures'] },
  ],
};

const nativeChapters: Record<string, Pick<ManualTopic, 'name' | 'standalone'>> = {
  ptos: { name: 'pt/OS' },
  cuis: { name: 'CUIS', standalone: true },
};

const sectionAdditions: Record<string, ManualTopic[]> = {
  aes: [
    { slug: 'native-redraw', name: 'Native AES redraw scopes', href: '/subsystems/aes/graphics-library/native-redraw/', standalone: true },
    extensionDirectories.aes.topic,
  ],
  vdi: [
    { slug: 'native-display', name: 'Native display and VDI drivers', href: '/subsystems/vdi/native-display/', standalone: true },
    { slug: 'native-callbacks', name: 'Native VDI callbacks', href: '/subsystems/vdi/input-functions/native-callbacks/', standalone: true },
  ],
  cuis: cuisGroups.map(({ slug, title }) => ({ slug, name: title, href: cuisGroupPath(slug), standalone: true })),
  gemdos: [extensionDirectories.gemdos.topic],
  xbios: [extensionDirectories.xbios.topic],
  ptos: [
    { slug: 'ptos-ini', name: 'PTOS.INI', href: '/os-variants/ptos/ptos-ini/', standalone: true },
    { slug: 'desktop-and-console', name: 'External desktop and console', href: '/os-variants/ptos/desktop-and-console/', standalone: true },
    { slug: 'fonts', name: 'Font installation', href: '/os-variants/ptos/fonts/', standalone: true },
    { slug: 'elf-entry', name: 'ELF32 process entry', href: elfEntryPath, standalone: true },
  ],
};

export const manualAreas = areas.map(({ chapters: slugs, ...metadata }) => {
  const area = { ...metadata, href: `/${metadata.slug}/` };
  const chapters = slugs.map((slug): ManualChapter => {
    const href = `${area.href}${slug}/`;
    const native = nativeChapters[slug];
    const index = manualPage(href);
    if (!native && !index) throw new Error(`Missing manual chapter: ${href}`);
    const sections = manualChildren(href)
      .filter(page => page.sectionOrder !== undefined)
      .sort((a, b) => a.sectionOrder! - b.sectionOrder!)
      .map(page => ({
        slug: page.href.slice(href.length, -1), name: page.indexTitle ?? page.title,
        href: page.href, standalone: !page.index,
      }));
    return {
      slug, href, area, name: native?.name ?? index!.title, standalone: native?.standalone,
      sections: [...sections, ...(sectionAdditions[slug] ?? [])],
    };
  });
  return { ...area, chapters };
});

export const chapters = manualAreas.flatMap(area => area.chapters);

export function location(href: string) {
  const [, , chapterSlug, sectionSlug] = href.split('/');
  return chapterLocation(chapterSlug, sectionSlug);
}

export function chapterLocation(chapterSlug: string, sectionSlug?: string) {
  const chapter = chapters.find(entry => entry.slug === chapterSlug);
  return { chapter, section: chapter?.sections.find(entry => entry.slug === sectionSlug) };
}

export function manualBreadcrumbs(chapterSlug: string, sectionSlug?: string) {
  const { chapter, section } = chapterLocation(chapterSlug, sectionSlug);
  return breadcrumbLinks([chapter?.area, chapter, section]);
}

function breadcrumbLinks(nodes: (Area | ManualTopic | undefined)[]) {
  return nodes.flatMap(node => node ? [{ label: node.name, href: node.href }] : []);
}

export function nativeSection(name: string) {
  if (name === 'Dreadents') return 'directory-functions';
  if (name === 'Fpoll_time64') return 'file-functions';
  if (['Mmap', 'Mprot', 'Munmap', 'Mbindalloc', 'S_MEMINFO', 'S_MMUPROBE'].includes(name)) return 'memory-management';
  if (['Ssystem', 'Syield'].includes(name)) return 'system-functions';
  return 'process-functions';
}
