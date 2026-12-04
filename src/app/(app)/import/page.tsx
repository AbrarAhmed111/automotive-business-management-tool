import { PageHeader } from '@/components/common'
import { ImportGuide } from '@/components/import/import-guide'
import { ImportWizard } from '@/components/import/import-wizard'

export const metadata = { title: 'Upload Excel' }

export default function ImportPage() {
  return (
    <div className="page-in mx-auto max-w-4xl">
      <PageHeader
        title="Upload from Excel"
        description="Upload your old Excel tracker: cars, containers, purchases, costs, money sent, sales and payments. The app works out all totals itself, so totals in the Excel file are not used."
      />
      <ImportGuide />
      <ImportWizard />
      <div className="mt-8 grid gap-3 text-xs text-muted-foreground sm:grid-cols-3">
        <p>
          <span className="font-medium text-foreground">Safe to re-run.</span> If rows already exist (same ID, e.g. VEH-0001), you choose: skip, update or save both.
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
