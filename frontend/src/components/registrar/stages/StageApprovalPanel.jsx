import React from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

export default function StageApprovalPanel({ application }) {
  const docs = application?.documents || [];
  const allDocsOk = docs.length > 0 && docs.every((d) => d.opened && d.reviewStatus === 'OK');
  const b = application?.biometrics || {};
  const biometricsOk = Boolean(
    b.buyerPhoto &&
      b.sellerPhoto &&
      b.buyerSignature &&
      b.sellerSignature &&
      b.witness1Signature &&
      b.witness2Signature
  );
  const draft = application?.draftDocument;
  const draftOk = Boolean(draft && !draft.stale);
  const paymentOk = Boolean(application?.paymentConfirmed);
  const paymentDate = application?.paymentConfirmedAt
    ? new Date(application.paymentConfirmedAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

  const summaryRows = [
    {
      label: 'Stage 2 · Identity & Documents',
      ok: allDocsOk && application?.identityVerified,
      detail: allDocsOk ? 'All documents opened & marked OK' : 'Pending document review',
    },
    {
      label: 'Stage 3 · Biometrics & Signatures',
      ok: biometricsOk,
      detail: biometricsOk ? '2 photos & 4 signatures captured' : 'Missing photos or signatures',
    },
    {
      label: 'Stage 4 · Registry Document (Draft)',
      ok: draftOk,
      detail: draft?.sha256 ? `${draft.sha256.slice(0, 18)}…` : 'Not generated',
    },
    {
      label: 'Stage 5 · Payment Confirmation',
      ok: paymentOk,
      detail: paymentOk
        ? `Payment: confirmed by ${application?.paymentConfirmedBy || 'Sub-Registrar'} on ${paymentDate}`
        : 'Pending confirmation',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-background/50 p-3 text-xs">
        <dl className="divide-y">
          {summaryRows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-2 py-2.5">
              <div>
                <dt className="font-semibold text-foreground">{row.label}</dt>
                <dd className="font-mono text-[11px] text-muted-foreground">{row.detail}</dd>
              </div>
              <Badge variant={row.ok ? 'success' : 'warning'}>
                {row.ok ? (
                  <>
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Ready
                  </>
                ) : (
                  'Incomplete'
                )}
              </Badge>
            </div>
          ))}
        </dl>
      </div>

      <Alert variant="destructive">
        <ShieldAlert className="h-4 w-4" />
        <AlertTitle>Irreversible Blockchain Record</AlertTitle>
        <AlertDescription className="text-xs">
          Approving this application triggers an irreversible blockchain ownership record in Stage 7. Verify all details above before clicking Approve.
        </AlertDescription>
      </Alert>
    </div>
  );
}
