// Source: Google Maps Platform Code Assist
import { useEffect, useRef, useState } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { notifyMapsQuotaIfExceeded } from '../hooks/useAutocompleteSuggestions';

export interface RouteStepSummary {
  instruction: string;
  distanceMeters: number;
}

export interface RouteDetails {
  distanceMeters: number;
  durationMillis: number;
  steps: RouteStepSummary[];
}

interface RouteDisplayProps {
  origin: string | google.maps.LatLngLiteral | null;
  destination: string | google.maps.LatLngLiteral | null;
  travelMode: google.maps.TravelModeString;
  onRouteSummary?: (details: RouteDetails | null) => void;
  onRouteStatusChange?: (status: { loading: boolean; error: string | null }) => void;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function serializeRouteEndpoint(
  value: string | google.maps.LatLngLiteral | null | undefined
): string {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (value.lat != null && value.lng != null) {
    return `${value.lat.toFixed(6)},${value.lng.toFixed(6)}`;
  }
  return '';
}

export function RouteDisplay({
  origin,
  destination,
  travelMode,
  onRouteSummary,
  onRouteStatusChange,
}: RouteDisplayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onRouteSummaryRef = useRef(onRouteSummary);
  const onRouteStatusChangeRef = useRef(onRouteStatusChange);
  const [, setRouteDetails] = useState<RouteDetails | null>(null);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onRouteSummaryRef.current = onRouteSummary;
    onRouteStatusChangeRef.current = onRouteStatusChange;
  });

  const originKey = serializeRouteEndpoint(origin);
  const destinationKey = serializeRouteEndpoint(destination);

  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      setRouteDetails(null);
      onRouteSummaryRef.current?.(null);
      onRouteStatusChangeRef.current?.({ loading: false, error: null });
      return;
    }

    if (!routesLib || !map || !originRef.current || !destinationRef.current) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      onRouteStatusChangeRef.current?.({ loading: false, error: null });
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onRouteStatusChangeRef.current?.({ loading: false, error: null });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current,
        destination: destinationRef.current,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteStatusChangeRef.current?.({ loading: true, error: null });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) {
          setRouteDetails(null);
          onRouteSummaryRef.current?.(null);
          onRouteStatusChangeRef.current?.({
            loading: false,
            error: 'No route found between these two campus points.',
          });
          return;
        }

        const primaryRoute = routes[0];

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#6D28D9',
            strokeOpacity: 0.92,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const primaryLegSteps = primaryRoute.legs?.[0]?.steps ?? [];
        const steps: RouteStepSummary[] = primaryLegSteps
          .map((step) => ({
            instruction: step.instructions?.trim() || '',
            distanceMeters: step.distanceMeters ?? 0,
          }))
          .filter((s) => s.instruction.length > 0);

        const details: RouteDetails = {
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          steps,
        };
        setRouteDetails(details);
        onRouteSummaryRef.current?.(details);
        onRouteStatusChangeRef.current?.({ loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setRouteDetails(null);
        notifyMapsQuotaIfExceeded(err);
        onRouteSummaryRef.current?.(null);
        onRouteStatusChangeRef.current?.({
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to compute route.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
