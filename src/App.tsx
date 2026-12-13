import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell } from './components/LayoutShell';
import { AppProvider, useApp } from './context/AppContext';
import { AgentView } from './views/AgentView';
import { AnalyticsView } from './views/AnalyticsView';
import { CampaignsView } from './views/CampaignsView';
import { ConversationsView } from './views/ConversationsView';
import { CrmView } from './views/CrmView';
import { DashboardView } from './views/DashboardView';
import { KnowledgeView } from './views/KnowledgeView';
import { ProspectingView } from './views/ProspectingView';
import { SettingsView } from './views/SettingsView';

const ActiveViewport: React.FC = () => {
  const { activeSection } = useApp();

  switch (activeSection) {
    case 'dashboard':
      return <DashboardView />;
    case 'agent':
      return <AgentView />;
    case 'prospeccion':
      return <ProspectingView />;
    case 'crm':
      return <CrmView />;
    case 'conversaciones':
      return <ConversationsView />;
    case 'conocimiento':
      return <KnowledgeView />;
    case 'campanas':
      return <CampaignsView />;
    case 'analitica':
      return <AnalyticsView />;
    case 'configuracion':
      return <SettingsView />;
    default:
      return <DashboardView />;
  }
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <LayoutShell>
          <ActiveViewport />
        </LayoutShell>
      </AppProvider>
    </ErrorBoundary>
  );
}
