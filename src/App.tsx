import { useMemo, useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { ReportSheet } from './components/ReportSheet';
import { ShareCardScreen } from './components/ShareCardScreen';
import { useVoltDownData } from './hooks/useVoltDownData';
import type { AppScreen, PendingReport, ReportWithStatus } from './lib/types';

export function App() {
  const {
    reports,
    confirmedReportIds,
    isOnline,
    isSyncing,
    pendingCount,
    submitReport,
    confirmWorking,
  } = useVoltDownData();
  const [screen, setScreen] = useState<AppScreen>('home');
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [lastSubmittedReport, setLastSubmittedReport] = useState<ReportWithStatus | null>(null);
  const [focusCoords, setFocusCoords] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );

  const activeShareReport = useMemo(() => {
    if (!activeReportId) return lastSubmittedReport;
    return reports.find((item) => item.id === activeReportId) ?? lastSubmittedReport;
  }, [activeReportId, lastSubmittedReport, reports]);

  const handleReportSubmit = async (pending: PendingReport) => {
    const optimistic = await submitReport(pending);
    setActiveReportId(optimistic.id);
    setLastSubmittedReport(optimistic);
    setFocusCoords({ latitude: pending.latitude, longitude: pending.longitude });
    setScreen('share');
  };

  if (screen === 'report') {
    return (
      <ReportSheet
        onBack={() => setScreen('home')}
        onSubmitReport={handleReportSubmit}
      />
    );
  }

  if (screen === 'share' && activeShareReport) {
    return (
      <ShareCardScreen
        report={activeShareReport}
        allReports={reports}
        onBackToHome={() => setScreen('home')}
      />
    );
  }

  return (
    <HomeScreen
      reports={reports}
      confirmedReportIds={confirmedReportIds}
      isOnline={isOnline}
      isSyncing={isSyncing}
      pendingCount={pendingCount}
      focusCoords={focusCoords}
      onOpenReport={() => setScreen('report')}
      onConfirmWorking={(reportId) => void confirmWorking(reportId)}
    />
  );
}
export default App;
