import React from 'react';
import { CreditCard } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { DEMO_FEE_CONFIG, getDemoFeeTotal } from '@/config/demoFees';

export default function StagePaymentPanel({ paymentStatus }) {
  const isPaid = paymentStatus === 'PAID' || paymentStatus === 'SUCCESSFUL';
  const total = getDemoFeeTotal();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-semibold text-foreground">
            {DEMO_FEE_CONFIG.label}
          </span>
        </div>
        <Badge variant={isPaid ? 'success' : 'warning'}>
          {isPaid ? 'PAID' : 'PENDING'}
        </Badge>
      </div>

      <div className="rounded-lg border bg-background/50 p-3 text-xs">
        <dl className="divide-y">
          {DEMO_FEE_CONFIG.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between py-2">
              <dt className="text-muted-foreground">{item.label}</dt>
              <dd className="font-mono font-medium text-foreground">
                ₹{item.amount.toLocaleString('en-IN')}
              </dd>
            </div>
          ))}
          <div className="flex items-center justify-between pt-2.5 font-semibold">
            <dt className="text-foreground">Total Demo Fees</dt>
            <dd className="font-mono text-sm text-foreground">
              ₹{total.toLocaleString('en-IN')}
            </dd>
          </div>
        </dl>
      </div>

      {!isPaid && (
        <p className="text-xs text-muted-foreground">
          Waiting for the citizen to complete the simulated payment in the Citizen Portal. Once paid, this status updates to PAID.
        </p>
      )}
    </div>
  );
}
