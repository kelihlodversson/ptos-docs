import { referencePages } from './reference-content';
import revisions from './sources.json';
import { aesVectorCalls } from './aes-vector-calls';
import { nativeCalls, nativePath } from './native-calls';
import { cuisCallPath, cuisGroups, cuisPath } from './cuis-calls';
import { ssystemDescription } from './ssystem-modes';
import { pages } from './historical';
import { manualLink } from './manual-routes';
import { chapterLocation, elfEntryPath, location, nativeSection } from './manual-structure';

export { targets } from './targets';
export type { Target, CPU } from './targets';
export type Status = 'implemented' | 'experimental' | 'planned' | 'unsupported' | 'unverified';

export const statusLabels: Record<Status, string> = {
  implemented: 'Implemented',
  experimental: 'Experimental',
  planned: 'Planned',
  unsupported: 'Unsupported',
  unverified: 'Unverified',
};

export type Source = [keyof typeof revisions, string, string];
export const ptosSourceTree = `https://github.com/${revisions.ptos.repo}/tree/${revisions.ptos.revision}`;
export const paratosSourceTree = `https://github.com/${revisions.paratos.repo}/tree/${revisions.paratos.revision}`;

export function sourceLink([key, path, label]: Source) {
  const { repo, revision } = revisions[key];
  return { href: `https://github.com/${repo}/blob/${revision}/${path}`, label, revision, path };
}

export const referencePath = (name: string) => `/reference/${name.toLowerCase()}/`;

const legacyFunctions = pages('en').filter(page => page.function).map(page => ({
  name: page.title, group: page.group, description: page.description, subsystem: page.subsystem,
  href: manualLink(page.href), ...location(page.slug),
}));
const migratedFunctions = new Set([...referencePages.map(page => page.name), 'Ssystem', ...nativeCalls.map(call => call.name)]);
const functionByName = new Map(legacyFunctions.map(entry => [entry.name, entry]));
const nativeLocation = (name: string) => chapterLocation('gemdos', nativeSection(name));

export const catalog = [
  ...legacyFunctions.flatMap(entry => entry.href && !migratedFunctions.has(entry.name) ? [{ ...entry, href: entry.href }] : []),
  ...nativeCalls.filter(call => !call.embeddedInSsystem).map(call => ({
    name: call.name, description: call.title, subsystem: 'GEMDOS', ...nativeLocation(call.name), href: nativePath(call.name),
  })),
  ...aesVectorCalls.map(call => ({
    name: call.name, description: call.title, subsystem: 'AES', ...chapterLocation('aes', 'shell-library'), href: nativePath(call.name),
  })),
  ...referencePages.map(record => ({
    name: record.name, description: record.operation, subsystem: record.subsystem,
    ...location(record.name.toLowerCase().replaceAll('_', '-')), href: referencePath(record.name),
  })),
  { name: 'Ssystem', description: ssystemDescription, subsystem: 'GEMDOS',
    ...nativeLocation('Ssystem'), href: referencePath('Ssystem') },
  { name: 'CUIS', description: 'Core User Interface Services used by userspace libaes', subsystem: 'CUIS',
    ...chapterLocation('cuis'), href: cuisPath, kind: 'abi' as const },
  ...cuisGroups.flatMap(group => group.calls.map(call => ({
    name: call.name, description: call.title, subsystem: 'CUIS', ...chapterLocation('cuis', group.slug),
    href: cuisCallPath(call.name),
  }))),
  { name: 'ELF32 process entry', description: 'Initial stack for static vector launches and dynamically interpreted ELF programs',
    subsystem: 'pTOS', ...chapterLocation('ptos', 'elf-entry'), href: elfEntryPath, kind: 'abi' as const },
].map(entry => ({ ...entry, group: entry.section?.name ?? entry.chapter?.name ?? entry.subsystem }))
  .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase(), 'en'));

export const referenceLocation = (name: string) => catalog.find(entry => entry.name === name && entry.href.startsWith('/reference/'));

export function functionLink(name: string) {
  return functionByName.get(name)?.href;
}
