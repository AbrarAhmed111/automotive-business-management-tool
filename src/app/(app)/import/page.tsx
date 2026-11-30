import { PageHeader } from '@/components/common'
import { ImportWizard } from '@/components/import/import-wizard'

export const metadata = { title: 'Import Excel' }

export default function ImportPage() {
  return (
    <div className="page-in mx-auto max-w-4xl">
      <PageHeader
        title="Import from Excel"
        description="Bring in the Automotive Business Management Tracker: vehicles, containers, purchases, expenses, investments, sales and payments. All totals are recalculated — formula columns in the workbook are ignored."
      />
      <ImportWizard />
      <div className="mt-8 grid gap-3 text-xs text-muted-foreground sm:grid-cols-3">
        <p>
          <span className="font-medium text-foreground">Safe to re-run.</span> Records whose ID already exists (e.g. VEH-0001, CONT-1) are skipped.
        </p>
        <p>
          <span className="font-medium text-foreground">Exact rates.</span> Every amount keeps its original currency and the rate in the workbook. Missing rates are flagged, never guessed.
        </p>
        <p>
          <span className="font-medium text-foreground">One step.</span> Everything is saved in a single transaction — if anything fails, nothing is saved.
        </p>
      </div>
    </div>
  )
}
