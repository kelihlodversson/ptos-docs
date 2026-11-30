import { documentSlugs, readDocument } from './manual-content.ts';
import type { GfaTrap } from './gfa-reference';
import type { Source } from './catalog';

export type Edition = 'en' | 'de';

interface PageMetadata {
  title: string;
  path?: string;
  id?: string;
  subsystem?: string;
  description?: string;
  prototype?: string;
  operation?: string;
  function?: boolean;
  index?: boolean;
  indexTitle?: string;
  sectionOrder?: number;
  relatedOrder?: number;
  notes?: { id: string; title: string; sources?: Source[] };
  sectionSources?: Source[];
  bindings?: { href: string; raw?: GfaTrap };
}

export interface ManualPage extends Omit<PageMetadata, 'path' | 'subsystem' | 'prototype' | 'operation' | 'bindings'> {
  href: string;
  file: string;
  path: string;
  subsystem: string;
  prototype: string;
  operation: string;
  language: Edition;
  facts: { label: string; value: string }[];
  body?: string;
  introduction?: string;
  noteBody?: string;
  section?: string;
  bindings?: { href: string; assembly?: string; gfa?: string; raw?: GfaTrap };
}

export const manualPages = documentSlugs('manual', { recursive: true }).map((slug): ManualPage => {
  const { metadata, facts, parts } = readDocument<PageMetadata>('manual', slug);
  return {
    ...metadata, facts, href: `/${slug}/`, file: `content/manual/${slug}.html`, language: 'en',
    path: metadata.path ?? '', subsystem: metadata.subsystem ?? '', prototype: metadata.prototype ?? '',
    operation: metadata.operation ?? '',
    body: parts.body, introduction: parts.introduction, noteBody: parts.notes, section: parts.section,
    bindings: metadata.bindings && { ...metadata.bindings, assembly: parts.assembly, gfa: parts.gfa },
  };
});

const pagesByHref = new Map(manualPages.map(page => [page.href, page]));
const childrenByHref = new Map<string, ManualPage[]>();
for (const page of manualPages) {
  const parent = page.href.slice(0, page.href.lastIndexOf('/', page.href.length - 2) + 1);
  const children = childrenByHref.get(parent) ?? [];
  children.push(page);
  childrenByHref.set(parent, children);
}

export const manualPage = (href: string) => pagesByHref.get(href);
export const manualChildren = (href: string) => childrenByHref.get(href) ?? [];
