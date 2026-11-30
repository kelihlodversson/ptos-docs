import type { CPU, Source, Status } from './catalog';
import type abi from './abi.json';
import type { GfaTrap } from './gfa-reference';
import { documentSlugs, readDocument } from './manual-content.ts';

export type Register = [register: string, meaning: string];
export type Binding = {
  status: Status;
  scope: string;
  detail: string;
  registers?: Register[];
  x32Selector?: { trapClass: number; functionNumber?: number };
  code?: string;
  stack?: typeof abi.fclose;
};

interface ReferenceDetails {
  params: [string, string][];
  targets: Record<CPU, Binding>;
  sources: Source[];
  paraTos: string;
}

interface ReferenceMetadata extends ReferenceDetails {
  name: string;
  subsystem: string;
  title: string;
  operation: string;
  syntax: string;
  opcode: number;
  gfaTrap?: GfaTrap;
  related: { label: string; href: string }[];
}

export type ReferencePage = ReturnType<typeof readReference>;

function readReference(slug: string) {
  const { metadata, parts } = readDocument<ReferenceMetadata>('reference', slug);
  return { ...metadata, parts };
}

export const referencePages = documentSlugs('reference').filter(slug => slug !== 'ssystem').map(readReference);
export const ssystemReference = readDocument<ReferenceDetails & { id?: string; gfaTrap?: GfaTrap }>('reference', 'ssystem');
const details = new Map<string, ReferenceDetails>(referencePages.map(page => [page.name, page]));
details.set('Ssystem', ssystemReference.metadata);
export const referenceDetails = (name: string) => details.get(name);
