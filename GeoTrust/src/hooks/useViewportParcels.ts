import { useCallback, useEffect, useRef, useState } from 'react';
import { RegionParcelCount, ViewportBoundsQuery } from '../types';

export interface ParcelBbox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface ParcelGeoShape {
  id: string;
  surveyNumber: string;
  boundary?: unknown;
  latitude?: number | string | null;
  longitude?: number | string | null;
}

export interface ParcelWithMeta<T extends ParcelGeoShape> {
  item: T;
  coords: [number, number][];
  centroid: [number, number] | null;
  bbox: ParcelBbox | null;
}

export function extractValidBoundaryCoords(raw: unknown): [number, number][] {
  if (!Array.isArray(raw)) return [];
  const valid: [number, number][] = [];
  for (const pt of raw) {
    if (
      Array.isArray(pt) &&
      pt.length >= 2 &&
      typeof pt[0] === 'number' &&
      typeof pt[1] === 'number' &&
      Number.isFinite(pt[0]) &&
      Number.isFinite(pt[1])
    ) {
      valid.push([pt[0], pt[1]]);
    }
  }
  return valid;
}

export function precomputeParcelMeta<T extends ParcelGeoShape>(
  items: T[]
): ParcelWithMeta<T>[] {
  return items.map((item) => {
    const coords = extractValidBoundaryCoords(item.boundary);
    if (coords.length >= 3) {
      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLng = Infinity;
      let maxLng = -Infinity;
      let sumLat = 0;
      let sumLng = 0;

      for (const [lat, lng] of coords) {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        sumLat += lat;
        sumLng += lng;
      }

      const centLat =
        item.latitude != null && Number.isFinite(Number(item.latitude))
          ? Number(item.latitude)
          : sumLat / coords.length;
      const centLng =
        item.longitude != null && Number.isFinite(Number(item.longitude))
          ? Number(item.longitude)
          : sumLng / coords.length;

      return {
        item,
        coords,
        centroid: [centLat, centLng],
        bbox: { minLat, maxLat, minLng, maxLng },
      };
    }

    const lat = item.latitude != null ? Number(item.latitude) : NaN;
    const lng = item.longitude != null ? Number(item.longitude) : NaN;
    const centroid: [number, number] | null =
      Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;

    return {
      item,
      coords: [],
      centroid,
      bbox: centroid
        ? {
            minLat: centroid[0],
            maxLat: centroid[0],
            minLng: centroid[1],
            maxLng: centroid[1],
          }
        : null,
    };
  });
}

export function padViewportBounds(
  bounds: ViewportBoundsQuery,
  paddingRatio = 0.15
): ViewportBoundsQuery {
  const latSpan = Math.max(0.002, bounds.maxLat - bounds.minLat);
  const lngSpan = Math.max(0.002, bounds.maxLng - bounds.minLng);
  const latPad = latSpan * paddingRatio;
  const lngPad = lngSpan * paddingRatio;

  return {
    minLat: Number((bounds.minLat - latPad).toFixed(6)),
    maxLat: Number((bounds.maxLat + latPad).toFixed(6)),
    minLng: Number((bounds.minLng - lngPad).toFixed(6)),
    maxLng: Number((bounds.maxLng + lngPad).toFixed(6)),
    limit: bounds.limit,
  };
}

export function isBboxInViewport(
  bbox: ParcelBbox | null,
  viewport: ViewportBoundsQuery | null
): boolean {
  if (!bbox || !viewport) return true;
  return !(
    bbox.maxLat < viewport.minLat ||
    bbox.minLat > viewport.maxLat ||
    bbox.maxLng < viewport.minLng ||
    bbox.minLng > viewport.maxLng
  );
}

interface UseViewportParcelsOptions<T extends ParcelGeoShape> {
  enabled?: boolean;
  minZoom?: number;
  debounceMs?: number;
  limit?: number;
  initialZoom?: number;
  fetchAllOnMount?: boolean;
  fetchViewport: (
    bounds: ViewportBoundsQuery | undefined,
    signal: AbortSignal
  ) => Promise<T[]>;
  fetchRegionCounts?: (signal: AbortSignal) => Promise<RegionParcelCount[]>;
}

export function useViewportParcels<T extends ParcelGeoShape>({
  enabled = true,
  minZoom = 1,
  debounceMs = 300,
  limit = 500,
  initialZoom = 8,
  fetchAllOnMount = true,
  fetchViewport,
  fetchRegionCounts,
}: UseViewportParcelsOptions<T>) {
  const [zoom, setZoom] = useState<number>(initialZoom);
  const [visibleBounds, setVisibleBounds] =
    useState<ViewportBoundsQuery | null>(null);
  const [parcels, setParcels] = useState<ParcelWithMeta<T>[]>([]);
  const [regionCounts, setRegionCounts] = useState<RegionParcelCount[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchViewportRef = useRef(fetchViewport);
  fetchViewportRef.current = fetchViewport;
  const fetchRegionsRef = useRef(fetchRegionCounts);
  fetchRegionsRef.current = fetchRegionCounts;

  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastBoundsKeyRef = useRef<string>('');
  const loadedAllRef = useRef<boolean>(false);

  const loadAllParcels = useCallback(async () => {
    if (!enabled) return;
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const items = await fetchViewportRef.current(undefined, controller.signal);
      if (!controller.signal.aborted) {
        loadedAllRef.current = true;
        setParcels(precomputeParcelMeta(Array.isArray(items) ? items : []));
      }
    } catch (err: any) {
      if (
        controller.signal.aborted ||
        err?.name === 'CanceledError' ||
        err?.name === 'AbortError' ||
        err?.code === 'ERR_CANCELED'
      ) {
        return;
      }
      setError(err?.response?.data?.message || 'Failed to load registered parcels.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [enabled]);

  // Fetch all registered parcels immediately on mount when fetchAllOnMount is enabled
  useEffect(() => {
    if (!enabled) {
      loadedAllRef.current = false;
      return undefined;
    }
    if (fetchAllOnMount) {
      loadAllParcels();
    }
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [enabled, fetchAllOnMount, loadAllParcels]);

  // Optional region summary metadata (non-blocking)
  useEffect(() => {
    if (!enabled || !fetchRegionsRef.current) return undefined;
    const controller = new AbortController();
    fetchRegionsRef
      .current(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted && Array.isArray(list)) {
          setRegionCounts(list);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      });

    return () => controller.abort();
  }, [enabled]);

  const executeFetch = useCallback(
    async (bounds: ViewportBoundsQuery) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      const padded = padViewportBounds({ ...bounds, limit }, 0.15);
      setLoading(true);
      setError(null);

      try {
        const items = await fetchViewportRef.current(padded, controller.signal);
        if (!controller.signal.aborted) {
          setParcels(precomputeParcelMeta(Array.isArray(items) ? items : []));
        }
      } catch (err: any) {
        if (
          controller.signal.aborted ||
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return;
        }
        setError(err?.response?.data?.message || 'Failed to load viewport parcels.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [limit]
  );

  const handleViewportChange = useCallback(
    (bounds: ViewportBoundsQuery, nextZoom: number) => {
      setZoom(nextZoom);
      setVisibleBounds(bounds);

      if (fetchAllOnMount) {
        // All parcels already loaded on mount; viewport updates only drive culling & zoom state
        return;
      }

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      if (!enabled || nextZoom < minZoom) {
        if (abortRef.current) {
          abortRef.current.abort();
          abortRef.current = null;
        }
        lastBoundsKeyRef.current = '';
        setLoading(false);
        setParcels((prev) => (prev.length > 0 ? [] : prev));
        return;
      }

      const key = `${bounds.minLat.toFixed(4)}:${bounds.maxLat.toFixed(
        4
      )}:${bounds.minLng.toFixed(4)}:${bounds.maxLng.toFixed(4)}:${nextZoom}`;
      if (key === lastBoundsKeyRef.current) return;
      lastBoundsKeyRef.current = key;

      timerRef.current = window.setTimeout(() => {
        executeFetch(bounds);
      }, debounceMs);
    },
    [debounceMs, enabled, executeFetch, fetchAllOnMount, minZoom]
  );

  const reloadViewport = useCallback(() => {
    if (!enabled) return;
    if (fetchAllOnMount) {
      loadAllParcels();
      return;
    }
    if (zoom < minZoom || !visibleBounds) return;
    lastBoundsKeyRef.current = '';
    executeFetch(visibleBounds);
  }, [enabled, executeFetch, fetchAllOnMount, loadAllParcels, minZoom, visibleBounds, zoom]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  return {
    zoom,
    visibleBounds,
    isZoomedOut: false,
    parcels,
    regionCounts,
    loading,
    error,
    handleViewportChange,
    reloadViewport,
  };
}
