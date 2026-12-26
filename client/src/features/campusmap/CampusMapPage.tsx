import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  createCampusPlace,
  deleteCampusPlace,
  fetchCampusPlaces,
  PLACE_CATEGORY_COLORS,
  PLACE_CATEGORY_LABELS,
  updateCampusPlace,
  type CampusPlace,
  type CampusPlaceCategory,
} from './campusmap.api';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m away` : `${(meters / 1000).toFixed(2)} km away`;
}

const ALL_CATEGORIES = Object.keys(PLACE_CATEGORY_LABELS) as CampusPlaceCategory[];

export default function CampusMapPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const addModeRef = useRef(false);

  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [addMode, setAddMode] = useState(false);

  // Admin modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPlace, setEditingPlace] = useState<CampusPlace | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CampusPlaceCategory>('DEPARTMENT');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [buildingCode, setBuildingCode] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampusPlace | null>(null);

  addModeRef.current = addMode;

  const { data } = useQuery({
    queryKey: ['campusmap-places', categoryFilter, search],
    queryFn: () =>
      fetchCampusPlaces({
        category: categoryFilter || undefined,
        search: search.trim() || undefined,
      }),
    enabled: Boolean(user),
  });

  const places = useMemo(() => data?.places ?? [], [data?.places]);
  const center = data?.config.center ?? { latitude: 28.545, longitude: 77.1926 };
  const defaultZoom = data?.config.zoom ?? 16;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [center.latitude, center.longitude],
      zoom: defaultZoom,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    map.on('click', (evt: L.LeafletMouseEvent) => {
      if (!addModeRef.current) return;
      setEditingPlace(null);
      setName('');
      setCategory('DEPARTMENT');
      setDescription('');
      setOpeningHours('');
      setBuildingCode('');
      setPhoto(null);
      setLat(evt.latlng.lat.toFixed(6));
      setLng(evt.latlng.lng.toFixed(6));
      setEditorOpen(true);
      setAddMode(false);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-center once config loads
  const configLat = data?.config.center.latitude;
  const configLng = data?.config.center.longitude;
  const configZoom = data?.config.zoom;
  useEffect(() => {
    if (
      mapRef.current &&
      configLat !== undefined &&
      configLng !== undefined &&
      configZoom !== undefined
    ) {
      mapRef.current.setView([configLat, configLng], configZoom);
    }
  }, [configLat, configLng, configZoom]);

  // Render place markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const p of places) {
      const color = PLACE_CATEGORY_COLORS[p.category] || '#4f46e5';
      const marker = L.circleMarker([p.latitude, p.longitude], {
        radius: selectedPlace?.id === p.id ? 11 : 8,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(`${p.name} (${PLACE_CATEGORY_LABELS[p.category]})`, {
        direction: 'top',
      });
      marker.on('click', () => setSelectedPlace(p));
      marker.addTo(layer);
    }
  }, [places, selectedPlace?.id]);

  // Render user location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userCoords) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([userCoords.lat, userCoords.lng]);
    } else {
      userMarkerRef.current = L.circleMarker([userCoords.lat, userCoords.lng], {
        radius: 9,
        fillColor: '#2563eb',
        color: '#dbeafe',
        weight: 4,
        fillOpacity: 1,
      })
        .bindTooltip('You are here', { permanent: false })
        .addTo(map);
    }
    map.flyTo([userCoords.lat, userCoords.lng], 17, { duration: 0.6 });
  }, [userCoords]);

  const handleLocateMe = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setGeoError('Unable to access your location. Please allow location permission.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const saveMutation = useMutation({
    mutationFn: (fd: FormData) =>
      editingPlace ? updateCampusPlace(editingPlace.id, fd) : createCampusPlace(fd),
    onSuccess: (saved) => {
      setEditorOpen(false);
      setSelectedPlace(saved);
      void queryClient.invalidateQueries({ queryKey: ['campusmap-places'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCampusPlace(id),
    onSuccess: () => {
      setDeleteTarget(null);
      setSelectedPlace(null);
      void queryClient.invalidateQueries({ queryKey: ['campusmap-places'] });
    },
  });

  const openEditModal = (place: CampusPlace) => {
    setEditingPlace(place);
    setName(place.name);
    setCategory(place.category);
    setDescription(place.description ?? '');
    setLat(String(place.latitude));
    setLng(String(place.longitude));
    setOpeningHours(place.openingHours ?? '');
    setBuildingCode(place.buildingCode ?? '');
    setPhoto(null);
    setEditorOpen(true);
  };

  const handleSavePlace = (e: FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('name', name);
    fd.append('category', category);
    fd.append('description', description);
    fd.append('latitude', lat);
    fd.append('longitude', lng);
    fd.append('openingHours', openingHours);
    fd.append('buildingCode', buildingCode);
    if (photo) fd.append('photo', photo);
    saveMutation.mutate(fd);
  };

  const sortedPlaces = useMemo(() => {
    if (!userCoords) return places;
    return [...places].sort(
      (a, b) =>
        haversineMeters(userCoords.lat, userCoords.lng, a.latitude, a.longitude) -
        haversineMeters(userCoords.lat, userCoords.lng, b.latitude, b.longitude),
    );
  }, [places, userCoords]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <MapPin className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Campus Map
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {data?.config.name || 'Explore buildings, hostels, canteens, and facilities.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LocateFixed className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Show my location
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setAddMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium text-white ${
                addMode ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Plus className="h-4 w-4" />
              {addMode ? 'Click on map to drop pin...' : 'Add Place'}
            </button>
          )}
        </div>
      </div>

      {geoError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
          {geoError}
        </div>
      )}

      {/* Search + Category Filters */}
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search buildings, departments, hostels, ATMs..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('')}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              categoryFilter === ''
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            All ({places.length})
          </button>
          {ALL_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(categoryFilter === cat ? '' : cat)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                categoryFilter === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: PLACE_CATEGORY_COLORS[cat] }}
              />
              {PLACE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Map */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div
            ref={mapContainerRef}
            className={`h-[480px] w-full ${addMode ? 'cursor-crosshair' : ''}`}
          />
        </div>

        {/* Places Sidebar + Detail Card */}
        <div className="flex max-h-[480px] flex-col gap-3 overflow-y-auto">
          {selectedPlace && (
            <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs dark:border-indigo-900 dark:bg-slate-900">
              {selectedPlace.hasPhoto && (
                <ProtectedImage
                  apiPath={`/campusmap/places/${selectedPlace.id}/photo`}
                  alt={selectedPlace.name}
                  className="mb-3 h-36 w-full rounded-xl object-cover"
                />
              )}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                    style={{ backgroundColor: PLACE_CATEGORY_COLORS[selectedPlace.category] }}
                  >
                    {PLACE_CATEGORY_LABELS[selectedPlace.category]}
                  </span>
                  <h3 className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {selectedPlace.name}
                  </h3>
                </div>
                {isAdmin && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedPlace)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedPlace)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
              {selectedPlace.description && (
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {selectedPlace.description}
                </p>
              )}
              {selectedPlace.openingHours && (
                <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5" /> {selectedPlace.openingHours}
                </p>
              )}
              {userCoords && (
                <p className="mt-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  {formatDistance(
                    haversineMeters(
                      userCoords.lat,
                      userCoords.lng,
                      selectedPlace.latitude,
                      selectedPlace.longitude,
                    ),
                  )}
                </p>
              )}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.latitude},${selectedPlace.longitude}${
                  userCoords ? `&origin=${userCoords.lat},${userCoords.lng}` : ''
                }`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Directions
              </a>
            </div>
          )}

          <div className="space-y-2">
            {sortedPlaces.map((p) => {
              const dist = userCoords
                ? haversineMeters(userCoords.lat, userCoords.lng, p.latitude, p.longitude)
                : null;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlace(p);
                    mapRef.current?.flyTo([p.latitude, p.longitude], 17, { duration: 0.5 });
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    selectedPlace?.id === p.id
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
                      : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900 dark:text-white">{p.name}</span>
                    {dist !== null && (
                      <span className="shrink-0 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                        {formatDistance(dist)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {PLACE_CATEGORY_LABELS[p.category]}
                    {p.openingHours ? ` • ${p.openingHours}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <FormModal
        open={editorOpen}
        title={editingPlace ? 'Edit Campus Place' : 'Add Campus Place'}
        errorMessage={saveMutation.isError ? extractApiErrorMessage(saveMutation.error) : null}
        onClose={() => setEditorOpen(false)}
      >
        <form onSubmit={handleSavePlace} className="space-y-3">
          <input
            required
            placeholder="Place name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CampusPlaceCategory)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {PLACE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              type="number"
              step="any"
              placeholder="Latitude"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              type="number"
              step="any"
              placeholder="Longitude"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <input
            placeholder="Opening hours (e.g. Mon–Sat, 8 AM – 8 PM)"
            value={openingHours}
            onChange={(e) => setOpeningHours(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            placeholder="Building code (optional)"
            value={buildingCode}
            onChange={(e) => setBuildingCode(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            rows={3}
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            {saveMutation.isPending ? 'Saving...' : 'Save Place'}
          </button>
        </form>
      </FormModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Campus Place?"
        description={`Remove "${deleteTarget?.name ?? ''}" permanently from the campus map?`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        errorMessage={deleteMutation.isError ? extractApiErrorMessage(deleteMutation.error) : null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
