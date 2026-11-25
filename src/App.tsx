import React, { useEffect, useState } from 'react';
import { AdminConsoleView } from './components/AdminConsoleView';
import { DeploymentPackagesView } from './components/DeploymentPackagesView';
import { InvoiceQrGeneratorView } from './components/InvoiceQrGeneratorView';
import { SubscriberAppView } from './components/SubscriberAppView';
import { AGENCY_LABEL, EMERGENCY_CALL_NUMBER } from './types';

type ActiveView = 'subscriber' | 'admin' | 'qr' | 'packages';

function getInitialView(): ActiveView {
  if (typeof window === 'undefined') return 'subscriber';
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  if (mode === 'admin') return 'admin';
  if (mode === 'qr') return 'qr';
  if (mode === 'packages') return 'packages';
  return 'subscriber';
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>(getInitialView);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (activeView === 'subscriber') {
      url.searchParams.delete('mode');
    } else {
      url.searchParams.set('mode', activeView);
    }
    window.history.replaceState({}, '', url.toString());
  }, [activeView]);

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-[#0F2A43] flex flex-col">
      {/* Top Bar Contract : 3 zones strictes séparées par gap-8 */}
      <header className="sticky top-0 z-30 border-b border-[#C9D6E3] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1 : Single text wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('subscriber')}
            className="font-display text-lg font-bold tracking-tight text-[#005CA9] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Alerte Gaz
          </button>

          {/* Zone 2 : Liens de navigation single-line */}
          <nav className="flex items-center gap-5 overflow-x-auto text-sm font-medium text-[#4A6178]">
            <button
              type="button"
              onClick={() => setActiveView('subscriber')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'subscriber'
                  ? 'text-[#0F2A43] font-semibold underline decoration-[#005CA9] decoration-2 underline-offset-8'
                  : 'hover:text-[#0F2A43]'
              }`}
            >
              App Abonné
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'admin'
                  ? 'text-[#0F2A43] font-semibold underline decoration-[#005CA9] decoration-2 underline-offset-8'
                  : 'hover:text-[#0F2A43]'
              }`}
            >
              Console Admin
            </button>
            <button
              type="button"
              onClick={() => setActiveView('qr')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'qr'
                  ? 'text-[#0F2A43] font-semibold underline decoration-[#005CA9] decoration-2 underline-offset-8'
                  : 'hover:text-[#0F2A43]'
              }`}
            >
              QR Factures
            </button>
            <button
              type="button"
              onClick={() => setActiveView('packages')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'packages'
                  ? 'text-[#0F2A43] font-semibold underline decoration-[#005CA9] decoration-2 underline-offset-8'
                  : 'hover:text-[#0F2A43]'
              }`}
            >
              Win7 &amp; Android
            </button>
          </nav>

          {/* Zone 3 : 1 primary action */}
          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveView(activeView === 'subscriber' ? 'admin' : 'subscriber')}
              className={`min-h-[38px] rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'subscriber'
                  ? 'bg-[#005CA9] hover:bg-[#004a8a]'
                  : 'bg-[#C8102E] hover:bg-[#a60d26]'
              }`}
            >
              {activeView === 'subscriber' ? 'Ouvrir Console Admin' : 'Signaler une fuite'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {activeView === 'subscriber' && (
          <SubscriberAppView onAlertSubmitted={() => {}} />
        )}
        {activeView === 'admin' && (
          <AdminConsoleView
            onGoToSubscriber={() => setActiveView('subscriber')}
            onGoToPackages={() => setActiveView('packages')}
          />
        )}
        {activeView === 'qr' && <InvoiceQrGeneratorView />}
        {activeView === 'packages' && <DeploymentPackagesView />}
      </main>

      <footer className="border-t border-[#C9D6E3] bg-white py-4 text-xs text-[#4A6178]">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>Alerte Gaz — {AGENCY_LABEL}</span>
          <span className="font-mono tabular-nums">
            Urgence : {EMERGENCY_CALL_NUMBER} · Alerte SMS automatique
          </span>
        </div>
      </footer>
    </div>
  );
}
