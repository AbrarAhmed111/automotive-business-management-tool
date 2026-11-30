'use client'

import { ThemeProvider } from '@/components/theme'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <TooltipProvider delayDuration={250}>
        {children}
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{ classNames: { toast: 'font-sans text-sm' } }}
        />
      </TooltipProvider>
    </ThemeProvider>
  )
}
