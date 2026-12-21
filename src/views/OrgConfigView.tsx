import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { Card } from '../components/ui/Card';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import {
  LogoPreviewGraphic,
  OrgAccentRibbon,
  OrganizationEmblem,
} from '../components/branding/OrganizationEmblem';
import { validateUploadFile } from '../services/securityMonitor';
import type { BuiltInLogoId, OrganizationConfig } from '../types/orgConfig';

const LOGO_OPTIONS: { id: BuiltInLogoId; label: string; desc: string }[] = [
  { id: 'zps-badge', label: 'ZPS Official Badge', desc: 'Full-color crest medallion' },
  { id: 'zps-emblem', label: 'ZPS Monochrome Crest', desc: 'Clean emblem on light seal' },
  { id: 'zambia-coat-of-arms', label: 'National Coat of Arms', desc: 'Vector national shield' },
  { id: 'sovereign-shield', label: 'Law Enforcement Shield', desc: 'Adaptive agency shield' },
  { id: 'intel-compass', label: 'Intelligence Star', desc: 'Security & intel compass' },
  { id: 'global-interpol', label: 'Regional / Global Globe', desc: 'Cross-border task force' },
];

const ADMIN_DIVISION_OPTIONS = ['Province', 'County', 'State', 'Region', 'District', 'Prefecture', 'Jurisdiction'];
const TIMEZONE_OPTIONS = ['CAT', 'EAT', 'SAST', 'WAT', 'UTC', 'GMT', 'EST', 'CET'];
const LOCALE_OPTIONS = [
  { value: 'en-ZM', label: 'English (Zambia — en-ZM)' },
  { value: 'en-KE', label: 'English (Kenya — en-KE)' },
  { value: 'en-ZA', label: 'English (South Africa — en-ZA)' },
  { value: 'en-GB', label: 'English (UK / International — en-GB)' },
  { value: 'en-US', label: 'English (US — en-US)' },
  { value: 'fr-FR', label: 'Français (fr-FR)' },
];

export const OrgConfigView: React.FC = () => {
  const { orgConfig, orgPresets, updateOrgConfig, applyOrgPreset, resetOrgConfig, currentUser } = useSentinel();

  const [draft, setDraft] = useState<OrganizationConfig>(orgConfig);
  const [languagesInput, setLanguagesInput] = useState(orgConfig.locale.languages.join(', '));
  const [testIdSample, setTestIdSample] = useState(orgConfig.identifiers.nationalIdPlaceholder);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const syncFromConfig = (cfg: OrganizationConfig) => {
    setDraft(cfg);
    setLanguagesInput(cfg.locale.languages.join(', '));
    setTestIdSample(cfg.identifiers.nationalIdPlaceholder);
  };

  const regexTestResult = useMemo(() => {
    if (!testIdSample.trim()) return null;
    try {
      const re = new RegExp(draft.identifiers.nationalIdPattern);
      return { valid: true, matches: re.test(testIdSample.trim()) };
    } catch {
      return { valid: false, matches: false };
    }
  }, [draft.identifiers.nationalIdPattern, testIdSample]);

  const handleSelectPreset = (presetId: string) => {
    const found = orgPresets.find((p) => p.id === presetId);
    if (!found) return;
    applyOrgPreset(presetId);
    syncFromConfig(found);
    setFeedback({
      type: 'success',
      text: `Activated "${found.presetName}" profile across the entire platform.`,
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file);
    if (!check.valid || !file.type.startsWith('image/')) {
      setFeedback({
        type: 'error',
        text: `Logo upload blocked: ${check.reason || 'Select a PNG, JPEG, or WEBP image.'}`,
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setDraft((prev) => ({
        ...prev,
        logoId: 'custom',
        customLogoDataUrl: dataUrl,
      }));
      setFeedback({ type: 'success', text: `Loaded custom logo "${file.name}". Click Save Configuration to apply.` });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.organizationName.trim() || !draft.countryName.trim() || !draft.shortCode.trim()) {
      setFeedback({ type: 'error', text: 'Country name, organization name, and short code are required.' });
      return;
    }
    try {
      new RegExp(draft.identifiers.nationalIdPattern);
    } catch {
      setFeedback({ type: 'error', text: 'National ID validation regex is invalid. Correct the pattern before saving.' });
      return;
    }

    const parsedLanguages = languagesInput
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean);

    const nextConfig: OrganizationConfig = {
      ...draft,
      locale: {
        ...draft.locale,
        languages: parsedLanguages.length > 0 ? parsedLanguages : ['English'],
      },
    };
    updateOrgConfig(nextConfig, `Customized agency configuration for ${nextConfig.organizationName}`);
    setFeedback({
      type: 'success',
      text: `Saved & applied "${nextConfig.organizationName}" (${nextConfig.countryName}) configuration. Logged to audit chain.`,
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel-org-config-${draft.shortCode.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as OrganizationConfig;
        if (!parsed.organizationName || !parsed.theme || !parsed.locale || !parsed.identifiers) {
          throw new Error('Missing required configuration sections.');
        }
        syncFromConfig(parsed);
        updateOrgConfig(parsed, `Imported organization configuration JSON (${file.name})`);
        setFeedback({ type: 'success', text: `Imported and applied configuration from ${file.name}.` });
      } catch (err) {
        setFeedback({
          type: 'error',
          text: `Import failed: ${err instanceof Error ? err.message : 'Invalid JSON file.'}`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleReset = () => {
    resetOrgConfig();
    syncFromConfig(orgPresets[0]);
    setFeedback({ type: 'success', text: 'Restored default Zambia Police Service baseline configuration.' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-semibold tracking-tight text-[#102033]">
            <SlidersHorizontal className="h-5 w-5 text-[#0b6e82]" />
            Agency, Country & Sovereign Deployment Configuration
          </h1>
          <p className="mt-0.5 text-[13px] text-[#43556a]">
            Adapt Sentinel Case Intelligence to any country, national police service, or security &amp; intelligence organization — branding, logos, identifiers, languages, and interoperability labels update live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#b4c2d1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102033] hover:bg-[#f1f5f9]"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#b4c2d1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#102033] hover:bg-[#f1f5f9]">
            <Upload className="h-3.5 w-3.5" /> Import JSON
            <input type="file" accept="application/json" onChange={handleImportJson} className="sr-only" />
          </label>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#b4c2d1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#43556a] hover:bg-[#f1f5f9]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Default
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-md border px-4 py-2.5 text-[12px] font-medium ${
            feedback.type === 'success'
              ? 'border-[#abefc6] bg-[#ecfdf3] text-[#166534]'
              : 'border-[#f5b8b8] bg-[#fef2f2] text-[#991b1b]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback.text}
        </div>
      )}

      {/* Live Banner Preview */}
      <Card
        title="Live Welcome Banner Preview"
        subtitle="Preview how your agency emblem, colors, and sovereign title appear to officers upon login."
      >
        <div
          className="overflow-hidden rounded-xl border border-[#b0bfd0] text-white shadow-sm"
          style={{ backgroundColor: draft.theme.primaryBg }}
        >
          <OrgAccentRibbon colors={draft.theme.ribbonColors} className="h-1.5 w-full" />
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-4">
              <OrganizationEmblem config={draft} size="lg" />
              <div>
                <p
                  className="text-[11px] font-semibold uppercase tracking-widest"
                  style={{ color: draft.theme.highlightColor }}
                >
                  {draft.countryName} · {draft.organizationName} · {draft.platformTitle}
                </p>
                <p className="mt-0.5 text-[18px] font-semibold text-white">
                  Good evening, {currentUser.name}
                </p>
                <p className="mt-0.5 text-[12px] text-[#bfd0e3]">
                  {draft.motto} · {draft.interoperability.serviceBusName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="rounded-md px-3 py-1.5 text-[12px] font-medium text-white"
                style={{ backgroundColor: draft.theme.accentColor }}
              >
                New Incident Report
              </span>
              <span className="rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white">
                {draft.interoperability.serviceBusShort} Gateway
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Quick-Switch Country & Agency Presets */}
      <Card
        title="1-Click Country & Agency Presets"
        subtitle="Switch context immediately for demonstrations or as a starting template for your jurisdiction."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {orgPresets.map((preset) => {
            const isActive = orgConfig.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-all ${
                  isActive
                    ? 'border-[#0b6e82] bg-[#e6f4f7] ring-2 ring-[#0b6e82]/25'
                    : 'border-[#d6dfe8] bg-white hover:border-[#0b6e82]'
                }`}
              >
                <OrganizationEmblem config={preset} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] font-semibold text-[#102033]">
                      {preset.presetName}
                    </span>
                    {isActive && (
                      <span className="shrink-0 rounded-full bg-[#0b6e82] px-2 py-0.5 text-[9px] font-bold text-white">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#5d7087]">
                    {preset.countryName} · {preset.identifiers.nationalIdLabel} · {preset.locale.timezoneLabel}
                  </p>
                  <div className="mt-2 flex h-1.5 w-24 overflow-hidden rounded-full">
                    {preset.theme.ribbonColors.map((c, idx) => (
                      <span key={idx} className="flex-1" style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Full Customization Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Identity & Official Emblem */}
          <Card
            title="Organization Identity & Official Emblem"
            subtitle="Configure sovereign naming and select or upload the official agency crest."
          >
            <div className="space-y-4 text-[12px]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-[#102033]">Country / Sovereign Jurisdiction *</label>
                  <input
                    type="text"
                    required
                    value={draft.countryName}
                    onChange={(e) => setDraft({ ...draft, countryName: e.target.value })}
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Agency Short Code / Acronym *</label>
                  <input
                    type="text"
                    required
                    maxLength={12}
                    value={draft.shortCode}
                    onChange={(e) => setDraft({ ...draft, shortCode: e.target.value.toUpperCase() })}
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#102033]">Organization / Agency Name *</label>
                  <input
                    type="text"
                    required
                    value={draft.organizationName}
                    onChange={(e) => setDraft({ ...draft, organizationName: e.target.value })}
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Platform Title</label>
                  <input
                    type="text"
                    value={draft.platformTitle}
                    onChange={(e) => setDraft({ ...draft, platformTitle: e.target.value })}
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Agency Motto / Tagline</label>
                  <input
                    type="text"
                    value={draft.motto}
                    onChange={(e) => setDraft({ ...draft, motto: e.target.value })}
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#102033]">Select Official Logo / Emblem</label>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {LOGO_OPTIONS.map((opt) => {
                    const active = draft.logoId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, logoId: opt.id })}
                        className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-all ${
                          active
                            ? 'border-[#0b6e82] bg-[#e6f4f7] ring-1 ring-[#0b6e82]/30'
                            : 'border-[#d6dfe8] bg-white hover:border-[#0b6e82]'
                        }`}
                      >
                        <div
                          className="h-9 w-9 shrink-0 overflow-hidden rounded-full border"
                          style={{
                            borderColor: draft.theme.highlightColor,
                            backgroundColor: draft.theme.primaryBg,
                          }}
                        >
                          <LogoPreviewGraphic
                            logoId={opt.id}
                            accentColor={draft.theme.accentColor}
                            highlightColor={draft.theme.highlightColor}
                            alt={opt.label}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold text-[#102033]">{opt.label}</p>
                          <p className="truncate text-[10px] text-[#5d7087]">{opt.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-dashed border-[#b4c2d1] bg-[#f8fafc] p-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#0b6e82] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#085869]">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Custom Agency Logo (PNG / JPG / WEBP)
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  {draft.logoId === 'custom' && draft.customLogoDataUrl && (
                    <span className="text-[11px] font-medium text-[#166534]">Custom emblem loaded</span>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Theme Colors & National Ribbon */}
          <Card
            title="Visual Theme & National Ribbon Palette"
            subtitle="Match your organization's uniform colors and national flag accent bar."
          >
            <div className="space-y-4 text-[12px]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="flex items-center gap-1.5 font-medium text-[#102033]">
                    <Palette className="h-3.5 w-3.5 text-[#0b6e82]" /> Primary Header / Nav
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.theme.primaryBg}
                      onChange={(e) =>
                        setDraft({ ...draft, theme: { ...draft.theme, primaryBg: e.target.value } })
                      }
                      className="h-8 w-10 cursor-pointer rounded border border-[#b4c2d1]"
                    />
                    <input
                      type="text"
                      value={draft.theme.primaryBg}
                      onChange={(e) =>
                        setDraft({ ...draft, theme: { ...draft.theme, primaryBg: e.target.value } })
                      }
                      className="w-full rounded border border-[#b4c2d1] px-2 py-1 font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Active Accent Color</label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.theme.accentColor}
                      onChange={(e) =>
                        setDraft({ ...draft, theme: { ...draft.theme, accentColor: e.target.value } })
                      }
                      className="h-8 w-10 cursor-pointer rounded border border-[#b4c2d1]"
                    />
                    <input
                      type="text"
                      value={draft.theme.accentColor}
                      onChange={(e) =>
                        setDraft({ ...draft, theme: { ...draft.theme, accentColor: e.target.value } })
                      }
                      className="w-full rounded border border-[#b4c2d1] px-2 py-1 font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Highlight / Crest Trim</label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.theme.highlightColor}
                      onChange={(e) =>
                        setDraft({ ...draft, theme: { ...draft.theme, highlightColor: e.target.value } })
                      }
                      className="h-8 w-10 cursor-pointer rounded border border-[#b4c2d1]"
                    />
                    <input
                      type="text"
                      value={draft.theme.highlightColor}
                      onChange={(e) =>
                        setDraft({ ...draft, theme: { ...draft.theme, highlightColor: e.target.value } })
                      }
                      className="w-full rounded border border-[#b4c2d1] px-2 py-1 font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#102033]">
                  4-Band National / Agency Top Ribbon Colors
                </label>
                <div className="mt-1.5 grid grid-cols-4 gap-2">
                  {draft.theme.ribbonColors.map((col, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={col}
                        onChange={(e) => {
                          const nextRibbon = [...draft.theme.ribbonColors] as [string, string, string, string];
                          nextRibbon[idx] = e.target.value;
                          setDraft({ ...draft, theme: { ...draft.theme, ribbonColors: nextRibbon } });
                        }}
                        className="h-7 w-8 cursor-pointer rounded border border-[#b4c2d1]"
                      />
                      <span className="font-mono text-[10px] text-[#5d7087]">Band {idx + 1}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#e5ecf3] pt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="flex items-center gap-1.5 font-medium text-[#102033]">
                    <Globe className="h-3.5 w-3.5 text-[#0b6e82]" /> Date Locale
                  </label>
                  <SearchableSelect
                    value={draft.locale.dateLocale}
                    onChange={(val) =>
                      setDraft({ ...draft, locale: { ...draft.locale, dateLocale: val } })
                    }
                    options={LOCALE_OPTIONS}
                    searchPlaceholder="Search locale…"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Timezone Abbreviation</label>
                  <SearchableSelect
                    value={draft.locale.timezoneLabel}
                    onChange={(val) =>
                      setDraft({ ...draft, locale: { ...draft.locale, timezoneLabel: val } })
                    }
                    options={TIMEZONE_OPTIONS.map((tz) => ({ value: tz, label: tz }))}
                    searchPlaceholder="Search timezone…"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Administrative Division Term</label>
                  <SearchableSelect
                    value={draft.locale.adminDivisionLabel}
                    onChange={(val) =>
                      setDraft({ ...draft, locale: { ...draft.locale, adminDivisionLabel: val } })
                    }
                    options={ADMIN_DIVISION_OPTIONS.map((div) => ({ value: div, label: div }))}
                    searchPlaceholder="Search division term…"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#102033]">Default Nationality</label>
                  <SearchableSelect
                    value={draft.locale.defaultNationality}
                    onChange={(val) =>
                      setDraft({ ...draft, locale: { ...draft.locale, defaultNationality: val } })
                    }
                    options={draft.locale.nationalities.map((nat) => ({ value: nat, label: nat }))}
                    searchPlaceholder="Search nationality…"
                    className="mt-1"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#102033]">
                    Regional Languages (comma-separated — populates Subject Form quick-select chips)
                  </label>
                  <input
                    type="text"
                    value={languagesInput}
                    onChange={(e) => setLanguagesInput(e.target.value)}
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* National Identifier Rules & Integrity Regex */}
          <Card
            title="National Identifiers & Data Integrity Rules"
            subtitle="Customize ID labels, dial codes, and live regex validation rules enforced on all forms."
          >
            <div className="space-y-3 text-[12px]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-[#102033]">National ID Field Label</label>
                  <input
                    type="text"
                    value={draft.identifiers.nationalIdLabel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        identifiers: { ...draft.identifiers, nationalIdLabel: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">National ID Example Placeholder</label>
                  <input
                    type="text"
                    value={draft.identifiers.nationalIdPlaceholder}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        identifiers: { ...draft.identifiers, nationalIdPlaceholder: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#102033]">Validation Regex Pattern</label>
                  <input
                    type="text"
                    value={draft.identifiers.nationalIdPattern}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        identifiers: { ...draft.identifiers, nationalIdPattern: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#102033]">Format Hint Shown to Officers</label>
                  <input
                    type="text"
                    value={draft.identifiers.nationalIdFormatHint}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        identifiers: { ...draft.identifiers, nationalIdFormatHint: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div className="sm:col-span-2 rounded border border-[#d6dfe8] bg-[#f8fafc] p-2.5">
                  <label className="block text-[11px] font-semibold text-[#102033]">
                    Live Regex Tester (Try a sample ID)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={testIdSample}
                      onChange={(e) => setTestIdSample(e.target.value)}
                      className="flex-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 font-mono text-[12px]"
                    />
                    {regexTestResult && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          !regexTestResult.valid
                            ? 'bg-[#fef2f2] text-[#991b1b]'
                            : regexTestResult.matches
                            ? 'bg-[#ecfdf3] text-[#166534]'
                            : 'bg-[#fef9eb] text-[#92400e]'
                        }`}
                      >
                        {!regexTestResult.valid
                          ? 'Invalid Regex'
                          : regexTestResult.matches
                          ? 'Matches Format'
                          : 'Does Not Match'}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Default Phone Dial Code</label>
                  <input
                    type="text"
                    value={draft.identifiers.phoneDialCode}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        identifiers: { ...draft.identifiers, phoneDialCode: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Phone Placeholder</label>
                  <input
                    type="text"
                    value={draft.identifiers.phonePlaceholder}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        identifiers: { ...draft.identifiers, phonePlaceholder: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Interoperability & Service Bus Context */}
          <Card
            title="Interoperability Bus & Legal Terminology"
            subtitle="Tailor the exchange gateway, prosecution authority, and compliance notices."
          >
            <div className="space-y-3 text-[12px]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#102033]">Service Bus / Inter-Agency Exchange Name</label>
                  <input
                    type="text"
                    value={draft.interoperability.serviceBusName}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        interoperability: { ...draft.interoperability, serviceBusName: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Exchange Acronym</label>
                  <input
                    type="text"
                    value={draft.interoperability.serviceBusShort}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        interoperability: { ...draft.interoperability, serviceBusShort: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#102033]">Prosecution / Disclosure Authority</label>
                  <input
                    type="text"
                    value={draft.interoperability.prosecutionAuthority}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        interoperability: { ...draft.interoperability, prosecutionAuthority: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#102033]">Sandbox Transparency Banner Partner List</label>
                  <input
                    type="text"
                    value={draft.interoperability.sandboxNoticePartners}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        interoperability: {
                          ...draft.interoperability,
                          sandboxNoticePartners: e.target.value,
                        },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#b4c2d1] px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div className="rounded-md border border-[#9bd0dc] bg-[#e6f4f7] p-3 text-[11px] text-[#085869]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 shrink-0" /> Audited Sovereign Customization
                </p>
                <p className="mt-1">
                  All agency configuration changes are persisted locally (non-destructive) and recorded in the
                  tamper-evident hash-chained audit log without altering production environment files or secrets.
                </p>
              </div>
            </div>
          </Card>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-[13px] font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            style={{ backgroundColor: draft.theme.accentColor }}
          >
            <Save className="h-4 w-4" />
            Save &amp; Apply Organization Configuration
          </button>
        </div>
      </form>
    </div>
  );
};
