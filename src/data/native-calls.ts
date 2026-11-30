import type { CPU, Source } from './catalog';
import type { GfaTrap } from './gfa-reference';
import { documentSlugs, readDocument } from './manual-content.ts';

type Argument = [name: string, bytes: 2 | 4, meaning: string];
export interface NativeCall {
  name: string;
  title: string;
  opcode: number;
  prototype: string;
  args: Argument[];
  params?: [name: string, detail: string][];
  description: string[];
  result: string;
  config: string;
  paraTos: string;
  sources: Source[];
  related: string[];
  modes?: [mode: string, description: string][];
  eventFlags?: [name: string, value: number, detail: string][];
  legacy?: { id?: string; prototype: string; raw?: GfaTrap; heading?: string };
  parts: Record<string, string>;
  mode?: number;
  embeddedInSsystem?: true;
  targets?: Partial<Record<CPU, string>>;
  status?: 'experimental';
  layout?: {
    caption: string;
    bytes: number;
    alignment: number;
    align68k?: number;
    fields: { name: string; offset: number; bytes: number; detail: string }[];
  };
}

export const nativeCalls: NativeCall[] = documentSlugs('native').map(slug => {
  const { metadata, parts } = readDocument<Omit<NativeCall, 'parts'>>('native', slug);
  return { ...metadata, parts };
});

export const nativePath = (name: string) => `/reference/${name.toLowerCase().replaceAll('_', '-')}/`;
