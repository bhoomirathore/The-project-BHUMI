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
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [selectedPlotNumber, setSelectedPlotNumber] = useState(null);

  const loadData = useCallback(async ({ initial = false } = {}) => {
    if (initial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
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
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData({ initial: true });
  }, [loadData]);

  useEffect(() => {
    const handleRefresh = () => {
      loadData();
    };
    const handleStorage = (e) => {
      if (e.key === 'bhumi_last_transfer_at') {
        loadData();
      }
    };
    window.addEventListener('focus', handleRefresh);
    window.addEventListener('bhumi:transfer-completed', handleRefresh);
    window.addEventListener('storage', handleStorage);
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadData();
      }
    }, 30000);
    return () => {
      window.removeEventListener('focus', handleRefresh);
      window.removeEventListener('bhumi:transfer-completed', handleRefresh);
      window.removeEventListener('storage', handleStorage);
      clearInterval(intervalId);
    };
  }, [loadData]);

  const features = useMemo(() => {
    const rawFeatures = geojson?.features || [];
    if (rawFeatures.length === 0) return [];

    const parcelByPlot = new Map();
    const parcelByKhasra = new Map();
    const childrenByParentKhasra = new Map();
    for (const p of parcels) {
      if (p.plotNumber) parcelByPlot.set(p.plotNumber, p);
      if (p.khasraNumber) parcelByKhasra.set(p.khasraNumber, p);
      if (p.parentKhasra) {
        const list = childrenByParentKhasra.get(p.parentKhasra) || [];
        list.push(p);
        childrenByParentKhasra.set(p.parentKhasra, list);
      }
    }

    const appsByKey = new Map();
    const addAppToKey = (key, app) => {
      if (!key) return;
      const list = appsByKey.get(key) || [];
      if (!list.some((existing) => existing.id === app.id)) {
        list.push(app);
        appsByKey.set(key, list);
      }
    };
    for (const a of applications) {
      addAppToKey(a.plotNumber || a.property?.plotNumber, a);
      addAppToKey(a.khasraNumber || a.property?.khasraNumber, a);
      addAppToKey(a.propertyId || a.property?.propertyId, a);
    }

    return rawFeatures.map((f) => {
      const staticProps = f.properties || {};
      const plotNo = staticProps.plotNumber;
      const khasraNo = staticProps.khasraNumber;
      const liveParcel =
        (plotNo && parcelByPlot.get(plotNo)) ||
        (khasraNo && parcelByKhasra.get(khasraNo)) ||
        null;

      const matchingAppsMap = new Map();
      for (const key of [plotNo, khasraNo, liveParcel?.propertyId]) {
        for (const a of appsByKey.get(key) || []) {
          matchingAppsMap.set(a.id, a);
        }
      }
      const matchingApps = Array.from(matchingAppsMap.values());

      const completedApps = matchingApps.filter(
        (a) => a?.applicationStatus === 'COMPLETED' || a?.blockchainStatus === 'SYNCED'
      );
      const latestCompletedApp = completedApps[completedApps.length - 1] || null;
      const hasOpenApp = matchingApps.some(
        (a) =>
          a?.applicationStatus !== 'COMPLETED' &&
          a?.applicationStatus !== 'REJECTED'
      );

      const isRegistered = liveParcel
        ? liveParcel.status !== 'UNREGISTERED'
        : false;
      const registrationStatus = isRegistered ? 'REGISTERED' : 'UNREGISTERED';

      const ownerName =
        liveParcel?.currentOwner?.name ||
        (isRegistered ? latestCompletedApp?.buyerName : null) ||
        null;
      const ownerId = liveParcel?.currentOwner?.id || null;

      const prevRecord = (liveParcel?.ownershipRecords || []).find(
        (rec) => rec?.user?.name && rec.userId !== ownerId
      );
      const previousOwnerName = prevRecord?.user?.name || null;

      const childParcels =
        (khasraNo && childrenByParentKhasra.get(khasraNo)) || [];
      const partialApp = matchingApps.find(
        (a) => a?.isPartialTransfer && a?.transferArea != null
      );
      let partialTransferNote = null;
      if (childParcels.length > 0) {
        const transferredBigha = childParcels.reduce(
          (sum, c) => sum + Number(c.totalAreaBigha || 0),
          0
        );
        const remainingBigha = Number(liveParcel?.totalAreaBigha || 0);
        const totalBigha = transferredBigha + remainingBigha;
        partialTransferNote =
          totalBigha > 0
            ? `Partially transferred: area ${transferredBigha.toFixed(2)} of ${totalBigha.toFixed(2)} bigha`
            : `Partially transferred (${childParcels.length} subdivision${childParcels.length > 1 ? 's' : ''})`;
      } else if (partialApp) {
        partialTransferNote = `Partially transferred: area ${partialApp.transferArea}${
          liveParcel?.totalAreaBigha ? ` of ${liveParcel.totalAreaBigha}` : ''
        }`;
      }

      return {
        ...f,
        properties: {
          id: staticProps.id,
          plotNumber: plotNo,
          khasraNumber: khasraNo,
          propertyId: liveParcel?.propertyId || null,
          landType: staticProps.landType,
          areaSqM: staticProps.areaSqM,
          areaHectares: staticProps.areaHectares,
          location: staticProps.location,
          chaturSeema: staticProps.chaturSeema,
          ownerId,
          ownerName,
          ownerType: isRegistered ? staticProps.ownerType || 'INDIVIDUAL' : null,
          previousOwnerName,
          registrationStatus,
          mutationStatus: latestCompletedApp
            ? 'COMPLETED'
            : hasOpenApp
            ? 'IN_PROGRESS'
            : 'NOT_INITIATED',
          blockchainStatus:
            latestCompletedApp?.blockchainStatus === 'SYNCED'
              ? 'ANCHORED'
              : hasOpenApp
              ? 'PENDING'
              : 'NOT_ANCHORED',
          hasOpenApp,
          partialTransferNote,
        },
      };
    });
  }, [geojson, parcels, applications]);

  const mergedGeojson = useMemo(
    () => (geojson ? { ...geojson, features } : null),
    [geojson, features]
  );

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
                onClick={() => loadData()}
                disabled={loading || refreshing}
                aria-label="Reload parcel map data"
              >
                <RefreshCw
                  className={`mr-1.5 h-3.5 w-3.5 ${loading || refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {refreshing ? 'Refreshing...' : 'Refresh'}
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
                geojson={mergedGeojson}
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
