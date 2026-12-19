import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, MapPin, RefreshCw } from 'lucide-react';
import AppShell from '@/components/layout/AppShell';
import PageHeader from '@/components/common/PageHeader';
import EmptyState from '@/components/common/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import ParcelMap from '@/components/map/ParcelMap';
import ParcelDetailPanel from '@/components/map/ParcelDetailPanel';
import applicationService from '@/services/applicationService';
import registrarService from '@/services/registrarService';

const DEMO_GEOJSON_URL =
  '/data/bhumi_pasaiya_parcels_with_owners_chatur_seema.geojson';

export default function ParcelMapPage() {
  const navigate = useNavigate();

  const [geojson, setGeojson] = useState(null);
  const [applications, setApplications] = useState([]);
  const [parcels, setParcels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedPlotNumber, setSelectedPlotNumber] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [geoRes, apps, liveParcels] = await Promise.all([
        fetch(DEMO_GEOJSON_URL).then((res) => {
          if (!res.ok) {
            throw new Error(`Failed to load parcel GeoJSON (${res.status})`);
          }
          return res.json();
        }),
        applicationService.getAllApplications().catch(() => []),
        registrarService.getParcels().catch(() => []),
      ]);
      setGeojson(geoRes);
      setApplications(Array.isArray(apps) ? apps : []);
      setParcels(Array.isArray(liveParcels) ? liveParcels : []);
    } catch (err) {
      setError(err?.message || 'Unable to load parcel map data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const features = useMemo(() => {
    const rawFeatures = geojson?.features || [];
    if (rawFeatures.length === 0) return [];

    const parcelByKey = new Map();
    for (const p of parcels) {
      if (p.plotNumber) parcelByKey.set(p.plotNumber, p);
      if (p.khasraNumber) parcelByKey.set(p.khasraNumber, p);
    }

    const completedByKey = new Map();
    for (const a of applications) {
      if (a?.applicationStatus === 'COMPLETED' || a?.blockchainStatus === 'SYNCED') {
        if (a.plotNumber) completedByKey.set(a.plotNumber, a);
        if (a.khasraNumber) completedByKey.set(a.khasraNumber, a);
      }
    }

    return rawFeatures.map((f) => {
      const plotNo = f.properties?.plotNumber;
      const khasraNo = f.properties?.khasraNumber;
      const liveParcel = parcelByKey.get(plotNo) || parcelByKey.get(khasraNo);
      const completedApp = completedByKey.get(plotNo) || completedByKey.get(khasraNo);

      if (!liveParcel && !completedApp) return f;

      return {
        ...f,
        properties: {
          ...f.properties,
          ownerName:
            liveParcel?.currentOwner?.name ||
            completedApp?.buyerName ||
            f.properties?.ownerName,
          registrationStatus: liveParcel ? 'REGISTERED' : f.properties?.registrationStatus,
          mutationStatus: completedApp ? 'COMPLETED' : f.properties?.mutationStatus,
          blockchainStatus:
            completedApp?.blockchainStatus === 'SYNCED'
              ? 'ANCHORED'
              : f.properties?.blockchainStatus,
        },
      };
    });
  }, [geojson, parcels, applications]);

  const selectedFeature = useMemo(
    () =>
      features.find((f) => f.properties?.plotNumber === selectedPlotNumber) ||
      null,
    [features, selectedPlotNumber]
  );

  const stats = useMemo(() => {
    let registered = 0;
    let unregistered = 0;
    for (const f of features) {
      if (f.properties?.registrationStatus === 'REGISTERED') registered += 1;
      else unregistered += 1;
    }
    return { total: features.length, registered, unregistered };
  }, [features]);

  const handleSelectParcel = useCallback((feature) => {
    setSelectedPlotNumber(feature?.properties?.plotNumber || null);
  }, []);

  return (
    <AppShell>
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <PageHeader
          eyebrow="Registrar Portal · GIS View"
          title={
            <span className="flex flex-wrap items-center gap-2.5">
              Pasaiya Parcel Map
              <Badge variant="warning">Demo data, not official records</Badge>
            </span>
          }
          description={
            stats.total > 0
              ? `Village Pasaiya, Berasia Tehsil, Bhopal · ${stats.total} parcels (${stats.registered} registered, ${stats.unregistered} unregistered)`
              : 'Village Pasaiya, Berasia Tehsil, Bhopal'
          }
          actions={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadData}
                disabled={loading}
                aria-label="Reload parcel map data"
              >
                <RefreshCw
                  className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Refresh
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate('/authority/dashboard')}
              >
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Dashboard
              </Button>
            </div>
          }
        />

        {loading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_380px]">
            <Skeleton className="h-[560px] w-full rounded-xl" />
            <Skeleton className="hidden h-[560px] w-full rounded-xl lg:block" />
          </div>
        ) : error ? (
          <div className="rounded-xl border bg-card p-6">
            <EmptyState
              icon={AlertTriangle}
              title="Could not load parcel map"
              description={error}
              action={
                <Button type="button" size="sm" onClick={loadData}>
                  Retry
                </Button>
              }
            />
          </div>
        ) : features.length === 0 ? (
          <div className="rounded-xl border bg-card p-6">
            <EmptyState
              icon={MapPin}
              title="No parcel features found"
              description="The GeoJSON FeatureCollection contains no land parcel polygons."
            />
          </div>
        ) : (
          <div className="flex flex-col gap-4 lg:h-[calc(100vh-12.5rem)] lg:min-h-[540px] lg:flex-row">
            <div className="h-[520px] flex-1 lg:h-full">
              <ParcelMap
                geojson={geojson}
                applications={applications}
                selectedPlotNumber={selectedPlotNumber}
                onSelectParcel={handleSelectParcel}
              />
            </div>
            <ParcelDetailPanel
              feature={selectedFeature}
              applications={applications}
              onSelectPlotNumber={(plotNum) => setSelectedPlotNumber(plotNum)}
              onClose={() => setSelectedPlotNumber(null)}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}
