import { diffObjects } from '@/lib/audit-diff';

function show(value: unknown): string {
  if (value === undefined) return '—';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

/** Before/after table for one audit entry. */
export function JsonDiff({ before, after }: { before: unknown; after: unknown }) {
  const changes = diffObjects(before, after);
  if (changes.length === 0) return <p className="text-muted-foreground text-xs">No details recorded.</p>;
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1 pr-3 font-medium">Field</th>
          <th className="py-1 pr-3 font-medium">Before</th>
          <th className="py-1 font-medium">After</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((change) => (
          <tr key={change.path} className="align-top">
            <td className="py-1 pr-3 font-medium">{change.path || 'value'}</td>
            <td className="py-1 pr-3 text-muted-foreground line-through decoration-destructive/40 [overflow-wrap:anywhere]">
              {show(change.before)}
            </td>
            <td className="py-1 [overflow-wrap:anywhere]">{show(change.after)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
