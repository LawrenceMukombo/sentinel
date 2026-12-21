/**
 * Official HDX COD-AB-ZMB Administrative Boundary Loader & Spatial Geometry Helpers
 * Source: Humanitarian Data Exchange (HDX) — Zambia Subnational Administrative Boundaries
 *  - 10 Provinces (ADM1)
 *  - 116 Districts (ADM2)
 *  - 1,853 Wards (ADM4, loaded on-demand per Province for instant browser performance)
 */

export interface HdxAdminProperties {
  pcode: string;
  name: string;
  shortName?: string;
  level: 'province' | 'district' | 'ward';
  province: string;
  district?: string;
  constituency?: string;
  areaSqKm?: number;
}

export interface HdxAdminFeature {
  type: 'Feature';
  properties: HdxAdminProperties;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface HdxFeatureCollection {
  type: 'FeatureCollection';
  source?: string;
  features: HdxAdminFeature[];
}

let provincesCache: HdxFeatureCollection | null = null;
let districtsCache: HdxFeatureCollection | null = null;
let allWardsCache: HdxFeatureCollection | null = null;
const wardsCache = new Map<string, HdxFeatureCollection>();

const ALL_PROVINCE_SLUGS = [
  'central-province',
  'copperbelt-province',
  'eastern-province',
  'luapula-province',
  'lusaka-province',
  'muchinga-province',
  'north-western-province',
  'northern-province',
  'southern-province',
  'western-province',
];

function slugifyProvince(provinceName: string): string {
  return provinceName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function loadHdxProvinces(): Promise<HdxFeatureCollection> {
  if (provincesCache) return provincesCache;
  const res = await fetch('/geojson/zmb_provinces.geojson');
  if (!res.ok) throw new Error(`Failed to load HDX Provinces (${res.status})`);
  provincesCache = (await res.json()) as HdxFeatureCollection;
  return provincesCache;
}

export async function loadHdxDistricts(): Promise<HdxFeatureCollection> {
  if (districtsCache) return districtsCache;
  const res = await fetch('/geojson/zmb_districts.geojson');
  if (!res.ok) throw new Error(`Failed to load HDX Districts (${res.status})`);
  districtsCache = (await res.json()) as HdxFeatureCollection;
  return districtsCache;
}

export async function loadHdxWardsForProvince(provinceName: string): Promise<HdxFeatureCollection> {
  const key = slugifyProvince(provinceName);
  const existing = wardsCache.get(key);
  if (existing) return existing;
  const res = await fetch(`/geojson/wards/${key}.geojson`);
  if (!res.ok) {
    return { type: 'FeatureCollection', features: [] };
  }
  const data = (await res.json()) as HdxFeatureCollection;
  wardsCache.set(key, data);
  return data;
}

export async function loadAllHdxWards(): Promise<HdxFeatureCollection> {
  if (allWardsCache) return allWardsCache;
  const collections = await Promise.all(
    ALL_PROVINCE_SLUGS.map(async (slug) => {
      const cached = wardsCache.get(slug);
      if (cached) return cached;
      const res = await fetch(`/geojson/wards/${slug}.geojson`);
      if (!res.ok) return { type: 'FeatureCollection' as const, features: [] };
      const data = (await res.json()) as HdxFeatureCollection;
      wardsCache.set(slug, data);
      return data;
    })
  );
  allWardsCache = {
    type: 'FeatureCollection',
    source: 'HDX COD-AB-ZMB (All 1,853 Wards)',
    features: collections.flatMap((c) => c.features),
  };
  return allWardsCache;
}

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lng: number, lat: number, rings: number[][][]): boolean {
  if (!rings.length || !pointInRing(lng, lat, rings[0])) return false;
  // Exclude holes
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(lng, lat, rings[i])) return false;
  }
  return true;
}

/**
 * Exact ray-casting point-in-polygon test for real HDX Polygon & MultiPolygon features.
 */
export function isPointInsideHdxFeature(lat: number, lng: number, feature: HdxAdminFeature): boolean {
  if (feature.geometry.type === 'Polygon') {
    return pointInPolygonCoords(lng, lat, feature.geometry.coordinates as number[][][]);
  }
  if (feature.geometry.type === 'MultiPolygon') {
    const polys = feature.geometry.coordinates as number[][][][];
    return polys.some((poly) => pointInPolygonCoords(lng, lat, poly));
  }
  return false;
}
