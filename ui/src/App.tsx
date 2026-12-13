import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { AgencyProvider } from "./hooks/useAgencyStore";
import { BudgetAllocationPage } from "./pages/BudgetAllocation/BudgetAllocationPage";
import { ClientsHubPage } from "./pages/Clients/ClientsHubPage";
import { QaReportsHubPage } from "./pages/Evaluator/QaReportsHubPage";
import { OverviewPage } from "./pages/Overview/OverviewPage";
import { AnalyticsHubPage } from "./pages/Performance/AnalyticsHubPage";
import { SettingsPage } from "./pages/Settings/SettingsPages";

export function App() {
  return (
    <BrowserRouter>
      <AgencyProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/clients" element={<ClientsHubPage initialTab="clients" />} />
            <Route path="/campaigns" element={<ClientsHubPage initialTab="campaigns" />} />
            <Route path="/creatives" element={<ClientsHubPage initialTab="creatives" />} />
            <Route path="/markets" element={<ClientsHubPage initialTab="markets" />} />
            <Route path="/budget-allocation" element={<BudgetAllocationPage />} />
            <Route path="/performance" element={<AnalyticsHubPage initialTab="performance" />} />
            <Route path="/experiments" element={<AnalyticsHubPage initialTab="experiments" />} />
            <Route path="/evaluator" element={<QaReportsHubPage initialTab="evaluator" />} />
            <Route path="/reports" element={<QaReportsHubPage initialTab="reports" />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<SettingsPage />} />
            <Route path="/profile" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </AgencyProvider>
    </BrowserRouter>
  );
}

export default App;
