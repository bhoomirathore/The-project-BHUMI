import React from 'react';
import { Link } from 'react-router-dom';
import {
  Compass,
  ExternalLink,
  FileText,
  Landmark,
  MapPin,
  Ruler,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { getMatchingApplications } from './ParcelMap';

const SIDES = [
  { key: 'north', label: 'North' },
  { key: 'east', label: 'East' },
  { key: 'south', label: 'South' },
  { key: 'west', label: 'West' },
];

function statusVariant(value) {
  if (!value) return 'neutral';
  if (value === 'REGISTERED' || value === 'ANCHORED' || value === 'SYNCED') {
    return 'success';
  }
  if (value === 'PENDING' || value === 'IN_PROGRESS') return 'warning';
  if (value === 'UNREGISTERED' || value === 'NOT_ANCHORED') return 'neutral';
  return 'info';
}

export default function ParcelDetailPanel({
  feature,
  applications = [],
  onSelectPlotNumber,
  onClose,
}) {
  if (!feature?.properties) {
    return (
      <aside
        aria-label="Parcel details"
        className="hidden h-full w-full flex-col items-center justify-center rounded-xl border bg-card p-6 text-center lg:flex lg:w-[380px] xl:w-[410px]"
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border bg-muted/40 text-muted-foreground">
          <MapPin className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-sm font-semibold text-foreground">
          Select a parcel on the map
        </h2>
        <p className="mt-1 max-w-[260px] text-xs text-muted-foreground">
          Click any land parcel polygon to inspect ownership, area, status, and
          chatur seema boundaries.
        </p>
      </aside>
    );
  }

  const p = feature.properties;
  const linkedApps = getMatchingApplications(feature, applications);
  const chatur = p.chaturSeema || {};

  return (
    <aside
      aria-label={`Details for parcel ${p.plotNumber}`}
      className={cn(
        'flex flex-col border bg-card text-card-foreground shadow-xl',
        // Bottom sheet on narrow screens, fixed-width side panel on lg+
        'fixed inset-x-0 bottom-0 z-[1000] max-h-[78vh] rounded-t-2xl border-t',
        'lg:static lg:z-auto lg:h-full lg:max-h-none lg:w-[380px] lg:shrink-0 lg:rounded-xl lg:border lg:shadow-sm xl:w-[410px]'
      )}
    >
      {/* Mobile drag indicator */}
      <div className="flex justify-center pt-2 lg:hidden" aria-hidden="true">
        <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold tracking-tight text-foreground">
              {p.plotNumber}
            </h2>
            <Badge variant={statusVariant(p.registrationStatus)}>
              {p.registrationStatus || 'UNKNOWN'}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Khasra: <span className="font-mono font-medium text-foreground">{p.khasraNumber || '—'}</span>
            {p.location?.village ? ` · ${p.location.village}, ${p.location.tehsil}` : ''}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={onClose}
          aria-label="Close parcel details"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1 px-4 py-3.5">
        <div className="flex flex-col gap-4 pb-4">
          {/* Owner & Land Type */}
          <div className="grid grid-cols-1 gap-2.5 rounded-lg border bg-background/50 p-3">
            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Owner
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {p.ownerName || 'No owner recorded'}
                </p>
                {p.ownerType && (
                  <p className="text-xs text-muted-foreground">{p.ownerType}</p>
                )}
                {p.previousOwnerName && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Previous owner:{' '}
                    <span className="font-medium text-foreground">
                      {p.previousOwnerName}
                    </span>
                  </p>
                )}
              </div>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-start gap-2">
                <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Land Type
                  </p>
                  <p className="text-xs font-semibold text-foreground">
                    {p.landType || '—'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Ruler className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Area
                  </p>
                  <p className="text-xs font-semibold text-foreground">
                    {typeof p.areaHectares === 'number'
                      ? `${p.areaHectares.toFixed(4)} ha`
                      : '—'}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {typeof p.areaSqM === 'number'
                      ? `${p.areaSqM.toLocaleString('en-IN')} sq m`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Registry / Mutation / Blockchain Status */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Record Status
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border bg-background/40 p-2.5">
                <p className="text-[11px] text-muted-foreground">Mutation</p>
                <Badge
                  variant={statusVariant(p.mutationStatus)}
                  className="mt-1"
                >
                  {p.mutationStatus || '—'}
                </Badge>
              </div>
              <div className="rounded-lg border bg-background/40 p-2.5">
                <p className="text-[11px] text-muted-foreground">Blockchain</p>
                <Badge
                  variant={statusVariant(p.blockchainStatus)}
                  className="mt-1"
                >
                  {p.blockchainStatus || '—'}
                </Badge>
              </div>
            </div>
            {p.partialTransferNote && (
              <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                {p.partialTransferNote}
              </div>
            )}
          </div>

          {/* Linked Applications (only if real match exists) */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Linked Applications
            </p>
            {linkedApps.length > 0 ? (
              <div className="flex flex-col gap-2">
                {linkedApps.map((app) => (
                  <Link
                    key={app.id}
                    to={`/authority/applications/${encodeURIComponent(app.id)}`}
                    className="flex items-center justify-between rounded-lg border bg-background/50 p-2.5 text-xs transition-colors hover:bg-accent"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {app.referenceCode || app.id}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {app.appointmentStatus || app.applicationStatus}
                      </p>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed bg-background/30 px-3 py-2 text-xs text-muted-foreground">
                No linked applications for this parcel.
              </p>
            )}
          </div>

          {/* Chatur Seema (4 Boundaries) */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Chatur Seema (Boundaries)
            </p>
            <div className="flex flex-col gap-2">
              {SIDES.map(({ key, label }) => {
                const side = chatur[key];
                const neighbours = side?.neighbours || [];
                return (
                  <div
                    key={key}
                    className="rounded-lg border bg-background/40 p-2.5 text-xs"
                  >
                    <p className="font-semibold text-foreground">{label}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {side?.text || 'No boundary record'}
                    </p>
                    {neighbours.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {neighbours.map((n, idx) =>
                          n.plotNumber ? (
                            <Button
                              key={`${key}-${n.plotNumber}-${idx}`}
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => onSelectPlotNumber?.(n.plotNumber)}
                              aria-label={`Select ${label} neighbour parcel ${n.plotNumber}`}
                            >
                              {n.plotNumber}
                            </Button>
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </ScrollArea>
    </aside>
  );
}
