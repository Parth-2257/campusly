import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Bus,
  Camera,
  CheckCircle2,
  Download,
  MapPin,
  Navigation,
  QrCode,
  Search,
} from 'lucide-react';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import { transportApi, type BusPass, type BusRoute } from './api';

type TabKey = 'routes' | 'passes' | 'driver' | 'incidents' | 'manage';

export default function TransportPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isManager = user?.role === 'TRANSPORT_MANAGER' || user?.role === 'ADMIN';
  const isDriver = user?.role === 'BUS_DRIVER' || isManager;

  const [tab, setTab] = useState<TabKey>(user?.role === 'BUS_DRIVER' ? 'driver' : 'routes');
  const [stopSearch, setStopSearch] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Live location state from Socket.IO
  const [liveLocations, setLiveLocations] = useState<
    Record<
      string,
      {
        latitude: number;
        longitude: number;
        etaMinutes: number | null;
        nextStopName: string | null;
        busLabel: string;
        updatedAt: string;
      }
    >
  >({});

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  // Pass application state
  const [passRouteId, setPassRouteId] = useState('');
  const [passStopId, setPassStopId] = useState('');
  const [passPeriod, setPassPeriod] = useState<'MONTHLY' | 'SEMESTER' | 'ANNUAL'>('SEMESTER');
  const [qrModal, setQrModal] = useState<{
    qrDataUrl: string;
    token: string;
    routeName: string;
    stopName: string;
    validUntil: string;
  } | null>(null);

  // Driver state
  const [startRouteId, setStartRouteId] = useState('');
  const [startBusId, setStartBusId] = useState('');
  const [sharingGps, setSharingGps] = useState(false);
  const [boardToken, setBoardToken] = useState('');
  const [boardTripId, setBoardTripId] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Incident state
  const [incCategory, setIncCategory] = useState<
    'LATE' | 'UNSAFE_DRIVING' | 'CLEANLINESS' | 'OTHER'
  >('LATE');
  const [incRouteId, setIncRouteId] = useState('');
  const [incTitle, setIncTitle] = useState('');
  const [incDescription, setIncDescription] = useState('');

  // Manager forms
  const [routeCode, setRouteCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [stopsText, setStopsText] = useState(
    'North Metro,28.562,77.185,0\nCampus Gate,28.545,77.1926,25',
  );
  const [busPlate, setBusPlate] = useState('');
  const [busLabel, setBusLabel] = useState('');
  const [busCapacity, setBusCapacity] = useState(40);
  const [annCategory, setAnnCategory] = useState<'DELAY' | 'ROUTE_CHANGE' | 'CANCELLATION'>(
    'DELAY',
  );
  const [annRouteId, setAnnRouteId] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const routesQuery = useQuery({
    queryKey: ['transport', 'routes', stopSearch],
    queryFn: () => transportApi.listRoutes(stopSearch.trim() || undefined),
    enabled: Boolean(user),
  });

  const passesQuery = useQuery({
    queryKey: ['transport', 'passes'],
    queryFn: transportApi.listPasses,
    enabled: Boolean(user) && (tab === 'passes' || tab === 'manage'),
  });

  const tripsQuery = useQuery({
    queryKey: ['transport', 'trips'],
    queryFn: transportApi.listTrips,
    enabled: Boolean(user) && (tab === 'driver' || tab === 'routes'),
  });

  const busesQuery = useQuery({
    queryKey: ['transport', 'buses'],
    queryFn: transportApi.listBuses,
    enabled: Boolean(user) && (isDriver || isManager),
  });

  const incidentsQuery = useQuery({
    queryKey: ['transport', 'incidents'],
    queryFn: transportApi.listIncidents,
    enabled: Boolean(user) && (tab === 'incidents' || tab === 'manage'),
  });

  const reportQuery = useQuery({
    queryKey: ['transport', 'report'],
    queryFn: transportApi.getReportSummary,
    enabled: Boolean(user) && isManager && tab === 'manage',
  });

  const routes = useMemo(() => routesQuery.data ?? [], [routesQuery.data]);
  const selectedRoute = useMemo<BusRoute | null>(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? null,
    [routes, selectedRouteId],
  );
  const passRouteObj = useMemo(
    () => routes.find((r) => r.id === passRouteId) ?? routes[0] ?? null,
    [routes, passRouteId],
  );

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['transport'] });

  // Socket.IO live tracking for subscribed routes
  useEffect(() => {
    if (!user || routes.length === 0) return;
    const subscribedRoutes = routes.filter((r) => r.isSubscribed || isManager || isDriver);
    if (subscribedRoutes.length === 0) return;

    const socket = createCampuslySocket();
    for (const r of subscribedRoutes) {
      socket.emit('transport:route:join', r.id);
    }

    socket.on(
      'transport:location',
      (payload: {
        routeId: string;
        latitude: number;
        longitude: number;
        etaMinutes: number | null;
        nextStop?: { name: string } | null;
        bus: { label: string };
        updatedAt: string;
      }) => {
        setLiveLocations((prev) => ({
          ...prev,
          [payload.routeId]: {
            latitude: payload.latitude,
            longitude: payload.longitude,
            etaMinutes: payload.etaMinutes,
            nextStopName: payload.nextStop?.name ?? null,
            busLabel: payload.bus.label,
            updatedAt: payload.updatedAt,
          },
        }));
      },
    );

    socket.on('transport:trip:ended', (payload: { routeId: string }) => {
      setLiveLocations((prev) => {
        const next = { ...prev };
        delete next[payload.routeId];
        return next;
      });
      invalidate();
    });

    return () => {
      for (const r of subscribedRoutes) {
        socket.emit('transport:route:leave', r.id);
      }
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, routes.length]);

  // Initialize Leaflet map
  useEffect(() => {
    if (tab !== 'routes' || !mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [28.545, 77.1926],
      zoom: 13,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [tab]);

  // Render stops + live bus marker on Leaflet map
  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map || !selectedRoute) return;

    layer.clearLayers();
    const coords: L.LatLngExpression[] = [];
    for (const stop of selectedRoute.stops) {
      coords.push([stop.latitude, stop.longitude]);
      L.circleMarker([stop.latitude, stop.longitude], {
        radius: 7,
        color: '#4f46e5',
        fillColor: '#6366f1',
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<strong>${stop.sequence}. ${stop.name}</strong><br/>+${stop.scheduledOffsetMin} min`,
        )
        .addTo(layer);
    }
    if (coords.length >= 2) {
      L.polyline(coords, { color: '#6366f1', weight: 3, dashArray: '6 6' }).addTo(layer);
      map.fitBounds(L.latLngBounds(coords), { padding: [30, 30] });
    }

    const live =
      liveLocations[selectedRoute.id] ??
      (selectedRoute.activeTrip?.lastLatitude && selectedRoute.activeTrip?.lastLongitude
        ? {
            latitude: selectedRoute.activeTrip.lastLatitude,
            longitude: selectedRoute.activeTrip.lastLongitude,
            etaMinutes: selectedRoute.activeTrip.etaMinutes ?? null,
            nextStopName: selectedRoute.activeTrip.nextStop?.name ?? null,
            busLabel: selectedRoute.activeTrip.bus?.label ?? 'Bus',
          }
        : null);

    if (live && (selectedRoute.isSubscribed || isManager || isDriver)) {
      L.circleMarker([live.latitude, live.longitude], {
        radius: 10,
        color: '#059669',
        fillColor: '#10b981',
        fillOpacity: 1,
      })
        .bindPopup(
          `<strong>${live.busLabel}</strong><br/>Next: ${live.nextStopName ?? 'N/A'} (ETA ${live.etaMinutes ?? '?'} min)`,
        )
        .addTo(layer);
    }
  }, [selectedRoute, liveLocations, isManager, isDriver]);

  const subscribeMut = useMutation({
    mutationFn: ({ routeId, subscribed }: { routeId: string; subscribed: boolean }) =>
      subscribed ? transportApi.unsubscribeRoute(routeId) : transportApi.subscribeRoute(routeId),
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Route subscription updated.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const applyPassMut = useMutation({
    mutationFn: transportApi.applyPass,
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Bus pass application submitted.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const reviewPassMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVE' | 'REJECT' }) =>
      transportApi.reviewPass(id, decision),
    onSuccess: (res) => {
      invalidate();
      setToast({
        type: 'success',
        message:
          res.status === 'WAITLISTED'
            ? `Added to waitlist (#${res.waitlistPosition}).`
            : `Pass ${res.status.toLowerCase()}.`,
      });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const startTripMut = useMutation({
    mutationFn: transportApi.startTrip,
    onSuccess: (trip) => {
      setBoardTripId(trip.id);
      invalidate();
      setToast({ type: 'success', message: 'Trip started! You can now share live GPS.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const endTripMut = useMutation({
    mutationFn: transportApi.endTrip,
    onSuccess: () => {
      setSharingGps(false);
      invalidate();
      setToast({ type: 'success', message: 'Trip ended and live tracking stopped.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const boardMut = useMutation({
    mutationFn: ({ tripId, token }: { tripId: string; token: string }) =>
      transportApi.boardPassenger(tripId, token),
    onSuccess: (res) => {
      setBoardToken('');
      invalidate();
      setToast({
        type: 'success',
        message: `${res.passenger.name} boarded (${res.boardedCount}/${res.capacity}).`,
      });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const activeDriverTrip = useMemo(
    () => (tripsQuery.data ?? []).find((t) => t.status === 'IN_PROGRESS') ?? null,
    [tripsQuery.data],
  );

  // Driver GPS sharing loop
  useEffect(() => {
    if (!sharingGps || !activeDriverTrip || !navigator.geolocation) return;
    const sendPos = (pos: GeolocationPosition) => {
      const speedKmh =
        typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
          ? pos.coords.speed * 3.6
          : undefined;
      void transportApi
        .updateLocation(activeDriverTrip.id, {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          speedKmh,
        })
        .catch(() => {});
    };
    navigator.geolocation.getCurrentPosition(sendPos, () => {});
    const timer = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(sendPos, () => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [sharingGps, activeDriverTrip]);

  // Camera QR scanner for boarding
  useEffect(() => {
    if (!cameraActive) return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
        const scan = () => {
          const video = videoRef.current;
          if (video && video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height);
            if (code?.data) {
              setBoardToken(code.data);
              setCameraActive(false);
              return;
            }
          }
          rafId = requestAnimationFrame(scan);
        };
        rafId = requestAnimationFrame(scan);
      })
      .catch(() => setCameraActive(false));

    return () => {
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraActive]);

  const handleApplyPass = (e: FormEvent) => {
    e.preventDefault();
    if (!passRouteObj) return;
    const stopId = passStopId || passRouteObj.stops[0]?.id;
    if (!stopId) return;
    applyPassMut.mutate({ routeId: passRouteObj.id, stopId, period: passPeriod });
  };

  const handleCreateRoute = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const stops = stopsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line, idx) => {
          const [name, latStr, lngStr, offsetStr] = line.split(',').map((s) => s.trim());
          return {
            name,
            sequence: idx + 1,
            latitude: Number(latStr),
            longitude: Number(lngStr),
            scheduledOffsetMin: Number(offsetStr) || 0,
          };
        });
      await transportApi.createRoute({ code: routeCode, name: routeName, stops });
      setRouteCode('');
      setRouteName('');
      invalidate();
      setToast({ type: 'success', message: 'Bus route created.' });
    } catch (err) {
      setToast({ type: 'error', message: extractApiErrorMessage(err) });
    }
  };

  const handleExportCsv = async () => {
    const blob = await transportApi.exportReportCsv();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'transport-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <Bus className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            College Bus Transport
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Routes, stop search, bus passes with QR boarding, and live OpenStreetMap tracking.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['routes', 'Routes & Live Map'],
              ['passes', 'Bus Passes'],
              ...(isDriver ? [['driver', 'Driver Console']] : []),
              ['incidents', 'Incidents'],
              ...(isManager ? [['manage', 'Manage & Reports']] : []),
            ] as Array<[TabKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                tab === key
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'routes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-1">
            <div className="relative">
              <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={stopSearch}
                onChange={(e) => setStopSearch(e.target.value)}
                placeholder="Which bus goes to my stop?"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-9 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-3">
              {routes.map((route) => (
                <div
                  key={route.id}
                  onClick={() => setSelectedRouteId(route.id)}
                  className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                    selectedRoute?.id === route.id
                      ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {route.code}
                      </span>
                      <h3 className="mt-1 font-semibold text-slate-900 dark:text-white">
                        {route.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        subscribeMut.mutate({ routeId: route.id, subscribed: route.isSubscribed });
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                        route.isSubscribed
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {route.isSubscribed ? 'Subscribed' : 'Subscribe'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {route.stops.length} stops • Capacity {route.approvedPassCount}/{route.capacity}
                  </p>
                  {route.activeTrip && (
                    <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <Navigation className="h-3 w-3" /> Trip in progress
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-2">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div ref={mapContainerRef} className="h-80 w-full" />
            </div>

            {selectedRoute && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {selectedRoute.code} — {selectedRoute.name}
                  </h2>
                  {!selectedRoute.isSubscribed && !isManager && !isDriver && (
                    <span className="text-xs text-amber-600 dark:text-amber-400">
                      Subscribe to view live bus location
                    </span>
                  )}
                </div>

                {(liveLocations[selectedRoute.id] || selectedRoute.activeTrip?.etaMinutes) && (
                  <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                    Live:{' '}
                    {liveLocations[selectedRoute.id]?.busLabel ??
                      selectedRoute.activeTrip?.bus?.label}{' '}
                    • Next stop:{' '}
                    <strong>
                      {liveLocations[selectedRoute.id]?.nextStopName ??
                        selectedRoute.activeTrip?.nextStop?.name ??
                        'En route'}
                    </strong>{' '}
                    (ETA ~
                    {liveLocations[selectedRoute.id]?.etaMinutes ??
                      selectedRoute.activeTrip?.etaMinutes ??
                      '?'}{' '}
                    min)
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase text-slate-500">
                      Ordered Stops
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {selectedRoute.stops.map((s) => (
                        <li
                          key={s.id}
                          className="flex items-center gap-2 text-slate-700 dark:text-slate-300"
                        >
                          <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                          <span>
                            {s.sequence}. {s.name}
                          </span>
                          <span className="ml-auto text-xs text-slate-400">
                            +{s.scheduledOffsetMin}m
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase text-slate-500">Timetable</h3>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {selectedRoute.schedules.map((sc) => (
                        <li
                          key={sc.id}
                          className="flex items-center justify-between text-slate-700 dark:text-slate-300"
                        >
                          <span>
                            {sc.dayOfWeek.slice(0, 3)} ({sc.shift})
                          </span>
                          <span className="font-medium">{sc.departureTime}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'passes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleApplyPass}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Apply for Bus Pass
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Route
              </label>
              <select
                value={passRouteObj?.id ?? ''}
                onChange={(e) => {
                  setPassRouteId(e.target.value);
                  setPassStopId('');
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Boarding Stop
              </label>
              <select
                value={passStopId || passRouteObj?.stops[0]?.id || ''}
                onChange={(e) => setPassStopId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {(passRouteObj?.stops ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Period
              </label>
              <select
                value={passPeriod}
                onChange={(e) => setPassPeriod(e.target.value as 'MONTHLY' | 'SEMESTER' | 'ANNUAL')}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="SEMESTER">Semester</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={applyPassMut.isPending}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              Submit Application
            </button>
            <Link
              to="/fees"
              className="block text-center text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Pay Bus Pass Fee in Fees Module →
            </Link>
          </form>

          <div className="lg:col-span-2">
            <DataTable<BusPass>
              data={passesQuery.data ?? []}
              isLoading={passesQuery.isLoading}
              rowKey={(p) => p.id}
              columns={[
                {
                  key: 'route',
                  header: 'Route & Stop',
                  render: (p) => (
                    <div>
                      <p className="font-medium">
                        {p.route.code} — {p.route.name}
                      </p>
                      <p className="text-xs text-slate-500">{p.stop.name}</p>
                    </div>
                  ),
                },
                { key: 'period', header: 'Period', render: (p) => p.period },
                {
                  key: 'status',
                  header: 'Status',
                  render: (p) => (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium dark:bg-slate-800">
                      {p.status}
                      {p.waitlistPosition ? ` (#${p.waitlistPosition})` : ''}
                    </span>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  render: (p) => (
                    <div className="flex flex-wrap gap-2">
                      {p.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const qr = await transportApi.getPassQr(p.id);
                            setQrModal({
                              qrDataUrl: qr.qrDataUrl,
                              token: qr.token,
                              routeName: qr.route.name,
                              stopName: qr.stop.name,
                              validUntil: qr.validUntil,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        >
                          <QrCode className="h-3.5 w-3.5" /> QR Pass
                        </button>
                      )}
                      {isManager && (p.status === 'PENDING' || p.status === 'WAITLISTED') && (
                        <>
                          <button
                            type="button"
                            onClick={() => reviewPassMut.mutate({ id: p.id, decision: 'APPROVE' })}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewPassMut.mutate({ id: p.id, decision: 'REJECT' })}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'driver' && isDriver && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Trip & Live GPS Control
            </h2>
            {activeDriverTrip ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <p className="font-semibold">
                    Active: {activeDriverTrip.route.code} ({activeDriverTrip.bus.label})
                  </p>
                  <p className="mt-1 text-xs">
                    Boarded: {activeDriverTrip._count?.boardingLogs ?? 0} /{' '}
                    {activeDriverTrip.bus.capacity}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setSharingGps((v) => !v)}
                    className={`rounded-xl px-4 py-2 text-sm font-medium text-white ${
                      sharingGps ? 'bg-amber-600' : 'bg-emerald-600'
                    }`}
                  >
                    {sharingGps ? 'Pause GPS Sharing' : 'Start Live GPS Sharing'}
                  </button>
                  <button
                    type="button"
                    onClick={() => endTripMut.mutate(activeDriverTrip.id)}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white"
                  >
                    End Trip
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <select
                  value={startRouteId || routes[0]?.id || ''}
                  onChange={(e) => setStartRouteId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </select>
                <select
                  value={startBusId || busesQuery.data?.[0]?.id || ''}
                  onChange={(e) => setStartBusId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {(busesQuery.data ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label} ({b.numberPlate})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    startTripMut.mutate({
                      routeId: startRouteId || routes[0]?.id || '',
                      busId: startBusId || busesQuery.data?.[0]?.id || '',
                    })
                  }
                  className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white"
                >
                  Start Trip
                </button>
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              QR Boarding Check
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCameraActive((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:text-slate-200"
              >
                <Camera className="h-4 w-4" /> {cameraActive ? 'Stop Camera' : 'Scan with Camera'}
              </button>
            </div>
            {cameraActive && <video ref={videoRef} className="w-full rounded-xl bg-black" />}
            <textarea
              rows={3}
              value={boardToken}
              onChange={(e) => setBoardToken(e.target.value)}
              placeholder="Paste QR pass token here..."
              className="w-full rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              disabled={!boardToken.trim() || !(boardTripId || activeDriverTrip?.id)}
              onClick={() =>
                boardMut.mutate({
                  tripId: boardTripId || activeDriverTrip?.id || '',
                  token: boardToken.trim(),
                })
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" /> Log Boarding
            </button>
          </div>
        </div>
      )}

      {tab === 'incidents' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await transportApi.createIncident({
                routeId: incRouteId || undefined,
                category: incCategory,
                title: incTitle,
                description: incDescription,
              });
              setIncTitle('');
              setIncDescription('');
              invalidate();
              setToast({ type: 'success', message: 'Incident reported.' });
            }}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Report Trip Incident
            </h2>
            <select
              value={incCategory}
              onChange={(e) => setIncCategory(e.target.value as typeof incCategory)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="LATE">Late Bus</option>
              <option value="UNSAFE_DRIVING">Unsafe Driving</option>
              <option value="CLEANLINESS">Cleanliness</option>
              <option value="OTHER">Other</option>
            </select>
            <select
              value={incRouteId}
              onChange={(e) => setIncRouteId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Select Route (optional)</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
            <input
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Short title"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <textarea
              required
              rows={3}
              value={incDescription}
              onChange={(e) => setIncDescription(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              Submit Report
            </button>
          </form>

          <div className="lg:col-span-2">
            <DataTable
              data={incidentsQuery.data ?? []}
              isLoading={incidentsQuery.isLoading}
              rowKey={(i) => i.id}
              columns={[
                { key: 'cat', header: 'Category', render: (i) => i.category },
                {
                  key: 'title',
                  header: 'Details',
                  render: (i) => (
                    <div>
                      <p className="font-medium">{i.title}</p>
                      <p className="text-xs text-slate-500">{i.description}</p>
                    </div>
                  ),
                },
                { key: 'status', header: 'Status', render: (i) => i.status },
                ...(isManager
                  ? [
                      {
                        key: 'act',
                        header: 'Review',
                        render: (i: { id: string; status: string }) =>
                          i.status === 'OPEN' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await transportApi.reviewIncident(i.id, 'RESOLVED', 'Reviewed');
                                invalidate();
                              }}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs text-white"
                            >
                              Resolve
                            </button>
                          ) : null,
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'manage' && isManager && (
        <div className="space-y-6">
          {reportQuery.data && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">Total Trips</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {reportQuery.data.totalTrips}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">On-Time Rate</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600">
                  {reportQuery.data.onTimeRate}%
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">Approved Passes</p>
                <p className="mt-1 text-2xl font-bold text-indigo-600">
                  {reportQuery.data.passCounts.APPROVED ?? 0}
                </p>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <p className="text-xs text-slate-500">Open Incidents</p>
                  <p className="mt-1 text-2xl font-bold text-amber-600">
                    {reportQuery.data.openIncidents}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium dark:border-slate-700 dark:text-slate-200"
                >
                  <Download className="h-4 w-4" /> CSV
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateRoute}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="font-semibold text-slate-900 dark:text-white">Create Route</h3>
              <input
                required
                value={routeCode}
                onChange={(e) => setRouteCode(e.target.value)}
                placeholder="Code (e.g. R-EAST)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                required
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                placeholder="Route Name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <textarea
                rows={3}
                value={stopsText}
                onChange={(e) => setStopsText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white"
              >
                Add Route
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await transportApi.createBus({
                  numberPlate: busPlate,
                  label: busLabel,
                  capacity: busCapacity,
                });
                setBusPlate('');
                setBusLabel('');
                invalidate();
                setToast({ type: 'success', message: 'Bus added.' });
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="font-semibold text-slate-900 dark:text-white">Add Bus</h3>
              <input
                required
                value={busPlate}
                onChange={(e) => setBusPlate(e.target.value)}
                placeholder="Number Plate"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                required
                value={busLabel}
                onChange={(e) => setBusLabel(e.target.value)}
                placeholder="Label (e.g. Bus 03)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="number"
                min={1}
                value={busCapacity}
                onChange={(e) => setBusCapacity(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white"
              >
                Save Bus
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await transportApi.sendAnnouncement({
                  routeId: annRouteId || undefined,
                  category: annCategory,
                  title: annTitle,
                  body: annBody,
                });
                setAnnTitle('');
                setAnnBody('');
                setToast({ type: 'success', message: 'Subscribers notified.' });
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="font-semibold text-slate-900 dark:text-white">Send Route Alert</h3>
              <select
                value={annCategory}
                onChange={(e) => setAnnCategory(e.target.value as typeof annCategory)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="DELAY">Delay</option>
                <option value="ROUTE_CHANGE">Route Change</option>
                <option value="CANCELLATION">Cancellation</option>
              </select>
              <select
                value={annRouteId}
                onChange={(e) => setAnnRouteId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Subscribed Routes</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </select>
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Alert Title"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <textarea
                required
                rows={2}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Alert message..."
                className="w-full rounded-xl border border-slate-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-amber-600 py-2 text-sm font-medium text-white"
              >
                Notify Subscribers
              </button>
            </form>
          </div>
        </div>
      )}

      <FormModal
        open={Boolean(qrModal)}
        title="Signed Bus Pass QR"
        subtitle={qrModal ? `${qrModal.routeName} • ${qrModal.stopName}` : undefined}
        onClose={() => setQrModal(null)}
      >
        {qrModal && (
          <div className="flex flex-col items-center space-y-3 text-center">
            <img src={qrModal.qrDataUrl} alt="Bus Pass QR" className="h-56 w-56 rounded-xl" />
            <p className="text-xs text-slate-500">
              Valid until: {new Date(qrModal.validUntil).toLocaleDateString()}
            </p>
            <code className="w-full break-all rounded-lg bg-slate-100 p-2 text-[10px] dark:bg-slate-800">
              {qrModal.token}
            </code>
          </div>
        )}
      </FormModal>
    </div>
  );
}
