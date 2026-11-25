import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, QrCode } from 'lucide-react';
import { AGENCY_LABEL, EMERGENCY_CALL_NUMBER } from '../types';

interface SampleInvoice {
  invoiceRef: string;
  subscriberName: string;
  meterId: string;
  address: string;
  subscriberPhone: string;
}

const SAMPLE_INVOICES: SampleInvoice[] = [
  {
    invoiceRef: '279011350015199',
    subscriberName: 'Abonné Sonelgaz Sidi Ali',
    meterId: 'GZ-99412',
    address: 'Sidi Ali, Mostaganem',
    subscriberPhone: '',
  },
  {
    invoiceRef: 'FAC-2026-00519',
    subscriberName: 'Nadia Mansouri',
    meterId: 'GZ-78204',
    address: '8 Avenue des Martyrs, Bât. B',
    subscriberPhone: '0670448120',
  },
  {
    invoiceRef: 'FAC-2026-00603',
    subscriberName: 'Yacine Khelifi',
    meterId: 'GZ-44109',
    address: '27 Lotissement Les Oliviers',
    subscriberPhone: '0662901145',
  },
];

export function InvoiceQrGeneratorView() {
  const [invoiceRef, setInvoiceRef] = useState(SAMPLE_INVOICES[0].invoiceRef);
  const [subscriberName, setSubscriberName] = useState(SAMPLE_INVOICES[0].subscriberName);
  const [meterId, setMeterId] = useState(SAMPLE_INVOICES[0].meterId);
  const [address, setAddress] = useState(SAMPLE_INVOICES[0].address);
  const [subscriberPhone, setSubscriberPhone] = useState(SAMPLE_INVOICES[0].subscriberPhone);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const payload = useMemo(() => {
    const parts = [invoiceRef.trim() || 'FAC-0000'];
    if (subscriberName.trim()) parts.push(`NOM:${subscriberName.trim()}`);
    if (meterId.trim()) parts.push(`COMPTEUR:${meterId.trim()}`);
    if (address.trim()) parts.push(`ADR:${address.trim()}`);
    if (subscriberPhone.trim()) parts.push(`TEL:${subscriberPhone.trim()}`);
    return parts.join('|');
  }, [invoiceRef, subscriberName, meterId, address, subscriberPhone]);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F2A43',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [payload]);

  const applySample = (sample: SampleInvoice) => {
    setInvoiceRef(sample.invoiceRef);
    setSubscriberName(sample.subscriberName);
    setMeterId(sample.meterId);
    setAddress(sample.address);
    setSubscriberPhone(sample.subscriberPhone);
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR_${invoiceRef.trim() || 'facture'}.png`;
    link.click();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 text-[#0F2A43] sm:px-6 lg:px-8">
      <div className="mb-6 border-b border-[#C9D6E3] pb-5">
        <p className="text-xs font-semibold text-[#4A6178]">{AGENCY_LABEL} · Impression &amp; Test</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F2A43] sm:text-3xl">
          Générateur de QR Codes Factures
        </h1>
        <p className="mt-1 text-sm text-[#4A6178]">
          Créez les codes à imprimer sur les factures de gaz des abonnés. Scannez-les directement avec l’application
          Android pour pré-remplir la référence lors d’une alerte SMS d’astreinte.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Formulaire */}
        <section className="rounded-2xl border border-[#C9D6E3] bg-white p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0F2A43]">Données encodées dans le QR Code</h2>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_INVOICES.map((s) => (
                <button
                  key={s.invoiceRef}
                  type="button"
                  onClick={() => applySample(s)}
                  className="min-h-[34px] cursor-pointer rounded-lg border border-[#C9D6E3] bg-[#F3F6FA] px-2.5 py-1 font-mono text-xs font-medium text-[#0F2A43] hover:bg-slate-200/70 whitespace-nowrap"
                >
                  {s.invoiceRef}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="genRef" className="block text-xs font-semibold text-[#0F2A43]">
                Référence Facture
              </label>
              <input
                id="genRef"
                type="text"
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#C9D6E3] px-3 font-mono text-sm text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="genMeter" className="block text-xs font-semibold text-[#0F2A43]">
                N° Compteur Gaz
              </label>
              <input
                id="genMeter"
                type="text"
                value={meterId}
                onChange={(e) => setMeterId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#C9D6E3] px-3 font-mono text-sm text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="genName" className="block text-xs font-semibold text-[#0F2A43]">
                Nom de l’abonné
              </label>
              <input
                id="genName"
                type="text"
                value={subscriberName}
                onChange={(e) => setSubscriberName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#C9D6E3] px-3 text-sm text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="genPhone" className="block text-xs font-semibold text-[#0F2A43]">
                Téléphone abonné
              </label>
              <input
                id="genPhone"
                type="text"
                value={subscriberPhone}
                onChange={(e) => setSubscriberPhone(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#C9D6E3] px-3 font-mono text-sm text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="genAddress" className="block text-xs font-semibold text-[#0F2A43]">
                Adresse complète
              </label>
              <input
                id="genAddress"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#C9D6E3] px-3 text-sm text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5">
            <div className="mb-1 text-xs font-semibold text-[#4A6178]">Chaîne brute encodée</div>
            <div className="break-all rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-3 font-mono text-xs text-[#0F2A43]">
              {payload}
            </div>
          </div>
        </section>

        {/* Aperçu Facture avec QR code scannable */}
        <aside className="rounded-2xl border border-[#C9D6E3] bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#C9D6E3]/70 pb-3">
            <div>
              <div className="text-xs font-semibold text-[#4A6178]">{AGENCY_LABEL} · Aperçu Facture</div>
              <div className="font-mono text-base font-bold text-[#0F2A43]">{invoiceRef || 'FAC-0000'}</div>
            </div>
            <QrCode className="h-5 w-5 text-[#005CA9]" />
          </div>

          <div className="mt-5 flex flex-col items-center rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-5 text-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code Facture ${invoiceRef}`}
                className="h-56 w-56 rounded-lg border border-[#C9D6E3] bg-white p-2"
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center rounded-lg border border-[#C9D6E3] bg-white text-xs text-[#4A6178]">
                Génération du QR...
              </div>
            )}
            <div className="mt-3 text-sm font-bold text-[#0F2A43]">{subscriberName || 'Abonné Gaz'}</div>
            <div className="mt-0.5 text-xs text-[#4A6178]">{address || 'Adresse non renseignée'}</div>
            <div className="mt-1 font-mono text-xs text-[#005CA9]">
              Compteur : {meterId || '—'} · Urgence : {EMERGENCY_CALL_NUMBER}
            </div>
          </div>

          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!qrDataUrl}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#005CA9] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004a8a] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Télécharger PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#C9D6E3] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F2A43] hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              Imprimer
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
