import React, { useEffect, useRef, useState } from 'react';
import { useMap } from 'react-leaflet';

export interface SearchLocationResult {
  id: string;
  label: string;
  lat: number;
  lng: number;
  zoom?: number;
}

const MAHARASHTRA_FALLBACKS: SearchLocationResult[] = [
  { id: 'fb-pune', label: 'Pune, Maharashtra', lat: 18.5108, lng: 73.6818, zoom: 15 },
  { id: 'fb-pirangut', label: 'Pirangut, Mulshi, Pune', lat: 18.5108, lng: 73.6818, zoom: 16 },
  { id: 'fb-kondhwa', label: 'Kondhwa, Pune, Maharashtra', lat: 18.4581, lng: 73.8902, zoom: 15 },
  { id: 'fb-hinjewadi', label: 'Hinjewadi, Pune, Maharashtra', lat: 18.5945, lng: 73.719, zoom: 15 },
  { id: 'fb-nashik', label: 'Nashik, Maharashtra', lat: 20.0155, lng: 73.7745, zoom: 15 },
  { id: 'fb-mumbai', label: 'Mumbai, Maharashtra', lat: 19.076, lng: 72.8777, zoom: 14 },
  { id: 'fb-thane', label: 'Thane, Maharashtra', lat: 19.2183, lng: 72.9781, zoom: 14 },
  { id: 'fb-nagpur', label: 'Nagpur, Maharashtra', lat: 21.1458, lng: 79.0882, zoom: 14 },
  {
    id: 'fb-sambhajinagar',
    label: 'Chhatrapati Sambhajinagar (Aurangabad)',
    lat: 19.8762,
    lng: 75.3433,
    zoom: 14,
  },
  { id: 'fb-kolhapur', label: 'Kolhapur, Maharashtra', lat: 16.705, lng: 74.2433, zoom: 14 },
];

const QUICK_JUMP_CITIES: SearchLocationResult[] = [
  MAHARASHTRA_FALLBACKS[0],
  MAHARASHTRA_FALLBACKS[4],
  MAHARASHTRA_FALLBACKS[5],
  MAHARASHTRA_FALLBACKS[7],
  MAHARASHTRA_FALLBACKS[8],
];

export interface FlyTarget {
  lat?: number;
  lng?: number;
  zoom?: number;
  bounds?: [[number, number], [number, number]];
  nonce: number;
}

export const MapFlyController: React.FC<{ target: FlyTarget | null }> = ({
  target,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!target) return;
    if (target.bounds) {
      map.flyToBounds(target.bounds, {
        padding: [40, 40],
        maxZoom: 16,
        duration: 1.0,
      });
    } else if (
      typeof target.lat === 'number' &&
      typeof target.lng === 'number'
    ) {
      map.flyTo([target.lat, target.lng], target.zoom ?? 15, {
        duration: 1.0,
      });
    }
  }, [map, target?.lat, target?.lng, target?.zoom, target?.bounds, target?.nonce]);

  return null;
};

export const MapLocationSearch: React.FC<{
  onSelectLocation: (loc: { lat: number; lng: number; zoom: number; label: string }) => void;
  compact?: boolean;
}> = ({ onSelectLocation, compact = false }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchLocationResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return undefined;
    }

    const lower = trimmed.toLowerCase();
    const localMatches = MAHARASHTRA_FALLBACKS.filter((item) =>
      item.label.toLowerCase().includes(lower)
    );

    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(
            trimmed
          )}`,
          {
            headers: {
              Accept: 'application/json',
            },
          }
        );
        if (res.ok) {
          const data = (await res.json()) as Array<{
            place_id: number | string;
            display_name: string;
            lat: string;
            lon: string;
          }>;
          const remote: SearchLocationResult[] = Array.isArray(data)
            ? data
                .map((d) => ({
                  id: `nom-${d.place_id}`,
                  label: d.display_name,
                  lat: Number(d.lat),
                  lng: Number(d.lon),
                  zoom: 15,
                }))
                .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng))
            : [];
          const merged =
            remote.length > 0
              ? remote
              : localMatches.length > 0
              ? localMatches
              : MAHARASHTRA_FALLBACKS.slice(0, 4);
          setResults(merged);
          setOpen(true);
          return;
        }
      } catch {
        // Fallback silently on rate limit / offline sandbox
      } finally {
        setSearching(false);
      }
      setResults(
        localMatches.length > 0
          ? localMatches
          : MAHARASHTRA_FALLBACKS.slice(0, 4)
      );
      setOpen(true);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [query]);

  const pick = (item: SearchLocationResult) => {
    onSelectLocation({
      lat: item.lat,
      lng: item.lng,
      zoom: item.zoom || 15,
      label: item.label,
    });
    setQuery(item.label);
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 bg-light-surface-container/95 dark:bg-dark-surface-container/95 border border-light-outline dark:border-dark-outline rounded-xl shadow-sm"
    >
      <div className="relative flex-1 min-w-[200px]">
        <span
          className="material-symbols-outlined text-base text-mint-emerald dark:text-luminous-mint absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          location_searching
        </span>
        <input
          type="search"
          value={query}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search city, taluka, or address (e.g., Nashik, Kondhwa Pune)..."
          aria-label="Search map city, taluka, or address"
          className="w-full pl-9 pr-8 py-1.5 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-body text-xs text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-mint-emerald"
        />
        {searching && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] text-mint-emerald">
            ...
          </span>
        )}

        {open && results.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-[450] rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline dark:border-dark-outline shadow-xl max-h-56 overflow-y-auto divide-y divide-light-outline dark:divide-dark-outline">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => pick(item)}
                className="w-full text-left px-3 py-2 hover:bg-soft-sage/45 dark:hover:bg-luminous-mint/10 flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-light-on-surface dark:text-dark-on-surface truncate">
                  {item.label}
                </span>
                <span className="font-mono text-[10px] text-light-on-surface-variant shrink-0">
                  {item.lat.toFixed(3)}, {item.lng.toFixed(3)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant hidden md:inline">
            Quick Jump:
          </span>
          {QUICK_JUMP_CITIES.map((city) => (
            <button
              key={city.id}
              type="button"
              onClick={() => pick(city)}
              className="px-2.5 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-mint-emerald dark:hover:border-luminous-mint font-label text-[11px] text-light-on-surface dark:text-dark-on-surface transition-colors"
            >
              {city.label.split(',')[0].replace(' (Aurangabad)', '')}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
