import { documentSlugs, readDocument } from './manual-content.ts';
import type { GfaTrap } from './gfa-reference';
import type { Source } from './catalog';

export type Edition = 'en' | 'de';
export interface HistoricalPage {
  slug: string;
  title: string;
  path: string;
  id?: string;
  language: Edition;
  nav: { href: string; label: string }[];
  subsystem: string;
  group: string;
  description: string;
  href: string;
  prototype: string;
  operation: string;
  facts: { label: string; value: string }[];
  body: string;
  function: boolean;
  native?: string;
  parent?: string;
  order: number;
  introduction?: string;
  notes?: { id: string; title: string; sources?: Source[] };
  noteBody?: string;
  section?: string;
  sectionSources?: Source[];
  sectionReplacesBody?: boolean;
  bindings?: { href: string; assembly?: string; gfa?: string; raw?: GfaTrap };
}

type PageMetadata = Omit<HistoricalPage, 'slug' | 'language' | 'href' | 'facts' | 'body' | 'introduction' | 'noteBody' | 'section'>;
const editions = new Map<Edition, HistoricalPage[]>();

export function pages(language: Edition): HistoricalPage[] {
  const cached = editions.get(language);
  if (cached) return cached;
  const entries = documentSlugs(language).map((slug): HistoricalPage => {
    const { metadata, facts, parts } = readDocument<PageMetadata>(language, slug);
    return {
      ...metadata, facts, slug, language, href: `/historical/${language}/${slug}/`, body: parts.body ?? '',
      introduction: parts.introduction, noteBody: parts.notes, section: parts.section,
      bindings: metadata.bindings && { ...metadata.bindings, assembly: parts.assembly, gfa: parts.gfa },
    };
  }).sort((a, b) => a.order - b.order);
  editions.set(language, entries);
  return entries;
}
