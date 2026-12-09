import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Vitest runs from the project root.
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

/** Parses Cloudflare Pages `_headers`: URL pattern → header lines. */
function parseHeaders(text: string): Map<string, string[]> {
  const rules = new Map<string, string[]>();
  let current: string[] | null = null;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\s/.test(line)) current?.push(line.trim());
    else rules.set(line.trim(), (current = []));
  }
  return rules;
}

describe('deploy configuration', () => {
  const headers = parseHeaders(read('public/_headers'));

  it.each(['/sw.js', '/registerSW.js', '/manifest.webmanifest', '/index.html'])(
    '%s is never cached without revalidation',
    (path) => {
      expect(headers.get(path)).toContain('Cache-Control: no-cache');
    },
  );

  it('hashed assets are cached for a year', () => {
    expect(headers.get('/assets/*')).toEqual([
      'Cache-Control: public, max-age=31536000, immutable',
    ]);
  });

  it('pins Node 22', () => {
    expect(read('.nvmrc').trim()).toBe('22');
    expect(JSON.parse(read('package.json')).engines.node).toBe('>=22');
  });
});
