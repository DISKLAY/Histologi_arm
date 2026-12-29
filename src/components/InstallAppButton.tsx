import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type StandaloneNavigator = Navigator & { standalone?: boolean };

export function InstallAppButton({ onInstructions }: { onInstructions: () => void }) {
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches
      || (window.navigator as StandaloneNavigator).standalone === true;
    if (isStandalone) setInstalled(true);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      promptRef.current = event as BeforeInstallPromptEvent;
    };
    const onAppInstalled = () => {
      promptRef.current = null;
      setInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async () => {
    const promptEvent = promptRef.current;
    if (!promptEvent) {
      onInstructions();
      return;
    }

    promptRef.current = null;
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch {
      onInstructions();
    } finally {
      setInstalling(false);
    }
  };

  if (installed) {
    return <span className="install-installed" role="status"><Icon name="check" size={17} />Приложение установлено</span>;
  }

  return (
    <button
      type="button"
      className="primary-button install-button"
      title="Установить как PWA"
      disabled={installing}
      onClick={() => void install()}
    >
      <Icon name="download" size={18} />
      {installing ? 'Устанавливаем…' : 'Установить приложение'}
    </button>
  );
}
