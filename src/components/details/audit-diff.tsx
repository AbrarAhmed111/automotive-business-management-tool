const HIDDEN = new Set(['updated_at', 'updated_by', 'created_at', 'created_by', 'id'])

export function AuditDiff({ before, after }: { before: Record<string, unknown> | null; after: Record<string, unknown> | null }) {
  if (!before && after) return <span className="text-xs text-muted-foreground">Created</span>
  if (!after) return <span className="text-xs text-muted-foreground">Deleted</span>
  const changes = Object.keys(after).filter(k => !HIDDEN.has(k) && JSON.stringify(before?.[k]) !== JSON.stringify(after[k]))
  if (!changes.length) return <span className="text-xs text-muted-foreground">—</span>
  return (
    <span className="block max-w-md truncate text-xs" title={changes.map(k => `${k}: ${String(before?.[k] ?? '∅')} → ${String(after[k] ?? '∅')}`).join('\n')}>
      {changes.slice(0, 3).map((k, i) => (
        <span key={k}>
          {i > 0 && ', '}
          <span className="text-muted-foreground">{k.replace(/_/g, ' ')}:</span> {String(before?.[k] ?? '∅')} → {String(after[k] ?? '∅')}
        </span>
      ))}
      {changes.length > 3 && <span className="text-muted-foreground"> +{changes.length - 3}</span>}
    </span>
  )
}

