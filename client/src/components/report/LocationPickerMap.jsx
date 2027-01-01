import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, RotateCcw } from 'lucide-react';

const DEFAULT_CENTER = [20.5937, 78.9629];
const DEFAULT_ZOOM = 4;
const PINNED_ZOOM = 16;

function createPinIcon() {
  return L.divIcon({
    className: 'civiclens-map-pin',
    html: `
      <div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#14b8a6;border:3px solid #080d1a;box-shadow:0 6px 16px rgba(0,0,0,0.45);">
        <div style="width:8px;height:8px;border-radius:9999px;background:#080d1a;"></div>
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

export default function LocationPickerMap({ latitude, longitude, onChange }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onChangeRef = useRef(onChange);

  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (event) => {
      const lat = Number(event.latlng.lat.toFixed(6));
      const lng = Number(event.latlng.lng.toFixed(6));
      setGeoError('');
      onChangeRef.current({ latitude: lat, longitude: lng });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const hasCoords =
      typeof latitude === 'number' &&
      !Number.isNaN(latitude) &&
      typeof longitude === 'number' &&
      !Number.isNaN(longitude);

    if (!hasCoords) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    if (!markerRef.current) {
      const marker = L.marker([latitude, longitude], {
        icon: createPinIcon(),
        draggable: true,
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onChangeRef.current({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
        });
      });

      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([latitude, longitude]);
    }

    const currentZoom = map.getZoom();
    map.setView([latitude, longitude], currentZoom < 13 ? PINNED_ZOOM : currentZoom, {
      animate: true,
    });
  }, [latitude, longitude]);

  function handleUseMyLocation() {
    setGeoError('');

    if (!('geolocation' in navigator)) {
      setGeoError(
        'Browser geolocation is unavailable here. Please click directly on the map to drop a pin.',
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        onChange({ latitude: lat, longitude: lng });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            'Location permission was denied. No coordinates were captured—click on the map instead to choose a location.',
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Location request timed out. Try again or click directly on the map.');
        } else {
          setGeoError('Could not determine your position. Click directly on the map to pin.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  }

  function handleClearPin() {
    setGeoError('');
    onChange({ latitude: null, longitude: null });
  }

  const hasCoordinates = typeof latitude === 'number' && typeof longitude === 'number';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="inline-flex items-center gap-2 rounded-xl border border-teal-500/40 bg-teal-500/10 px-3.5 py-2 text-xs font-semibold text-teal-200 transition-colors hover:bg-teal-500/20 disabled:opacity-50"
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          {locating ? 'Requesting permission...' : 'Use My Current Location'}
        </button>

        {hasCoordinates && (
          <button
            type="button"
            onClick={handleClearPin}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Clear Pin
          </button>
        )}
      </div>

      {geoError && (
        <p
          role="alert"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          {geoError}
        </p>
      )}

      <div
        ref={containerRef}
        aria-label="Interactive OpenStreetMap issue location picker"
        className="h-72 w-full overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-navy-950/70 px-3.5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <MapPin className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
          {hasCoordinates
            ? 'Selected coordinates (drag marker or click map to adjust):'
            : 'Click anywhere on the map or grant GPS permission to pin location.'}
        </span>
        {hasCoordinates && (
          <span className="font-mono text-teal-300">
            {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </span>
        )}
      </div>
    </div>
  );
}
