import React, { useEffect, useMemo, useState } from 'react';
import { FilterX, Lock, MapPin, ShieldCheck } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { evaluateCaseAccess } from '../services/policyEngine';
import { SentinelMap, type MapMarkerItem } from '../components/gis/SentinelMap';
import { Card } from '../components/ui/Card';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { priorityTone, sensitivityTone, StatusChip } from '../components/ui/StatusChip';
import { ZAMBIA_DEFAULT_CENTER } from '../services/gisConfig';
import {
  type HdxAdminFeature,
  isPointInsideHdxFeature,
  loadHdxDistricts,
  loadHdxProvinces,
  loadHdxWardsForProvince,
} from '../services/hdxGeoJsonLoader';

function priorityColor(priority: string): string {
  switch (priority) {
    case 'Critical':
      return '#991b1b';
    case 'High':
      return '#b45309';
    case 'Medium':
      return '#147a3d';
    default:
      return '#0b1f3a';
  }
}

export const GisOperationsView: React.FC = () => {
  const { cases, currentUser, breakGlassGrants, setSelectedCaseId, setActiveView, logAuditEvent } = useSentinel();

  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [selectedProvince, setSelectedProvince] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [selectedWard, setSelectedWard] = useState<string>('');
  const [focusedCoords, setFocusedCoords] = useState<[number, number]>(ZAMBIA_DEFAULT_CENTER);
  const [focusedZoom, setFocusedZoom] = useState<number>(6);

  // Real HDX COD-AB-ZMB administrative boundary features
  const [provinceFeatures, setProvinceFeatures] = useState<HdxAdminFeature[]>([]);
  const [districtFeatures, setDistrictFeatures] = useState<HdxAdminFeature[]>([]);
  const [wardFeatures, setWardFeatures] = useState<HdxAdminFeature[]>([]);

  useEffect(() => {
    void loadHdxProvinces().then((d) => setProvinceFeatures(d.features));
    void loadHdxDistricts().then((d) => setDistrictFeatures(d.features));
  }, []);

  useEffect(() => {
    if (!selectedProvince) {
      setWardFeatures([]);
      return;
    }
    void loadHdxWardsForProvince(selectedProvince).then((d) => setWardFeatures(d.features));
  }, [selectedProvince]);

  const provinceOptions = useMemo(
    () => provinceFeatures.map((f) => f.properties.name).sort(),
    [provinceFeatures]
  );

  const districtOptions = useMemo(
    () =>
      districtFeatures
        .filter((f) => !selectedProvince || f.properties.province === selectedProvince)
        .map((f) => f.properties.name)
        .sort(),
    [districtFeatures, selectedProvince]
  );

  const wardOptions = useMemo(
    () =>
      wardFeatures
        .filter((f) => !selectedDistrict || f.properties.district === selectedDistrict)
        .map((f) => f.properties.name)
        .sort(),
    [wardFeatures, selectedDistrict]
  );

  // Strict location drilldown isolation using exact HDX ray-casting point-in-polygon!
  const entitledCases = useMemo(() => {
    const activeDistrictFeature = selectedDistrict
      ? districtFeatures.find(
          (f) =>
            f.properties.name === selectedDistrict &&
            (!selectedProvince || f.properties.province === selectedProvince)
        )
      : undefined;
    const activeWardFeature = selectedWard
      ? wardFeatures.find(
          (f) =>
            f.properties.name === selectedWard &&
            (!selectedDistrict || f.properties.district === selectedDistrict)
        )
      : undefined;

    return cases.filter((c) => {
      const access = evaluateCaseAccess(currentUser, c, breakGlassGrants);
      if (!access.canViewRecord || !access.canViewNarrative || !c.coordinates) return false;
      if (priorityFilter !== 'ALL' && c.priority !== priorityFilter) return false;
      if (selectedProvince && c.region !== selectedProvince) return false;
      if (activeWardFeature) {
        return isPointInsideHdxFeature(c.coordinates.lat, c.coordinates.lng, activeWardFeature);
      }
      if (activeDistrictFeature) {
        return isPointInsideHdxFeature(c.coordinates.lat, c.coordinates.lng, activeDistrictFeature);
      }
      return true;
    });
  }, [
    cases,
    currentUser,
    breakGlassGrants,
    priorityFilter,
    selectedProvince,
    selectedDistrict,
    selectedWard,
    districtFeatures,
    wardFeatures,
  ]);

  const hiddenCount = cases.filter((c) => {
    const access = evaluateCaseAccess(currentUser, c, breakGlassGrants);
    return !access.canViewRecord || !access.canViewNarrative;
  }).length;

  const markers: MapMarkerItem[] = useMemo(
    () =>
      entitledCases.map((c) => ({
        id: c.id,
        lat: c.coordinates!.lat,
        lng: c.coordinates!.lng,
        label: `${c.caseRef} — ${c.title}`,
        subtitle: `${c.region} · ${c.occurrenceLocation} · ${c.stage}`,
        color: priorityColor(c.priority),
        radiusMeters: c.priority === 'Critical' ? 900 : 400,
        onSelect: () => {
          logAuditEvent({
            action: 'CASE_VIEWED',
            recordType: 'Case',
            recordRef: c.caseRef,
            purpose: 'Opened case workspace from Operational GIS Map',
            outcome: 'Allowed',
            details: `Selected geospatial incident marker for ${c.caseRef}.`,
          });
          setSelectedCaseId(c.id);
          setActiveView('case-workspace');
        },
      })),
    [entitledCases, logAuditEvent, setSelectedCaseId, setActiveView]
  );

  const hasLocationDrilldown = Boolean(selectedProvince || selectedDistrict || selectedWard);

  const clearLocationDrilldown = () => {
    setSelectedProvince('');
    setSelectedDistrict('');
    setSelectedWard('');
    setFocusedCoords(ZAMBIA_DEFAULT_CENTER);
    setFocusedZoom(6);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#0f1f33]">
            Operational GIS — Official HDX Zambia Shapefiles (Provinces, Districts & Wards)
          </h1>
          <p className="mt-0.5 text-[13px] text-[#3e5066]">
            Powered by authentic <strong>HDX COD-AB-ZMB</strong> boundaries (10 Provinces, 116 Districts, 1,853 Wards). Drilling down isolates only the selected boundary and its incidents.
          </p>
        </div>
      </div>

      {/* Cascading Province -> District -> Ward + Priority Filter Bar */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="gis-prov" className="block text-[11px] font-medium text-[#5a6d84]">
              1. Province (HDX ADM1 · {provinceOptions.length})
            </label>
            <SearchableSelect
              id="gis-prov"
              value={selectedProvince}
              onChange={(val) => {
                setSelectedProvince(val);
                setSelectedDistrict('');
                setSelectedWard('');
              }}
              emptyOption={{ value: '', label: 'All 10 Provinces (National)' }}
              options={provinceOptions.map((p) => ({ value: p, label: p }))}
              searchPlaceholder="Search province…"
              className="mt-1"
            />
          </div>

          <div>
            <label htmlFor="gis-dist" className="block text-[11px] font-medium text-[#5a6d84]">
              2. District (HDX ADM2 · {districtOptions.length})
            </label>
            <SearchableSelect
              id="gis-dist"
              value={selectedDistrict}
              onChange={(distName) => {
                setSelectedDistrict(distName);
                setSelectedWard('');
                if (distName && !selectedProvince) {
                  const matched = districtFeatures.find((f) => f.properties.name === distName);
                  if (matched) setSelectedProvince(matched.properties.province);
                }
              }}
              emptyOption={{ value: '', label: 'All Districts in Scope' }}
              options={districtOptions.map((d) => ({ value: d, label: d }))}
              searchPlaceholder="Search 116 districts…"
              className="mt-1"
            />
          </div>

          <div>
            <label htmlFor="gis-ward" className="block text-[11px] font-medium text-[#5a6d84]">
              3. Ward (HDX ADM4 · {selectedProvince ? wardOptions.length : 'Select Province'})
            </label>
            <SearchableSelect
              id="gis-ward"
              disabled={!selectedProvince}
              value={selectedWard}
              onChange={setSelectedWard}
              emptyOption={{
                value: '',
                label: selectedProvince
                  ? `All Wards in ${selectedDistrict || selectedProvince}`
                  : 'Select a Province first',
              }}
              options={wardOptions.map((w) => ({ value: w, label: w }))}
              searchPlaceholder="Search ward…"
              className="mt-1"
            />
          </div>

          <div>
            <label htmlFor="gis-prio" className="block text-[11px] font-medium text-[#5a6d84]">
              Priority Layer
            </label>
            <select
              id="gis-prio"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="mt-1 w-full rounded border border-[#b0bfd0] bg-white px-2.5 py-1.5 text-[12px] font-medium"
            >
              <option value="ALL">All Entitled Incidents</option>
              <option value="Critical">Critical Only</option>
              <option value="High">High Only</option>
              <option value="Medium">Medium Only</option>
              <option value="Standard">Standard Only</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={!hasLocationDrilldown && priorityFilter === 'ALL'}
              onClick={() => {
                clearLocationDrilldown();
                setPriorityFilter('ALL');
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-[#b0bfd0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#0f1f33] hover:border-[#147a3d] hover:text-[#147a3d] disabled:opacity-40"
            >
              <FilterX className="h-3.5 w-3.5" /> Reset National View
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e5ecf3] pt-2.5 text-[12px] text-[#3e5066]">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#147a3d]" />
            Isolated HDX Scope: <strong>{selectedWard || selectedDistrict || selectedProvince || 'National (All 10 Provinces)'}</strong> ·
            Showing <strong>{entitledCases.length}</strong> incident(s).{' '}
            {hiddenCount > 0 && (
              <span className="text-[#92400e]">({hiddenCount} withheld by RBAC/ABAC)</span>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#0b1f3a] bg-[#00338d]/25" /> Province (ADM1)
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#147a3d] bg-[#147a3d]/25" /> District (ADM2)
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#c59300] bg-[#c59300]/30" /> Ward (ADM4)
            </span>
          </div>
        </div>
      </Card>

      {currentUser.role === 'system_admin' ? (
        <Card>
          <div className="py-10 text-center">
            <Lock className="mx-auto h-7 w-7 text-[#5a6d84]" />
            <p className="mt-2 text-[14px] font-semibold text-[#0f1f33]">Spatial Incident Data Restricted</p>
            <p className="mt-1 text-[12px] text-[#5a6d84]">
              System Administrators cannot view operational incident locations by policy.
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <SentinelMap
              markers={markers}
              center={focusedCoords}
              zoom={focusedZoom}
              heightClass="h-[540px]"
              defaultBasemap="carto-voyager"
              selectedProvince={selectedProvince || undefined}
              selectedDistrict={selectedDistrict || undefined}
              selectedWard={selectedWard || undefined}
              showAdminLayersDefault
            />
          </div>

          <Card
            title={`Isolated Incident Index (${entitledCases.length})`}
            subtitle="Strictly filtered by exact HDX polygon boundary."
            noPadding
          >
            {entitledCases.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#5a6d84]">
                No incidents recorded inside this specific HDX boundary polygon.
              </div>
            ) : (
              <ul className="max-h-[540px] divide-y divide-[#e5ecf3] overflow-y-auto">
                {entitledCases.slice(0, 40).map((c) => (
                  <li key={c.id} className="p-3.5 hover:bg-[#f8fafc]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#147a3d]">{c.caseRef}</span>
                      <div className="flex items-center gap-1">
                        <StatusChip label={c.priority} tone={priorityTone(c.priority)} />
                        <StatusChip label={c.sensitivity} tone={sensitivityTone(c.sensitivity)} />
                      </div>
                    </div>
                    <p className="mt-1 text-[12px] font-semibold text-[#0f1f33]">{c.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#5a6d84]">
                      <MapPin className="h-3 w-3 text-[#147a3d]" />
                      {c.region} · {c.occurrenceLocation}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFocusedCoords([c.coordinates!.lat, c.coordinates!.lng]);
                          setFocusedZoom(14);
                        }}
                        className="rounded border border-[#b0bfd0] bg-white px-2 py-1 text-[11px] font-medium text-[#0f1f33] hover:bg-[#edf1f6]"
                      >
                        Focus Pin
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCaseId(c.id);
                          setActiveView('case-workspace');
                        }}
                        className="rounded bg-[#147a3d] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#0f6130]"
                      >
                        Open Case
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
