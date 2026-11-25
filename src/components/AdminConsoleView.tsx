import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  MessageSquarePlus,
  Phone,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
  Volume2,
  X,
} from 'lucide-react';
import {
  AGENCY_LABEL,
  AlertStatus,
  GasAlert,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from '../types';
import { parseIncomingSmsText } from '../utils/qrParser';

interface AdminConsoleViewProps {
  onGoToSubscriber: () => void;
  onGoToPackages: () => void;
}

type StatusFilter = 'all' | AlertStatus;

const SAMPLE_SMS = `ALERTE FUITE GAZ
Ref: FAC-2026-00481
Motif: Odeur de gaz
Date: 25/11/2026 14:30
Position: https://maps.google.com/?q=36.102400,0.418200`;

export function AdminConsoleView({ onGoToSubscriber, onGoToPackages }: AdminConsoleViewProps) {
  const [alerts, setAlerts] = useState<GasAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dispatcherNote, setDispatcherNote] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [sirenEnabled, setSirenEnabled] = useState(true);
  const [streamConnected, setStreamConnected] = useState(false);

  const [smsImportOpen, setSmsImportOpen] = useState(false);
  const [rawSmsInput, setRawSmsInput] = useState('');
  const [senderPhoneInput, setSenderPhoneInput] = useState('');
  const [importingSms, setImportingSms] = useState(false);

  const sirenEnabledRef = useRef(sirenEnabled);
  sirenEnabledRef.current = sirenEnabled;

  const playEmergencyChime = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [0, 0.28, 0.56].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(980, now + offset);
        osc.frequency.setValueAtTime(1260, now + offset + 0.1);
        gain.gain.setValueAtTime(0.18, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.25);
      });
    } catch {
      // Lecture audio bloquée tant que l'utilisateur n'a pas interagi
    }
  };

  const fetchAlerts = async () => {
    setError(null);
    try {
      const res = await fetch('/api/alerts');
      if (!res.ok) throw new Error('Impossible de charger les alertes.');
      const data = (await res.json()) as GasAlert[];
      setAlerts(data);
      if (data.length > 0) {
        setSelectedId((prev) => (prev && data.some((a) => a.id === prev) ? prev : data[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAlerts();

    const evtSource = new EventSource('/api/alerts/stream');
    evtSource.addEventListener('connected', () => {
      setStreamConnected(true);
    });

    evtSource.addEventListener('alert_created', (event) => {
      try {
        const created = JSON.parse((event as MessageEvent).data) as GasAlert;
        setAlerts((prev) => {
          if (prev.some((a) => a.id === created.id)) return prev;
          return [created, ...prev];
        });
        setSelectedId(created.id);
        if (sirenEnabledRef.current) {
          playEmergencyChime();
        }
      } catch {
        // Ignorer événement invalide
      }
    });

    evtSource.addEventListener('alert_updated', (event) => {
      try {
        const updated = JSON.parse((event as MessageEvent).data) as GasAlert;
        setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      } catch {
        // Ignorer
      }
    });

    evtSource.addEventListener('alert_deleted', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as { id: string };
        setAlerts((prev) => prev.filter((a) => a.id !== payload.id));
      } catch {
        // Ignorer
      }
    });

    evtSource.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      evtSource.close();
    };
  }, []);

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedId) ?? null,
    [alerts, selectedId]
  );

  useEffect(() => {
    setDispatcherNote(selectedAlert?.dispatcherNote ?? '');
  }, [selectedAlert?.id, selectedAlert?.dispatcherNote]);

  const parsedSmsPreview = useMemo(() => {
    if (!rawSmsInput.trim()) return null;
    return parseIncomingSmsText(rawSmsInput, senderPhoneInput);
  }, [rawSmsInput, senderPhoneInput]);

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.invoiceRef.toLowerCase().includes(q) ||
        a.subscriberName.toLowerCase().includes(q) ||
        a.address.toLowerCase().includes(q) ||
        a.motifLabel.toLowerCase().includes(q) ||
        a.meterId.toLowerCase().includes(q)
      );
    });
  }, [alerts, statusFilter, searchQuery]);

  const metrics = useMemo(() => {
    return {
      total: alerts.length,
      nouvelles: alerts.filter((a) => a.status === 'nouvelle').length,
      enRoute: alerts.filter((a) => a.status === 'equipe_envoyee').length,
      securisees: alerts.filter((a) => a.status === 'securisee' || a.status === 'cloturee').length,
    };
  }, [alerts]);

  const handleImportSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedSmsPreview) return;
    setImportingSms(true);
    setError(null);

    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceRef: parsedSmsPreview.invoiceRef,
          subscriberPhone: parsedSmsPreview.subscriberPhone,
          motifId: parsedSmsPreview.motifId,
          motifLabel: parsedSmsPreview.motifLabel,
          severity: parsedSmsPreview.severity,
          latitude: parsedSmsPreview.latitude,
          longitude: parsedSmsPreview.longitude,
          smsTarget: 'Astreinte SMS',
          smsBody: parsedSmsPreview.rawSms,
          source: 'sms-import',
        }),
      });
      if (!res.ok) throw new Error("Échec de l'importation du SMS.");
      const created = (await res.json()) as GasAlert;
      setAlerts((prev) => (prev.some((a) => a.id === created.id) ? prev : [created, ...prev]));
      setSelectedId(created.id);
      setRawSmsInput('');
      setSenderPhoneInput('');
      setSmsImportOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'importation du SMS.");
    } finally {
      setImportingSms(false);
    }
  };

  const handleUpdateStatus = async (id: string, nextStatus: AlertStatus) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/alerts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          dispatcherNote,
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as GasAlert;
        setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveNote = async () => {
    if (!selectedAlert) return;
    await handleUpdateStatus(selectedAlert.id, selectedAlert.status);
  };

  const handleDeleteAlert = async (id: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/alerts/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setAlerts((prev) => {
          const remaining = prev.filter((a) => a.id !== id);
          if (selectedId === id) {
            setSelectedId(remaining[0]?.id ?? null);
          }
          return remaining;
        });
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const formatDateTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const renderStatusText = (status: AlertStatus) => {
    switch (status) {
      case 'nouvelle':
        return (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#C8102E]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {STATUS_LABELS[status]}
          </span>
        );
      case 'equipe_envoyee':
        return (
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
            <Truck className="h-3.5 w-3.5 shrink-0" />
            {STATUS_LABELS[status]}
          </span>
        );
      case 'securisee':
        return (
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B7F4B]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            {STATUS_LABELS[status]}
          </span>
        );
      case 'cloturee':
        return (
          <span className="inline-flex items-center gap-1.5 font-medium text-[#4A6178]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {STATUS_LABELS[status]}
          </span>
        );
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 text-[#0F2A43] sm:px-6 lg:px-8">
      {/* En-tête Console Admin */}
      <div className="mb-6 flex flex-col gap-4 border-b border-[#C9D6E3] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#4A6178]">
            <span>{AGENCY_LABEL} · Poste Administrateur Windows 7 (32-bit) &amp; Web</span>
            <span aria-hidden="true">·</span>
            <span className={streamConnected ? 'font-semibold text-[#1B7F4B]' : 'text-[#4A6178]'}>
              {streamConnected ? 'Flux temps réel actif' : 'Synchronisation HTTP'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-semibold text-[#0F2A43]">
              Astreinte SMS active
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F2A43] sm:text-3xl">
            Console de Supervision Fuite Gaz
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSmsImportOpen((v) => !v)}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#005CA9] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#004a8a] whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="h-4 w-4" />
            Importer un SMS reçu
          </button>

          <button
            type="button"
            onClick={() => setSirenEnabled((v) => !v)}
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
              sirenEnabled
                ? 'border-[#C8102E]/40 bg-red-50 text-[#C8102E]'
                : 'border-[#C9D6E3] bg-white text-[#4A6178]'
            }`}
          >
            {sirenEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            {sirenEnabled ? 'Alarme sonore active' : 'Alarme coupée'}
          </button>

          <button
            type="button"
            onClick={playEmergencyChime}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#C9D6E3] bg-white px-3 py-2 text-xs font-medium text-[#0F2A43] hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Volume2 className="h-4 w-4" />
            Tester alarme
          </button>

          <button
            type="button"
            onClick={onGoToPackages}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg bg-[#0F2A43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163a5c] whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Logiciel Windows 7 (32-bit)
          </button>
        </div>
      </div>

      {/* Panneau d'importation d'un SMS reçu sur 0661970668 */}
      {smsImportOpen && (
        <form
          onSubmit={(e) => void handleImportSms(e)}
          className="mb-6 rounded-2xl border-2 border-[#005CA9] bg-white p-5"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#C9D6E3] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#0F2A43]">
                Enregistrer un SMS reçu
              </h2>
              <p className="text-xs text-[#4A6178]">
                Collez le SMS envoyé par un abonné (même hors connexion internet) pour extraire automatiquement la
                référence facture, le motif et le lien GPS Google Maps.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSmsImportOpen(false)}
              aria-label="Fermer"
              className="rounded-lg p-1.5 text-[#4A6178] hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center justify-between">
                <label htmlFor="smsPasteArea" className="text-xs font-semibold text-[#0F2A43]">
                  Texte complet du SMS reçu
                </label>
                <button
                  type="button"
                  onClick={() => setRawSmsInput(SAMPLE_SMS)}
                  className="text-xs font-semibold text-[#005CA9] hover:underline"
                >
                  Remplir un exemple
                </button>
              </div>
              <textarea
                id="smsPasteArea"
                rows={5}
                value={rawSmsInput}
                onChange={(e) => setRawSmsInput(e.target.value)}
                placeholder={'ALERTE FUITE GAZ\nRef: FAC-2026-00481\nMotif: Odeur de gaz\nPosition: https://maps.google.com/?q=36.1024,0.4182'}
                className="w-full rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-3 font-mono text-xs text-[#0F2A43] focus:border-[#005CA9] focus:bg-white focus:outline-none"
              />
              <div>
                <label htmlFor="senderPhone" className="block text-xs font-semibold text-[#0F2A43]">
                  Numéro de l&apos;expéditeur (optionnel)
                </label>
                <input
                  id="senderPhone"
                  type="text"
                  value={senderPhoneInput}
                  onChange={(e) => setSenderPhoneInput(e.target.value)}
                  placeholder="Ex : 0655123490"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#C9D6E3] px-3 font-mono text-xs text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-4 lg:col-span-5">
              <div>
                <div className="text-xs font-bold text-[#005CA9]">Aperçu extrait automatiquement</div>
                {parsedSmsPreview ? (
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#4A6178]">Référence :</dt>
                      <dd className="font-mono font-bold text-[#0F2A43]">{parsedSmsPreview.invoiceRef}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#4A6178]">Motif :</dt>
                      <dd className="font-semibold text-[#0F2A43]">{parsedSmsPreview.motifLabel}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#4A6178]">GPS détecté :</dt>
                      <dd className="font-mono text-[#0F2A43]">
                        {parsedSmsPreview.latitude !== null && parsedSmsPreview.longitude !== null
                          ? `${parsedSmsPreview.latitude.toFixed(5)}, ${parsedSmsPreview.longitude.toFixed(5)}`
                          : 'Non présent'}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="mt-2 text-xs text-[#4A6178]">
                    Collez le message à gauche pour vérifier la référence facture et les coordonnées GPS extraites.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={!parsedSmsPreview || importingSms}
                className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-[#1B7F4B] px-4 py-2 text-xs font-bold text-white hover:bg-[#14653b] disabled:opacity-50"
              >
                {importingSms ? 'Enregistrement...' : 'Ajouter à la liste des alertes'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* KPI Strip 4 colonnes */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#C9D6E3] bg-white p-4">
          <div className="text-xs font-medium text-[#4A6178]">Total alertes reçues</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#0F2A43] tabular-nums">{metrics.total}</div>
        </div>
        <div className="rounded-xl border border-[#C9D6E3] bg-white p-4">
          <div className="text-xs font-medium text-[#C8102E]">Nouvelles urgences</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#C8102E] tabular-nums">{metrics.nouvelles}</div>
        </div>
        <div className="rounded-xl border border-[#C9D6E3] bg-white p-4">
          <div className="text-xs font-medium text-amber-700">Équipes en route</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">{metrics.enRoute}</div>
        </div>
        <div className="rounded-xl border border-[#C9D6E3] bg-white p-4">
          <div className="text-xs font-medium text-[#1B7F4B]">Sécurisées / Clôturées</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#1B7F4B] tabular-nums">{metrics.securisees}</div>
        </div>
      </div>

      {/* Barre de filtres et recherche */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#C9D6E3] bg-white p-1">
          {(
            [
              { id: 'all', label: 'Toutes' },
              { id: 'nouvelle', label: 'Nouvelles' },
              { id: 'equipe_envoyee', label: 'Équipe en route' },
              { id: 'securisee', label: 'Sécurisées' },
              { id: 'cloturee', label: 'Clôturées' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[36px] cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-[#005CA9] text-white'
                  : 'text-[#4A6178] hover:text-[#0F2A43]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4A6178]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher facture, nom, adresse..."
              className="min-h-[40px] w-full rounded-lg border border-[#C9D6E3] bg-white pl-9 pr-3 text-sm text-[#0F2A43] placeholder:text-[#4A6178] focus:border-[#005CA9] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void fetchAlerts()}
            aria-label="Actualiser les alertes"
            className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg border border-[#C9D6E3] bg-white text-[#0F2A43] hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#C8102E] bg-red-50 px-4 py-3 text-sm text-[#C8102E]">{error}</div>
      )}

      {/* Tableau + Fiche d'intervention */}
      {loading ? (
        <div className="rounded-2xl border border-[#C9D6E3] bg-white p-6">
          <div className="space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-11 rounded-lg bg-[#F3F6FA]" />
            ))}
          </div>
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="rounded-2xl border border-[#C9D6E3] bg-white p-10 text-center">
          <h2 className="text-lg font-bold text-[#0F2A43]">
            {alerts.length === 0 ? 'Aucune alerte fuite de gaz enregistrée' : 'Aucune alerte ne correspond au filtre'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#4A6178]">
            {alerts.length === 0
              ? 'Dès qu’un abonné scanne sa facture et envoie son alerte, elle s’affiche ici. Vous pouvez aussi importer un SMS reçu directement.'
              : 'Modifiez votre recherche ou changez de filtre de statut pour afficher les alertes.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onGoToSubscriber}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl bg-[#C8102E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#a60d26]"
            >
              Ouvrir l’application Abonné pour tester
            </button>
            <button
              type="button"
              onClick={() => setSmsImportOpen(true)}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl bg-[#005CA9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#004a8a]"
            >
              Importer un SMS reçu
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Liste des alertes */}
          <div className="overflow-hidden rounded-2xl border border-[#C9D6E3] bg-white lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#C9D6E3] bg-[#F3F6FA] text-xs font-semibold text-[#4A6178]">
                    <th className="px-4 py-3">Date / Heure</th>
                    <th className="px-4 py-3">Réf. Facture</th>
                    <th className="px-4 py-3">Motif &amp; Gravité</th>
                    <th className="px-4 py-3">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C9D6E3]/60">
                  {filteredAlerts.map((alert) => {
                    const isSelected = alert.id === selectedAlert?.id;
                    return (
                      <tr
                        key={alert.id}
                        onClick={() => setSelectedId(alert.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#005CA9]/8' : 'hover:bg-[#F3F6FA]/70'
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-xs text-[#4A6178] tabular-nums whitespace-nowrap">
                          {formatDateTime(alert.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-bold text-[#0F2A43]">{alert.invoiceRef}</div>
                          {alert.subscriberName && (
                            <div className="text-xs text-[#4A6178]">{alert.subscriberName}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#0F2A43]">{alert.motifLabel}</div>
                          <div className="mt-0.5 text-xs text-[#4A6178]">
                            Gravité : {SEVERITY_LABELS[alert.severity]}
                            {alert.latitude !== null ? ' · GPS actif' : ' · Sans GPS'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">{renderStatusText(alert.status)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Fiche détaillée de l'alerte sélectionnée */}
          <aside className="rounded-2xl border border-[#C9D6E3] bg-white p-5 lg:col-span-5">
            {selectedAlert ? (
              <div>
                <div className="flex items-start justify-between gap-3 border-b border-[#C9D6E3] pb-4">
                  <div>
                    <div className="font-mono text-xs text-[#4A6178]">{selectedAlert.id}</div>
                    <h2 className="mt-0.5 text-lg font-bold text-[#0F2A43]">{selectedAlert.motifLabel}</h2>
                    <div className="mt-1 text-xs text-[#4A6178]">
                      Reçue le{' '}
                      <span className="font-mono tabular-nums">{formatDateTime(selectedAlert.createdAt)}</span> ·{' '}
                      {renderStatusText(selectedAlert.status)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    aria-label="Imprimer la fiche"
                    className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg border border-[#C9D6E3] text-[#4A6178] hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>

                <dl className="mt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4A6178]">Référence facture</dt>
                    <dd className="font-mono font-bold text-[#0F2A43]">{selectedAlert.invoiceRef}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4A6178]">Abonné</dt>
                    <dd className="font-medium text-[#0F2A43]">{selectedAlert.subscriberName || 'Non renseigné'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4A6178]">N° Compteur</dt>
                    <dd className="font-mono text-[#0F2A43]">{selectedAlert.meterId || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4A6178]">Adresse</dt>
                    <dd className="text-right text-[#0F2A43]">{selectedAlert.address || 'Non renseignée'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4A6178]">Tél. abonné</dt>
                    <dd>
                      {selectedAlert.subscriberPhone ? (
                        <a
                          href={`tel:${selectedAlert.subscriberPhone}`}
                          className="inline-flex items-center gap-1 font-mono font-semibold text-[#005CA9] hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {selectedAlert.subscriberPhone}
                        </a>
                      ) : (
                        <span className="text-[#4A6178]">Non fourni</span>
                      )}
                    </dd>
                  </div>
                </dl>

                {/* Bloc GPS */}
                <div className="mt-4 rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F2A43]">Position GPS de l’incident</span>
                    {selectedAlert.accuracy !== null && (
                      <span className="font-mono text-xs text-[#4A6178] tabular-nums">
                        ±{selectedAlert.accuracy} m
                      </span>
                    )}
                  </div>
                  {selectedAlert.latitude !== null && selectedAlert.longitude !== null ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0F2A43] tabular-nums">
                        {selectedAlert.latitude.toFixed(6)}, {selectedAlert.longitude.toFixed(6)}
                      </span>
                      <a
                        href={`https://maps.google.com/?q=${selectedAlert.latitude},${selectedAlert.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#005CA9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#004a8a] whitespace-nowrap"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Ouvrir Google Maps
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-[#4A6178]">Le GPS n’était pas activé lors de l’envoi.</p>
                  )}
                </div>

                {/* Message SMS transmis */}
                {selectedAlert.smsBody && (
                  <div className="mt-4">
                    <div className="mb-1 text-xs font-semibold text-[#0F2A43]">
                      Contenu SMS transmis aux postes d’astreinte
                    </div>
                    <pre className="max-h-36 overflow-auto rounded-xl border border-[#C9D6E3] bg-[#0F2A43] p-3 font-mono text-xs text-slate-100 whitespace-pre-wrap">
                      {selectedAlert.smsBody}
                    </pre>
                  </div>
                )}

                {/* Note d'intervention */}
                <div className="mt-4">
                  <label htmlFor="dispatcherNote" className="block text-xs font-semibold text-[#0F2A43]">
                    Note d’intervention administrateur
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      id="dispatcherNote"
                      type="text"
                      value={dispatcherNote}
                      onChange={(e) => setDispatcherNote(e.target.value)}
                      placeholder="Ex: Technicien Ahmed dépêché à 14h20"
                      className="min-h-[40px] flex-1 rounded-lg border border-[#C9D6E3] px-3 text-sm text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveNote()}
                      disabled={updatingId === selectedAlert.id}
                      className="min-h-[40px] cursor-pointer rounded-lg border border-[#C9D6E3] bg-white px-3 text-xs font-semibold text-[#0F2A43] hover:bg-slate-50"
                    >
                      Enregistrer
                    </button>
                  </div>
                </div>

                {/* Boutons de changement de statut */}
                <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#C9D6E3] pt-4">
                  <button
                    type="button"
                    disabled={updatingId === selectedAlert.id}
                    onClick={() => void handleUpdateStatus(selectedAlert.id, 'equipe_envoyee')}
                    className="min-h-[42px] cursor-pointer rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    Équipe envoyée
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === selectedAlert.id}
                    onClick={() => void handleUpdateStatus(selectedAlert.id, 'securisee')}
                    className="min-h-[42px] cursor-pointer rounded-lg bg-[#1B7F4B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#14653b] disabled:opacity-50"
                  >
                    Zone sécurisée
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === selectedAlert.id}
                    onClick={() => void handleUpdateStatus(selectedAlert.id, 'cloturee')}
                    className="min-h-[42px] cursor-pointer rounded-lg border border-[#C9D6E3] bg-white px-3 py-2 text-xs font-semibold text-[#0F2A43] hover:bg-slate-50 disabled:opacity-50"
                  >
                    Clôturer
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === selectedAlert.id}
                    onClick={() => void handleDeleteAlert(selectedAlert.id)}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#C8102E]/40 bg-red-50 px-3 py-2 text-xs font-semibold text-[#C8102E] hover:bg-red-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Supprimer
                  </button>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}
