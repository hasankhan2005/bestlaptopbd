/// <reference types="google.maps" />
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';

export interface ResolvedGooglePlace {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
  googleMapsURI?: string;
  businessStatus?: string;
}

export function getGoogleMapsApiKey(): string {
  return (
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    (typeof __GOOGLE_MAPS_API_KEY__ !== 'undefined'
      ? __GOOGLE_MAPS_API_KEY__
      : '')
  );
}

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err ?? '');
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('QuotaExceeded') ||
    text.includes('429')
  );
}

function extractLocation(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): { lat: number; lng: number } | null {
  if (!loc) return null;
  if (typeof (loc as google.maps.LatLng).lat === 'function') {
    const ll = loc as google.maps.LatLng;
    return { lat: ll.lat(), lng: ll.lng() };
  }
  const lit = loc as google.maps.LatLngLiteral;
  if (typeof lit.lat === 'number' && typeof lit.lng === 'number') {
    return { lat: lit.lat, lng: lit.lng };
  }
  return null;
}

function toResolvedPlace(
  place: google.maps.places.Place
): ResolvedGooglePlace | null {
  const coords = extractLocation(place.location);
  if (!coords || !place.id) return null;
  return {
    id: place.id,
    displayName: place.displayName || '',
    formattedAddress: place.formattedAddress || '',
    location: coords,
    googleMapsURI: place.googleMapsURI || undefined,
    businessStatus: place.businessStatus
      ? String(place.businessStatus)
      : undefined,
  };
}

interface InnerMapProps {
  mode: 'admin' | 'storefront';
  dark?: boolean;
  onAddressSynced?: (formattedAddress: string) => void;
}

function ShopGoogleMapInner({ mode, dark = false, onAddressSynced }: InnerMapProps) {
  const { state, updateSettings, notify } = useStore();
  const { settings } = state;

  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const loadingStatus = useApiLoadingStatus();

  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  const [resolvedPlace, setResolvedPlace] = useState<ResolvedGooglePlace | null>(
    null
  );
  const [searchCandidates, setSearchCandidates] = useState<ResolvedGooglePlace[]>(
    []
  );
  const [loadingPlace, setLoadingPlace] = useState(false);
  const [placeError, setPlaceError] = useState('');

  // Autocomplete state (admin verification mode)
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [searchingAutocomplete, setSearchingAutocomplete] = useState(false);
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  const [syncAddressOnVerify, setSyncAddressOnVerify] = useState(true);

  // Center map smoothly whenever resolvedPlace changes
  useEffect(() => {
    if (map && resolvedPlace) {
      map.panTo(resolvedPlace.location);
      map.setZoom(16);
    }
  }, [map, resolvedPlace]);

  // Initial lookup: if googlePlaceId is stored, fetch live Place details; otherwise search by address
  useEffect(() => {
    if (!placesLib) return;
    let cancelled = false;

    async function loadInitialPlace() {
      if (!placesLib) return;
      setLoadingPlace(true);
      setPlaceError('');
      try {
        if (settings.googlePlaceId) {
          const place = new placesLib.Place({
            id: settings.googlePlaceId,
            requestedLanguage: 'en',
          });
          await place.fetchFields({
            fields: [
              'id',
              'displayName',
              'formattedAddress',
              'location',
              'googleMapsURI',
              'businessStatus',
            ],
          });
          const resolved = toResolvedPlace(place);
          if (!cancelled && resolved) {
            setResolvedPlace(resolved);
          }
        } else if (settings.address?.trim() || settings.shopName?.trim()) {
          const textQuery = [settings.shopName, settings.address]
            .filter(Boolean)
            .join(', ');
          const { places } = await placesLib.Place.searchByText({
            textQuery,
            fields: [
              'id',
              'displayName',
              'formattedAddress',
              'location',
              'googleMapsURI',
              'businessStatus',
            ],
            maxResultCount: 1,
            language: 'en',
            region: 'bd',
          });
          const first = places?.[0] ? toResolvedPlace(places[0]) : null;
          if (!cancelled && first) {
            setResolvedPlace(first);
          }
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) {
          setPlaceError(
            'Could not automatically locate this address on Google Maps. Search below to pick the exact pin.'
          );
        }
      } finally {
        if (!cancelled) setLoadingPlace(false);
      }
    }

    void loadInitialPlace();
    return () => {
      cancelled = true;
    };
  }, [placesLib, settings.googlePlaceId, settings.address, settings.shopName]);

  // Autocomplete suggestion lookup (Places API New)
  useEffect(() => {
    if (mode !== 'admin' || !placesLib) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (!placesLib) return;
      setSearchingAutocomplete(true);
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['bd'],
            language: 'en',
          });
        if (!cancelled) {
          setSuggestions(res.suggestions ?? []);
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) {
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) setSearchingAutocomplete(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, placesLib, query]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setLoadingPlace(true);
      setPlaceError('');
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'googleMapsURI',
            'businessStatus',
          ],
        });
        sessionTokenRef.current = null;
        setSuggestions([]);
        setQuery('');
        setSearchCandidates([]);

        const resolved = toResolvedPlace(place);
        if (resolved) {
          setResolvedPlace(resolved);
          setInfoOpen(true);
        } else {
          setPlaceError('Selected place did not return map coordinates.');
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPlaceError('Unable to fetch place details from Google Maps.');
      } finally {
        setLoadingPlace(false);
      }
    },
    [placesLib]
  );

  const handleVerifyCurrentAddressSearch = async () => {
    if (!placesLib) return;
    const textQuery =
      query.trim() ||
      [settings.shopName, settings.address].filter(Boolean).join(', ');
    if (!textQuery) return;

    setLoadingPlace(true);
    setPlaceError('');
    setSearchCandidates([]);
    try {
      const { places } = await placesLib.Place.searchByText({
        textQuery,
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'googleMapsURI',
          'businessStatus',
        ],
        maxResultCount: 5,
        language: 'en',
        region: 'bd',
      });
      const resolvedList = (places ?? [])
        .map(toResolvedPlace)
        .filter((x): x is ResolvedGooglePlace => x !== null);

      if (resolvedList.length === 0) {
        setPlaceError(
          'No matching location found on Google Maps. Try searching your market or road name.'
        );
      } else {
        setResolvedPlace(resolvedList[0]);
        setSearchCandidates(resolvedList);
        setInfoOpen(true);
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setPlaceError('Unable to search Google Maps right now.');
    } finally {
      setLoadingPlace(false);
    }
  };

  const handleConfirmVerify = () => {
    if (!resolvedPlace) return;
    const updates: Partial<typeof settings> = {
      googlePlaceId: resolvedPlace.id,
      googleMapVerified: true,
      googleMapVerifiedAt: new Date().toISOString(),
    };
    if (syncAddressOnVerify && resolvedPlace.formattedAddress) {
      updates.address = resolvedPlace.formattedAddress;
      onAddressSynced?.(resolvedPlace.formattedAddress);
    }
    updateSettings(updates);
    notify('Shop location verified with Google Maps!', 'success');
  };

  const handleClearVerification = () => {
    updateSettings({
      googlePlaceId: undefined,
      googleMapVerified: false,
      googleMapVerifiedAt: undefined,
    });
    notify('Google Maps verification removed.', 'info');
  };

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    const fallbackMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      [settings.shopName, settings.address].filter(Boolean).join(', ')
    )}`;
    return (
      <div
        className={`rounded-xl border p-4 text-xs space-y-2 ${
          dark
            ? 'border-amber-500/40 bg-amber-950/40 text-amber-100'
            : 'border-amber-200 bg-amber-50 text-amber-900'
        }`}
      >
        <p className="font-semibold">
          Google Maps interactive preview could not load right now.
        </p>
        <a
          href={fallbackMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 font-bold hover:underline ${
            dark ? 'text-sky-400' : 'text-[#3749BB]'
          }`}
        >
          <span>Open Location in Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  const isVerifiedMatch =
    Boolean(settings.googleMapVerified) &&
    Boolean(settings.googlePlaceId) &&
    resolvedPlace?.id === settings.googlePlaceId;

  const fallbackSearchUrl =
    resolvedPlace?.googleMapsURI ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      [settings.shopName, settings.address].filter(Boolean).join(', ')
    )}`;

  return (
    <div className="space-y-3">
      {mode === 'admin' && (
        <div className="space-y-2.5">
          {/* Verification Status Banner */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              settings.googleMapVerified && settings.googlePlaceId
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-2">
              {settings.googleMapVerified && settings.googlePlaceId ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <div>
                <p className="font-bold">
                  {settings.googleMapVerified && settings.googlePlaceId
                    ? 'Google Maps Verified'
                    : 'Not Yet Verified on Google Maps'}
                </p>
                {settings.googlePlaceId && (
                  <p className="text-[11px] opacity-80 font-mono-num">
                    Place ID: {settings.googlePlaceId}
                  </p>
                )}
              </div>
            </div>

            {settings.googleMapVerified && (
              <button
                type="button"
                onClick={handleClearVerification}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Unlink</span>
              </button>
            )}
          </div>

          {/* Search & Autocomplete Input */}
          <div className="relative">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search your shop or market on Google Maps (e.g., Multiplan Center, Dhaka)..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3749BB]"
                />
                {searchingAutocomplete && (
                  <Loader2 className="w-4 h-4 text-[#3749BB] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleVerifyCurrentAddressSearch()}
                disabled={loadingPlace}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#3749BB] hover:bg-[#2a3998] disabled:opacity-60 text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loadingPlace ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>Find on Google Map</span>
              </button>
            </div>

            {/* Autocomplete Dropdown */}
            {suggestions.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {suggestions.map((sug, idx) => (
                  <li key={sug.placePrediction?.placeId ?? idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(sug)}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50 flex items-start gap-2.5 cursor-pointer"
                    >
                      <MapPin className="w-4 h-4 text-[#EF4A23] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {sug.placePrediction?.mainText?.text ||
                            sug.placePrediction?.text.text}
                        </p>
                        {sug.placePrediction?.secondaryText?.text && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {sug.placePrediction.secondaryText.text}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Search Candidate Chips if multiple returned */}
          {searchCandidates.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Select exact Google Maps match ({searchCandidates.length}):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {searchCandidates.map((cand) => {
                  const active = resolvedPlace?.id === cand.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => {
                        setResolvedPlace(cand);
                        setInfoOpen(true);
                      }}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#3749BB] bg-blue-50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {cand.displayName}
                      </p>
                      <p className="text-[11px] text-slate-500 line-clamp-1">
                        {cand.formattedAddress}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {placeError && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {placeError}
            </p>
          )}
        </div>
      )}

      {/* Interactive Google Map Canvas (Explicit CSS Height per CF2) */}
      <div
        className={`w-full rounded-xl overflow-hidden border relative ${
          dark
            ? 'h-[220px] sm:h-[235px] border-slate-700 bg-slate-900'
            : 'h-[280px] sm:h-[320px] border-slate-200 bg-slate-100'
        }`}
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat: 23.8103, lng: 90.4125 }}
          defaultZoom={12}
          gestureHandling="cooperative"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          {resolvedPlace && (
            <>
              <AdvancedMarker
                ref={markerRef}
                position={resolvedPlace.location}
                title={resolvedPlace.displayName || settings.shopName}
                onClick={() => setInfoOpen((v) => !v)}
              >
                <Pin
                  background="#EF4A23"
                  borderColor="#9a270d"
                  glyphColor="#FFFFFF"
                  scale={1.15}
                />
              </AdvancedMarker>

              {infoOpen && marker && (
                <InfoWindow
                  anchor={marker}
                  maxWidth={260}
                  onCloseClick={() => setInfoOpen(false)}
                >
                  <div className="p-1 space-y-1 text-slate-900">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold leading-snug">
                        {settings.shopName}
                      </p>
                      {isVerifiedMatch && (
                        <span className="text-[10px] font-bold text-emerald-700">
                          ✓ Verified
                        </span>
                      )}
                    </div>
                    {resolvedPlace.displayName &&
                      resolvedPlace.displayName !== settings.shopName && (
                        <p className="text-[11px] font-medium text-slate-700">
                          {resolvedPlace.displayName}
                        </p>
                      )}
                    <p className="text-[11px] text-slate-600 leading-snug">
                      {resolvedPlace.formattedAddress || settings.address}
                    </p>
                    {resolvedPlace.googleMapsURI && (
                      <a
                        href={resolvedPlace.googleMapsURI}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3749BB] hover:underline pt-0.5"
                      >
                        <span>Directions on Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </InfoWindow>
              )}
            </>
          )}
        </GoogleMap>

        {loadingPlace && (
          <div className="absolute top-3 left-3 bg-white/95 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm inline-flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3749BB]" />
            <span>Locating on Google Maps...</span>
          </div>
        )}
      </div>

      {/* Selected Place Details + Confirm Verify Button (Admin) or Directions Bar (Storefront) */}
      {mode === 'admin' && resolvedPlace && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold text-slate-900 truncate">
                {resolvedPlace.displayName || settings.shopName}
              </p>
              {isVerifiedMatch && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              {resolvedPlace.formattedAddress}
            </p>
            <label className="inline-flex items-center gap-2 pt-1 text-[11px] text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={syncAddressOnVerify}
                onChange={(e) => setSyncAddressOnVerify(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-[#3749BB]"
              />
              <span>Also update Shop Address field with verified Google Maps address</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleConfirmVerify}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {isVerifiedMatch
                ? 'Update Verified Location'
                : 'Verify with Google Map'}
            </span>
          </button>
        </div>
      )}

      {mode === 'storefront' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div
            className={`flex items-center gap-2 min-w-0 ${
              dark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            {settings.googleMapVerified && settings.googlePlaceId ? (
              <span
                className={`inline-flex items-center gap-1 font-bold shrink-0 ${
                  dark ? 'text-emerald-400' : 'text-emerald-700'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Google Maps Verified
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                  dark ? 'text-slate-200' : 'text-slate-700'
                }`}
              >
                <MapPin className="w-4 h-4 text-[#EF4A23]" />
                Showroom Location
              </span>
            )}
            <span className={dark ? 'text-slate-600' : 'text-slate-400'}>·</span>
            <span className="truncate">
              {resolvedPlace?.formattedAddress || settings.address}
            </span>
          </div>

          <a
            href={fallbackSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1.5 font-bold hover:underline shrink-0 ${
              dark ? 'text-sky-400 hover:text-sky-300' : 'text-[#3749BB]'
            }`}
          >
            <span>Get Directions on Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}
    </div>
  );
}

export function ShopGoogleMap({
  mode,
  dark = false,
  onAddressSynced,
}: {
  mode: 'admin' | 'storefront';
  dark?: boolean;
  onAddressSynced?: (formattedAddress: string) => void;
}) {
  const { state } = useStore();
  const { settings } = state;
  const apiKey = getGoogleMapsApiKey();

  if (!apiKey) {
    const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      [settings.shopName, settings.address].filter(Boolean).join(', ')
    )}`;
    return (
      <div
        className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          dark
            ? 'border-slate-700 bg-slate-900/60 text-slate-200'
            : 'border-slate-200 bg-slate-50 text-slate-800'
        }`}
      >
        <div className="space-y-0.5">
          <p className={`font-bold ${dark ? 'text-white' : 'text-slate-800'}`}>
            Google Maps API key not yet loaded in runtime environment.
          </p>
          <p className={dark ? 'text-slate-400' : 'text-slate-500'}>
            Address: {settings.address}
          </p>
        </div>
        <a
          href={searchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#3749BB] hover:bg-[#2a3998] text-white font-bold rounded-lg shrink-0"
        >
          <span>Open Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={['marker', 'places']}
      language="en"
      region="BD"
    >
      <ShopGoogleMapInner mode={mode} dark={dark} onAddressSynced={onAddressSynced} />
    </APIProvider>
  );
}
