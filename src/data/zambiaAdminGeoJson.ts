/**
 * Zambia Administrative Boundary GeoJSON Shapefiles (Simplified Operational Polygons)
 * Levels:
 *  - Level 1: All 10 Provinces of Zambia
 *  - Level 2: Operational Districts mapped to Provinces
 *  - Level 3: Operational Wards mapped to Districts
 * Coordinates are [lng, lat] per RFC 7946 GeoJSON specification.
 */

export interface AdminPolygonFeature {
  type: 'Feature';
  properties: {
    id: string;
    name: string;
    level: 'province' | 'district' | 'ward';
    province: string;
    district?: string;
    code: string;
  };
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

export interface AdminFeatureCollection {
  type: 'FeatureCollection';
  features: AdminPolygonFeature[];
}

function makeRectPoly(lat: number, lng: number, dLat: number, dLng: number): number[][][] {
  // Creates a slightly organic 8-vertex operational boundary polygon around center
  return [
    [
      [lng - dLng, lat + dLat * 0.85],
      [lng - dLng * 0.3, lat + dLat],
      [lng + dLng * 0.65, lat + dLat * 0.92],
      [lng + dLng, lat + dLat * 0.2],
      [lng + dLng * 0.88, lat - dLat * 0.85],
      [lng + dLng * 0.15, lat - dLat],
      [lng - dLng * 0.78, lat - dLat * 0.88],
      [lng - dLng, lat - dLat * 0.15],
      [lng - dLng, lat + dLat * 0.85],
    ],
  ];
}

export const ZAMBIA_PROVINCES_GEOJSON: AdminFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { id: 'prov-lsk', name: 'Lusaka Province', level: 'province', province: 'Lusaka Province', code: 'ZM-09' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[27.75, -15.10], [28.60, -14.95], [29.85, -15.05], [30.40, -15.55], [29.55, -15.95], [28.75, -16.12], [28.10, -15.85], [27.70, -15.45], [27.75, -15.10]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-cb', name: 'Copperbelt Province', level: 'province', province: 'Copperbelt Province', code: 'ZM-08' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[27.05, -12.25], [28.15, -12.15], [28.95, -12.60], [29.05, -13.35], [28.40, -13.80], [27.45, -13.60], [26.95, -12.95], [27.05, -12.25]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-sp', name: 'Southern Province', level: 'province', province: 'Southern Province', code: 'ZM-07' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[25.15, -16.10], [26.80, -15.70], [28.65, -15.95], [28.90, -16.60], [27.50, -17.65], [25.60, -18.05], [24.95, -17.40], [25.15, -16.10]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-cp', name: 'Central Province', level: 'province', province: 'Central Province', code: 'ZM-02' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[26.15, -13.85], [27.80, -13.65], [29.60, -13.45], [30.85, -13.95], [30.20, -14.95], [28.40, -15.05], [26.70, -15.30], [25.95, -14.65], [26.15, -13.85]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-ep', name: 'Eastern Province', level: 'province', province: 'Eastern Province', code: 'ZM-03' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[30.40, -14.55], [31.55, -12.75], [32.95, -12.20], [33.50, -13.55], [32.70, -14.55], [31.20, -15.00], [30.40, -14.55]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-np', name: 'Northern Province', level: 'province', province: 'Northern Province', code: 'ZM-05' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[29.20, -8.85], [31.15, -8.55], [32.20, -9.45], [31.95, -10.85], [30.55, -11.35], [29.45, -10.55], [29.20, -8.85]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-lp', name: 'Luapula Province', level: 'province', province: 'Luapula Province', code: 'ZM-04' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[28.35, -9.15], [29.45, -9.25], [29.95, -11.20], [29.45, -12.40], [28.45, -12.15], [28.25, -10.65], [28.35, -9.15]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-nw', name: 'North-Western Province', level: 'province', province: 'North-Western Province', code: 'ZM-06' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[22.05, -11.45], [24.60, -11.15], [27.00, -11.85], [26.85, -13.65], [24.85, -14.15], [22.25, -13.85], [22.05, -11.45]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-wp', name: 'Western Province', level: 'province', province: 'Western Province', code: 'ZM-01' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[22.00, -14.10], [24.85, -14.15], [25.35, -16.15], [24.85, -17.55], [23.00, -17.35], [22.05, -15.85], [22.00, -14.10]]],
      },
    },
    {
      type: 'Feature',
      properties: { id: 'prov-mp', name: 'Muchinga Province', level: 'province', province: 'Muchinga Province', code: 'ZM-10' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[31.15, -9.35], [33.25, -9.25], [33.40, -11.90], [31.75, -12.85], [30.65, -12.15], [31.15, -9.35]]],
      },
    },
  ],
};

export const ZAMBIA_DISTRICTS_GEOJSON: AdminFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { id: 'dist-lusaka', name: 'Lusaka District', level: 'district', province: 'Lusaka Province', district: 'Lusaka District', code: 'LSK-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-15.4167, 28.2833, 0.14, 0.16) } },
    { type: 'Feature', properties: { id: 'dist-chirundu', name: 'Chirundu District', level: 'district', province: 'Lusaka Province', district: 'Chirundu District', code: 'LSK-02' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-16.0342, 28.8511, 0.16, 0.18) } },
    { type: 'Feature', properties: { id: 'dist-ndola', name: 'Ndola District', level: 'district', province: 'Copperbelt Province', district: 'Ndola District', code: 'CB-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-12.9687, 28.6366, 0.16, 0.18) } },
    { type: 'Feature', properties: { id: 'dist-kitwe', name: 'Kitwe District', level: 'district', province: 'Copperbelt Province', district: 'Kitwe District', code: 'CB-02' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-12.8024, 28.2132, 0.15, 0.17) } },
    { type: 'Feature', properties: { id: 'dist-chingola', name: 'Chingola District', level: 'district', province: 'Copperbelt Province', district: 'Chingola District', code: 'CB-03' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-12.5289, 27.8838, 0.16, 0.18) } },
    { type: 'Feature', properties: { id: 'dist-livingstone', name: 'Livingstone District', level: 'district', province: 'Southern Province', district: 'Livingstone District', code: 'SP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-17.8419, 25.8543, 0.16, 0.19) } },
    { type: 'Feature', properties: { id: 'dist-choma', name: 'Choma District', level: 'district', province: 'Southern Province', district: 'Choma District', code: 'SP-02' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-16.8089, 26.9875, 0.22, 0.24) } },
    { type: 'Feature', properties: { id: 'dist-kabwe', name: 'Kabwe District', level: 'district', province: 'Central Province', district: 'Kabwe District', code: 'CP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-14.4469, 28.4464, 0.19, 0.21) } },
    { type: 'Feature', properties: { id: 'dist-kapiri', name: 'Kapiri Mposhi District', level: 'district', province: 'Central Province', district: 'Kapiri Mposhi District', code: 'CP-02' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-13.9715, 28.6699, 0.20, 0.22) } },
    { type: 'Feature', properties: { id: 'dist-chipata', name: 'Chipata District', level: 'district', province: 'Eastern Province', district: 'Chipata District', code: 'EP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-13.6333, 32.6500, 0.22, 0.25) } },
    { type: 'Feature', properties: { id: 'dist-kasama', name: 'Kasama District', level: 'district', province: 'Northern Province', district: 'Kasama District', code: 'NP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-10.2129, 31.1808, 0.25, 0.28) } },
    { type: 'Feature', properties: { id: 'dist-mansa', name: 'Mansa District', level: 'district', province: 'Luapula Province', district: 'Mansa District', code: 'LP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-11.1998, 28.8943, 0.22, 0.24) } },
    { type: 'Feature', properties: { id: 'dist-solwezi', name: 'Solwezi District', level: 'district', province: 'North-Western Province', district: 'Solwezi District', code: 'NW-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-12.1833, 26.4000, 0.24, 0.26) } },
    { type: 'Feature', properties: { id: 'dist-mongu', name: 'Mongu District', level: 'district', province: 'Western Province', district: 'Mongu District', code: 'WP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-15.2484, 23.1274, 0.24, 0.26) } },
    { type: 'Feature', properties: { id: 'dist-nakonde', name: 'Nakonde District', level: 'district', province: 'Muchinga Province', district: 'Nakonde District', code: 'MP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-9.3421, 32.7450, 0.22, 0.25) } },
  ],
};

export const ZAMBIA_WARDS_GEOJSON: AdminFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { id: 'ward-kamwala', name: 'Kamwala Ward', level: 'ward', province: 'Lusaka Province', district: 'Lusaka District', code: 'WD-LSK-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-15.4244, 28.2889, 0.032, 0.036) } },
    { type: 'Feature', properties: { id: 'ward-woodlands', name: 'Woodlands / Kabulonga Ward', level: 'ward', province: 'Lusaka Province', district: 'Lusaka District', code: 'WD-LSK-02' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-15.4368, 28.3474, 0.035, 0.04) } },
    { type: 'Feature', properties: { id: 'ward-matero', name: 'Matero Ward', level: 'ward', province: 'Lusaka Province', district: 'Lusaka District', code: 'WD-LSK-03' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-15.3682, 28.2481, 0.032, 0.036) } },
    { type: 'Feature', properties: { id: 'ward-chirundu-border', name: 'Chirundu Border Ward', level: 'ward', province: 'Lusaka Province', district: 'Chirundu District', code: 'WD-CHR-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-16.0342, 28.8511, 0.04, 0.045) } },
    { type: 'Feature', properties: { id: 'ward-ndola-masala', name: 'Masala / Industrial Ward', level: 'ward', province: 'Copperbelt Province', district: 'Ndola District', code: 'WD-NDL-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-12.9768, 28.6476, 0.04, 0.045) } },
    { type: 'Feature', properties: { id: 'ward-kitwe-chisokone', name: 'Chisokone Central Ward', level: 'ward', province: 'Copperbelt Province', district: 'Kitwe District', code: 'WD-KTW-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-12.8024, 28.2132, 0.04, 0.045) } },
    { type: 'Feature', properties: { id: 'ward-livingstone-cbd', name: 'Mosi-oa-Tunya Ward', level: 'ward', province: 'Southern Province', district: 'Livingstone District', code: 'WD-LVG-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-17.8489, 25.8542, 0.04, 0.045) } },
    { type: 'Feature', properties: { id: 'ward-solwezi-kansanshi', name: 'Kansanshi Ward', level: 'ward', province: 'North-Western Province', district: 'Solwezi District', code: 'WD-SLW-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-12.1833, 26.4000, 0.045, 0.05) } },
    { type: 'Feature', properties: { id: 'ward-chipata-central', name: 'Chipata Central Ward', level: 'ward', province: 'Eastern Province', district: 'Chipata District', code: 'WD-CHP-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-13.6333, 32.6500, 0.045, 0.05) } },
    { type: 'Feature', properties: { id: 'ward-nakonde-border', name: 'Nakonde Border Ward', level: 'ward', province: 'Muchinga Province', district: 'Nakonde District', code: 'WD-NKD-01' }, geometry: { type: 'Polygon', coordinates: makeRectPoly(-9.3421, 32.7450, 0.045, 0.05) } },
  ],
};

/**
 * Helper to check if a [lat, lng] point lies within a GeoJSON polygon feature's bounding box
 * (or exact province/district/ward name match for strict drilldown isolation).
 */
export function isPointInsideFeatureBounds(lat: number, lng: number, feature: AdminPolygonFeature): boolean {
  const ring = feature.geometry.coordinates[0];
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [pLng, pLat] of ring) {
    if (pLat < minLat) minLat = pLat;
    if (pLat > maxLat) maxLat = pLat;
    if (pLng < minLng) minLng = pLng;
    if (pLng > maxLng) maxLng = pLng;
  }
  return lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
}
