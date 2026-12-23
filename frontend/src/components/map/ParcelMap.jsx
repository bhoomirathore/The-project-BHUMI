import React, { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import {
  MapContainer,
  Marker,
  Polygon,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { useTheme } from 'next-themes';
import { Layers, LocateFixed, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const BASEMAPS = {
  street: {
    id: 'street',
    label: 'Street Map',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  satellite: {
    id: 'satellite',
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution:
      'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxZoom: 19,
  },
};

const LABEL_MIN_ZOOM = 17;

function geoJsonCoordsToLatLngs(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') {
    return (geometry.coordinates || []).map((ring) =>
      ring.map(([lng, lat]) => [lat, lng])
    );
  }
  if (geometry.type === 'MultiPolygon') {
    return (geometry.coordinates || []).map((poly) =>
      poly.map((ring) => ring.map(([lng, lat]) => [lat, lng]))
    );
  }
  return [];
}

function getFeatureBounds(feature) {
  const latLngs = geoJsonCoordsToLatLngs(feature?.geometry);
  if (!latLngs.length) return null;
  const bounds = L.latLngBounds([]);
  const flatten = (arr) => {
    for (const item of arr) {
      if (Array.isArray(item) && typeof item[0] === 'number') {
        bounds.extend(item);
      } else if (Array.isArray(item)) {
        flatten(item);
      }
    }
  };
  flatten(latLngs);
  return bounds.isValid() ? bounds : null;
}

function getFeatureCenter(feature) {
  const bounds = getFeatureBounds(feature);
  return bounds ? bounds.getCenter() : null;
}

function createLabelIcon(text, isDark) {
  return L.divIcon({
    className: 'parcel-plot-label-wrapper',
    html: `<span class="parcel-plot-label ${isDark ? 'parcel-plot-label-dark' : 'parcel-plot-label-light'}">${text}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function MapController({ geojson, selectedFeature, fitTrigger, onZoomChange }) {
  const map = useMap();
  const hasFittedRef = useRef(false);

  useMapEvents({
    zoomend: () => onZoomChange(map.getZoom()),
  });

  useEffect(() => {
    onZoomChange(map.getZoom());
  }, [map, onZoomChange]);

  useEffect(() => {
    if (!geojson?.features?.length) return;
    if (hasFittedRef.current && fitTrigger === 0) return;
    const layer = L.geoJSON(geojson);
    const bounds = layer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 18 });
      hasFittedRef.current = true;
    }
  }, [geojson, fitTrigger, map]);

  useEffect(() => {
    if (!selectedFeature) return;
    const bounds = getFeatureBounds(selectedFeature);
    if (bounds) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 18 });
    }
  }, [selectedFeature, map]);

  return null;
}

export function getMatchingApplications(feature, applications = []) {
  if (!feature?.properties || !applications.length) return [];
  const { khasraNumber, plotNumber, propertyId, id } = feature.properties;
  return applications.filter((app) => {
    const appKhasra = app?.khasraNumber || app?.property?.khasraNumber;
    const appPlot = app?.plotNumber || app?.property?.plotNumber;
    const appPropId = app?.propertyId || app?.property?.propertyId;
    return (
      (plotNumber && appPlot && String(appPlot) === String(plotNumber)) ||
      (khasraNumber && appKhasra && String(appKhasra) === String(khasraNumber)) ||
      (propertyId && appPropId && String(appPropId) === String(propertyId)) ||
      (id && appPropId && String(appPropId) === String(id)) ||
      (plotNumber && appPropId && String(appPropId) === String(plotNumber))
    );
  });
}

export default function ParcelMap({
  geojson,
  applications = [],
  selectedPlotNumber = null,
  onSelectParcel,
  className,
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== 'light';

  const [basemapMode, setBasemapMode] = useState('satellite'); // 'satellite' | 'street'
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'REGISTERED' | 'UNREGISTERED'
  const [searchQuery, setSearchQuery] = useState('');
  const [zoom, setZoom] = useState(16);
  const [fitTrigger, setFitTrigger] = useState(0);

  const features = useMemo(() => geojson?.features || [], [geojson]);

  const filteredFeatures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return features.filter((f) => {
      const p = f.properties || {};
      if (statusFilter !== 'ALL' && p.registrationStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (p.plotNumber && p.plotNumber.toLowerCase().includes(q)) ||
        (p.khasraNumber && p.khasraNumber.toLowerCase().includes(q)) ||
        (p.ownerName && p.ownerName.toLowerCase().includes(q))
      );
    });
  }, [features, statusFilter, searchQuery]);

  const selectedFeature = useMemo(
    () =>
      features.find((f) => f.properties?.plotNumber === selectedPlotNumber) ||
      null,
    [features, selectedPlotNumber]
  );

  const activeBasemap =
    basemapMode === 'satellite' ? BASEMAPS.satellite : BASEMAPS.street;

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!filteredFeatures.length) return;
    onSelectParcel?.(filteredFeatures[0]);
  };

  const getPolygonStyle = (feature, isSelected, hasOpenApp) => {
    const reg = feature.properties?.registrationStatus;
    if (hasOpenApp) {
      return {
        color: isSelected ? '#ffffff' : '#38bdf8',
        fillColor: '#0284c7',
        weight: isSelected ? 3.5 : 2.5,
        dashArray: isSelected ? undefined : '2 4 8 4',
        fillOpacity: isSelected ? 0.4 : 0.32,
      };
    }
    if (reg === 'REGISTERED') {
      return {
        color: isSelected ? '#ffffff' : '#10b981',
        fillColor: '#10b981',
        weight: isSelected ? 3.5 : 2.5,
        dashArray: undefined,
        fillOpacity: isSelected ? 0.4 : 0.28,
      };
    }
    return {
      color: isSelected ? '#ffffff' : '#f59e0b',
      fillColor: '#f59e0b',
      weight: isSelected ? 3.5 : 2.5,
      dashArray: isSelected ? undefined : '6 4',
      fillOpacity: isSelected ? 0.4 : 0.25,
    };
  };

  return (
    <div
      className={cn(
        'relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card',
        className
      )}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card/95 px-3 py-2.5 backdrop-blur">
        <form
          onSubmit={handleSearchSubmit}
          className="relative flex min-w-[210px] flex-1 items-center sm:max-w-xs"
          role="search"
        >
          <Search
            className="pointer-events-none absolute left-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search plot, khasra, or owner..."
            aria-label="Search parcels by plot number, khasra number, or owner name"
            className="h-8 pl-8 pr-7 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear parcel search"
              className="absolute right-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Status Filter */}
          <div
            className="inline-flex rounded-lg border bg-background/60 p-0.5"
            role="group"
            aria-label="Filter parcels by registration status"
          >
            {[
              { key: 'ALL', label: `All (${features.length})` },
              { key: 'REGISTERED', label: 'Registered' },
              { key: 'UNREGISTERED', label: 'Unregistered' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                aria-pressed={statusFilter === opt.key}
                aria-label={`Filter: ${opt.label}`}
                onClick={() => setStatusFilter(opt.key)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  statusFilter === opt.key
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Basemap Toggle */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() =>
              setBasemapMode((m) => (m === 'street' ? 'satellite' : 'street'))
            }
            aria-label={
              basemapMode === 'street'
                ? 'Switch to satellite basemap'
                : 'Switch to street basemap'
            }
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {basemapMode === 'street' ? 'Satellite' : 'Street'}
          </Button>

          {/* Reset Zoom */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 text-xs"
            onClick={() => setFitTrigger((c) => c + 1)}
            aria-label="Reset map zoom to fit all parcels"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Fit All</span>
          </Button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative h-[440px] w-full lg:h-auto lg:min-h-[420px] lg:flex-1">
        <MapContainer
          center={[23.59, 77.49]}
          zoom={16}
          maxZoom={19}
          className={cn(
            'h-full w-full z-0',
            basemapMode === 'street' && isDark && 'osm-dark-tiles'
          )}
          zoomControl={true}
        >
          <TileLayer
            key={activeBasemap.id}
            url={activeBasemap.url}
            attribution={activeBasemap.attribution}
            maxZoom={activeBasemap.maxZoom}
          />
          <MapController
            geojson={geojson}
            selectedFeature={selectedFeature}
            fitTrigger={fitTrigger}
            onZoomChange={setZoom}
          />

          {filteredFeatures.map((feature) => {
            const p = feature.properties || {};
            const positions = geoJsonCoordsToLatLngs(feature.geometry);
            const isSelected = p.plotNumber === selectedPlotNumber;
            const matchingApps = getMatchingApplications(feature, applications);
            const hasOpenApp =
              typeof p.hasOpenApp === 'boolean'
                ? p.hasOpenApp
                : matchingApps.some(
                    (a) =>
                      a.applicationStatus !== 'COMPLETED' &&
                      a.applicationStatus !== 'REJECTED'
                  );
            const style = getPolygonStyle(feature, isSelected, hasOpenApp);
            const center =
              zoom >= LABEL_MIN_ZOOM ? getFeatureCenter(feature) : null;

            return (
              <React.Fragment key={p.plotNumber || p.id}>
                <Polygon
                  positions={positions}
                  pathOptions={style}
                  eventHandlers={{
                    click: () => onSelectParcel?.(feature),
                  }}
                >
                  <Tooltip sticky direction="top" opacity={0.95}>
                    <div className="text-xs font-medium">
                      <span className="font-bold">{p.plotNumber}</span>
                      <span className="mx-1.5 opacity-60">·</span>
                      <span>{p.ownerName || 'No owner recorded'}</span>
                    </div>
                  </Tooltip>
                </Polygon>
                {center && p.plotNumber && (
                  <Marker
                    position={center}
                    icon={createLabelIcon(p.plotNumber, isDark)}
                    interactive={false}
                  />
                )}
              </React.Fragment>
            );
          })}
        </MapContainer>

        {/* Always-visible Demo Disclaimer */}
        <div
          className="pointer-events-none absolute left-12 top-3 z-[400] rounded-full border border-warning/40 bg-background/90 px-3 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur"
          role="note"
        >
          Demo data, not official records
        </div>

        {/* Empty filter notice */}
        {filteredFeatures.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center p-4">
            <div className="pointer-events-auto rounded-xl border bg-card/95 px-4 py-3 text-center shadow-lg backdrop-blur">
              <p className="text-sm font-semibold text-foreground">
                No parcels match your filter
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Try clearing the search box or switching the status filter.
              </p>
            </div>
          </div>
        )}

        {/* Legend */}
        <div
          className="absolute bottom-7 left-3 z-[400] rounded-lg border bg-card/95 p-2.5 text-xs shadow-md backdrop-blur"
          aria-label="Map legend"
        >
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Parcel Status
          </p>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-3 w-4 rounded-sm border-2 border-[#10b981] bg-[#10b981]/30"
                aria-hidden="true"
              />
              <span>Registered (solid)</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-3 w-4 rounded-sm border-2 border-dashed border-[#f59e0b] bg-[#f59e0b]/25"
                aria-hidden="true"
              />
              <span>Unregistered (dashed)</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-3 w-4 rounded-sm border-2 border-dotted border-[#38bdf8] bg-[#0284c7]/40"
                aria-hidden="true"
              />
              <span>Open Application (dotted)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
