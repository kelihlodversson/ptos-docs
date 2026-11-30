import { pages } from './historical';
import { documentSlugs, readDocument } from './manual-content';
import type { Edition, HistoricalPage } from './historical';
import { cuisGroupPath, cuisGroups } from './cuis-calls';

export const historicalPath = (language: Edition, slug: string) => `/historical/${language}/${slug}/`;
export const elfEntryPath = '/os-variants/ptos/elf-entry/';
export const externalFilesystemsPath = '/subsystems/gemdos/support-for-alternative-file-systems/';
export const systemVariablesPath = '/subsystems/bios/the-system-variables/';
export const cookieJarPath = '/subsystems/bios/cookie-jar/';
export const cookieKeysPath = historicalPath('en', 'cookie-and-xbra-list');
export const argvProcedurePath = '/conventions/protocols/argv-procedure/';

const areas = [
  {
    slug: 'subsystems', name: 'Subsystems', description: 'pTOS interfaces for programs, graphics, devices and storage.',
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
  historicalSlug?: string;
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
      'the-program-format', 'program-launch-and-tpa', 'signals', 'support-for-alternative-file-systems',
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
    { name: 'Programming notes', slugs: ['aes-fundamentals'] },
    { name: 'Extensions', slugs: [extensionDirectories.aes.topic.slug] },
    { name: 'Reference indexes', slugs: ['aes-function-list', 'aes-structures'] },
  ],
  vdi: [
    { name: 'Function groups', slugs: [
      'control-functions', 'attribute-functions', 'output-functions', 'raster-functions',
      'colour-table-functions', 'input-functions', 'inquire-functions', 'escape-functions',
    ] },
    { name: 'Programming notes', slugs: ['vdi-fundamentals', 'vdi-bindings'] },
    { name: 'Extensions', slugs: ['tc-vdi-functions'] },
    { name: 'Reference indexes', slugs: ['vdi-functions-list', 'vdi-structures'] },
  ],
};

const gemdosSectionNames: Record<string, string> = {
  network: 'MiNTnet socket functions',
  'network-functions': 'Legacy network functions',
  'gemdos-trap': '68k GEMDOS trap',
  'gemdos-error-messages': 'GEMDOS error messages',
};

const english = pages('en');
const englishBySlug = new Map(english.map(page => [page.slug, page]));
const germanBySlug = new Map(pages('de').map(({ slug, title, path, id }) => [slug, { title, path, id }]));
export const englishPage = (slug: string) => englishBySlug.get(slug);
export const historicalSectionBody = (slug: string) => englishPage(slug)?.body;
const parents = {
  en: new Map(english.map(({ slug, parent }) => [slug, parent])),
  de: new Map(pages('de').map(({ slug, parent }) => [slug, parent])),
};
const standaloneIntroductions = new Map(documentSlugs('introductions').map(slug =>
  [slug, readDocument('introductions', slug).parts.introduction]));
export const manualIntroduction = (slug: string) => englishPage(slug)?.introduction ?? standaloneIntroductions.get(slug);

export function ancestors(language: Edition, slug: string) {
  const chain: string[] = [];
  for (let parent = parents[language].get(slug); parent && parent !== 'contents'; parent = parents[language].get(parent)) {
    chain.unshift(parent);
  }
  return chain;
}

function children(slug: string) {
  const order = [...(englishBySlug.get(slug)?.body ?? '').matchAll(/href="\/historical\/en\/([^/"#]+)\//g)];
  const rank = new Map(order.map((match, index) => [match[1], index]));
  return english.filter(page => page.parent === slug)
    .sort((a, b) => (rank.get(a.slug) ?? Infinity) - (rank.get(b.slug) ?? Infinity) || a.title.localeCompare(b.title, 'en'));
}

const renamedChapters: Record<string, { name: string; historicalSlug: string }> = {
  'ascii-table': { name: 'ASCII Table', historicalSlug: 'ascii-table' },
  xhdi: { name: 'XHDI', historicalSlug: 'xhdi-extended-harddisk-interface-version-1-30' },
  'keyboard-scancodes': { name: 'Keyboard Scancodes', historicalSlug: 'the-scancode' },
};

const nativeChapters: Record<string, Pick<ManualTopic, 'name' | 'standalone'>> = {
  ptos: { name: 'pTOS' },
  cuis: { name: 'CUIS', standalone: true },
};

export const chapterIntroductions: Record<string, string> = {
  bios: 'about-the-bios',
  gemdos: 'about-the-gemdos',
  xbios: 'about-the-xbios',
  aes: 'about-the-aes',
  vdi: 'about-the-vdi',
};

const sectionAdditions: Record<string, ManualTopic[]> = {
  aes: [extensionDirectories.aes.topic],
  cuis: cuisGroups.map(({ slug, title }) => ({ slug, name: title, href: cuisGroupPath(slug), standalone: true })),
  gemdos: [extensionDirectories.gemdos.topic],
  xbios: [extensionDirectories.xbios.topic],
  protocols: [{
    slug: 'xcontrol', name: 'XCONTROL', href: '/conventions/protocols/xcontrol/', historicalSlug: 'about-xcontrol',
  }],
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
    const historicalSlug = native ? undefined : renamedChapters[slug]?.historicalSlug ?? slug;
    const original = historicalSlug ? englishBySlug.get(historicalSlug) : undefined;
    if (historicalSlug && !original) throw new Error(`Missing manual chapter: ${historicalSlug}`);
    const historicalSections = historicalSlug ? children(historicalSlug).filter(section =>
      section.slug !== chapterIntroductions[slug] && (slug !== 'gemdos' || section.slug !== 'argv-procedure')) : [];
    const sections: ManualTopic[] = historicalSections.map(section => ({
      slug: section.slug,
      name: slug === 'gemdos' ? gemdosSectionNames[section.slug] ?? section.title : section.title,
      href: section.function ? section.href : `${href}${section.slug}/`,
      historicalSlug: section.slug,
      standalone: section.function,
    }));
    if (slug === 'protocols') sections.unshift({
      slug: 'argv-procedure', name: 'ARGV procedure', href: argvProcedurePath, historicalSlug: 'argv-procedure',
    });
    return {
      slug, href, area, historicalSlug, name: native?.name ?? renamedChapters[slug]?.name ?? original!.title,
      standalone: native?.standalone,
      sections: [...sections, ...(sectionAdditions[slug] ?? [])],
    };
  });
  return { ...area, chapters };
});

export const chapters = manualAreas.flatMap(area => area.chapters);

const germanChapterSlugs: Record<string, string> = {
  protokolle: 'protocols',
};

export function location(slug: string, language: Edition = 'en'): ReturnType<typeof chapterLocation> {
  const [root, sectionSlug] = [...ancestors(language, slug), slug];
  if (root === 'xcontrol') return chapterLocation('protocols', 'xcontrol');
  if (root === 'gemdos' && (sectionSlug === 'argv-procedure' || sectionSlug === 'argv-verfahren')) {
    return chapterLocation('protocols', 'argv-procedure');
  }

  const chapterSlug = language === 'de' ? germanChapterSlugs[root] ?? root : root;
  const result = chapterLocation(chapterSlug, sectionSlug);
  if (language === 'en' || !result.chapter || result.section || !sectionSlug) return result;

  const sectionSource = germanBySlug.get(sectionSlug)?.path;
  const matchingSections = result.chapter.sections.filter(section =>
    section.historicalSlug && englishBySlug.get(section.historicalSlug)?.path === sectionSource);
  if (matchingSections.length === 1) return { ...result, section: matchingSections[0] };

  // Translated headings may have different source files. A shared anchor
  // or symbol from the same source file can identify the English subsection.
  const germanPage = germanBySlug.get(slug);
  const englishPage = englishBySlug.get(slug);
  if (germanPage && englishPage &&
      (germanPage.path === englishPage.path || germanPage.id && germanPage.id === englishPage.id)) {
    const matchingEntry = location(slug);
    if (matchingEntry.chapter === result.chapter) return matchingEntry;
  }
  return result;
}

export function chapterLocation(chapterSlug: string, sectionSlug?: string) {
  const chapter = chapters.find(entry => entry.slug === chapterSlug || entry.historicalSlug === chapterSlug);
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
  if (name === 'Fpoll_time64') return 'file-functions';
  if (['Mmap', 'Mprot', 'Munmap', 'S_MEMINFO', 'S_MMUPROBE'].includes(name)) return 'memory-management';
  if (['Ssystem', 'Syield'].includes(name)) return 'system-functions';
  return 'process-functions';
}

export function importedNavigation({ language, slug }: Pick<HistoricalPage, 'language' | 'slug'>) {
  const trail = ancestors(language, slug);
  const { chapter, section } = location(slug, language);
  if (chapter) {
    const breadcrumbs = breadcrumbLinks([
      chapter.area,
      trail.length > 0 || section ? chapter : undefined,
      trail.length > 1 ? section : undefined,
    ]);
    return { chapter, breadcrumbs };
  }
  const titles = language === 'en' ? englishBySlug : germanBySlug;
  const breadcrumbs = [
    ...(slug === 'contents' ? [] : [{
      label: language === 'en' ? 'English contents' : 'Deutsche Ausgabe', href: historicalPath(language, 'contents'),
    }]),
    ...trail.map(parent => ({
      label: titles.get(parent)?.title ?? parent,
      href: historicalPath(language, parent),
    })),
  ];
  return { chapter, breadcrumbs };
}
