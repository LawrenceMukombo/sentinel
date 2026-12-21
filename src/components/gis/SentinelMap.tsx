import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  CircleDot,
  Compass,
  Crosshair,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Ruler,
  Scan,
  Trash2,
} from 'lucide-react';
import {
  type BasemapId,
  getBasemapCatalog,
  getCartoApiKey,
  ZAMBIA_DEFAULT_CENTER,
} from '../../services/gisConfig';
import {
  type HdxFeatureCollection,
  loadAllHdxWards,
  loadHdxDistricts,
  loadHdxProvinces,
  loadHdxWardsForProvince,
} from '../../services/hdxGeoJsonLoader';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  label: string;
  subtitle?: string;
  badge?: string;
  color?: string;
  radiusMeters?: number;
  onSelect?: () => void;
}

interface SentinelMapProps {
  markers: MapMarkerItem[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  defaultBasemap?: BasemapId;
  pickerMode?: boolean;
  onPickCoordinates?: (lat: number, lng: number) => void;
  /** Strict spatial drilldown isolation: hides all unselected boundaries & auto-zooms to selection */
  selectedProvince?: string;
  selectedDistrict?: string;
  selectedWard?: string;
  showAdminLayersDefault?: boolean;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

export const SentinelMap: React.FC<SentinelMapProps> = ({
  markers,
  center = ZAMBIA_DEFAULT_CENTER,
  zoom = 6,
  heightClass = 'h-[360px]',
  defaultBasemap = 'carto-voyager',
  pickerMode = false,
  onPickCoordinates,
  selectedProvince,
  selectedDistrict,
  selectedWard,
  showAdminLayersDefault = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.TileLayer | null>(null);
  const adminBoundariesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const measureLayerRef = useRef<L.LayerGroup | null>(null);
  const userLocationLayerRef = useRef<L.LayerGroup | null>(null);

  const basemaps = useMemo(() => getBasemapCatalog(), []);
  const hasCartoKey = Boolean(getCartoApiKey());

  const [activeBasemapId, setActiveBasemapId] = useState<BasemapId>(defaultBasemap);
  const [tileError, setTileError] = useState<string | null>(null);
  const [showBuffers, setShowBuffers] = useState<boolean>(true);
  const [showProvinces, setShowProvinces] = useState<boolean>(showAdminLayersDefault);
  const [showDistricts, setShowDistricts] = useState<boolean>(showAdminLayersDefault);
  const [showWards, setShowWards] = useState<boolean>(showAdminLayersDefault);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measurePoints, setMeasurePoints] = useState<Array<[number, number]>>([]);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(zoom);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  const activeBasemap = basemaps.find((b) => b.id === activeBasemapId) ?? basemaps[0];

  // Compute total geodesic distance for ruler points
  const measuredDistanceMeters = useMemo(() => {
    if (measurePoints.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < measurePoints.length; i++) {
      total += L.latLng(measurePoints[i - 1]).distanceTo(L.latLng(measurePoints[i]));
    }
    return total;
  }, [measurePoints]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
      scrollWheelZoom: true,
      preferCanvas: true,
    });

    L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);

    adminBoundariesLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    measureLayerRef.current = L.layerGroup().addTo(map);
    userLocationLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });
    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      adminBoundariesLayerRef.current = null;
      markersLayerRef.current = null;
      measureLayerRef.current = null;
      userLocationLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Invalidate map size when expanding/collapsing fullscreen
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(t);
  }, [isExpanded]);

  // Update map view when center/zoom props change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(center, zoom, { animate: true });
    setCurrentZoom(zoom);
  }, [center[0], center[1], zoom]);

  // Swap tile layer (+ optional labels overlay) whenever activeBasemap changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    if (overlayLayerRef.current) {
      map.removeLayer(overlayLayerRef.current);
      overlayLayerRef.current = null;
    }

    setTileError(null);
    let errorCount = 0;

    // Crucial fix: maxNativeZoom prevents Esri/Topo from returning "Map data not yet available" at deep zooms
    const layer = L.tileLayer(activeBasemap.url, {
      attribution: activeBasemap.attribution,
      maxZoom: activeBasemap.maxZoom,
      maxNativeZoom: activeBasemap.maxNativeZoom,
    });

    layer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 3) {
        setTileError(
          `Map tiles from ${activeBasemap.label} could not be loaded (network offline, rate limit, or provider auth issue). Switch basemap above.`
        );
      }
    });

    layer.addTo(map);
    tileLayerRef.current = layer;

    if (activeBasemap.overlayUrl) {
      const overlay = L.tileLayer(activeBasemap.overlayUrl, {
        maxZoom: activeBasemap.maxZoom,
        maxNativeZoom: 19,
        pane: 'overlayPane',
      });
      overlay.addTo(map);
      overlayLayerRef.current = overlay;
    }
  }, [activeBasemap]);

  // Handle click events (Measure Ruler Mode OR Picker Mode)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handler = (e: L.LeafletMouseEvent) => {
      if (measureMode) {
        setMeasurePoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
        return;
      }
      if (pickerMode && onPickCoordinates) {
        onPickCoordinates(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [measureMode, pickerMode, onPickCoordinates]);

  // Render REAL HDX Provincial (10), District (116), and Ward (1,853) Shapefiles with strict isolation
  useEffect(() => {
    const map = mapRef.current;
    const group = adminBoundariesLayerRef.current;
    if (!map || !group) return;

    let cancelled = false;

    async function renderBoundaries() {
      if (!map || !group) return;
      group.clearLayers();
      let focusBounds: L.LatLngBounds | null = null;

      try {
        // 1. Official HDX Provinces (ADM1)
        if (showProvinces) {
          const provData: HdxFeatureCollection = await loadHdxProvinces();
          if (cancelled) return;
          const provFeatures = selectedProvince
            ? provData.features.filter((f) => f.properties.name === selectedProvince)
            : provData.features;

          if (provFeatures.length > 0) {
            const provLayer = L.geoJSON(
              { type: 'FeatureCollection', features: provFeatures } as unknown as GeoJSON.FeatureCollection,
              {
                style: {
                  color: '#0b1f3a',
                  weight: selectedProvince ? 2.8 : 1.6,
                  fillColor: '#00338d',
                  fillOpacity: selectedProvince ? 0.07 : 0.03,
                },
                onEachFeature: (feature, layer) => {
                  const p = feature.properties;
                  layer.bindTooltip(
                    `Province: ${p?.name ?? ''} (${p?.pcode ?? ''})${p?.areaSqKm ? ` · ${p.areaSqKm.toLocaleString()} km²` : ''}`,
                    { sticky: true }
                  );
                },
              }
            );
            provLayer.addTo(group);
            if (selectedProvince && !selectedDistrict && !selectedWard) {
              focusBounds = provLayer.getBounds();
            }
          }
        }

        // 2. Official HDX Districts (ADM2 — all 116 districts)
        if (showDistricts) {
          const distData: HdxFeatureCollection = await loadHdxDistricts();
          if (cancelled) return;
          const distFeatures = distData.features.filter((f) => {
            if (selectedDistrict) {
              return (
                f.properties.name === selectedDistrict &&
                (!selectedProvince || f.properties.province === selectedProvince)
              );
            }
            if (selectedProvince) return f.properties.province === selectedProvince;
            return true;
          });

          if (distFeatures.length > 0) {
            const distLayer = L.geoJSON(
              { type: 'FeatureCollection', features: distFeatures } as unknown as GeoJSON.FeatureCollection,
              {
                style: {
                  color: '#147a3d',
                  weight: selectedDistrict ? 2.6 : 1.2,
                  dashArray: selectedDistrict ? undefined : '4, 3',
                  fillColor: '#147a3d',
                  fillOpacity: selectedDistrict ? 0.1 : 0.04,
                },
                onEachFeature: (feature, layer) => {
                  const p = feature.properties;
                  layer.bindTooltip(
                    `District: ${p?.name ?? ''} (${p?.province ?? ''})`,
                    { sticky: true }
                  );
                },
              }
            );
            distLayer.addTo(group);
            if (selectedDistrict && !selectedWard) {
              focusBounds = distLayer.getBounds();
            }
          }
        }

        // 3. Official HDX Wards (ADM4 — all 1,853 wards nationally, or strictly isolated to selected province/district/ward)
        if (showWards) {
          const wardData: HdxFeatureCollection = selectedProvince
            ? await loadHdxWardsForProvince(selectedProvince)
            : await loadAllHdxWards();
          if (cancelled) return;
          const wardFeatures = wardData.features.filter((f) => {
            if (selectedWard) {
              return (
                f.properties.name === selectedWard &&
                (!selectedDistrict || f.properties.district === selectedDistrict)
              );
            }
            if (selectedDistrict) return f.properties.district === selectedDistrict;
            if (selectedProvince) return f.properties.province === selectedProvince;
            return true;
          });

          if (wardFeatures.length > 0) {
            const wardLayer = L.geoJSON(
              { type: 'FeatureCollection', features: wardFeatures } as unknown as GeoJSON.FeatureCollection,
              {
                style: {
                  color: '#b45309',
                  weight: selectedWard ? 2.8 : selectedProvince ? 1.4 : 0.85,
                  fillColor: '#d4a017',
                  fillOpacity: selectedWard ? 0.22 : selectedProvince ? 0.08 : 0.04,
                },
                onEachFeature: (feature, layer) => {
                  const p = feature.properties;
                  layer.bindTooltip(
                    `Ward: ${p?.name ?? ''} · ${p?.district ?? ''} (${p?.pcode ?? ''})`,
                    { sticky: true }
                  );
                },
              }
            );
            wardLayer.addTo(group);
            if (selectedWard) {
              focusBounds = wardLayer.getBounds();
            }
          }
        }

        if (!cancelled && focusBounds && focusBounds.isValid()) {
          map.fitBounds(focusBounds, {
            padding: [34, 34],
            maxZoom: selectedWard ? 14 : selectedDistrict ? 11 : 8,
          });
        }
      } catch {
        // Keep map operational even if GeoJSON fetch fails offline
      }
    }

    void renderBoundaries();

    return () => {
      cancelled = true;
    };
  }, [showProvinces, showDistricts, showWards, selectedProvince, selectedDistrict, selectedWard]);

  // Render measurement polyline & points
  useEffect(() => {
    const group = measureLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (measurePoints.length >= 2) {
      L.polyline(measurePoints, {
        color: '#0b6e82',
        weight: 3,
        dashArray: '6, 5',
      }).addTo(group);
    }

    measurePoints.forEach((pt, idx) => {
      L.circleMarker(pt, {
        radius: 5,
        color: '#ffffff',
        weight: 2,
        fillColor: '#0b6e82',
        fillOpacity: 1,
      })
        .bindTooltip(`Pt ${idx + 1}`, { direction: 'top', offset: [0, -6] })
        .addTo(group);
    });
  }, [measurePoints]);

  // Render incident markers & optional tactical radius buffers
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;

    group.clearLayers();

    markers.forEach((m) => {
      const color = m.color || '#0b6e82';

      if (showBuffers && m.radiusMeters && m.radiusMeters > 0) {
        L.circle([m.lat, m.lng], {
          radius: m.radiusMeters,
          color,
          fillColor: color,
          fillOpacity: 0.14,
          weight: 1.5,
        }).addTo(group);
      }

      const circleMarker = L.circleMarker([m.lat, m.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      const popupContent = document.createElement('div');
      popupContent.className = 'text-[12px] leading-snug';

      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-weight:600;color:#102033;margin-bottom:2px;';
      titleEl.textContent = m.label;
      popupContent.appendChild(titleEl);

      if (m.subtitle) {
        const subEl = document.createElement('div');
        subEl.style.cssText = 'color:#43556a;margin-bottom:4px;';
        subEl.textContent = m.subtitle;
        popupContent.appendChild(subEl);
      }

      const coordEl = document.createElement('div');
      coordEl.style.cssText = 'font-family:monospace;font-size:11px;color:#5d7087;';
      coordEl.textContent = `${m.lat.toFixed(4)}, ${m.lng.toFixed(4)}`;
      popupContent.appendChild(coordEl);

      if (m.onSelect) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Open Case Workspace';
        btn.style.cssText =
          'margin-top:6px;padding:4px 8px;border-radius:4px;background:#0b6e82;color:#fff;font-size:11px;font-weight:500;border:none;cursor:pointer;';
        btn.onclick = () => m.onSelect?.();
        popupContent.appendChild(btn);
      }

      circleMarker.bindPopup(popupContent);
      circleMarker.addTo(group);
    });
  }, [markers, showBuffers]);

  const handleFitAllMarkers = () => {
    const map = mapRef.current;
    if (!map || markers.length === 0) return;
    if (markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], 13, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  };

  const handleResetView = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(ZAMBIA_DEFAULT_CENTER, 6, { animate: true });
  };

  const handleLocateMe = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatusMsg('Browser geolocation unavailable.');
      return;
    }
    setGpsStatusMsg('Locating officer GPS…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const map = mapRef.current;
        const layer = userLocationLayerRef.current;
        if (map && layer) {
          layer.clearLayers();
          L.circle([lat, lng], {
            radius: Math.min(pos.coords.accuracy, 500),
            color: '#1e40af',
            fillColor: '#3b82f6',
            fillOpacity: 0.15,
            weight: 1,
          }).addTo(layer);
          L.circleMarker([lat, lng], {
            radius: 7,
            color: '#ffffff',
            weight: 2.5,
            fillColor: '#1e40af',
            fillOpacity: 1,
          })
            .bindPopup(`Officer GPS Position<br/>${lat.toFixed(5)}, ${lng.toFixed(5)} (±${Math.round(pos.coords.accuracy)}m)`)
            .addTo(layer);
          map.setView([lat, lng], 14, { animate: true });
        }
        setGpsStatusMsg(`GPS Locked (±${Math.round(pos.coords.accuracy)}m)`);
        window.setTimeout(() => setGpsStatusMsg(null), 4000);
      },
      () => {
        setGpsStatusMsg('GPS permission denied or unavailable.');
        window.setTimeout(() => setGpsStatusMsg(null), 4000);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  return (
    <div
      className={`overflow-hidden rounded-lg border border-[#d6dfe8] bg-white ${
        isExpanded ? 'fixed inset-4 z-50 flex flex-col shadow-2xl' : ''
      }`}
    >
      {/* Top Map Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf3] bg-[#f8fafc] px-3 py-2 text-[12px]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[#102033]">
            <Layers className="h-3.5 w-3.5 text-[#0b6e82]" />
            <select
              aria-label="Select GIS basemap provider"
              value={activeBasemapId}
              onChange={(e) => setActiveBasemapId(e.target.value as BasemapId)}
              className="rounded border border-[#b4c2d1] bg-white px-2 py-1 text-[12px] font-medium text-[#102033]"
            >
              {basemaps.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          {/* Operational GIS Controls */}
          <div className="flex flex-wrap items-center gap-1">
            {markers.length > 0 && (
              <button
                type="button"
                onClick={handleFitAllMarkers}
                title="Fit map to all plotted incidents"
                className="inline-flex items-center gap-1 rounded border border-[#d6dfe8] bg-white px-2 py-1 text-[11px] font-medium text-[#102033] hover:border-[#0b6e82] hover:text-[#0b6e82]"
              >
                <Scan className="h-3.5 w-3.5" /> Fit All
              </button>
            )}

            <button
              type="button"
              onClick={handleResetView}
              title="Reset to Zambia national overview"
              className="inline-flex items-center gap-1 rounded border border-[#d6dfe8] bg-white px-2 py-1 text-[11px] font-medium text-[#102033] hover:border-[#0b6e82] hover:text-[#0b6e82]"
            >
              <Compass className="h-3.5 w-3.5" /> Zambia
            </button>

            <button
              type="button"
              onClick={handleLocateMe}
              title="Center on my verified GPS position"
              className="inline-flex items-center gap-1 rounded border border-[#d6dfe8] bg-white px-2 py-1 text-[11px] font-medium text-[#102033] hover:border-[#0b6e82] hover:text-[#0b6e82]"
            >
              <Crosshair className="h-3.5 w-3.5" /> My GPS
            </button>

            <button
              type="button"
              onClick={() => setShowProvinces((v) => !v)}
              title="Toggle Provincial boundary shapefiles"
              className={`rounded border px-2 py-1 text-[11px] font-medium ${
                showProvinces
                  ? 'border-[#0b1f3a] bg-[#0b1f3a] text-white'
                  : 'border-[#d6dfe8] bg-white text-[#43556a]'
              }`}
            >
              Provinces
            </button>

            <button
              type="button"
              onClick={() => setShowDistricts((v) => !v)}
              title="Toggle District boundary shapefiles"
              className={`rounded border px-2 py-1 text-[11px] font-medium ${
                showDistricts
                  ? 'border-[#147a3d] bg-[#147a3d] text-white'
                  : 'border-[#d6dfe8] bg-white text-[#43556a]'
              }`}
            >
              Districts
            </button>

            <button
              type="button"
              onClick={() => setShowWards((v) => !v)}
              title="Toggle Ward boundary shapefiles"
              className={`rounded border px-2 py-1 text-[11px] font-medium ${
                showWards
                  ? 'border-[#c59300] bg-[#c59300] text-[#0b1f3a]'
                  : 'border-[#d6dfe8] bg-white text-[#43556a]'
              }`}
            >
              Wards
            </button>

            <button
              type="button"
              onClick={() => setShowBuffers((v) => !v)}
              title="Toggle incident radius buffers"
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                showBuffers
                  ? 'border-[#9bd0dc] bg-[#e6f4f7] text-[#085869]'
                  : 'border-[#d6dfe8] bg-white text-[#43556a]'
              }`}
            >
              <CircleDot className="h-3.5 w-3.5" /> Buffers
            </button>

            <button
              type="button"
              onClick={() => {
                setMeasureMode((v) => !v);
                if (measureMode) setMeasurePoints([]);
              }}
              title="Measure geodesic distance between points"
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                measureMode
                  ? 'border-[#0b6e82] bg-[#0b6e82] text-white'
                  : 'border-[#d6dfe8] bg-white text-[#102033] hover:border-[#0b6e82]'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" /> {measureMode ? 'Measuring…' : 'Measure'}
            </button>

            {measurePoints.length > 0 && (
              <button
                type="button"
                onClick={() => setMeasurePoints([])}
                title="Clear distance measurement"
                className="inline-flex items-center gap-1 rounded border border-[#f5b8b8] bg-[#fef2f2] px-2 py-1 text-[11px] font-medium text-[#991b1b]"
              >
                <Trash2 className="h-3 w-3" /> {formatDistance(measuredDistanceMeters)}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#5d7087]">
          {pickerMode && !measureMode && (
            <span className="inline-flex items-center gap-1 rounded bg-[#e6f4f7] px-2 py-0.5 font-medium text-[#085869]">
              <MapPin className="h-3 w-3" /> Click map to pin
            </span>
          )}
          {gpsStatusMsg && <span className="font-medium text-[#0b6e82]">{gpsStatusMsg}</span>}
          {activeBasemap.requiresCartoKey && !hasCartoKey && (
            <span className="inline-flex items-center gap-1 rounded bg-[#fef9eb] px-2 py-0.5 font-medium text-[#92400e]">
              <AlertTriangle className="h-3 w-3" /> CARTO key missing
            </span>
          )}
          {activeBasemap.requiresCartoKey && hasCartoKey && (
            <span className="font-mono text-[10px] text-[#166534]">CARTO Auth</span>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            title={isExpanded ? 'Exit fullscreen map' : 'Expand map fullscreen'}
            className="rounded border border-[#d6dfe8] bg-white p-1 text-[#102033] hover:border-[#0b6e82] hover:text-[#0b6e82]"
          >
            {isExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {tileError && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-[#f5d08a] bg-[#fef9eb] px-3 py-2 text-[12px] text-[#92400e]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{tileError}</span>
        </div>
      )}

      {/* Map Canvas */}
      <div
        ref={containerRef}
        className={`w-full z-0 ${isExpanded ? 'flex-1 min-h-0' : heightClass} ${
          measureMode ? 'cursor-crosshair' : ''
        }`}
      />

      {/* Bottom Live Coordinate & Telemetry Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5ecf3] bg-[#f8fafc] px-3 py-1 text-[11px] text-[#5d7087]">
        <span className="font-mono">
          {cursorCoords
            ? `Cursor: ${cursorCoords.lat.toFixed(5)}, ${cursorCoords.lng.toFixed(5)}`
            : 'Move cursor over map for coordinates'}
        </span>
        <div className="flex items-center gap-3 font-mono">
          {measureMode && (
            <span className="font-semibold text-[#0b6e82]">
              Ruler Active ({measurePoints.length} pt{measurePoints.length === 1 ? '' : 's'} ·{' '}
              {formatDistance(measuredDistanceMeters)})
            </span>
          )}
          <span>Zoom: {currentZoom} / {activeBasemap.maxZoom} (Native ≤ {activeBasemap.maxNativeZoom})</span>
        </div>
      </div>
    </div>
  );
};
