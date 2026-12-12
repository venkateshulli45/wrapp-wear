import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(full);
    return entry.name.endsWith('.tsx') ? [full] : [];
  });
}

/**
 * A form handled in JavaScript (onSubmit) still submits natively if it is used before the page has
 * loaded its JavaScript. Without method="post" that is a GET, which puts every field — passwords,
 * two-step codes, API keys — in the URL, the browser history and the server logs.
 */
describe('forms handled in JavaScript', () => {
  it('fall back to POST, so typed values never land in the URL', () => {
    const offenders: string[] = [];
    for (const file of [...tsxFiles('components'), ...tsxFiles('app')]) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/<form\b/g)) {
        // The opening tag's attributes: up to the next JSX element.
        const tag = source.slice(match.index, source.indexOf('<', match.index + 1));
        if (tag.includes('onSubmit') && !/method="post"/.test(tag)) {
          offenders.push(`${file}:${source.slice(0, match.index).split('\n').length}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
