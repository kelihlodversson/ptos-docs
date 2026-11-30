import { readFileSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';

const contentRoot = join(process.cwd(), 'content');
const metadataBlock = /^<!--\n([\s\S]*?)\n-->\n/;
const contentBlock = /^<template data-part="([\w-]+)"(?: data-label="([^"]+)")?>\n([\s\S]*?)\n<\/template>$/gm;
const provenance = /^<!-- (?:BEGIN_TOS\.HYP [\da-f]{40} [^\n]+|END_TOS\.HYP) -->\n?/gm;

export function readDocument<T>(directory: string, slug: string) {
  const file = join(directory, `${slug}.html`);
  const content = readFileSync(join(contentRoot, file), 'utf8');
  const header = metadataBlock.exec(content);
  if (!header) throw new Error(`Missing metadata in content/${file}`);
  const metadata = JSON.parse(header[1]) as T;
  const facts: { label: string; value: string }[] = [];
  const parts: Record<string, string> = {};
  const body = content.slice(header[0].length);
  const extra = body.replace(contentBlock, (_, part: string, label: string | undefined, html: string) => {
    const value = html.replace(provenance, '').trimEnd();
    if (part === 'fact' && label) facts.push({ label, value });
    else if (part === 'fact' || label || Object.hasOwn(parts, part)) throw new Error(`Invalid part ${part} in content/${file}`);
    else parts[part] = value;
    return '';
  });
  if (extra.trim()) throw new Error(`Content outside a template in content/${file}`);
  return { metadata, facts, parts };
}

export function documentSlugs(directory: string, { recursive = false } = {}) {
  return readdirSync(join(contentRoot, directory), { recursive, encoding: 'utf8' })
    .filter(file => file.endsWith('.html'))
    .map(file => file.slice(0, -5).split(sep).join('/'));
}
