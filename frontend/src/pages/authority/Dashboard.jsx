import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
} from 'lucide-react';
import AppShell from '@/components/layout/AppShell';
import PageHeader from '@/components/common/PageHeader';
import StatCard from '@/components/common/StatCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import applicationService from '../../services/applicationService';
import transactionService from '../../services/transactionService';
import { buildTrendData } from './dashboardMock';
import LiveClock from '@/components/registrar/LiveClock';
import PriorityWorkQueue from '@/components/registrar/PriorityWorkQueue';
import AppointmentsTimeline from '@/components/registrar/AppointmentsTimeline';
import RecentActivityFeed from '@/components/registrar/RecentActivityFeed';
import TrendChart from '@/components/registrar/TrendChart';
import StatusDonut from '@/components/registrar/StatusDonut';
import PipelineFunnel from '@/components/registrar/PipelineFunnel';
import KeyFigures from '@/components/registrar/KeyFigures';
import ParcelMapPreviewCard from '@/components/registrar/ParcelMapPreviewCard';
import {
  APPLICATION_STATUSES,
  WORKFLOW_STAGES,
  getApplicationStatusMeta,
} from '@/utils/statuses';
import { REGISTRAR_OFFICE_NAME } from '@/api/mock/mockData';
import { cn } from '@/lib/utils';

const EXCEPTION_STATUSES = [
  APPLICATION_STATUSES.REJECTED,
  APPLICATION_STATUSES.RESUBMISSION,
  APPLICATION_STATUSES.FAILED,
];

function getTodayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function Dashboard() {
  const navigate = useNavigate();

  const [applications, setApplications] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [txLoading, setTxLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [stageFilter, setStageFilter] = useState(null);

  useEffect(() => {
    applicationService
      .getAllApplications()
      .then((list) => {
        setLoadError('');
        setApplications(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        console.error('Failed to load registrar queue:', err);
        setLoadError(err?.message || 'Unable to load registrar appointments.');
      })
      .finally(() => setLoading(false));
    transactionService
      .getAllTransactions()
      .then((list) => setTransactions(Array.isArray(list) ? list : []))
      .catch((err) => {
        console.error('Failed to load transactions:', err);
        setTransactions([]);
      })
      .finally(() => setTxLoading(false));
  }, []);

  const todayYmd = getTodayYmd();

  // Single-source-of-truth metric derivations
  const { stageCounts, exceptionCounts } = useMemo(() => {
    const sCounts = {};
    for (const s of WORKFLOW_STAGES) sCounts[s.number] = 0;
    const eCounts = {
      [APPLICATION_STATUSES.REJECTED]: 0,
      [APPLICATION_STATUSES.RESUBMISSION]: 0,
      [APPLICATION_STATUSES.FAILED]: 0,
    };
    for (const a of applications) {
      if (!a) continue;
      if (eCounts[a.applicationStatus] !== undefined) {
        eCounts[a.applicationStatus] += 1;
      } else if (a.currentStage && sCounts[a.currentStage] !== undefined) {
        sCounts[a.currentStage] += 1;
      }
    }
    return { stageCounts: sCounts, exceptionCounts: eCounts };
  }, [applications]);

  const needingAttention = useMemo(
    () =>
      applications.filter(
        (a) =>
          a.applicationStatus === APPLICATION_STATUSES.FAILED ||
          a.blockchainStatus === 'FAILED' ||
          a.blockchainStatus === 'SYNC_FAILED'
      ).length,
    [applications]
  );

  const pendingReviews = useMemo(
    () =>
      applications.filter(
        (a) =>
          a.applicationStatus === APPLICATION_STATUSES.SUBMITTED ||
          a.applicationStatus === APPLICATION_STATUSES.UNDER_VERIFICATION
      ).length,
    [applications]
  );

  const completedCount = useMemo(
    () =>
      applications.filter(
        (a) => a.applicationStatus === APPLICATION_STATUSES.COMPLETED
      ).length,
    [applications]
  );

  const { todayAppointments, upcomingAppointments } = useMemo(() => {
    let today = 0;
    let upcoming = 0;
    for (const a of applications) {
      const date = a?.appointment?.date;
      if (!date) continue;
      if (date === todayYmd) today += 1;
      else if (date > todayYmd) upcoming += 1;
    }
    return { todayAppointments: today, upcomingAppointments: upcoming };
  }, [applications, todayYmd]);

  const trendData = useMemo(() => buildTrendData(applications), [applications]);

  const todayStr = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const toggleStage = (stage) => {
    setStageFilter((prev) => (prev === stage ? null : stage));
  };

  const headerDescription = (
    <span className="block space-y-1">
      <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>{REGISTRAR_OFFICE_NAME}</span>
        <span aria-hidden>·</span>
        <span>{todayStr}</span>
        <span aria-hidden>·</span>
        {needingAttention > 0 ? (
          <span className="inline-flex items-center rounded-full border border-destructive/30 bg-destructive/15 px-2.5 py-0.5 text-xs font-semibold text-destructive">
            Ledger: {needingAttention} retry needed
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full border border-success/30 bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success-foreground">
            Ledger: synced
          </span>
        )}
      </span>
      <span className="block text-xs text-muted-foreground">
        Review submitted applications → approve or reject → system records ownership on the blockchain.
      </span>
    </span>
  );

  const headerActions = (
    <Button
      variant="default"
      size="sm"
      onClick={() => navigate('/authority/applications')}
    >
      Open Application Queue
      <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
    </Button>
  );

  const headerTitle = (
    <span className="flex flex-wrap items-center gap-3">
      Registrar Dashboard
      <LiveClock />
    </span>
  );

  return (
    <AppShell>
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <PageHeader
          eyebrow="Registrar Portal"
          title={headerTitle}
          description={headerDescription}
          actions={headerActions}
        />

        {loadError && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {loadError}
          </div>
        )}

        {/* KPI Row — every count computed directly from applications */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Needing Attention"
            value={needingAttention}
            icon={AlertTriangle}
            tone="warning"
            hint={
              needingAttention > 0
                ? 'Failed blockchain sync — retry needed'
                : 'No failed syncs'
            }
            loading={loading}
            onClick={() => setStageFilter(APPLICATION_STATUSES.FAILED)}
            delay={0}
          />
          <StatCard
            label="Pending Reviews"
            value={pendingReviews}
            icon={Clock}
            tone="info"
            hint="Submitted & under verification"
            loading={loading}
            onClick={() => setStageFilter(APPLICATION_STATUSES.UNDER_VERIFICATION)}
            delay={1}
          />
          <StatCard
            label="Completed"
            value={completedCount}
            icon={CheckCircle2}
            tone="success"
            hint="Recorded on blockchain"
            loading={loading}
            onClick={() => setStageFilter(APPLICATION_STATUSES.COMPLETED)}
            delay={2}
          />
          <StatCard
            label="Today's Appointments"
            value={todayAppointments}
            icon={CalendarCheck}
            tone="primary"
            hint={`${upcomingAppointments} upcoming`}
            loading={loading}
            delay={3}
          />
        </div>

        <Tabs defaultValue="overview">
          <TabsList className="mb-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            {/* Interactive 7-Stage Pipeline */}
            <Card>
              <CardContent className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="7-stage workflow pipeline">
                  {WORKFLOW_STAGES.map((stage, idx) => {
                    const filterKey = `STAGE_${stage.number}`;
                    const count = stageCounts[stage.number] || 0;
                    const active = stageFilter === filterKey;
                    return (
                      <React.Fragment key={stage.key}>
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleStage(filterKey)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                            active
                              ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                              : 'bg-background/50 text-foreground hover:bg-accent'
                          )}
                        >
                          <span>
                            {stage.number}. {stage.label}
                          </span>
                          <span
                            className={cn(
                              'rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold',
                              active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-foreground'
                            )}
                          >
                            {count}
                          </span>
                        </button>
                        {idx < WORKFLOW_STAGES.length - 1 && (
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* Exception / side row */}
                <div className="flex flex-wrap items-center gap-2 border-t pt-2.5 text-xs">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Exceptions:
                  </span>
                  {EXCEPTION_STATUSES.map((status) => {
                    const meta = getApplicationStatusMeta(status);
                    const count = exceptionCounts[status] || 0;
                    const active = stageFilter === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleStage(status)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                          active
                            ? 'border-destructive bg-destructive text-destructive-foreground'
                            : 'bg-background/40 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <span>{meta.label}</span>
                        <span className="font-mono font-bold">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr] lg:gap-8">
              <PriorityWorkQueue
                applications={applications}
                loading={loading}
                navigate={navigate}
                stageFilter={stageFilter}
                onClearFilter={() => setStageFilter(null)}
              />
              <div className="flex flex-col gap-6">
                <ParcelMapPreviewCard />
                <AppointmentsTimeline
                  applications={applications}
                  loading={loading}
                />
                <RecentActivityFeed
                  applications={applications}
                  transactions={transactions}
                  loading={loading || txLoading}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="analytics">
            <div className="flex flex-col gap-8">
              <TrendChart data={trendData} />
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <StatusDonut applications={applications} loading={loading} />
                <PipelineFunnel applications={applications} loading={loading} />
              </div>
              <KeyFigures applications={applications} loading={loading} />
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
  );
}
