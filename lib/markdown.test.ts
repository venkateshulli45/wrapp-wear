import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('reads headings, paragraphs and lists', () => {
    expect(
      renderMarkdown(
        '# Shipping policy\n\nWe ship in 1–2 days.\nAcross five districts.\n\n## Areas\n- Visakhapatnam\n- Vizianagaram\n',
      ),
    ).toEqual([
      { type: 'h1', text: 'Shipping policy' },
      { type: 'p', text: 'We ship in 1–2 days. Across five districts.' },
      { type: 'h2', text: 'Areas' },
      { type: 'ul', items: ['Visakhapatnam', 'Vizianagaram'] },
    ]);
  });

  it('keeps HTML as plain text', () => {
    expect(renderMarkdown('<script>alert(1)</script>')).toEqual([{ type: 'p', text: '<script>alert(1)</script>' }]);
  });

  it('handles empty input', () => {
    expect(renderMarkdown('  \n ')).toEqual([]);
  });
});
