import { useEffect, useState } from 'react';
import { Factory, ShoppingCart, LayoutDashboard, Cpu, Radio, BarChart3, TrendingUp, Bell, BellOff, Download, FlaskConical, Settings, FileBarChart } from 'lucide-react';
import OrderPage from './OrderPage';
import DashboardPage from './DashboardPage';
import PlcMappingPage from './PlcMappingPage';
import FactoryLayoutPage from './FactoryLayoutPage';
import ProductionLogPage from './ProductionLogPage';
import DataQualityPage from './DataQualityPage';
import TestPage from './TestPage';
import SettingsPage from './SettingsPage';
import ProductionReportPage from './ProductionReportPage';
import { usePushNotifications } from '@/hooks/use-push-notifications';
import PwaInstallPrompt from '@/components/PwaInstallPrompt';
import { usePushTriggers } from '@/hooks/use-push-triggers';
import { useOrderAutoLink } from '@/hooks/use-order-auto-link';

const tabs = [
  { id: 'orders', label: '고객 주문', icon: <ShoppingCart className="w-4 h-4" /> },
  { id: 'dashboard', label: '대시보드', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'layout', label: '디지털 트윈', icon: <Radio className="w-4 h-4" /> },
  { id: 'quality', label: '품질 분석', icon: <TrendingUp className="w-4 h-4" /> },
  { id: 'logs', label: '생산 이력', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'report', label: '리포트', icon: <FileBarChart className="w-4 h-4" /> },
  { id: 'plc', label: 'PLC 주소', icon: <Cpu className="w-4 h-4" /> },
  { id: 'test', label: '테스트', icon: <FlaskConical className="w-4 h-4" /> },
  { id: 'settings', label: '설정', icon: <Settings className="w-4 h-4" /> },
] as const;

type TabId = (typeof tabs)[number]['id'];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void> | void;
}

const Index = () => {
  const [activeTab, setActiveTab] = useState<TabId>('orders');
  const { isSubscribed, loading, supported, subscribe, unsubscribe } = usePushNotifications();

  usePushTriggers();
  useOrderAutoLink();

  // PWA install prompt
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Listen for beforeinstallprompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      setDeferredPrompt(null);
    }
  };

  const renderPage = () => {
    switch (activeTab) {
      case 'orders': return <OrderPage />;
      case 'dashboard': return <DashboardPage />;
      case 'layout': return <FactoryLayoutPage />;
      case 'quality': return <DataQualityPage />;
      case 'logs': return <ProductionLogPage />;
      case 'report': return <ProductionReportPage />;
      case 'plc': return <PlcMappingPage />;
      case 'test': return <TestPage />;
      case 'settings': return <SettingsPage />;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 shrink-0">
            <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
              <Factory className="w-6 h-6 text-primary" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-lg font-bold text-foreground tracking-tight">정공 시스템</h1>
              <p className="text-xs text-muted-foreground">제조실행시스템 v2.0</p>
            </div>
          </div>

          <nav className="flex gap-1 bg-secondary rounded-lg p-1 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.icon}
                <span className="hidden lg:inline">{tab.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1 shrink-0">
            {deferredPrompt && (
              <button
                onClick={handleInstall}
                className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all"
                title="앱 설치"
              >
                <Download className="w-5 h-5" />
              </button>
            )}

            {supported && (
              <button
                onClick={isSubscribed ? unsubscribe : subscribe}
                disabled={loading}
                className={`p-2 rounded-lg transition-all ${
                  isSubscribed
                    ? 'text-primary bg-primary/10'
                    : 'text-muted-foreground hover:text-primary hover:bg-primary/10'
                }`}
                title={isSubscribed ? '알림 해제' : '알림 받기'}
              >
                {isSubscribed ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        <PwaInstallPrompt />
        {renderPage()}
      </main>
    </div>
  );
};

export default Index;
