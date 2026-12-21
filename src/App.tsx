import React from 'react';
import { SentinelProvider, useSentinel } from './context/SentinelContext';
import { AppShell } from './components/layout/AppShell';
import { LoginScreen } from './components/auth/LoginScreen';
import { CommandCentreView } from './views/CommandCentreView';
import { NewReportIntakeView } from './views/NewReportIntakeView';
import { CaseRegistryView } from './views/CaseRegistryView';
import { CaseWorkspaceView } from './views/CaseWorkspaceView';
import { GisOperationsView } from './views/GisOperationsView';
import { LinkAnalysisView } from './views/LinkAnalysisView';
import { BiometricsLabView } from './views/BiometricsLabView';
import { SubjectsWorkspaceView } from './views/SubjectsWorkspaceView';
import { EvidenceCustodyView } from './views/EvidenceCustodyView';
import { GsbGatewayView } from './views/GsbGatewayView';
import { WorkflowDesignerView } from './views/WorkflowDesignerView';
import { OrgConfigView } from './views/OrgConfigView';
import { AuditComplianceView } from './views/AuditComplianceView';

const ActiveWorkspace: React.FC = () => {
  const { activeView } = useSentinel();

  switch (activeView) {
    case 'command-centre':
      return <CommandCentreView />;
    case 'new-report':
      return <NewReportIntakeView />;
    case 'case-registry':
      return <CaseRegistryView />;
    case 'case-workspace':
      return <CaseWorkspaceView />;
    case 'gis-map':
      return <GisOperationsView />;
    case 'link-analysis':
      return <LinkAnalysisView />;
    case 'biometrics-lab':
      return <BiometricsLabView />;
    case 'subjects':
      return <SubjectsWorkspaceView />;
    case 'evidence':
      return <EvidenceCustodyView />;
    case 'gsb-gateway':
      return <GsbGatewayView />;
    case 'workflow-designer':
      return <WorkflowDesignerView />;
    case 'org-config':
      return <OrgConfigView />;
    case 'audit-compliance':
      return <AuditComplianceView />;
    default:
      return <CommandCentreView />;
  }
};

const AuthenticatedApp: React.FC = () => {
  const { isAuthenticated, isSessionLocked } = useSentinel();

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  if (isSessionLocked) {
    return <LoginScreen lockedMode />;
  }

  return (
    <AppShell>
      <ActiveWorkspace />
    </AppShell>
  );
};

export function App() {
  return (
    <SentinelProvider>
      <AuthenticatedApp />
    </SentinelProvider>
  );
}

export default App;
