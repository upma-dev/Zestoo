import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowLeft,
  CheckCircle2,
  Edit,
  Eye,
  Map as MapIcon,
  MapPin,
  Plus,
  Save,
  Search,
  Shapes,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { AdminDashboardData, AdminZone, ZoneCoordinate } from '../../../../types';
import {
  adminAddZoneViaApi,
  adminDeleteZoneViaApi,
  adminUpdateZoneViaApi,
} from '../../../../services/api';

type ZoneMode = 'list' | 'add' | 'edit' | 'view' | 'all-map';

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    state_district?: string;
    suburb?: string;
  };
}

function estimateRadiusKm(coords: ZoneCoordinate[]): number {
  if (coords.length < 2) return 5;
  let minLat = coords[0].latitude;
  let maxLat = coords[0].latitude;
  let minLng = coords[0].longitude;
  let maxLng = coords[0].longitude;
  for (const c of coords) {
    minLat = Math.min(minLat, c.latitude);
    maxLat = Math.max(maxLat, c.latitude);
    minLng = Math.min(minLng, c.longitude);
    maxLng = Math.max(maxLng, c.longitude);
  }
  const latKm = (maxLat - minLat) * 111;
  const lngKm = (maxLng - minLng) * 96;
  const approx = Math.max(1, Math.round(Math.max(latKm, lngKm) / 2));
  return approx;
}

function makeCirclePolygon(lat: number, lng: number, radiusKm: number): ZoneCoordinate[] {
  const pts: ZoneCoordinate[] = [];
  const steps = 6;
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i < steps; i++) {
    const angle = (2 * Math.PI * i) / steps;
    pts.push({
      latitude: Number((lat + dLat * Math.sin(angle)).toFixed(6)),
      longitude: Number((lng + dLng * Math.cos(angle)).toFixed(6)),
    });
  }
  return pts;
}

export const EqosyZoneMapTab: React.FC<{
  dashboard: AdminDashboardData;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ dashboard, onRefresh, onToast }) => {
  const zones = dashboard.zones || [];
  const [mode, setMode] = useState<ZoneMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);

  // Add/Edit form fields (Eqosy AddZone.jsx)
  const [country, setCountry] = useState('India');
  const [zoneName, setZoneName] = useState('');
  const [city, setCity] = useState('Noida');
  const [unit, setUnit] = useState<'kilometer' | 'miles'>('kilometer');
  const [radiusKm, setRadiusKm] = useState('5');
  const [extraFee, setExtraFee] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [coordinates, setCoordinates] = useState<ZoneCoordinate[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Map Search (Nominatim)
  const [locationSearch, setLocationSearch] = useState('');
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [searchingLocation, setSearchingLocation] = useState(false);

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polygonRef = useRef<L.Polygon | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const markersRef = useRef<L.CircleMarker[]>([]);
  const existingLayerRef = useRef<L.LayerGroup | null>(null);
  const isDrawingRef = useRef(isDrawing);

  useEffect(() => {
    isDrawingRef.current = isDrawing;
  }, [isDrawing]);

  const filteredZones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return zones;
    return zones.filter(
      (z) =>
        z.name.toLowerCase().includes(q) ||
        z.city.toLowerCase().includes(q)
    );
  }, [zones, searchQuery]);

  const openCreateMode = () => {
    setEditingZoneId(null);
    setCountry('India');
    setZoneName('');
    setCity('Noida');
    setUnit('kilometer');
    setRadiusKm('5');
    setExtraFee('0');
    setIsActive(true);
    setCoordinates([]);
    setLocationSearch('');
    setSuggestions([]);
    setIsDrawing(true);
    setMode('add');
  };

  const openEditOrViewMode = (zone: AdminZone, nextMode: 'edit' | 'view') => {
    setEditingZoneId(zone.id);
    setCountry(zone.country || 'India');
    setZoneName(zone.name);
    setCity(zone.city || 'Noida');
    setUnit(zone.unit === 'miles' ? 'miles' : 'kilometer');
    setRadiusKm(String(zone.radiusKm || 5));
    setExtraFee(String(zone.extraFee || 0));
    setIsActive(zone.isActive);
    setCoordinates(
      Array.isArray(zone.coordinates) && zone.coordinates.length >= 3
        ? zone.coordinates
        : []
    );
    setLocationSearch('');
    setSuggestions([]);
    setIsDrawing(false);
    setMode(nextMode);
  };

  // Debounced Nominatim search
  useEffect(() => {
    if (mode !== 'add' && mode !== 'edit') return;
    const q = locationSearch.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        setSearchingLocation(true);
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=in&q=${encodeURIComponent(
            q
          )}`,
          { headers: { Accept: 'application/json' } }
        );
        const data = (await res.json()) as NominatimResult[];
        setSuggestions(Array.isArray(data) ? data : []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearchingLocation(false);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [locationSearch, mode]);

  // Initialize Leaflet Map whenever in add/edit/view/all-map mode
  useEffect(() => {
    if (mode === 'list') {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      return;
    }

    const container = mapContainerRef.current;
    if (!container) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const defaultCenter: [number, number] =
      coordinates.length > 0
        ? [coordinates[0].latitude, coordinates[0].longitude]
        : [28.6279, 77.3649]; // Noida Sector 62 default

    const map = L.map(container, {
      center: defaultCenter,
      zoom: mode === 'all-map' ? 12 : coordinates.length > 0 ? 13 : 12,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const existingGroup = L.layerGroup().addTo(map);
    existingLayerRef.current = existingGroup;

    // Draw other existing zones on map
    zones.forEach((z, idx) => {
      if (mode !== 'all-map' && z.id === editingZoneId) return;
      if (!z.coordinates || z.coordinates.length < 3) return;
      const latLngs: [number, number][] = z.coordinates.map((c) => [c.latitude, c.longitude]);
      const colors = ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed'];
      const color = colors[idx % colors.length];
      const poly = L.polygon(latLngs, {
        color: mode === 'all-map' ? color : '#3b82f6',
        weight: 2,
        dashArray: mode === 'all-map' ? undefined : '5, 5',
        fillColor: mode === 'all-map' ? color : '#3b82f6',
        fillOpacity: mode === 'all-map' ? 0.25 : 0.12,
      }).addTo(existingGroup);
      poly.bindTooltip(`${z.name} (${z.city}) • ${z.radiusKm} km`, { sticky: true });
    });

    if (mode === 'all-map') {
      const allCoords = zones.flatMap((z) =>
        (z.coordinates || []).map((c) => [c.latitude, c.longitude] as [number, number])
      );
      if (allCoords.length > 0) {
        map.fitBounds(L.latLngBounds(allCoords), { padding: [30, 30] });
      }
    }

    // Handle click on map when drawing
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!isDrawingRef.current) return;
      const pt: ZoneCoordinate = {
        latitude: Number(e.latlng.lat.toFixed(6)),
        longitude: Number(e.latlng.lng.toFixed(6)),
      };
      setCoordinates((prev) => {
        const next = [...prev, pt];
        if (next.length >= 3) {
          setRadiusKm(String(estimateRadiusKm(next)));
        }
        return next;
      });
    });

    mapRef.current = map;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      polygonRef.current = null;
      polylineRef.current = null;
      markersRef.current = [];
      existingLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, editingZoneId]);

  // Sync drawn polygon, polyline, and vertex markers onto Leaflet map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode === 'list' || mode === 'all-map') return;

    if (polygonRef.current) {
      polygonRef.current.remove();
      polygonRef.current = null;
    }
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (coordinates.length === 0) return;

    const latLngs: [number, number][] = coordinates.map((c) => [c.latitude, c.longitude]);

    if (coordinates.length >= 3) {
      polygonRef.current = L.polygon(latLngs, {
        color: '#9333ea',
        weight: 3,
        opacity: 0.9,
        fillColor: '#9333ea',
        fillOpacity: 0.3,
      }).addTo(map);
    } else if (coordinates.length === 2) {
      polylineRef.current = L.polyline(latLngs, {
        color: '#9333ea',
        weight: 3,
        dashArray: '6, 4',
      }).addTo(map);
    }

    coordinates.forEach((coord, idx) => {
      const marker = L.circleMarker([coord.latitude, coord.longitude], {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: '#9333ea',
        fillOpacity: 1,
      }).addTo(map);
      marker.bindTooltip(`Point ${idx + 1} (right-click to remove)`);
      marker.on('contextmenu', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (mode === 'view') return;
        setCoordinates((prev) => prev.filter((_, i) => i !== idx));
      });
      markersRef.current.push(marker);
    });
  }, [coordinates, mode]);

  const handleSelectSuggestion = (item: NominatimResult) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    setLocationSearch(item.display_name);
    setSuggestions([]);
    const detectedCity =
      item.address?.city ||
      item.address?.town ||
      item.address?.village ||
      item.address?.state_district ||
      '';
    if (detectedCity) setCity(detectedCity);
    if (mapRef.current && Number.isFinite(lat) && Number.isFinite(lng)) {
      mapRef.current.setView([lat, lng], 14);
    }
  };

  const handleDropQuickPolygon = () => {
    const map = mapRef.current;
    const center = map ? map.getCenter() : L.latLng(28.6279, 77.3649);
    const r = Math.max(1, Number(radiusKm) || 4);
    const pts = makeCirclePolygon(center.lat, center.lng, r);
    setCoordinates(pts);
    setIsDrawing(false);
    if (map) {
      map.fitBounds(
        L.latLngBounds(pts.map((p) => [p.latitude, p.longitude] as [number, number])),
        { padding: [40, 40] }
      );
    }
    onToast(`Generated ${r} km polygon around current map center`);
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) {
      onToast('Zone name is required');
      return;
    }
    if (coordinates.length < 3) {
      onToast('Please draw at least 3 points on the map (or click Quick Polygon)');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: zoneName.trim(),
        city: city.trim() || 'Noida',
        country,
        unit,
        radiusKm: Math.max(1, Number(radiusKm) || estimateRadiusKm(coordinates)),
        extraFee: Math.max(0, Number(extraFee) || 0),
        coordinates,
        isActive,
      };
      const res = editingZoneId
        ? await adminUpdateZoneViaApi(editingZoneId, payload)
        : await adminAddZoneViaApi(payload);
      if (res.error) {
        onToast(res.error);
      } else {
        await onRefresh();
        onToast(editingZoneId ? 'Zone updated on map!' : 'New delivery zone created!');
        setMode('list');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteZone = async (zone: AdminZone) => {
    const res = await adminDeleteZoneViaApi(zone.id);
    if (res.error) onToast(res.error);
    else {
      await onRefresh();
      onToast(`Deleted zone "${zone.name}"`);
    }
  };

  const handleToggleZoneActive = useCallback(
    async (zone: AdminZone) => {
      const res = await adminUpdateZoneViaApi(zone.id, { isActive: !zone.isActive });
      if (res.error) onToast(res.error);
      else {
        await onRefresh();
        onToast(`${zone.name} ${!zone.isActive ? 'activated' : 'paused'}`);
      }
    },
    [onRefresh, onToast]
  );

  // ==========================================================
  // ALL ZONES MAP VIEW (AllZonesMap.jsx)
  // ==========================================================
  if (mode === 'all-map') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-xl font-bold text-slate-900">All Service Zones Map</h2>
              <p className="text-xs text-slate-500">
                Visualizing {zones.length} delivery zone(s) across cities
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreateMode}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add Zone on Map
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div ref={mapContainerRef} className="h-[540px] w-full rounded-lg border border-slate-200" />
        </div>
      </div>
    );
  }

  // ==========================================================
  // ADD / EDIT / VIEW ZONE WITH INTERACTIVE MAP (AddZone.jsx)
  // ==========================================================
  if (mode === 'add' || mode === 'edit' || mode === 'view') {
    const readOnly = mode === 'view';
    return (
      <div className="space-y-5">
        {/* Eqosy AddZone Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500">
              <MapPin className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {mode === 'view' ? 'View Zone' : mode === 'edit' ? 'Edit Zone' : 'Add New Zone'}
              </h1>
              <p className="text-xs text-slate-600">
                {mode === 'view'
                  ? 'Inspect polygon boundary and zone settings'
                  : 'Create or update a delivery zone by drawing on the map'}
              </p>
            </div>
          </div>
          {readOnly && (
            <button
              type="button"
              onClick={() => setMode('edit')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              <Edit className="h-3.5 w-3.5" />
              Switch to Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSaveZone} className="space-y-5">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Panel: Zone Details */}
            <div className="space-y-5 lg:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                <h2 className="text-lg font-semibold text-slate-900">Zone Details</h2>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Country <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={country}
                    disabled={readOnly}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="India">India</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Create Zone name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={readOnly}
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    placeholder="e.g., Noida Sector 62 & 63 Hub"
                    className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      City / Location <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      disabled={readOnly}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Noida"
                      className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Select Unit <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={unit}
                      disabled={readOnly}
                      onChange={(e) => setUnit(e.target.value as 'kilometer' | 'miles')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="kilometer">Kilometers (km)</option>
                      <option value="miles">Miles (mi)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Radius ({unit === 'miles' ? 'mi' : 'km'})
                    </label>
                    <input
                      type="number"
                      min={1}
                      disabled={readOnly}
                      value={radiusKm}
                      onChange={(e) => setRadiusKm(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                      Extra Surge Fee (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={readOnly}
                      value={extraFee}
                      onChange={(e) => setExtraFee(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Zone Order Control</p>
                    <p className="text-xs text-slate-500">Allow live customer orders in this zone</p>
                  </div>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setIsActive((v) => !v)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      isActive ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        isActive ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Polygon Coordinates Preview */}
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Drawn Polygon Coordinates ({coordinates.length} pts)
                    </span>
                    {coordinates.length >= 3 ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Valid Shape
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-amber-700">
                        Need {3 - coordinates.length} more point(s)
                      </span>
                    )}
                  </div>
                  {coordinates.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Click “Start Drawing” and tap points on the map, or click “Quick Polygon”.
                    </p>
                  ) : (
                    <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-600">
                      {coordinates.map((c, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>Point {idx + 1}</span>
                          <span>
                            {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Panel: Interactive Draw Zone Map */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-semibold text-slate-900">Draw Zone on Map</h2>

                {!readOnly && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsDrawing((d) => !d)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-white transition-colors ${
                        isDrawing ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      <Shapes className="h-4 w-4" />
                      <span>{isDrawing ? 'Stop Drawing' : 'Start Drawing'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDropQuickPolygon}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 hover:bg-purple-100"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>Quick {radiusKm || 4}km Polygon</span>
                    </button>

                    {coordinates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCoordinates((prev) => prev.slice(0, -1))}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        <span>Undo</span>
                      </button>
                    )}

                    {isDrawing && coordinates.length >= 3 && (
                      <button
                        type="button"
                        onClick={() => setIsDrawing(false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Finish Shape</span>
                      </button>
                    )}

                    {coordinates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCoordinates([])}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-600 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Map Location Search */}
              {!readOnly && (
                <div className="mb-3 relative">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={locationSearch}
                      onChange={(e) => setLocationSearch(e.target.value)}
                      placeholder="Search city, sector, or area on map (e.g., Sector 62 Noida)..."
                      className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {searchingLocation && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                        Searching...
                      </span>
                    )}
                  </div>

                  {suggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 max-h-56 overflow-auto rounded-lg border border-slate-200 bg-white shadow-xl z-[1000]">
                      {suggestions.map((s) => (
                        <button
                          key={s.place_id}
                          type="button"
                          onClick={() => handleSelectSuggestion(s)}
                          className="block w-full border-b border-slate-100 px-3.5 py-2.5 text-left text-xs text-slate-700 hover:bg-blue-50 last:border-none"
                        >
                          {s.display_name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <p className="mb-3 text-xs text-slate-500">
                {isDrawing
                  ? 'Drawing mode ACTIVE: click on the map to drop polygon vertices (right-click a point to remove).'
                  : 'Click "Start Drawing" to add vertices on the map, or use "Quick Polygon" around the map center.'}
              </p>

              <div className="relative h-[460px] w-full overflow-hidden rounded-lg border border-slate-200">
                <div ref={mapContainerRef} className="h-full w-full" />
              </div>
            </div>
          </div>

          {!readOnly && (
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="rounded-lg border border-slate-300 bg-white px-6 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || coordinates.length < 3 || !zoneName.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save Zone'}</span>
              </button>
            </div>
          )}
        </form>
      </div>
    );
  }

  // ==========================================================
  // ZONE SETUP LIST VIEW (ZoneSetup.jsx)
  // ==========================================================
  return (
    <div className="space-y-5">
      {/* Header matching Eqosy ZoneSetup.jsx */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-500">
            <MapPin className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl lg:text-2xl font-bold text-slate-900">Zone Setup Restaurant</h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Manage delivery zones and map boundaries for restaurants
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('all-map')}
            className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-xs font-bold text-white hover:bg-green-700 transition-colors"
          >
            <MapIcon className="h-4 w-4" />
            <span>View Map</span>
          </button>
          <button
            type="button"
            onClick={openCreateMode}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Add Zone</span>
          </button>
        </div>
      </div>

      {/* Search Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search zones by name or city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Zones Grid */}
      {filteredZones.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <MapPin className="mx-auto mb-3 h-12 w-12 text-slate-300" />
          <h3 className="text-lg font-semibold text-slate-900 mb-1">No zones found</h3>
          <p className="text-sm text-slate-500 mb-5">
            Create your first delivery zone on the interactive map.
          </p>
          <button
            type="button"
            onClick={openCreateMode}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Add Zone on Map
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredZones.map((zone) => (
            <div
              key={zone.id}
              onClick={() => openEditOrViewMode(zone, 'view')}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm cursor-pointer hover:border-blue-400 hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="min-w-0 flex-1 pr-2">
                  <h3 className="text-base font-bold text-slate-900 truncate">{zone.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{zone.city || 'India'}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditOrViewMode(zone, 'view');
                    }}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-600"
                    title="View on Map"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditOrViewMode(zone, 'edit');
                    }}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-green-50 hover:text-green-600"
                    title="Edit Zone & Map"
                  >
                    <Edit className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteZone(zone);
                    }}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600"
                    title="Delete Zone"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Radius / Unit:</span>
                  <span className="font-semibold text-slate-900">
                    {zone.radiusKm} {zone.unit === 'miles' ? 'mi' : 'km'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Surge / Extra Fee:</span>
                  <span className="font-semibold text-slate-900">₹{zone.extraFee}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Status:</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleToggleZoneActive(zone);
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      zone.isActive
                        ? 'bg-green-100 text-green-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {zone.isActive ? 'Accepting Orders' : 'Paused'}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Map Points:</span>
                  <span className="font-semibold text-slate-900">
                    {zone.coordinates?.length || 0} vertices
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
