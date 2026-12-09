import React from 'react';
import { AlertTriangle, CheckCircle2, Link2, Loader2, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import TransactionStatusPill from '@/components/TransactionStatusPill';

export default function StageBlockchainPanel({
  application,
  syncing,
  onStartSync,
  onSimulateFailure,
}) {
  const status = application?.applicationStatus;
  const bcStatus = application?.blockchainStatus;
  const isCompleted = status === 'COMPLETED';
  const isFailed = status === 'FAILED' || bcStatus === 'SYNC_FAILED' || bcStatus === 'FAILED';
  const isProcessing = status === 'PROCESSING' || bcStatus === 'PENDING' || bcStatus === 'CONFIRMED';

  const steps = [
    { label: 'Pending on ledger', done: bcStatus === 'PENDING' || bcStatus === 'CONFIRMED' || bcStatus === 'SYNCED' },
    { label: 'Confirmed on blockchain', done: bcStatus === 'CONFIRMED' || bcStatus === 'SYNCED' },
    { label: 'Database & registry updated (FINAL)', done: isCompleted && bcStatus === 'SYNCED' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-semibold text-foreground">
            Blockchain Sync &amp; Completion
          </span>
        </div>
        <TransactionStatusPill status={bcStatus || 'SUBMITTED'} type="blockchain" showIcon />
      </div>

      <div className="rounded-lg border bg-background/50 p-3 space-y-2 text-xs">
        {steps.map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            {s.done ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            ) : isProcessing ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
            ) : (
              <span className="h-4 w-4 shrink-0 rounded-full border border-border" />
            )}
            <span className={s.done ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
              {s.label}
            </span>
          </div>
        ))}
      </div>

      {isFailed && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Blockchain Sync Failed</AlertTitle>
          <AlertDescription className="text-xs">
            {application.blockchainError || 'Simulated sync failed. Use Retry to complete synchronization.'}
          </AlertDescription>
        </Alert>
      )}

      {isCompleted && (
        <div className="rounded-lg border border-success/30 bg-success/10 p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-success-foreground">Registry Finalized</span>
            <Badge variant="success">Document: FINAL</Badge>
          </div>
          <p className="text-muted-foreground">
            Registry Number:{' '}
            <span className="font-mono font-semibold text-foreground">
              {application.registryNumber || '—'}
            </span>
          </p>
          <p className="break-all text-muted-foreground">
            Transaction Hash:{' '}
            <span className="font-mono text-foreground">{application.txHash || '—'}</span>
          </p>
        </div>
      )}

      {!isCompleted && !isProcessing && (
        <div className="flex flex-wrap items-center gap-2">
          {isFailed ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={syncing}
              onClick={() => onStartSync(false)}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Blockchain Sync
            </Button>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                disabled={syncing}
                onClick={() => onStartSync(false)}
                className="gap-1.5 text-xs"
              >
                Start Blockchain Sync
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={syncing}
                onClick={() => onSimulateFailure?.()}
                className="text-xs"
              >
                Simulate Sync Failure
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
