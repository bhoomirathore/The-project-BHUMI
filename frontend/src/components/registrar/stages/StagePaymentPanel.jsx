import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';

function formatConfirmedDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function StagePaymentPanel({ application, busy = false, onToggleConfirm }) {
  const confirmed = Boolean(application?.paymentConfirmed);
  const isStageDone = application?.stageStates?.[5] === 'DONE';

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-background/50 p-4 space-y-3">
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <Checkbox
            checked={confirmed}
            disabled={busy || isStageDone}
            onCheckedChange={(val) => onToggleConfirm?.(Boolean(val))}
            aria-label="Fees received and verified by the registrar"
            className="mt-0.5"
          />
          <span className="text-sm font-medium text-foreground leading-snug">
            Fees received and verified by the registrar
          </span>
        </label>

        <p className="pl-7 text-xs text-muted-foreground">
          Payment gateway is not integrated in this MVP. Online payment is planned for a later version.
        </p>

        {confirmed && (
          <div className="ml-7 flex items-center gap-1.5 text-xs text-success-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Confirmed by {application?.paymentConfirmedBy || 'Sub-Registrar'} on{' '}
              {formatConfirmedDate(application?.paymentConfirmedAt)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
