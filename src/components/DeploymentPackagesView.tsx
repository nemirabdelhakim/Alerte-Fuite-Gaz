import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, FileCode, Monitor, Smartphone, Terminal } from 'lucide-react';
import { AGENCY_LABEL, EMERGENCY_CALL_NUMBER } from '../types';

export function DeploymentPackagesView() {
  const [appQrUrl, setAppQrUrl] = useState('');
  const [subscriberUrl, setSubscriberUrl] = useState('');

  useEffect(() => {
    const url = `${window.location.origin}/?mode=subscriber`;
    setSubscriberUrl(url);
    QRCode.toDataURL(url, {
      width: 220,
      margin: 2,
      color: { dark: '#0F2A43', light: '#FFFFFF' },
    })
      .then(setAppQrUrl)
      .catch(() => setAppQrUrl(''));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 text-[#0F2A43] sm:px-6 lg:px-8">
      <div className="mb-6 border-b border-[#C9D6E3] pb-5">
        <p className="text-xs font-semibold text-[#4A6178]">{AGENCY_LABEL} · Déploiement Dual-Plateforme</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F2A43] sm:text-3xl">
          Applications Natives : Windows 7 (32-bit) &amp; Android
        </h1>
        <p className="mt-1 text-sm text-[#4A6178]">
          Téléchargez les programmes prêts à l’emploi pré-configurés avec ce serveur, le numéro d’urgence{' '}
          <span className="font-mono font-semibold text-[#C8102E]">{EMERGENCY_CALL_NUMBER}</span> et le poste
          d’astreinte SMS.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* CARTE 1 : WINDOWS 7 32-BIT */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#C9D6E3] bg-white p-6">
          <div>
            <div className="flex items-center gap-3 border-b border-[#C9D6E3]/70 pb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F2A43] text-white">
                <Monitor className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0F2A43]">1. Console Administrateur Windows 7 (32-bit)</h2>
                <p className="text-xs text-[#4A6178]">
                  Compatible Windows 7 x86 · Coller SMS reçu · Alarme · Google Maps
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4 text-sm text-[#0F2A43]">
              <div className="rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-4">
                <div className="font-semibold text-[#0F2A43]">
                  Option A — Exécutable immédiat sans installation (.HTA)
                </div>
                <p className="mt-1 text-xs text-[#4A6178]">
                  Fonctionne nativement par simple double-clic sur tout PC Windows 7 32-bit via{' '}
                  <span className="font-mono">mshta.exe</span>, sans installer Python ni Node.js. Inclut le bouton{' '}
                  <strong>« Coller SMS reçu »</strong>.
                </p>
                <div className="mt-3">
                  <a
                    href="/api/downloads/win7-hta"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#005CA9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004a8a]"
                  >
                    <Download className="h-4 w-4" />
                    Télécharger AlerteGaz_Admin_Win7.hta
                  </a>
                </div>
              </div>

              <div className="rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-4">
                <div className="font-semibold text-[#0F2A43]">
                  Option B — Application Bureau Python 3.8 (32-bit) + Alarme winsound
                </div>
                <p className="mt-1 text-xs text-[#4A6178]">
                  Interface desktop native Tkinter compatible Python 3.8.10 (dernière version 32-bit officielle pour
                  Windows 7) avec bip d’alerte matériel <span className="font-mono">winsound.Beep</span> et import SMS.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href="/api/downloads/win7-python"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F2A43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
                  >
                    <Download className="h-4 w-4" />
                    Télécharger AlerteGaz_Admin_Win7_32bit.py
                  </a>
                  <a
                    href="/api/downloads/win7-bat"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#C9D6E3] bg-white px-4 py-2 text-xs font-semibold text-[#0F2A43] hover:bg-slate-100"
                  >
                    <Download className="h-4 w-4" />
                    Lanceur .BAT
                  </a>
                </div>

                <div className="mt-4 rounded-lg border border-[#C9D6E3] bg-[#0F2A43] p-3 font-mono text-xs text-slate-100">
                  <div className="mb-1 flex items-center gap-1.5 text-slate-300">
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Générer un fichier .EXE autonome sur Windows 7 32-bit :</span>
                  </div>
                  <code>pip install pyinstaller</code>
                  <br />
                  <code>pyinstaller --onefile --windowed GazAlerte_Admin_Win7_32bit.py</code>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CARTE 2 : ANDROID ABONNÉS */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#C9D6E3] bg-white p-6">
          <div>
            <div className="flex items-center gap-3 border-b border-[#C9D6E3]/70 pb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#C8102E] text-white">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0F2A43]">2. Application Abonné Android</h2>
                <p className="text-xs text-[#4A6178]">
                  Extraction référence Data Matrix · GPS limité à Sidi Ali · Envoi SMS direct
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4 text-sm text-[#0F2A43]">
              <div className="rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-4">
                <div className="font-semibold text-[#0F2A43]">
                  Option A — Fichier autonome hors ligne (.HTML) &amp; PWA Android
                </div>
                <p className="mt-1 text-xs text-[#4A6178]">
                  Téléchargez la version autonome 1 fichier HTML (utilisable hors ligne dans Chrome Android sans serveur)
                  ou scannez le QR code pour ouvrir directement l’application web bilingue FR/AR.
                </p>

                <div className="mt-3">
                  <a
                    href="/api/downloads/android-html"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#005CA9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004a8a]"
                  >
                    <FileCode className="h-4 w-4" />
                    Télécharger Alerte_Gaz_Abonne.html (Hors ligne)
                  </a>
                </div>

                <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
                  {appQrUrl && (
                    <img
                      src={appQrUrl}
                      alt="QR Code Installation Android"
                      className="h-32 w-32 shrink-0 rounded-lg border border-[#C9D6E3] bg-white p-1.5"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="text-xs font-medium text-[#4A6178]">Lien direct mode abonné :</div>
                    <div className="break-all rounded-lg border border-[#C9D6E3] bg-white px-3 py-2 font-mono text-xs text-[#0F2A43]">
                      {subscriberUrl}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#C9D6E3] bg-[#F3F6FA] p-4">
                <div className="flex items-start gap-3">
                  <img
                    src="/icons/icon-192.png"
                    alt="Icône application Android Alerte Gaz"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 shrink-0 rounded-xl border border-[#C9D6E3] bg-white object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#0F2A43]">
                      Option B — Projet GitHub complet pour compiler l’APK Android
                    </div>
                    <p className="mt-1 text-xs text-[#4A6178]">
                      Inclut le projet Gradle Kotlin complet, l’icône officielle (<span className="font-mono">mipmap</span>),
                      le lecteur Data Matrix / QR (15 chiffres), le contrôle GPS strict à Sidi Ali, l’envoi SMS direct
                      et le workflow GitHub Actions (<span className="font-mono">.github/workflows/build-apk.yml</span>).
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href="/api/downloads/android-github-zip"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#C8102E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#a60d26]"
                  >
                    <Download className="h-4 w-4" />
                    Télécharger Projet GitHub APK (.ZIP)
                  </a>
                  <a
                    href="/api/downloads/app-icon"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#C9D6E3] bg-white px-4 py-2 text-xs font-semibold text-[#0F2A43] hover:bg-slate-100"
                  >
                    <Download className="h-4 w-4" />
                    Icône PNG (512×512)
                  </a>
                  <a
                    href="/api/downloads/android-kotlin"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F2A43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
                  >
                    <Download className="h-4 w-4" />
                    MainActivity.kt
                  </a>
                  <a
                    href="/api/downloads/android-manifest"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#C9D6E3] bg-white px-4 py-2 text-xs font-semibold text-[#0F2A43] hover:bg-slate-100"
                  >
                    <Download className="h-4 w-4" />
                    AndroidManifest.xml
                  </a>
                </div>

                <div className="mt-4 rounded-lg border border-[#C9D6E3] bg-[#0F2A43] p-3 font-mono text-xs text-slate-100">
                  <div className="mb-1 flex items-center gap-1.5 text-slate-300">
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Compiler automatiquement le fichier .APK sur GitHub :</span>
                  </div>
                  <span>1. Décompressez le ZIP et poussez sur GitHub (branche main)</span>
                  <br />
                  <span>2. Ouvrez l’onglet Actions → « Compiler Android APK »</span>
                  <br />
                  <span>3. Téléchargez l’artefact AlerteGaz-SidiAli.apk</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
