'use client'

import { useEffect } from 'react'
import { RotateCw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
      <span className="grid size-12 place-items-center rounded-xl bg-negative-soft text-negative">
        <TriangleAlert className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">This page could not load</h1>
        <p className="text-sm text-muted-foreground">
          Something went wrong while loading the data. Your records are safe. Try again, and if it keeps happening check that
          the database is reachable.
        </p>
        {error.digest && <p className="num text-xs text-muted-foreground">Reference: {error.digest}</p>}
      </div>
      <Button onClick={reset}>
        <RotateCw /> Try again
      </Button>
    </div>
  )
}
