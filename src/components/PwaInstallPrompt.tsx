import { useEffect, useState } from 'react';
import { Download, Share, Plus, X, Smartphone } from 'lucide-react';

const DISMISS_KEY = 'pwa-prompt-dismissed-until';
const INSTALLED_KEY = 'pwa-installed';
const REMIND_LATER_DAYS = 7;

type Platform = 'chromium' | 'ios' | 'other' | 'installed' | 'hidden';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const detectIOS = () =>
  /iPhone|iPad|iPod/i.test(navigator.userAgent) && !(window as unknown as { MSStream?: unknown }).MSStream;

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

const PwaInstallPrompt = () => {
  const [platform, setPlatform] = useState<Platform>('hidden');
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone() || localStorage.getItem(INSTALLED_KEY) === '1') {
      setPlatform('installed');
      return;
    }

    const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    if (dismissedUntil && Date.now() < dismissedUntil) {
      setPlatform('hidden');
      return;
    }

    if (detectIOS()) {
      setPlatform('ios');
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
      setPlatform('chromium');
    };

    const onInstalled = () => {
      localStorage.setItem(INSTALLED_KEY, '1');
      setPlatform('installed');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now() + REMIND_LATER_DAYS * 86400_000));
    setPlatform('hidden');
  };

  const handleChromiumInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') {
      localStorage.setItem(INSTALLED_KEY, '1');
      setPlatform('installed');
    } else {
      handleDismiss();
    }
  };

  if (platform === 'hidden' || platform === 'installed') return null;

  return (
    <div className="card-industrial border border-primary/30 bg-primary/5 relative animate-fade-in">
      <button
        onClick={handleDismiss}
        className="absolute top-3 right-3 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        aria-label="닫기"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex items-start gap-4 pr-8">
        <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 shrink-0">
          <Smartphone className="w-6 h-6 text-primary" />
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="text-base font-bold text-foreground mb-1">
            정공 MES 를 앱처럼 사용하세요
          </h3>
          <p className="text-sm text-muted-foreground mb-4">
            홈 화면에 추가하면 전체화면 앱으로 열리고 푸시 알림도 받을 수 있어요.
          </p>

          {platform === 'chromium' && (
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={handleChromiumInstall}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium transition-colors"
              >
                <Download className="w-4 h-4" />
                지금 설치
              </button>
              <button
                onClick={handleDismiss}
                className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                나중에
              </button>
            </div>
          )}

          {platform === 'ios' && (
            <ol className="space-y-2 text-sm text-foreground">
              <li className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">1</span>
                <span>Safari 하단</span>
                <Share className="w-4 h-4 text-primary" />
                <span>공유 버튼 탭</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">2</span>
                <Plus className="w-4 h-4 text-primary" />
                <span>"홈 화면에 추가" 선택</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">3</span>
                <span>우측 상단 "추가" 탭</span>
              </li>
            </ol>
          )}

          {platform === 'other' && (
            <p className="text-sm text-muted-foreground">
              브라우저의 "설치" 또는 "홈 화면에 추가" 메뉴에서 앱을 설치할 수 있어요.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default PwaInstallPrompt;
