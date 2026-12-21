import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Fingerprint,
  FolderKanban,
  FolderSearch,
  GitBranch,
  Lock,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Network,
  PackageCheck,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useSentinel } from '../../context/SentinelContext';
import { GlobalSearchBar } from '../search/GlobalSearchBar';
import {
  OrgAccentRibbon,
  OrganizationEmblem,
} from '../branding/OrganizationEmblem';
import type { NavigationView } from '../../types/sentinel';

interface NavGroup {
  id: string;
  label: string;
  items: {
    id: NavigationView;
    label: string;
    icon: React.FC<{ className?: string }>;
    badgeCount?: number;
  }[];
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    orgConfig,
    activeView,
    setActiveView,
    currentUser,
    currentGps,
    refreshGps,
    sessionIdleSecondsLeft,
    lockSession,
    logout,
    suspiciousAlerts,
    isOnline,
    simulateOffline,
    setSimulateOffline,
    offlineDrafts,
    syncOfflineDrafts,
    approvals,
    partnerRequests,
  } = useSentinel();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const pendingApprovals = approvals.filter((a) => a.status === 'Pending').length;
  const openSecurityAlerts = suspiciousAlerts.filter((a) => a.status === 'Open').length;
  const pendingGsbReviews = partnerRequests.filter(
    (r) => r.status === 'Response Received - Pending Review' || r.status === 'Pending Approval'
  ).length;
  const queuedDraftsCount = offlineDrafts.filter((d) => d.status === 'Queued for Sync').length;

  const navGroups: NavGroup[] = [
    {
      id: 'operations',
      label: 'Case Operations',
      items: [
        { id: 'command-centre', label: 'Command Centre', icon: Activity, badgeCount: pendingApprovals },
        { id: 'new-report', label: 'New Report / Intake', icon: FilePlus2, badgeCount: queuedDraftsCount },
        { id: 'case-registry', label: 'Case Registry & Search', icon: FolderSearch },
        { id: 'case-workspace', label: 'Case Workspace', icon: FolderKanban },
        { id: 'gis-map', label: 'Operational GIS Map', icon: MapIcon },
      ],
    },
    {
      id: 'investigation',
      label: 'Intelligence & Custody',
      items: [
        { id: 'link-analysis', label: 'Link Analysis & 5x5x5', icon: Share2 },
        { id: 'biometrics-lab', label: 'Biometrics & AFIS Lab', icon: Fingerprint },
        { id: 'subjects', label: 'Subjects & Media Vault', icon: Users },
        { id: 'evidence', label: 'Evidence & Custody', icon: PackageCheck },
      ],
    },
    {
      id: 'interoperability',
      label: orgConfig.interoperability.serviceBusName,
      items: [
        {
          id: 'gsb-gateway',
          label: `${orgConfig.interoperability.serviceBusShort} Partner Gateway`,
          icon: Network,
          badgeCount: pendingGsbReviews,
        },
      ],
    },
    {
      id: 'governance',
      label: 'Governance & Oversight',
      items: [
        { id: 'workflow-designer', label: 'Workflow & Templates', icon: GitBranch },
        { id: 'org-config', label: 'Agency & Country Config', icon: SlidersHorizontal },
        { id: 'audit-compliance', label: 'Audit & Security Alerts', icon: ShieldCheck, badgeCount: openSecurityAlerts },
      ],
    },
  ];

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleSelectNav = (view: NavigationView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleSync = () => {
    const synced = syncOfflineDrafts();
    setSyncMessage(synced > 0 ? `Synced ${synced} queued report(s) into Triage.` : 'No queued offline reports to sync.');
    setTimeout(() => setSyncMessage(null), 4000);
  };

  const SidebarContent = (
    <div
      className="flex h-full flex-col text-[#f8fafc]"
      style={{ backgroundColor: orgConfig.theme.primaryBg }}
    >
      <OrgAccentRibbon colors={orgConfig.theme.ribbonColors} className="h-1 w-full" />
      {/* Clean single-logo configurable brand header */}
      <div className="flex items-center justify-between border-b border-white/12 px-3.5 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <OrganizationEmblem config={orgConfig} size="sm" />
          <div className="min-w-0">
            <span className="block truncate text-[13px] font-bold tracking-tight text-white">
              Sentinel · {orgConfig.shortCode}
            </span>
            <p
              className="truncate text-[10px]"
              style={{ color: orgConfig.theme.highlightColor }}
            >
              {orgConfig.organizationName}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded p-1 text-[#9eb5cf] hover:bg-white/10 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Categorized collapsible navigation groups */}
      <nav aria-label="Primary operational navigation" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3">
        {navGroups.map((group) => {
          const isCollapsed = !!collapsedGroups[group.id];
          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={!isCollapsed}
                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9eb5cf] hover:bg-white/5 hover:text-white"
              >
                <span>{group.label}</span>
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {!isCollapsed && (
                <ul className="mt-1 space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectNav(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
                            active
                              ? 'text-white shadow-xs'
                              : 'text-[#d5e1ee] hover:bg-white/10 hover:text-white'
                          }`}
                          style={active ? { backgroundColor: orgConfig.theme.accentColor } : undefined}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#fdf7e3]' : 'text-[#ead286]'}`} />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badgeCount && item.badgeCount > 0 ? (
                            <span className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#c59300] px-1.5 py-0.5 text-[10px] font-bold text-[#0b1f3a]">
                              {item.badgeCount}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {/* Active session security footer */}
      <div className="border-t border-white/12 p-3 text-[11px] text-[#b4c7dc]">
        <div className="flex items-center gap-1.5 font-medium text-white">
          <UserCheck className="h-3.5 w-3.5 text-[#7cc4d4]" />
          <span className="truncate">{currentUser.name}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[#9eb5cf]">
          <span>{currentUser.serviceNumber}</span>
          <span>·</span>
          <span className="uppercase">{currentUser.clearance}</span>
          <span>·</span>
          <span className="text-[#86efac]">MFA Active</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f7fa]">
      {/* Persistent Sandbox & Fictional Data Transparency Banner */}
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9bd0dc] bg-[#e6f4f7] px-4 py-1.5 text-[12px] text-[#085869]"
      >
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            <strong>SANDBOX ENVIRONMENT:</strong> All <strong>{orgConfig.interoperability.serviceBusName}</strong> partner adapters
            are sandbox stubs. Not connected to live {orgConfig.interoperability.sandboxNoticePartners}.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulateOffline(!simulateOffline)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
              isOnline
                ? 'border-[#9bd0dc] bg-white text-[#085869] hover:bg-[#f5fbfc]'
                : 'border-[#f5d08a] bg-[#fef9eb] text-[#92400e]'
            }`}
            title="Toggle simulated offline field mode to test durable local draft queue"
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? 'Online (Connected)' : 'Offline Mode (Local Queue)'}
          </button>
          {queuedDraftsCount > 0 && isOnline && (
            <button
              type="button"
              onClick={handleSync}
              className="inline-flex items-center gap-1 rounded bg-[#0b6e82] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#085869]"
            >
              <RefreshCw className="h-3 w-3" />
              Sync {queuedDraftsCount} Draft{queuedDraftsCount > 1 ? 's' : ''}
            </button>
          )}
        </div>
      </div>

      {syncMessage && (
        <div className="border-b border-[#abefc6] bg-[#ecfdf3] px-4 py-1.5 text-[12px] font-medium text-[#166534]">
          {syncMessage}
        </div>
      )}

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="hidden w-[256px] shrink-0 lg:block">{SidebarContent}</aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="w-[272px] max-w-[85vw] shadow-xl">{SidebarContent}</div>
            <div
              className="flex-1 bg-[#102033]/50"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
          </div>
        )}

        {/* Main Operations Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Operations Bar */}
          <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#d6dfe8] bg-white px-4 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex items-center justify-center rounded border border-[#d6dfe8] p-1.5 text-[#102033] hover:bg-[#eef2f6] lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <GlobalSearchBar />
            </div>

            {/* Session Security Controls (GPS, Idle Timeout, Alerts, Lock, Sign Out) */}
            <div className="flex flex-wrap items-center gap-2">
              {openSecurityAlerts > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveView('audit-compliance')}
                  className="inline-flex items-center gap-1 rounded border border-[#f5b8b8] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-semibold text-[#991b1b] hover:bg-[#fee2e2]"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {openSecurityAlerts} Security Alert{openSecurityAlerts > 1 ? 's' : ''}
                </button>
              )}

              <button
                type="button"
                onClick={() => void refreshGps()}
                title="Refresh explicit GPS audit location"
                className="inline-flex items-center gap-1 rounded border border-[#d6dfe8] bg-[#f8fafc] px-2 py-1 text-[11px] text-[#43556a] hover:border-[#0b6e82]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#0b6e82]" />
                <span className="max-w-[140px] truncate font-mono">{currentGps.label}</span>
              </button>

              <span
                className={`rounded border px-2 py-1 font-mono text-[11px] ${
                  sessionIdleSecondsLeft <= 60
                    ? 'border-[#f5d08a] bg-[#fef9eb] font-semibold text-[#92400e]'
                    : 'border-[#d6dfe8] bg-[#f8fafc] text-[#5d7087]'
                }`}
                title="Automatic idle lock timer"
              >
                Lock {Math.floor(sessionIdleSecondsLeft / 60)}:
                {String(sessionIdleSecondsLeft % 60).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={() => lockSession('Officer manually locked console')}
                className="inline-flex items-center gap-1 rounded border border-[#b4c2d1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#102033] hover:bg-[#eef2f6]"
              >
                <Lock className="h-3.5 w-3.5 text-[#0b6e82]" />
                Lock
              </button>

              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1 rounded border border-[#f5b8b8] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-medium text-[#991b1b] hover:bg-[#fee2e2]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </header>

          {/* Main Workspace */}
          <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
};
