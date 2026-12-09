import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Map } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const DEMO_GEOJSON_URL =
  '/data/bhumi_pasaiya_parcels_with_owners_chatur_seema.geojson';

export default function ParcelMapPreviewCard() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let active = true;
    fetch(DEMO_GEOJSON_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.features) return;
        let registered = 0;
        let unregistered = 0;
        for (const f of data.features) {
          if (f.properties?.registrationStatus === 'REGISTERED') registered += 1;
          else unregistered += 1;
        }
        setSummary({
          total: data.features.length,
          registered,
          unregistered,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Map className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <CardTitle className="text-base">Pasaiya Parcel Map</CardTitle>
              <CardDescription className="text-xs">
                Berasia Tehsil · Bhopal (GIS Preview)
              </CardDescription>
            </div>
          </div>
          <Badge variant="warning" className="text-[10px]">
            Demo data
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2 rounded-lg border bg-background/50 p-2.5 text-center">
          <div>
            <p className="text-base font-bold text-foreground">
              {summary ? summary.total : '—'}
            </p>
            <p className="text-[11px] text-muted-foreground">Parcels</p>
          </div>
          <div>
            <p className="text-base font-bold text-emerald-500">
              {summary ? summary.registered : '—'}
            </p>
            <p className="text-[11px] text-muted-foreground">Registered</p>
          </div>
          <div>
            <p className="text-base font-bold text-amber-500">
              {summary ? summary.unregistered : '—'}
            </p>
            <p className="text-[11px] text-muted-foreground">Unregistered</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            Demo data, not official records
          </span>
          <Button asChild size="sm" variant="default" className="h-8 text-xs">
            <Link to="/authority/map">
              Open Map
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
