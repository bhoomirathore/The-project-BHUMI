import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck, Clock, MapPin } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import EmptyState from '@/components/common/EmptyState';
import { cn } from '@/lib/utils';

function getTodayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const PURPOSE_LABELS = {
  TRANSFER: 'Property Transfer',
  MUTATION: 'Mutation',
  VERIFICATION: 'Document Verification',
  QUERY: 'General Query',
};

function AppointmentsTimeline({ applications = [], loading = false }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState('today'); // 'today' | 'upcoming'

  const todayYmd = getTodayYmd();

  const { todayList, upcomingList } = useMemo(() => {
    const withAppt = applications.filter(
      (a) => a?.appointment && typeof a.appointment === 'object' && a.appointment.date
    );
    const today = withAppt
      .filter((a) => a.appointment.date === todayYmd)
      .sort((a, b) => (a.appointment.slot || '').localeCompare(b.appointment.slot || ''));
    const upcoming = withAppt
      .filter((a) => a.appointment.date > todayYmd)
      .sort((a, b) => a.appointment.date.localeCompare(b.appointment.date));
    return { todayList: today, upcomingList: upcoming };
  }, [applications, todayYmd]);

  const activeList = tab === 'today' ? todayList : upcomingList;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="text-base font-semibold">Appointments</CardTitle>
        <div
          className="inline-flex rounded-lg border bg-background/60 p-0.5"
          role="tablist"
          aria-label="Filter appointments by today or upcoming"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'today'}
            onClick={() => setTab('today')}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              tab === 'today'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Today ({todayList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upcoming'}
            onClick={() => setTab('upcoming')}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              tab === 'upcoming'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Upcoming ({upcomingList.length})
          </button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-md" />
            ))}
          </div>
        ) : activeList.length === 0 ? (
          <EmptyState
            compact
            icon={CalendarCheck}
            title={tab === 'today' ? 'No appointments today' : 'No upcoming appointments'}
            description={
              tab === 'today'
                ? 'All scheduled visits for today are complete.'
                : 'No future appointments are currently booked.'
            }
          />
        ) : (
          <ScrollArea className="max-h-64 pr-2">
            <ol className="relative flex flex-col gap-0 pl-4">
              {activeList.map((app, idx) => {
                const appt = app.appointment;
                const purposeLabel =
                  PURPOSE_LABELS[appt.purpose] || appt.purpose || 'Property Transfer';
                return (
                  <li key={app.id} className="relative pb-4 last:pb-0">
                    {idx < activeList.length - 1 && (
                      <span
                        className="absolute left-[-9px] top-3 h-full w-px bg-border"
                        aria-hidden
                      />
                    )}
                    <span
                      className="absolute left-[-13px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-primary bg-background"
                      aria-hidden
                    />
                    <button
                      type="button"
                      onClick={() => navigate(`/authority/applications/${app.id}`)}
                      className="w-full rounded-lg border bg-background/40 p-2.5 text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                          <Clock className="h-3 w-3 text-primary" aria-hidden="true" />
                          {appt.slot || 'TBD'}
                          {tab === 'upcoming' && (
                            <span className="font-normal text-muted-foreground">
                              · {formatShortDate(appt.date)}
                            </span>
                          )}
                        </span>
                        <Badge variant="neutral" className="text-[10px]">
                          {purposeLabel}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs font-medium text-foreground">
                        {app.sellerName ?? '—'} → {app.buyerName ?? '—'}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span className="font-mono font-medium text-foreground/80">
                          {app.id}
                        </span>
                        {app.plotNumber && (
                          <>
                            <span aria-hidden>·</span>
                            <span>{app.plotNumber}</span>
                          </>
                        )}
                        {appt.reference && (
                          <>
                            <span aria-hidden>·</span>
                            <span className="font-mono">{appt.reference}</span>
                          </>
                        )}
                      </div>
                      {appt.office && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {appt.office}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}

export default AppointmentsTimeline;
