// Source: Google Maps Platform Code Assist
import { FormEvent, Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  ArrowLeftRight,
  Bot,
  Car,
  Compass,
  ExternalLink,
  Footprints,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Send,
  Sparkles,
  Ticket as TicketIcon,
  X,
} from 'lucide-react';
import { FirestoreCentreDoc } from '../lib/firestoreQueue';
import { ServiceCentreId, calculateWaitMinutes, formatWaitTime } from '../lib/queue';
import {
  notifyMapsQuotaIfExceeded,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';
import { RouteDetails, RouteDisplay } from './RouteDisplay';

interface CampusMapAIViewProps {
  centres: FirestoreCentreDoc[];
  onJoinQueue: (centreId: ServiceCentreId) => Promise<void>;
  onOpenStudentPortal: () => void;
}

interface ResolvedPlacePin {
  id: string;
  title: string;
  address: string;
  position: google.maps.LatLngLiteral;
  placeId?: string;
  centre?: FirestoreCentreDoc;
  kind: 'centre' | 'search';
}

interface GroundingSource {
  title: string;
  uri: string;
  placeId?: string;
  snippets?: string[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: GroundingSource[];
  error?: boolean;
  retryPrompt?: string;
  groundingFallbackNotice?: boolean;
}

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

const QUICK_CAMPUS_QUERIES = [
  'FUTMINNA Gidan Kwano Campus',
  'FUTMINNA Bosso Campus',
  'FUTMINNA Main Gate',
  'FUTMINNA Senate Building',
];

const STARTER_AI_PROMPTS = [
  'Which campus queue is shortest right now?',
  'Where are nearby banks, ATMs, or eateries around FUTMINNA Gidan Kwano?',
  'Compare current wait times at School Clinic and ICT Centre',
];

function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

function formatDurationMillis(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) {
    return `${mins} min`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#1E1035]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-zinc-700">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        const isBullet = line.startsWith('- ') || line.startsWith('* ');
        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#6D28D9] shrink-0" />
              <span>{renderInlineMarkdown(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

interface CampusMarkerProps {
  pin: ResolvedPlacePin;
  isSelected: boolean;
  isDestination: boolean;
  onSelect: () => void;
  onClose: () => void;
  onSetDestination: (pin: ResolvedPlacePin) => void;
  onSetOrigin: (pin: ResolvedPlacePin) => void;
  onJoinQueue: (centreId: ServiceCentreId) => Promise<void>;
}

function CampusMarkerWithInfoWindow({
  pin,
  isSelected,
  isDestination,
  onSelect,
  onClose,
  onSetDestination,
  onSetOrigin,
  onJoinQueue,
}: CampusMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const background = isDestination
    ? '#059669'
    : pin.kind === 'centre'
      ? '#6D28D9'
      : '#1E1035';
  const borderColor = isDestination ? '#047857' : '#2B184B';

  const waitingCount = pin.centre ? pin.centre.waitingOrder.length : null;
  const estWait = pin.centre
    ? calculateWaitMinutes(pin.centre.waitingOrder.length, pin.centre.avgServiceTimeMinutes)
    : null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={pin.position}
        onClick={onSelect}
        title={pin.title}
      >
        <Pin
          background={background}
          borderColor={borderColor}
          glyphColor="#FFFFFF"
          scale={isSelected || isDestination ? 1.2 : 1.0}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onClose}>
          <div className="p-1 space-y-2.5 text-[#1E1035]">
            <div>
              <div className="text-sm font-bold leading-snug">{pin.title}</div>
              {pin.address && (
                <p className="text-xs text-zinc-600 mt-0.5 leading-snug">{pin.address}</p>
              )}
            </div>

            {pin.centre && waitingCount !== null && estWait !== null && (
              <div className="rounded-lg bg-violet-50 border border-violet-200 px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#1E1035]">
                  {waitingCount} waiting
                </span>
                <span className="font-mono font-bold text-[#6D28D9]">
                  {formatWaitTime(estWait)} est.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onSetDestination(pin)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-md transition-colors cursor-pointer"
              >
                <Navigation className="w-3 h-3" />
                <span>Directions Here</span>
              </button>

              <button
                type="button"
                onClick={() => onSetOrigin(pin)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors cursor-pointer"
              >
                <span>Start Here</span>
              </button>

              {pin.centre && (
                <button
                  type="button"
                  onClick={() => void onJoinQueue(pin.centre!.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer"
                >
                  <TicketIcon className="w-3 h-3" />
                  <span>Join Queue</span>
                </button>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface CampusMapInnerProps {
  centres: FirestoreCentreDoc[];
  userLocation: google.maps.LatLngLiteral | null;
  gpsActive: boolean;
  gpsLoading: boolean;
  gpsError: string | null;
  onToggleGps: () => void;
  origin: string | google.maps.LatLngLiteral | null;
  originLabel: string;
  destination: string | google.maps.LatLngLiteral | null;
  destinationLabel: string;
  travelMode: google.maps.TravelModeString;
  onTravelModeChange: (mode: google.maps.TravelModeString) => void;
  onSetOrigin: (val: string | google.maps.LatLngLiteral | null, label: string) => void;
  onSetDestination: (val: string | google.maps.LatLngLiteral | null, label: string) => void;
  onSelectedPlaceChange: (place: { name: string; address?: string; lat?: number; lng?: number } | null) => void;
  externalSearchRequest: { query: string; nonce: number } | null;
  onJoinQueue: (centreId: ServiceCentreId) => Promise<void>;
}

function CampusMapInner({
  centres,
  userLocation,
  gpsActive,
  gpsLoading,
  gpsError,
  onToggleGps,
  origin,
  originLabel,
  destination,
  destinationLabel,
  travelMode,
  onTravelModeChange,
  onSetOrigin,
  onSetDestination,
  onSelectedPlaceChange,
  externalSearchRequest,
  onJoinQueue,
}: CampusMapInnerProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const apiIsLoaded = useApiIsLoaded();
  const apiStatus = useApiLoadingStatus();

  const [campusAnchor, setCampusAnchor] = useState<google.maps.LatLngLiteral | null>(null);
  const [campusViewport, setCampusViewport] = useState<google.maps.LatLngBounds | null>(null);
  const [campusInitLoading, setCampusInitLoading] = useState(true);

  const [centrePins, setCentrePins] = useState<Record<string, ResolvedPlacePin>>({});
  const [searchedPin, setSearchedPin] = useState<ResolvedPlacePin | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [searchStatus, setSearchStatus] = useState<string | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);

  const [originInput, setOriginInput] = useState('');
  const [routeDetails, setRouteDetails] = useState<RouteDetails | null>(null);
  const [routeStatus, setRouteStatus] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });
  const [showSteps, setShowSteps] = useState(false);

  const campusInitDoneRef = useRef(false);
  const resolvedCentreIdsRef = useRef<Record<string, boolean>>({});
  const lastExternalNonceRef = useRef<number>(0);

  const autocompleteBias = useMemo<Partial<google.maps.places.AutocompleteRequest>>(() => {
    const biasCenter = userLocation ?? campusAnchor;
    return {
      includedRegionCodes: ['ng'],
      ...(biasCenter
        ? {
            locationBias: {
              center: biasCenter,
              radius: 15000,
            },
          }
        : {}),
    };
  }, [userLocation, campusAnchor]);

  const {
    suggestions,
    isLoading: autocompleteLoading,
    error: autocompleteError,
    retry: retryAutocomplete,
    resetSession,
  } = useAutocompleteSuggestions(searchInput, autocompleteBias);

  // 1. Dynamically resolve FUTMINNA Gidan Kwano Campus from Places API (New)
  useEffect(() => {
    if (!placesLib || !map || campusInitDoneRef.current) return;
    campusInitDoneRef.current = true;

    let cancelled = false;
    setCampusInitLoading(true);

    placesLib.Place.searchByText({
      textQuery: 'Federal University of Technology Minna Gidan Kwano Campus, Minna, Nigeria',
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
      maxResultCount: 1,
    })
      .then(({ places }) => {
        if (cancelled) return;
        const primary = places?.[0];
        if (primary?.location) {
          const latLng = {
            lat: primary.location.lat(),
            lng: primary.location.lng(),
          };
          setCampusAnchor(latLng);
          if (primary.viewport) {
            setCampusViewport(primary.viewport);
            map.fitBounds(primary.viewport);
          } else {
            map.panTo(latLng);
            map.setZoom(15);
          }
        }
        setCampusInitLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        notifyMapsQuotaIfExceeded(err);
        setCampusInitLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, map]);

  // 2. Dynamically locate QueueLess service centres around campus via Places API (New)
  const centreIdsKey = centres.map((c) => c.id).join('|');
  useEffect(() => {
    if (!placesLib || !campusAnchor || centres.length === 0) return;

    const pending = centres.filter((c) => !resolvedCentreIdsRef.current[c.id]);
    if (pending.length === 0) return;

    let cancelled = false;
    for (const c of pending) {
      resolvedCentreIdsRef.current[c.id] = true;
    }

    Promise.all(
      pending.map(async (centre) => {
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery: `${centre.name}, FUTMINNA, Minna, Nigeria`,
            locationBias: campusViewport ?? { center: campusAnchor, radius: 8000 },
            fields: ['id', 'displayName', 'formattedAddress', 'location'],
            maxResultCount: 1,
          });
          const match = places?.[0];
          if (!match?.location) return null;
          const pin: ResolvedPlacePin = {
            id: `centre-${centre.id}`,
            title: centre.name,
            address: match.formattedAddress || centre.location,
            position: {
              lat: match.location.lat(),
              lng: match.location.lng(),
            },
            placeId: match.id,
            centre,
            kind: 'centre',
          };
          return pin;
        } catch (err) {
          notifyMapsQuotaIfExceeded(err);
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, ResolvedPlacePin> = {};
      for (const pin of results) {
        if (pin) {
          updates[pin.id] = pin;
        }
      }
      if (Object.keys(updates).length > 0) {
        setCentrePins((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [placesLib, campusAnchor, campusViewport, centreIdsKey, centres]);

  // Keep centre metadata inside pins synced with live Firestore counts
  const liveCentrePins = useMemo(() => {
    const centreById: Record<string, FirestoreCentreDoc> = {};
    for (const c of centres) {
      centreById[c.id] = c;
    }
    return Object.values(centrePins).map((pin) => ({
      ...pin,
      centre: pin.centre ? centreById[pin.centre.id] ?? pin.centre : undefined,
    }));
  }, [centrePins, centres]);

  const runTextPlaceSearch = useCallback(
    async (queryText: string, alsoSetAsDestination = false) => {
      if (!placesLib || !queryText.trim()) return;
      setSearchBusy(true);
      setSearchStatus(null);
      try {
        const biasCenter = userLocation ?? campusAnchor;
        const { places } = await placesLib.Place.searchByText({
          textQuery: queryText.includes('Minna') || queryText.includes('FUTMINNA')
            ? queryText
            : `${queryText}, FUTMINNA Minna, Nigeria`,
          ...(biasCenter ? { locationBias: { center: biasCenter, radius: 15000 } } : {}),
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
          maxResultCount: 1,
        });

        const match = places?.[0];
        if (!match?.location) {
          setSearchStatus(`No exact Google Maps match found for "${queryText}".`);
          return;
        }

        const position = {
          lat: match.location.lat(),
          lng: match.location.lng(),
        };
        const pin: ResolvedPlacePin = {
          id: `search-${match.id || Date.now()}`,
          title: match.displayName || queryText,
          address: match.formattedAddress || 'Minna, Nigeria',
          position,
          placeId: match.id,
          kind: 'search',
        };

        setSearchedPin(pin);
        setSelectedPinId(pin.id);
        onSelectedPlaceChange({
          name: pin.title,
          address: pin.address,
          lat: position.lat,
          lng: position.lng,
        });

        if (map) {
          if (match.viewport) {
            map.fitBounds(match.viewport);
          } else {
            map.panTo(position);
            map.setZoom(16);
          }
        }

        if (alsoSetAsDestination) {
          onSetDestination(position, pin.title);
        }
      } catch (err) {
        notifyMapsQuotaIfExceeded(err);
        setSearchStatus(
          err instanceof Error ? err.message : 'Unable to search for this campus location.'
        );
      } finally {
        setSearchBusy(false);
      }
    },
    [placesLib, userLocation, campusAnchor, map, onSelectedPlaceChange, onSetDestination]
  );

  // Triggered when user clicks "Locate & Route" from an AI assistant source link
  useEffect(() => {
    if (
      externalSearchRequest &&
      externalSearchRequest.nonce !== lastExternalNonceRef.current &&
      placesLib
    ) {
      lastExternalNonceRef.current = externalSearchRequest.nonce;
      void runTextPlaceSearch(externalSearchRequest.query, true);
    }
  }, [externalSearchRequest, placesLib, runTextPlaceSearch]);

  const handleSelectAutocomplete = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setSearchBusy(true);
    setSearchStatus(null);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
      });
      resetSession();
      setSearchInput('');

      if (!place.location) {
        setSearchStatus('Selected place has no map coordinates.');
        return;
      }

      const position = {
        lat: place.location.lat(),
        lng: place.location.lng(),
      };
      const pin: ResolvedPlacePin = {
        id: `search-${place.id || Date.now()}`,
        title: place.displayName || suggestion.placePrediction.text.text,
        address: place.formattedAddress || 'Minna, Nigeria',
        position,
        placeId: place.id,
        kind: 'search',
      };

      setSearchedPin(pin);
      setSelectedPinId(pin.id);
      onSelectedPlaceChange({
        name: pin.title,
        address: pin.address,
        lat: position.lat,
        lng: position.lng,
      });

      if (map) {
        if (place.viewport) {
          map.fitBounds(place.viewport);
        } else {
          map.panTo(position);
          map.setZoom(16);
        }
      }
    } catch (err) {
      notifyMapsQuotaIfExceeded(err);
      setSearchStatus(err instanceof Error ? err.message : 'Could not load place details.');
    } finally {
      setSearchBusy(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    void runTextPlaceSearch(searchInput.trim(), false);
  };

  const handleCentreCardClick = (centre: FirestoreCentreDoc) => {
    const existingPin = centrePins[`centre-${centre.id}`];
    if (existingPin) {
      setSelectedPinId(existingPin.id);
      map?.panTo(existingPin.position);
      map?.setZoom(16);
      onSetDestination(existingPin.position, existingPin.title);
      onSelectedPlaceChange({
        name: existingPin.title,
        address: existingPin.address,
        lat: existingPin.position.lat,
        lng: existingPin.position.lng,
      });
      return;
    }
    void runTextPlaceSearch(`${centre.name}, FUTMINNA, Minna, Nigeria`, true);
  };

  const handlePinSetDestination = (pin: ResolvedPlacePin) => {
    onSetDestination(pin.position, pin.title);
    onSelectedPlaceChange({
      name: pin.title,
      address: pin.address,
      lat: pin.position.lat,
      lng: pin.position.lng,
    });
    if (!origin) {
      if (userLocation) {
        onSetOrigin(userLocation, 'My Live Location');
      } else {
        onSetOrigin('FUTMINNA Main Gate, Minna, Nigeria', 'FUTMINNA Main Gate');
      }
    }
  };

  const handlePinSetOrigin = (pin: ResolvedPlacePin) => {
    onSetOrigin(pin.position, pin.title);
    setOriginInput(pin.title);
  };

  const handleApplyOriginText = (e: FormEvent) => {
    e.preventDefault();
    if (!originInput.trim()) return;
    const query =
      originInput.includes('Minna') || originInput.includes('FUTMINNA')
        ? originInput.trim()
        : `${originInput.trim()}, FUTMINNA Minna, Nigeria`;
    onSetOrigin(query, originInput.trim());
  };

  const handleSwapEndpoints = () => {
    const prevOrigin = origin;
    const prevOriginLabel = originLabel;
    const prevDest = destination;
    const prevDestLabel = destinationLabel;
    onSetOrigin(prevDest, prevDestLabel);
    onSetDestination(prevOrigin, prevOriginLabel);
  };

  const allPins = useMemo(() => {
    const list: ResolvedPlacePin[] = [...liveCentrePins];
    if (searchedPin) {
      list.push(searchedPin);
    }
    return list;
  }, [liveCentrePins, searchedPin]);

  return (
    <div className="space-y-4">
      {/* Map Search & Live GPS Toolbar */}
      <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <form onSubmit={handleSearchSubmit} className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search campus buildings, clinics, gates, banks, or places..."
              aria-label="Search campus and Minna places"
              className="w-full pl-10 pr-24 py-2.5 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
            />
            <button
              type="submit"
              disabled={searchBusy || !searchInput.trim()}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-40 rounded-md transition-colors cursor-pointer"
            >
              {searchBusy ? 'Finding...' : 'Search'}
            </button>

            {/* Places (New) Autocomplete Dropdown */}
            {(suggestions.length > 0 || autocompleteError) && searchInput.trim() !== '' && (
              <div className="absolute z-30 left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-zinc-200 shadow-lg overflow-hidden">
                {autocompleteError ? (
                  <div className="p-3 text-xs text-red-700 flex items-center justify-between gap-2">
                    <span>Could not load suggestions.</span>
                    <button
                      type="button"
                      onClick={retryAutocomplete}
                      className="font-semibold underline cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-zinc-100 max-h-60 overflow-y-auto">
                    {suggestions.map((suggestion) => {
                      const pred = suggestion.placePrediction;
                      if (!pred) return null;
                      return (
                        <li key={pred.placeId || pred.text.text}>
                          <button
                            type="button"
                            onClick={() => void handleSelectAutocomplete(suggestion)}
                            className="w-full text-left px-3.5 py-2.5 text-xs sm:text-sm hover:bg-violet-50 flex items-start gap-2.5 transition-colors cursor-pointer"
                          >
                            <MapPin className="w-4 h-4 text-[#6D28D9] shrink-0 mt-0.5" />
                            <span className="text-[#1E1035] font-medium">
                              {pred.text.text}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </form>

          <button
            type="button"
            onClick={onToggleGps}
            disabled={gpsLoading}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              gpsActive
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : 'bg-[#1E1035] border-[#1E1035] text-white hover:bg-[#2B184B]'
            }`}
          >
            <LocateFixed className="w-4 h-4" />
            <span>
              {gpsLoading
                ? 'Locating...'
                : gpsActive
                  ? 'Live GPS Active'
                  : 'Use My Live Location'}
            </span>
          </button>
        </div>

        {/* Quick Campus Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-zinc-500 mr-1">Quick spots:</span>
          {QUICK_CAMPUS_QUERIES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void runTextPlaceSearch(q, false)}
              className="px-2.5 py-1 text-xs font-medium text-[#1E1035] bg-zinc-100 hover:bg-violet-100 hover:text-[#6D28D9] rounded-md transition-colors cursor-pointer"
            >
              {q.replace('FUTMINNA ', '')}
            </button>
          ))}
          {autocompleteLoading && (
            <span className="text-[11px] text-zinc-400 ml-auto">Searching places...</span>
          )}
        </div>

        {(gpsError || searchStatus) && (
          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
            <span>{gpsError || searchStatus}</span>
            <button
              type="button"
              onClick={() => setSearchStatus(null)}
              className="text-amber-900 hover:text-amber-700 cursor-pointer"
              aria-label="Close notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Live Map Canvas */}
      <div className="relative bg-white rounded-xl border border-zinc-200 overflow-hidden shadow-sm">
        <div className="w-full h-[430px] sm:h-[500px] relative">
          {apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-zinc-50 space-y-2">
              <AlertCircle className="w-7 h-7 text-red-600" />
              <div className="text-sm font-bold text-[#1E1035]">
                Google Maps could not be loaded
              </div>
              <p className="text-xs text-zinc-600 max-w-sm">
                Please verify your network connection or API key permissions. The AI Campus Assistant
                on the right remains available.
              </p>
            </div>
          ) : (
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: 0, lng: 0 }}
              defaultZoom={2}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={true}
              fullscreenControl={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              {allPins.map((pin) => (
                <CampusMarkerWithInfoWindow
                  key={pin.id}
                  pin={pin}
                  isSelected={selectedPinId === pin.id}
                  isDestination={
                    Boolean(destinationLabel) &&
                    destinationLabel.toLowerCase() === pin.title.toLowerCase()
                  }
                  onSelect={() => {
                    setSelectedPinId(pin.id);
                    onSelectedPlaceChange({
                      name: pin.title,
                      address: pin.address,
                      lat: pin.position.lat,
                      lng: pin.position.lng,
                    });
                  }}
                  onClose={() => setSelectedPinId(null)}
                  onSetDestination={handlePinSetDestination}
                  onSetOrigin={handlePinSetOrigin}
                  onJoinQueue={onJoinQueue}
                />
              ))}

              {userLocation && (
                <AdvancedMarker position={userLocation} title="Your Live Location">
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-7 h-7 rounded-full bg-emerald-400/40 animate-ping" />
                    <span className="w-4 h-4 rounded-full bg-emerald-600 border-2 border-white shadow-md" />
                  </div>
                </AdvancedMarker>
              )}

              <RouteDisplay
                origin={origin}
                destination={destination}
                travelMode={travelMode}
                onRouteSummary={setRouteDetails}
                onRouteStatusChange={setRouteStatus}
              />
            </GoogleMap>
          )}

          {(!apiIsLoaded || campusInitLoading) && (
            <div className="absolute top-3 left-3 z-20 bg-[#1E1035]/90 text-white text-xs font-medium px-3 py-1.5 rounded-lg shadow-sm">
              Loading FUTMINNA campus map...
            </div>
          )}

          {campusAnchor && (
            <button
              type="button"
              onClick={() => {
                if (campusViewport && map) {
                  map.fitBounds(campusViewport);
                } else if (map) {
                  map.panTo(campusAnchor);
                  map.setZoom(15);
                }
              }}
              className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E1035] bg-white/95 hover:bg-white border border-zinc-200 rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span>Recenter Campus</span>
            </button>
          )}
        </div>
      </div>

      {/* Directions & Route Summary Bar */}
      <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Navigation className="w-4 h-4 text-[#6D28D9]" />
            <h2 className="text-sm font-bold text-[#1E1035]">Campus Directions</h2>
          </div>

          <div className="inline-flex items-center p-1 bg-zinc-100 rounded-lg self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onTravelModeChange('WALKING')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                travelMode === 'WALKING'
                  ? 'bg-[#6D28D9] text-white'
                  : 'text-zinc-600 hover:text-[#1E1035]'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>Walk</span>
            </button>
            <button
              type="button"
              onClick={() => onTravelModeChange('DRIVING')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                travelMode === 'DRIVING'
                  ? 'bg-[#6D28D9] text-white'
                  : 'text-zinc-600 hover:text-[#1E1035]'
              }`}
            >
              <Car className="w-3.5 h-3.5" />
              <span>Drive</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <form onSubmit={handleApplyOriginText} className="md:col-span-5 flex gap-1.5">
            <input
              type="text"
              value={originInput}
              onChange={(e) => setOriginInput(e.target.value)}
              placeholder={originLabel || 'Origin (e.g. FUTMINNA Main Gate)'}
              aria-label="Route origin"
              className="flex-1 px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#6D28D9]"
            />
            <button
              type="submit"
              disabled={!originInput.trim()}
              className="px-2.5 py-2 text-xs font-semibold text-[#1E1035] bg-zinc-100 hover:bg-zinc-200 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
            >
              Set
            </button>
          </form>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={handleSwapEndpoints}
              disabled={!origin && !destination}
              title="Swap origin and destination"
              aria-label="Swap origin and destination"
              className="p-2 text-zinc-500 hover:text-[#6D28D9] hover:bg-violet-50 rounded-lg transition-colors disabled:opacity-30 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-6 flex items-center justify-between gap-2 px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs">
            <div className="truncate">
              <span className="text-zinc-500 mr-1.5">To:</span>
              <span className="font-semibold text-[#1E1035]">
                {destinationLabel || 'Pick a queue centre or map pin'}
              </span>
            </div>
            {(origin || destination) && (
              <button
                type="button"
                onClick={() => {
                  onSetOrigin(null, '');
                  onSetDestination(null, '');
                  setOriginInput('');
                  setRouteDetails(null);
                }}
                className="text-zinc-400 hover:text-red-600 shrink-0 cursor-pointer"
                aria-label="Clear route"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Origin helper shortcut */}
        {!origin && destination && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
            <span>Choose starting point:</span>
            {userLocation && (
              <button
                type="button"
                onClick={() => onSetOrigin(userLocation, 'My Live Location')}
                className="px-2.5 py-1 font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
              >
                My Live GPS
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onSetOrigin('FUTMINNA Main Gate, Minna, Nigeria', 'FUTMINNA Main Gate')
              }
              className="px-2.5 py-1 font-semibold text-[#6D28D9] bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-md cursor-pointer"
            >
              FUTMINNA Main Gate
            </button>
          </div>
        )}

        {routeStatus.loading && (
          <div className="text-xs font-medium text-[#6D28D9]">Calculating route...</div>
        )}

        {routeStatus.error && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {routeStatus.error}
          </div>
        )}

        {routeDetails && (
          <div className="rounded-lg bg-[#1E1035] text-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <div>
                  <div className="text-[11px] text-purple-200/70">Estimated Travel</div>
                  <div className="font-mono text-lg font-bold text-white tabular-nums">
                    {formatDurationMillis(routeDetails.durationMillis)}
                  </div>
                </div>
                <div className="h-7 w-px bg-white/15" />
                <div>
                  <div className="text-[11px] text-purple-200/70">Distance</div>
                  <div className="font-mono text-lg font-bold text-violet-300 tabular-nums">
                    {formatDistance(routeDetails.distanceMeters)}
                  </div>
                </div>
              </div>

              {routeDetails.steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSteps((s) => !s)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-md transition-colors cursor-pointer"
                >
                  {showSteps
                    ? 'Hide Steps'
                    : `Turn-by-Turn (${routeDetails.steps.length})`}
                </button>
              )}
            </div>

            {showSteps && routeDetails.steps.length > 0 && (
              <ol className="space-y-1.5 pt-2 border-t border-white/10 max-h-48 overflow-y-auto text-xs text-purple-100">
                {routeDetails.steps.map((step, i) => (
                  <li key={i} className="flex items-start justify-between gap-3">
                    <span>
                      <span className="font-mono text-violet-300 mr-1.5">{i + 1}.</span>
                      {step.instruction}
                    </span>
                    <span className="font-mono text-purple-200/70 shrink-0 tabular-nums">
                      {formatDistance(step.distanceMeters)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>

      {/* Live Queue Service Centres Quick-Route Strip */}
      {centres.length > 0 && (
        <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Tap a QueueLess Centre for Directions
            </h3>
            <span className="text-[11px] text-zinc-500">Live queue counts</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {centres.map((centre) => {
              const waiting = centre.waitingOrder.length;
              const estWait = calculateWaitMinutes(waiting, centre.avgServiceTimeMinutes);
              const isSelectedDest =
                destinationLabel.toLowerCase() === centre.name.toLowerCase();

              return (
                <button
                  key={centre.id}
                  type="button"
                  onClick={() => handleCentreCardClick(centre)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    isSelectedDest
                      ? 'bg-violet-50 border-[#6D28D9]'
                      : 'bg-zinc-50 border-zinc-200 hover:border-violet-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1E1035] truncate">
                      {centre.name}
                    </span>
                    <Navigation className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                    {centre.location}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#1E1035] font-semibold">{waiting} waiting</span>
                    <span className="text-[#6D28D9] font-bold">{formatWaitTime(estWait)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function CampusMapAIView({
  centres,
  onJoinQueue,
  onOpenStudentPortal,
}: CampusMapAIViewProps) {
  const [userLocation, setUserLocation] = useState<google.maps.LatLngLiteral | null>(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const [origin, setOrigin] = useState<string | google.maps.LatLngLiteral | null>(null);
  const [originLabel, setOriginLabel] = useState('');
  const [destination, setDestination] = useState<string | google.maps.LatLngLiteral | null>(null);
  const [destinationLabel, setDestinationLabel] = useState('');
  const [travelMode, setTravelMode] = useState<google.maps.TravelModeString>('WALKING');
  const [selectedPlace, setSelectedPlace] = useState<{
    name: string;
    address?: string;
    lat?: number;
    lng?: number;
  } | null>(null);

  const [externalSearchRequest, setExternalSearchRequest] = useState<{
    query: string;
    nonce: number;
  } | null>(null);

  // AI Assistant state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Hi! Ask me about any place around FUTMINNA, directions between campus gates and centres, nearby spots, or which QueueLess line is fastest right now.',
    },
  ]);
  const [mapsApiKey, setMapsApiKey] = useState<string>(MAPS_API_KEY);
  const [mapsConfigLoading, setMapsConfigLoading] = useState<boolean>(!MAPS_API_KEY);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (MAPS_API_KEY) return;
    let cancelled = false;
    fetch('/api/maps-config')
      .then(async (res) => {
        if (!res.ok) return { apiKey: '' };
        const text = await res.text();
        try {
          return JSON.parse(text) as { apiKey?: string };
        } catch {
          return { apiKey: '' };
        }
      })
      .then((data: { apiKey?: string }) => {
        if (cancelled) return;
        if (typeof data.apiKey === 'string' && data.apiKey.trim()) {
          setMapsApiKey(data.apiKey.trim());
        }
        setMapsConfigLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setMapsConfigLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  const handleToggleGps = () => {
    if (gpsActive) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsActive(false);
      setGpsLoading(false);
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported on this browser.');
      return;
    }

    setGpsError(null);
    setGpsLoading(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setGpsActive(true);
        setGpsLoading(false);
        setOrigin((prev) => prev ?? coords);
        setOriginLabel((prev) => prev || 'My Live Location');
      },
      (err) => {
        setGpsLoading(false);
        setGpsActive(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was declined. You can still type a starting point.'
            : 'Unable to acquire live GPS signal.'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 15000,
      }
    );
  };

  const centresSummary = useMemo(
    () =>
      centres.map((c) => {
        const waitingCount = c.waitingOrder.length;
        return {
          id: c.id,
          name: c.name,
          location: c.location,
          hours: c.hours,
          waitingCount,
          estWaitMinutes: calculateWaitMinutes(waitingCount, c.avgServiceTimeMinutes),
          avgServiceTimeMinutes: c.avgServiceTimeMinutes,
          nowServing: c.nowServing?.ticketNumber ?? null,
          description: c.description,
        };
      }),
    [centres]
  );

  const sendAiMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyPayload = chatMessages
      .filter((m) => m.id !== 'welcome' && !m.error)
      .slice(-8)
      .map((m) => ({
        role: m.role,
        text: m.text,
      }));

    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setChatLoading(true);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          userLocation,
          centresSummary,
          selectedPlace,
        }),
      });

      const rawText = await response.text();
      let data: {
        reply?: string;
        sources?: GroundingSource[];
        groundingFallbackNotice?: boolean;
        error?: string;
      } = {};

      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        throw new Error(
          `AI endpoint returned an unexpected response (${response.status}). Ensure GEMINI_API_KEY is configured in your environment variables.`
        );
      }

      if (!response.ok) {
        throw new Error(data.error || `Request failed (${response.status})`);
      }

      const modelMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: data.reply || 'No response text returned.',
        sources: Array.isArray(data.sources) ? data.sources : [],
        groundingFallbackNotice: Boolean(data.groundingFallbackNotice),
      };
      setChatMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          text:
            err instanceof Error
              ? err.message
              : 'Could not reach the campus AI assistant right now.',
          error: true,
          retryPrompt: trimmed,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendAiMessage(chatInput);
  };

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold tracking-tight text-[#1E1035]">
            Live Campus Map &amp; AI Guide
          </h2>
          <p className="text-sm text-zinc-600">
            Find campus places, get walking or driving directions, and ask the AI assistant about
            locations or live queue waits.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenStudentPortal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#6D28D9] bg-violet-50 hover:bg-violet-100 border border-violet-200 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <TicketIcon className="w-3.5 h-3.5" />
          <span>Back to Queue Tickets</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Interactive Google Map & Directions */}
        <div className="lg:col-span-7">
          {mapsConfigLoading ? (
            <div className="bg-white rounded-xl border border-zinc-200 p-8 h-[480px] flex flex-col items-center justify-center text-center space-y-2">
              <div className="w-6 h-6 rounded-full border-2 border-[#6D28D9] border-t-transparent animate-spin" />
              <div className="text-sm font-semibold text-[#1E1035]">
                Loading campus map configuration...
              </div>
            </div>
          ) : mapsApiKey ? (
            <APIProvider apiKey={mapsApiKey} language="en" region="NG">
              <CampusMapInner
                centres={centres}
                userLocation={userLocation}
                gpsActive={gpsActive}
                gpsLoading={gpsLoading}
                gpsError={gpsError}
                onToggleGps={handleToggleGps}
                origin={origin}
                originLabel={originLabel}
                destination={destination}
                destinationLabel={destinationLabel}
                travelMode={travelMode}
                onTravelModeChange={setTravelMode}
                onSetOrigin={(val, label) => {
                  setOrigin(val);
                  setOriginLabel(label);
                }}
                onSetDestination={(val, label) => {
                  setDestination(val);
                  setDestinationLabel(label);
                }}
                onSelectedPlaceChange={setSelectedPlace}
                externalSearchRequest={externalSearchRequest}
                onJoinQueue={async (centreId) => {
                  await onJoinQueue(centreId);
                }}
              />
            </APIProvider>
          ) : (
            <div className="bg-white rounded-xl border border-zinc-200 p-8 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-amber-600 mx-auto" />
              <div className="text-sm font-bold text-[#1E1035]">
                Google Maps API key not found
              </div>
              <p className="text-xs text-zinc-600 max-w-md mx-auto">
                Add <span className="font-mono font-semibold">VITE_GOOGLE_MAPS_API_KEY</span>{' '}
                (and <span className="font-mono font-semibold">GEMINI_API_KEY</span>) in{' '}
                <strong>Settings &gt; Secrets</strong> or your deployment Environment Variables and
                reload.
              </p>
            </div>
          )}
        </div>

        {/* Right 5 Cols: AI Campus & Queue Assistant */}
        <section
          aria-label="Campus AI Assistant"
          className="lg:col-span-5 bg-white rounded-xl border border-zinc-200 shadow-sm flex flex-col h-[620px] overflow-hidden"
        >
          {/* Assistant Header */}
          <div className="bg-[#1E1035] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#6D28D9] flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">QueueLess Campus AI</h3>
                <p className="text-[11px] text-purple-200/80">
                  Maps-grounded · Aware of {centres.length} live queues
                </p>
              </div>
            </div>
            <Sparkles className="w-4 h-4 text-violet-300 shrink-0" />
          </div>

          {/* Starter Prompts */}
          <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 flex flex-wrap gap-1.5 shrink-0">
            {STARTER_AI_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={chatLoading}
                onClick={() => void sendAiMessage(prompt)}
                className="text-left px-2.5 py-1 text-[11px] font-medium text-[#1E1035] bg-white hover:bg-violet-50 hover:text-[#6D28D9] border border-zinc-200 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Conversation Thread */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-[#6D28D9] text-white text-sm'
                      : msg.error
                        ? 'bg-red-50 border border-red-200 text-red-800 text-xs'
                        : 'bg-zinc-50 border border-zinc-200 text-[#1E1035]'
                  }`}
                >
                  {msg.role === 'user' || msg.error ? (
                    <div className="space-y-2">
                      <p className="leading-relaxed">{msg.text}</p>
                      {msg.error && msg.retryPrompt && (
                        <button
                          type="button"
                          disabled={chatLoading}
                          onClick={() => void sendAiMessage(msg.retryPrompt!)}
                          className="inline-flex items-center px-2.5 py-1 text-[11px] font-semibold text-red-900 bg-white hover:bg-red-100 border border-red-300 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          Retry question
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <SimpleMarkdown text={msg.text} />
                      {msg.groundingFallbackNotice && (
                        <p className="mt-2 pt-2 border-t border-zinc-200/70 text-[11px] text-zinc-500">
                          Answered with live queue data (Google Maps AI grounding is temporarily rate-limited; use the map search bar for place pins).
                        </p>
                      )}
                    </>
                  )}

                  {/* Grounding Map Sources (Clickable Links + Route Action) */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-zinc-200/80 space-y-2">
                      <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wide">
                        Google Maps Places
                      </div>
                      <div className="space-y-1.5">
                        {msg.sources.map((source) => (
                          <div
                            key={source.uri}
                            className="bg-white border border-zinc-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2"
                          >
                            <a
                              href={source.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] hover:text-[#5B21B6] underline truncate min-w-0"
                            >
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{source.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                setExternalSearchRequest({
                                  query: source.title,
                                  nonce: Date.now(),
                                })
                              }
                              className="px-2 py-1 text-[11px] font-semibold text-[#1E1035] bg-zinc-100 hover:bg-violet-100 hover:text-[#6D28D9] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Route
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {chatLoading && (
              <div className="flex items-start">
                <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-xs text-zinc-500">
                  Checking campus places &amp; live queues...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Prompt Composer */}
          <form
            onSubmit={handleChatSubmit}
            className="p-3 border-t border-zinc-200 bg-white flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about campus places, routes, or queue wait times..."
              aria-label="Ask Campus AI Assistant"
              className="flex-1 px-3.5 py-2.5 min-h-[42px] text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-[#1E1035] placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              aria-label="Send question"
              className="inline-flex items-center justify-center w-10 h-10 text-white bg-[#6D28D9] hover:bg-[#5B21B6] disabled:opacity-40 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
