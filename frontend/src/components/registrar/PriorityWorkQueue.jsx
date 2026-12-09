import React, { useMemo } from 'react';
import { ArrowRight, Inbox, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/common/EmptyState';
import TransactionStatusPill from '@/components/TransactionStatusPill';
import { WORKFLOW_STAGES, getApplicationStatusMeta } from '@/utils/statuses';

function ageStr(dateStr) {
  if (!dateStr) return '';
  const ts = new Date(dateStr).getTime();
  if (isNaN(ts)) return '';
  const diff = Date.now() - ts;
  if (diff < 0) return 'just now';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hours = Math.floor(diff / 3600000);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(diff / 86400000);
  return `${days}d ago`;
}

// Lower number = higher priority in registrar work queue
const PRIORITY_ORDER = {
  FAILED: 1,
  UNDER_VERIFICATION: 2,
  SUBMITTED: 3,
  RESUBMISSION: 4,
  APPROVED: 5,
  PROCESSING: 6,
  COMPLETED: 7,
  REJECTED: 8,
  DRAFT: 9,
};

function getNextActionLabel(app) {
  if (app.applicationStatus === 'FAILED' || app.blockchainStatus === 'SYNC_FAILED') {
    return 'Retry blockchain sync';
  }
  switch (app.applicationStatus) {
    case 'UNDER_VERIFICATION':
      return 'Review documents';
    case 'SUBMITTED':
      return 'Start verification';
    case 'RESUBMISSION':
      return 'Check resubmission';
    case 'APPROVED':
    case 'PROCESSING':
      return 'Track progress';
    default:
      return 'Open application';
  }
}

function PriorityWorkQueue({
  applications = [],
  loading = false,
  navigate,
  stageFilter = null,
  onClearFilter,
}) {
  const filteredAndSorted = useMemo(() => {
    const list = applications.filter((app) => {
      if (!app) return false;
      if (!stageFilter) return true;
      if (stageFilter.startsWith('STAGE_')) {
        const targetStage = Number(stageFilter.replace('STAGE_', ''));
        if (
          app.applicationStatus === 'FAILED' ||
          app.applicationStatus === 'REJECTED' ||
          app.applicationStatus === 'RESUBMISSION'
        ) {
          return false;
        }
        return app.currentStage === targetStage;
      }
      if (stageFilter === 'FAILED') {
        return app.applicationStatus === 'FAILED' || app.blockchainStatus === 'SYNC_FAILED';
      }
      return app.applicationStatus === stageFilter;
    });

    return [...list].sort((a, b) => {
      const aRank =
        a.blockchainStatus === 'SYNC_FAILED'
          ? 1
          : PRIORITY_ORDER[a.applicationStatus] ?? 99;
      const bRank =
        b.blockchainStatus === 'SYNC_FAILED'
          ? 1
          : PRIORITY_ORDER[b.applicationStatus] ?? 99;
      if (aRank !== bRank) return aRank - bRank;
      const aTime = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
      const bTime = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
      return aTime - bTime;
    });
  }, [applications, stageFilter]);

  const filterLabel = useMemo(() => {
    if (!stageFilter) return null;
    if (stageFilter.startsWith('STAGE_')) {
      const n = Number(stageFilter.replace('STAGE_', ''));
      const s = WORKFLOW_STAGES.find((st) => st.number === n);
      return s ? `${s.number}. ${s.label}` : stageFilter;
    }
    return getApplicationStatusMeta(stageFilter).label;
  }, [stageFilter]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Work Queue</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base font-semibold">
            {filterLabel ? `Work Queue · ${filterLabel}` : 'Priority Work Queue'}
          </CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Ordered by action needed: Failed sync, then Under Verification, then Submitted.
          </p>
        </div>
        {stageFilter && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-xs"
            onClick={onClearFilter}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Show all ({applications.length})
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {filteredAndSorted.length === 0 ? (
          <EmptyState
            compact
            icon={Inbox}
            title={stageFilter ? `No ${filterLabel} applications` : 'Queue is clear'}
            description={
              stageFilter
                ? 'No applications are currently in this stage.'
                : 'No applications need attention.'
            }
          />
        ) : (
          filteredAndSorted.map((app) => {
            const actionLabel = getNextActionLabel(app);
            const isFailed =
              app.applicationStatus === 'FAILED' || app.blockchainStatus === 'SYNC_FAILED';
            return (
              <div
                key={app.id}
                className="flex flex-col gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-primary/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">
                      {app.id}
                    </span>
                    <TransactionStatusPill
                      status={app.applicationStatus}
                      type="application"
                      showIcon
                    />
                    {app.submittedAt && (
                      <span className="text-xs text-muted-foreground">
                        {ageStr(app.submittedAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Parcel:{' '}
                    <span className="font-medium text-foreground">
                      {app.plotNumber || app.propertyId}
                    </span>
                    {app.khasraNumber && (
                      <span className="font-mono"> · {app.khasraNumber}</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {app.sellerName ?? '—'} → {app.buyerName ?? '—'}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={isFailed ? 'destructive' : 'default'}
                  className="shrink-0 gap-1.5 text-xs"
                  onClick={() => navigate(`/authority/applications/${app.id}`)}
                >
                  {actionLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

export default PriorityWorkQueue;
