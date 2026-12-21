export type BasemapId =
  | 'carto-voyager'
  | 'carto-positron'
  | 'carto-dark'
  | 'esri-satellite'
  | 'esri-hybrid'
  | 'osm-standard'
  | 'opentopo';

export interface BasemapDefinition {
  id: BasemapId;
  label: string;
  description: string;
  url: string;
  overlayUrl?: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom: number;
  requiresCartoKey: boolean;
}

export function getCartoApiKey(): string {
  return (import.meta.env.VITE_CARTO_API_KEY || '').trim();
}

export function getBasemapCatalog(): BasemapDefinition[] {
  const key = getCartoApiKey();
  const keyParam = key ? `?key=${encodeURIComponent(key)}` : '';

  return [
    {
      id: 'carto-voyager',
      label: 'CARTO Voyager',
      description: 'Balanced operational street, district, and landmark map',
      url: `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png${keyParam}`,
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 20,
      maxNativeZoom: 19,
      requiresCartoKey: true,
    },
    {
      id: 'carto-positron',
      label: 'CARTO Positron (Light)',
      description: 'Low-noise neutral intelligence canvas for case overlays',
      url: `https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png${keyParam}`,
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 20,
      maxNativeZoom: 19,
      requiresCartoKey: true,
    },
    {
      id: 'carto-dark',
      label: 'CARTO Dark Matter',
      description: 'High-contrast dark command-centre tactical canvas',
      url: `https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png${keyParam}`,
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      maxZoom: 20,
      maxNativeZoom: 19,
      requiresCartoKey: true,
    },
    {
      id: 'esri-hybrid',
      label: 'Satellite Hybrid (Esri + CARTO Labels)',
      description: 'Aerial satellite imagery with crisp CARTO road and town labels',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      overlayUrl: `https://basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}.png${keyParam}`,
      attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics &copy; CARTO Labels',
      maxZoom: 20,
      maxNativeZoom: 16,
      requiresCartoKey: true,
    },
    {
      id: 'esri-satellite',
      label: 'Satellite Imagery (Esri)',
      description: 'High-resolution aerial imagery for compounds, borders, and sites',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
      maxZoom: 20,
      maxNativeZoom: 16,
      requiresCartoKey: false,
    },
    {
      id: 'osm-standard',
      label: 'OpenStreetMap (Detailed Streets)',
      description: 'Detailed community street network, buildings, and POIs',
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 20,
      maxNativeZoom: 18,
      requiresCartoKey: false,
    },
    {
      id: 'opentopo',
      label: 'Topographic (Terrain)',
      description: 'Elevation contours and road corridors for rural & missing-person searches',
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      attribution: 'Map data: &copy; OpenStreetMap contributors, SRTM | Style: &copy; OpenTopoMap',
      maxZoom: 19,
      maxNativeZoom: 15,
      requiresCartoKey: false,
    },
  ];
}

export const ZAMBIA_DEFAULT_CENTER: [number, number] = [-15.4167, 28.2833]; // Lusaka
