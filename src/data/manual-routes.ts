import { manualChildren, manualPages } from './manual-articles';
import type { ManualPage } from './manual-articles';
import { chapters } from './manual-structure';

export interface ManualArticle {
  page: ManualPage;
  href: string;
}

export const manualArticles = manualPages.filter(page => !page.index).map(page => ({ page, href: page.href }));

const names = new Map(chapters.flatMap(chapter => [
  [chapter.area.href, chapter.area.name] as const,
  [chapter.href, chapter.name] as const,
  ...chapter.sections.map(section => [section.href, section.name] as const),
]));
for (const { page, href } of manualArticles) names.set(href, page.title);

export function articleBreadcrumbs({ href }: ManualArticle) {
  const paths = href.split('/').slice(1, -2);
  return paths.flatMap((_, index) => {
    const path = '/' + paths.slice(0, index + 1).join('/') + '/';
    const label = names.get(path);
    return label ? [{ label, href: path }] : [];
  });
}

export function relatedArticles(href: string, excerpts: (string | undefined)[]) {
  return manualChildren(href)
    .filter(page => !page.index && !page.function && excerpts.every(html => !html?.includes(page.href)))
    .sort((a, b) => (a.relatedOrder ?? Infinity) - (b.relatedOrder ?? Infinity));
}
