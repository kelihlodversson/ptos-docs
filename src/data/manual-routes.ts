import { pages } from './historical.ts';
import type { HistoricalPage } from './historical.ts';
import historicalMerges from './historical-merges.json';
import { ancestors, chapterIntroductions, chapters } from './manual-structure.ts';

const english = pages('en');
const pageBySlug = new Map(english.map(page => [page.slug, page]));
const merged: Record<string, string> = historicalMerges;
const sectionRoutes = chapters.flatMap(chapter => chapter.sections.flatMap(section => section.historicalSlug
  ? [{ slug: section.historicalSlug, href: section.href, standalone: section.standalone }] : []));
const integratedRoutes: Record<string, string> = {
  ...Object.fromEntries(chapters.flatMap(chapter =>
    [chapter.historicalSlug, chapterIntroductions[chapter.slug]].flatMap(slug => slug ? [[slug, chapter.href]] : []))),
  ...Object.fromEntries(sectionRoutes.filter(section => !section.standalone).map(({ slug, href }) => [slug, href])),
  'xcontrol': '/conventions/protocols/xcontrol/',
  'tos': '/os-variants/tos-list/',
  'the-operating-system-tos': '/subsystems/',
  'gem': '/subsystems/aes/',
};
const placements: Record<string, string> = {
  ...integratedRoutes,
  ...Object.fromEntries(sectionRoutes.filter(section => section.standalone).map(({ slug, href }) => [slug, href])),
};

function placement(slug: string) {
  if (slug === 'bindings-for-v-get-outline') return '/subsystems/vdi/control-functions/v-get-outline/bindings-for-v-get-outline/';
  const chain = [...ancestors(slug), slug];
  const index = chain.findLastIndex(part => Object.hasOwn(placements, part));
  if (index < 0) return;
  return placements[chain[index]] + chain.slice(index + 1).map(part => part + '/').join('');
}

export interface ManualArticle {
  page: HistoricalPage;
  href: string;
}

function destination(page: HistoricalPage) {
  const parent = page.parent ? pageBySlug.get(page.parent) : undefined;
  if (page.slug.startsWith('bindings-for-') && parent?.native) return `${parent.native}#calling-convention`;
  return merged[page.slug] ?? page.native ?? placement(page.slug);
}

const englishRoutes = english.flatMap(page => {
  const href = destination(page);
  return href ? [{ page, href }] : [];
});
const destinations = new Map(englishRoutes.map(({ page, href }) => [page.slug, href]));

export const manualArticles: ManualArticle[] = englishRoutes.filter(({ page, href }) =>
  !Object.hasOwn(integratedRoutes, page.slug) && !href.startsWith('/reference/'));

export const manualRedirects = [
  ...englishRoutes.map(({ page, href }) => ({ language: 'en', slug: page.slug, name: page.title, destination: href })),
  ...Object.entries(merged).map(([slug, href]) => ({
    language: 'de', slug, name: pageBySlug.get(slug)!.title, destination: href,
  })),
];

const names = new Map(chapters.flatMap(chapter => [
  [chapter.area.href, chapter.area.name] as const,
  [chapter.href, chapter.name] as const,
  ...chapter.sections.map(section => [section.href, section.name] as const),
]));
const articlesByParent = new Map<string, ManualArticle[]>();
for (const article of manualArticles) {
  const { page, href } = article;
  names.set(href, page.title);
  const parentHref = href.slice(0, href.lastIndexOf('/', href.length - 2) + 1);
  const siblings = articlesByParent.get(parentHref) ?? [];
  siblings.push(article);
  articlesByParent.set(parentHref, siblings);
}

export function articleBreadcrumbs({ href }: ManualArticle) {
  const paths = href.split('/').slice(1, -2);
  return paths.flatMap((_, index) => {
    const path = '/' + paths.slice(0, index + 1).join('/') + '/';
    const label = names.get(path);
    return label ? [{ label, href: path }] : [];
  });
}

export function relatedArticles(href: string, excerpts: (string | undefined)[]) {
  return (articlesByParent.get(href) ?? []).filter(article =>
    !article.page.function && excerpts.every(html => !html?.includes(article.page.href) && !html?.includes(article.href)));
}

export function manualLink(href: string): string | undefined {
  const old = /^\/historical\/(en|de)\/([^/]+)\/(.*)$/.exec(href);
  if (!old) return href;
  const [, language, slug, suffix] = old;
  if (language === 'de') return merged[slug] ? merged[slug] + suffix : undefined;
  const target = destinations.get(slug);
  if (target) return target.includes('#') ? target : target + suffix;
}

export function manualHtml(html: string | undefined | null): string | undefined {
  return html?.replace(/<a\b([^>]*?\shref=")(\/historical\/[^"]+)("[^>]*)>([\s\S]*?)<\/a>/gi,
    (_, before, href: string, after, label) => {
      const target = manualLink(href);
      return target ? `<a${before}${target}${after}>${label}</a>` : label;
    });
}
