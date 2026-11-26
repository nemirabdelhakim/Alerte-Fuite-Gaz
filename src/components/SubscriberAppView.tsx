import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Copy, Flashlight, MessageSquare, Phone, Upload } from 'lucide-react';
import {
  ADMIN_PHONE,
  AGENCY_LABEL,
  ALERT_MOTIFS,
  AlertMotifOption,
  EMERGENCY_CALL_NUMBER,
  ParsedInvoiceQR,
} from '../types';
import { createNativeBarcodeDetector, decodeBarcodeFromCanvas } from '../utils/barcodeScanner';
import {
  buildSmsAlertBody,
  buildSmsUri,
  extractInvoiceReference,
  parseInvoiceQrPayload,
} from '../utils/qrParser';
import { isInsideSidiAli } from '../utils/sidiAliGeofence';

interface SubscriberAppViewProps {
  onAlertSubmitted?: () => void;
}

type StepId = 's0' | 's1' | 's2' | 's3' | 's4' | 's5';
type GpsState = 'searching' | 'ok' | 'out_of_zone' | 'ko';

const SAVED_REF_KEY = 'ref';
const SAVED_PHONE_KEY = 'sender_phone';

export function SubscriberAppView({ onAlertSubmitted }: SubscriberAppViewProps) {
  const [step, setStep] = useState<StepId>('s0');
  const [savedRef, setSavedRef] = useState<string>('');
  const [invoiceRef, setInvoiceRef] = useState<string>('');
  const [senderPhone, setSenderPhone] = useState<string>('');
  const [parsedMeta, setParsedMeta] = useState<ParsedInvoiceQR | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [gpsState, setGpsState] = useState<GpsState>('searching');
  const [gpsText, setGpsText] = useState('Recherche de la position…');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  const [selectedMotif, setSelectedMotif] = useState<AlertMotifOption | null>(null);
  const [lastSmsBody, setLastSmsBody] = useState<string>('');
  const [lastSmsUri, setLastSmsUri] = useState<string>('');
  const [copiedSms, setCopiedSms] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const sendTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SAVED_REF_KEY);
      if (stored) {
        setSavedRef(stored);
        setInvoiceRef(stored);
      }
      const storedPhone = window.localStorage.getItem(SAVED_PHONE_KEY);
      if (storedPhone) {
        setSenderPhone(storedPhone);
      }
    } catch {
      // Ignore storage access failures
    }
    return () => {
      stopCamera();
      if (sendTimeoutRef.current) {
        window.clearTimeout(sendTimeoutRef.current);
      }
    };
  }, []);

  const stopCamera = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setTorchSupported(false);
    setTorchOn(false);
  };

  const applyScannedValue = (rawValue: string) => {
    const refOnly = extractInvoiceReference(rawValue);
    if (!refOnly) return;
    const parsed = parseInvoiceQrPayload(rawValue);

    setInvoiceRef(refOnly);
    setParsedMeta(parsed);
    setSavedRef(refOnly);
    if (parsed.subscriberPhone) {
      setSenderPhone(parsed.subscriberPhone);
      try {
        window.localStorage.setItem(SAVED_PHONE_KEY, parsed.subscriberPhone);
      } catch {
        // Ignore
      }
    }
    setScanError(null);
    setManualOpen(false);
    stopCamera();

    try {
      window.localStorage.setItem(SAVED_REF_KEY, refOnly);
    } catch {
      // Ignore
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(120);
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Ignore if unsupported
    }
  };

  const startCameraScan = async () => {
    setScanError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanError('Caméra indisponible sur cet appareil. Importez une photo ou saisissez la référence.');
      setManualOpen(true);
      return;
    }

    stopCamera();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setCameraActive(true);

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const caps =
          typeof videoTrack.getCapabilities === 'function'
            ? (videoTrack.getCapabilities() as MediaTrackCapabilities & {
                torch?: boolean;
                focusMode?: string[];
              })
            : null;
        if (caps?.torch) {
          setTorchSupported(true);
        }
        if (caps?.focusMode?.includes('continuous')) {
          videoTrack
            .applyConstraints({
              advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet],
            })
            .catch(() => {});
        }
      }

      const detector = await createNativeBarcodeDetector();

      window.requestAnimationFrame(async () => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Autoplay handled
        }

        if (!canvasRef.current) {
          canvasRef.current = document.createElement('canvas');
        }
        if (!workCanvasRef.current) {
          workCanvasRef.current = document.createElement('canvas');
        }
        const canvas = canvasRef.current;
        const workCanvas = workCanvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        let lastZxingAt = 0;
        let nativeBusy = false;

        const tick = (now: number) => {
          if (!streamRef.current || !videoRef.current) return;
          const v = videoRef.current;

          if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
            // 1. Détecteur natif matériel (Data Matrix + QR)
            if (detector && !nativeBusy) {
              nativeBusy = true;
              detector
                .detect(v)
                .then((results) => {
                  if (results && results.length > 0 && results[0].rawValue && streamRef.current) {
                    applyScannedValue(results[0].rawValue);
                  }
                })
                .catch(() => {})
                .finally(() => {
                  nativeBusy = false;
                });
            }

            // 2. Décodeur logiciel multi-format (@zxing DataMatrix + QR) ~8 fois/sec
            if (ctx && now - lastZxingAt >= 120) {
              lastZxingAt = now;
              const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
              const targetW = Math.round(v.videoWidth * scale);
              const targetH = Math.round(v.videoHeight * scale);
              canvas.width = targetW;
              canvas.height = targetH;
              ctx.drawImage(v, 0, 0, targetW, targetH);

              const decoded = decodeBarcodeFromCanvas(canvas, workCanvas);
              if (decoded && streamRef.current) {
                applyScannedValue(decoded);
                return;
              }
            }
          }

          rafRef.current = window.requestAnimationFrame(tick);
        };

        rafRef.current = window.requestAnimationFrame(tick);
      });
    } catch {
      setScanError("La caméra n'a pas été autorisée. Autorisez-la, importez une photo ou saisissez la référence.");
      setManualOpen(true);
    }
  };

  const handleQrImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setScanError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const maxDim = 1100;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);

        // Essai 1 : BarcodeDetector natif sur l'image complète
        const detector = await createNativeBarcodeDetector();
        if (detector) {
          try {
            const found = await detector.detect(canvas);
            if (found && found.length > 0 && found[0].rawValue) {
              applyScannedValue(found[0].rawValue);
              return;
            }
          } catch {
            // Fallback ZXing
          }
        }

        // Essai 2 : ZXing Data Matrix + QR (image complète puis recadrage central)
        const decoded = decodeBarcodeFromCanvas(canvas);
        if (decoded) {
          applyScannedValue(decoded);
        } else {
          setScanError(
            'Code Data Matrix / QR non détecté sur cette photo. Rapprochez-vous du carré noir ou saisissez la référence.'
          );
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const acquireGps = () => {
    setGpsState('searching');
    setGpsText('Vérification de votre position dans la commune de Sidi Ali…');

    if (!navigator.geolocation) {
      setLatitude(null);
      setLongitude(null);
      setAccuracy(null);
      setGpsState('ko');
      setGpsText(
        'Position GPS obligatoire : localisation indisponible sur cet appareil. Impossible de continuer sans position dans la commune de Sidi Ali.'
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy);

        if (isInsideSidiAli(lat, lon)) {
          setLatitude(lat);
          setLongitude(lon);
          setAccuracy(acc);
          setGpsState('ok');
          setGpsText(`Position validée : Commune de Sidi Ali (précision ${acc} m)`);
        } else {
          setLatitude(null);
          setLongitude(null);
          setAccuracy(acc);
          setGpsState('out_of_zone');
          setGpsText(
            'Hors commune : votre position est en dehors de la commune de Sidi Ali (Wilaya de Mostaganem). Ce service ne fonctionne pas hors commune.'
          );
        }
      },
      () => {
        setLatitude(null);
        setLongitude(null);
        setAccuracy(null);
        setGpsState('ko');
        setGpsText(
          'Position GPS obligatoire : activez la localisation sur votre téléphone puis réessayez. L’alerte est bloquée tant que vous n’êtes pas localisé à Sidi Ali.'
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 }
    );
  };

  const goToStep = (next: StepId) => {
    stopCamera();
    setScanError(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (next === 's2') {
      acquireGps();
    }
  };

  const handleOpenManual = () => {
    setManualOpen(true);
    setManualInput(invoiceRef || savedRef || '');
    window.setTimeout(() => manualInputRef.current?.focus(), 50);
  };

  const handleConfirmManual = () => {
    if (!manualInput.trim()) {
      manualInputRef.current?.focus();
      return;
    }
    applyScannedValue(manualInput);
  };

  const handleSelectMotif = (motif: AlertMotifOption) => {
    setSelectedMotif(motif);
    goToStep('s4');
  };

  const handleSendAlert = () => {
    if (!selectedMotif) return;
    if (latitude === null || longitude === null || !isInsideSidiAli(latitude, longitude)) {
      goToStep('s2');
      return;
    }

    const activeSenderPhone = senderPhone.trim() || parsedMeta?.subscriberPhone?.trim() || '';
    if (activeSenderPhone) {
      try {
        window.localStorage.setItem(SAVED_PHONE_KEY, activeSenderPhone);
      } catch {
        // Ignore
      }
    }

    const smsBody = buildSmsAlertBody({
      invoiceRef: invoiceRef || savedRef || '—',
      motifLabel: selectedMotif.smsValue,
      latitude,
      longitude,
      senderPhone: activeSenderPhone,
    });
    const smsUri = buildSmsUri(smsBody, ADMIN_PHONE);

    setLastSmsBody(smsBody);
    setLastSmsUri(smsUri);
    setCopiedSms(false);

    // Enregistrement non bloquant vers le poste administrateur Windows 7 / Web
    fetch('/api/alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        invoiceRef: invoiceRef || savedRef || 'SANS-REF',
        subscriberName: parsedMeta?.subscriberName ?? '',
        subscriberPhone: activeSenderPhone,
        meterId: parsedMeta?.meterId ?? '',
        address: parsedMeta?.address ?? '',
        motifId: selectedMotif.id,
        motifLabel: selectedMotif.label,
        severity: selectedMotif.severity,
        notes: '',
        latitude,
        longitude,
        accuracy,
        smsTarget: 'Astreinte SMS',
        smsBody,
        source: 'android-pwa',
      }),
    })
      .then((res) => {
        if (res.ok && onAlertSubmitted) {
          onAlertSubmitted();
        }
      })
      .catch(() => {
        // L'ouverture du SMS direct reste prioritaire même hors ligne
      });

    window.location.href = smsUri;

    if (sendTimeoutRef.current) {
      window.clearTimeout(sendTimeoutRef.current);
    }
    sendTimeoutRef.current = window.setTimeout(() => {
      goToStep('s5');
    }, 900);
  };

  const handleCopySms = async () => {
    if (!lastSmsBody) return;
    try {
      await navigator.clipboard.writeText(lastSmsBody);
      setCopiedSms(true);
      window.setTimeout(() => setCopiedSms(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleReset = () => {
    setSelectedMotif(null);
    setLastSmsBody('');
    setLastSmsUri('');
    goToStep('s0');
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] bg-[#F3F6FA] text-[#0F2A43]">
      <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-[560px] flex-col px-4 py-4">
        {/* En-tête Sonelgaz · Sidi Ali */}
        <header className="flex items-center justify-between gap-3 pb-4 pt-1">
          <span className="font-display text-2xl font-bold text-[#005CA9]">Alerte Gaz</span>
          <span className="text-[19px] text-[#4A6178]">{AGENCY_LABEL}</span>
        </header>

        {/* ÉTAPE 0 : ACCUEIL */}
        {step === 's0' && (
          <section className="flex flex-1 flex-col gap-4">
            <a
              href={`tel:${EMERGENCY_CALL_NUMBER}`}
              className="block rounded-[18px] border-[3px] border-[#C8102E] bg-white px-4 py-3.5 text-center text-[22px] text-[#0F2A43] no-underline transition-transform active:scale-[0.98]"
            >
              <span>En danger ? Appelez le</span>
              <strong className="block text-[40px] leading-[1.1] tracking-[2px] text-[#C8102E]">
                {EMERGENCY_CALL_NUMBER}
              </strong>
              <span dir="rtl" className="block text-[22px] text-[#4A6178]">
                اتصل بالرقم {EMERGENCY_CALL_NUMBER}
              </span>
            </a>

            <button
              type="button"
              onClick={() => goToStep('s1')}
              className="flex min-h-[210px] w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-[26px] border-[3px] border-[#8f0b20] bg-[#C8102E] px-5 py-4 text-center text-[32px] font-bold leading-tight text-white transition-transform active:scale-[0.98] focus-visible:outline-4 focus-visible:outline-[#005CA9]"
            >
              <span>Signaler une fuite de gaz</span>
              <small dir="rtl" className="text-[25px] font-medium text-[#ffe3e7]">
                الإبلاغ عن تسرب الغاز
              </small>
            </button>

            {savedRef && (
              <p className="text-[19px] text-[#4A6178]">
                Référence enregistrée : <strong className="font-mono text-[#0F2A43]">{savedRef}</strong>
              </p>
            )}
          </section>
        )}

        {/* ÉTAPE 1 : SCAN DATA MATRIX / QR FACTURE */}
        {step === 's1' && (
          <section className="flex flex-1 flex-col gap-4">
            <button
              type="button"
              onClick={() => goToStep('s0')}
              className="self-start cursor-pointer px-1 py-2 text-left text-[21px] font-semibold text-[#005CA9]"
            >
              ← Retour
            </button>

            <div>
              <h1 className="text-[28px] font-bold leading-[1.2] text-[#0F2A43]">
                1. Scannez le code de votre facture
              </h1>
              <p dir="rtl" className="mt-1 text-[22px] text-[#4A6178]">
                امسح الرمز الموجود على الفاتورة
              </p>
            </div>

            {cameraActive && (
              <div className="relative overflow-hidden rounded-[18px] bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="aspect-square w-full object-cover"
                />
                {/* Viseur centré pour Data Matrix Sonelgaz */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <div className="h-52 w-52 rounded-2xl border-[3px] border-white/90 shadow-[0_0_0_9999px_rgba(15,42,67,0.45)]" />
                  <span className="mt-3 rounded-lg bg-black/70 px-3 py-1 text-xs font-semibold text-white">
                    Cadrez le carré Data Matrix / QR au centre
                  </span>
                </div>
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    className={`absolute right-3 top-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                      torchOn ? 'bg-amber-400 text-[#0F2A43]' : 'bg-black/70 text-white'
                    }`}
                  >
                    <Flashlight className="h-4 w-4" />
                    {torchOn ? 'Lampe activée' : 'Lampe'}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => void startCameraScan()}
              className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#003f78] bg-[#005CA9] px-4 py-3 text-center text-[23px] font-bold text-white transition-transform active:scale-[0.98]"
            >
              <span>{invoiceRef ? 'Scanner à nouveau' : 'Ouvrir la caméra'}</span>
              <small dir="rtl" className="text-[20px] font-medium text-[#d6e8f7]">
                افتح الكاميرا
              </small>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleQrImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[60px] w-full cursor-pointer items-center justify-center gap-2 rounded-[18px] border-[3px] border-[#C9D6E3] bg-white px-4 py-2.5 text-[19px] font-semibold text-[#0F2A43] transition-transform active:scale-[0.98]"
            >
              <Upload className="h-5 w-5 text-[#005CA9]" />
              <span>Importer une photo de la facture</span>
            </button>

            {scanError && (
              <div className="rounded-[16px] border-2 border-[#C8102E] bg-white px-4 py-3 text-[18px] font-medium text-[#C8102E]">
                {scanError}
              </div>
            )}

            {invoiceRef && (
              <div className="rounded-[16px] border-2 border-[#C9D6E3] bg-white px-4 py-3.5">
                <p className="text-[19px] text-[#4A6178]">Référence lue :</p>
                <p className="mt-0.5 break-all font-mono text-[22px] font-bold text-[#0F2A43]">{invoiceRef}</p>
                {parsedMeta?.subscriberName && (
                  <p className="mt-1 text-[17px] text-[#4A6178]">
                    {parsedMeta.subscriberName}
                    {parsedMeta.address ? ` — ${parsedMeta.address}` : ''}
                  </p>
                )}
              </div>
            )}

            {invoiceRef && (
              <button
                type="button"
                onClick={() => goToStep('s2')}
                className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#0f5a34] bg-[#1B7F4B] px-4 py-3 text-center text-[24px] font-bold text-white transition-transform active:scale-[0.98]"
              >
                <span>Continuer</span>
                <small dir="rtl" className="text-[20px] font-medium text-[#d8f3e4]">
                  متابعة
                </small>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenManual}
              className="flex min-h-[64px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#C9D6E3] bg-white px-4 py-3 text-center text-[20px] font-semibold text-[#0F2A43] transition-transform active:scale-[0.98]"
            >
              <span>Je n&apos;arrive pas à scanner : saisir la référence</span>
              <small dir="rtl" className="text-[19px] font-medium text-[#4A6178]">
                إدخال المرجع يدويا
              </small>
            </button>

            {manualOpen && (
              <div className="space-y-3">
                <input
                  ref={manualInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Ex : 279011350015199"
                  className="w-full rounded-[14px] border-[3px] border-[#C9D6E3] bg-white p-3.5 font-mono text-[22px] text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleConfirmManual}
                  className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#0f5a34] bg-[#1B7F4B] px-4 py-3 text-center text-[24px] font-bold text-white transition-transform active:scale-[0.98]"
                >
                  <span>Valider</span>
                  <small dir="rtl" className="text-[20px] font-medium text-[#d8f3e4]">
                    تأكيد
                  </small>
                </button>
              </div>
            )}

            <div className="flex justify-center gap-2 pt-2" aria-label="Étape 1 sur 3">
              <span className="h-3 w-3 rounded-full bg-[#005CA9]" />
              <span className="h-3 w-3 rounded-full bg-[#C9D6E3]" />
              <span className="h-3 w-3 rounded-full bg-[#C9D6E3]" />
            </div>
          </section>
        )}

        {/* ÉTAPE 2 : POSITION GPS (LIMITÉE À SIDI ALI) */}
        {step === 's2' && (
          <section className="flex flex-1 flex-col gap-4">
            <button
              type="button"
              onClick={() => goToStep('s1')}
              className="self-start cursor-pointer px-1 py-2 text-left text-[21px] font-semibold text-[#005CA9]"
            >
              ← Retour
            </button>

            <div>
              <h1 className="text-[28px] font-bold leading-[1.2] text-[#0F2A43]">2. Votre position</h1>
              <p dir="rtl" className="mt-1 text-[22px] text-[#4A6178]">
                موقعك (بلدية سيدي علي)
              </p>
            </div>

            <div
              className={`flex items-start gap-3 rounded-[16px] border-2 bg-white px-4 py-3.5 ${
                gpsState === 'out_of_zone' || gpsState === 'ko'
                  ? 'border-[#C8102E]'
                  : gpsState === 'ok'
                    ? 'border-[#1B7F4B]'
                    : 'border-[#C9D6E3]'
              }`}
            >
              <span
                className={`mt-1.5 h-[18px] w-[18px] shrink-0 rounded-full ${
                  gpsState === 'ok'
                    ? 'bg-[#1B7F4B]'
                    : gpsState === 'out_of_zone' || gpsState === 'ko'
                      ? 'bg-[#C8102E]'
                      : 'bg-[#C9D6E3]'
                }`}
              />
              <div>
                <p className="text-[20px] font-medium text-[#0F2A43]">{gpsText}</p>
                {gpsState === 'out_of_zone' && (
                  <p dir="rtl" className="mt-1.5 text-[19px] font-medium text-[#C8102E]">
                    خارج النطاق: هذه الخدمة تعمل داخل بلدية سيدي علي (ولاية مستغانم) فقط.
                  </p>
                )}
                {gpsState === 'ko' && (
                  <p dir="rtl" className="mt-1.5 text-[19px] font-medium text-[#C8102E]">
                    الموقع الجغرافي إجباري: فعّل GPS داخل بلدية سيدي علي.
                  </p>
                )}
              </div>
            </div>

            {gpsState !== 'ok' && (
              <button
                type="button"
                onClick={acquireGps}
                className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#003f78] bg-[#005CA9] px-4 py-3 text-center text-[24px] font-bold text-white transition-transform active:scale-[0.98]"
              >
                <span>Activer ma position</span>
                <small dir="rtl" className="text-[20px] font-medium text-[#d6e8f7]">
                  تفعيل الموقع
                </small>
              </button>
            )}

            {gpsState === 'ok' && (
              <button
                type="button"
                onClick={() => goToStep('s3')}
                className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#0f5a34] bg-[#1B7F4B] px-4 py-3 text-center text-[24px] font-bold text-white transition-transform active:scale-[0.98]"
              >
                <span>Continuer</span>
                <small dir="rtl" className="text-[20px] font-medium text-[#d8f3e4]">
                  متابعة
                </small>
              </button>
            )}

            <p className="text-[19px] text-[#4A6178]">
              Service limité à la commune de Sidi Ali (Wilaya de Mostaganem). Activez le GPS dans les réglages du
              téléphone puis touchez « Activer ma position ».
            </p>

            <div className="flex justify-center gap-2 pt-2" aria-label="Étape 2 sur 3">
              <span className="h-3 w-3 rounded-full bg-[#C9D6E3]" />
              <span className="h-3 w-3 rounded-full bg-[#005CA9]" />
              <span className="h-3 w-3 rounded-full bg-[#C9D6E3]" />
            </div>
          </section>
        )}

        {/* ÉTAPE 3 : MOTIF */}
        {step === 's3' && (
          <section className="flex flex-1 flex-col gap-4">
            <button
              type="button"
              onClick={() => goToStep('s2')}
              className="self-start cursor-pointer px-1 py-2 text-left text-[21px] font-semibold text-[#005CA9]"
            >
              ← Retour
            </button>

            <div>
              <h1 className="text-[28px] font-bold leading-[1.2] text-[#0F2A43]">3. Quel est le problème ?</h1>
              <p dir="rtl" className="mt-1 text-[22px] text-[#4A6178]">
                ما هي المشكلة؟
              </p>
            </div>

            {ALERT_MOTIFS.map((motif) => (
              <button
                key={motif.id}
                type="button"
                onClick={() => handleSelectMotif(motif)}
                className="flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#0F2A43] bg-white px-4 py-3 text-center text-[24px] font-bold text-[#0F2A43] transition-transform active:scale-[0.98] hover:border-[#005CA9]"
              >
                <span>{motif.label}</span>
                <small dir="rtl" className="text-[20px] font-medium text-[#4A6178]">
                  {motif.arLabel}
                </small>
              </button>
            ))}

            <div className="flex justify-center gap-2 pt-2" aria-label="Étape 3 sur 3">
              <span className="h-3 w-3 rounded-full bg-[#C9D6E3]" />
              <span className="h-3 w-3 rounded-full bg-[#C9D6E3]" />
              <span className="h-3 w-3 rounded-full bg-[#005CA9]" />
            </div>
          </section>
        )}

        {/* ÉTAPE 4 : RÉCAPITULATIF ET ENVOI SMS */}
        {step === 's4' && (
          <section className="flex flex-1 flex-col gap-4">
            <button
              type="button"
              onClick={() => goToStep('s3')}
              className="self-start cursor-pointer px-1 py-2 text-left text-[21px] font-semibold text-[#005CA9]"
            >
              ← Retour
            </button>

            <div>
              <h1 className="text-[28px] font-bold leading-[1.2] text-[#0F2A43]">Prêt à envoyer</h1>
              <p dir="rtl" className="mt-1 text-[22px] text-[#4A6178]">
                جاهز للإرسال
              </p>
            </div>

            <div className="rounded-[16px] border-2 border-[#C9D6E3] bg-white px-4 py-3.5">
              <p className="text-[22px] font-bold text-[#0F2A43]">{selectedMotif?.label}</p>
              <p className="mt-1 text-[19px] text-[#4A6178]">Référence : {invoiceRef || '—'}</p>
              <p className="mt-0.5 text-[19px] text-[#4A6178]">
                {latitude !== null ? 'Position : envoyée' : 'Position : non disponible'}
              </p>
              <div className="mt-2.5">
                <label htmlFor="sender-phone-input" className="block text-[16px] font-semibold text-[#0F2A43]">
                  Votre n° de téléphone (inclus automatiquement) · رقم هاتفك
                </label>
                <input
                  id="sender-phone-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={senderPhone}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSenderPhone(val);
                    try {
                      window.localStorage.setItem(SAVED_PHONE_KEY, val);
                    } catch {
                      // Ignore
                    }
                  }}
                  placeholder="Ex : 05XXXXXXXX"
                  className="mt-1 w-full rounded-[12px] border-2 border-[#C9D6E3] bg-[#F3F6FA] px-3 py-2 font-mono text-[19px] text-[#0F2A43] focus:border-[#005CA9] focus:outline-none"
                />
              </div>
              <p className="mt-2 text-[17px] font-semibold text-[#005CA9]">
                Alerte transmise aux services d&apos;astreinte par SMS
              </p>
            </div>

            <button
              type="button"
              onClick={handleSendAlert}
              className="flex min-h-[150px] w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-[26px] border-[3px] border-[#8f0b20] bg-[#C8102E] px-5 py-4 text-center text-[30px] font-bold text-white transition-transform active:scale-[0.98]"
            >
              <span>Envoyer l&apos;alerte</span>
              <small dir="rtl" className="text-[24px] font-medium text-[#ffe3e7]">
                أرسل التنبيه
              </small>
            </button>

            <p className="text-[19px] text-[#4A6178]">
              Votre téléphone va ouvrir les messages avec le texte déjà prêt. Appuyez sur la flèche d&apos;envoi du SMS.
            </p>

            <a
              href={`tel:${EMERGENCY_CALL_NUMBER}`}
              className="block rounded-[18px] border-2 border-[#C8102E] bg-white px-4 py-3 text-center text-[20px] text-[#0F2A43] no-underline"
            >
              En cas de danger, appelez aussi le <strong className="text-[#C8102E]">{EMERGENCY_CALL_NUMBER}</strong>
            </a>
          </section>
        )}

        {/* ÉTAPE 5 : CONFIRMATION */}
        {step === 's5' && (
          <section className="flex flex-1 flex-col gap-4 pt-2">
            <div className="flex justify-center">
              <CheckCircle2 className="h-16 w-16 text-[#1B7F4B]" />
            </div>

            <h1 className="text-center text-[28px] font-bold leading-[1.2] text-[#0F2A43]">
              Si le SMS est parti, l&apos;alerte est envoyée
            </h1>
            <p dir="rtl" className="text-center text-[22px] text-[#4A6178]">
              إذا تم إرسال الرسالة فقد وصل التنبيه
            </p>

            <p className="text-[20px] leading-relaxed text-[#0F2A43]">
              Sans réseau, le SMS part dès que le téléphone capte. En attendant : ouvrez les fenêtres, n&apos;allumez rien,
              n&apos;actionnez aucun interrupteur et quittez les lieux.
            </p>

            {lastSmsUri && (
              <div className="rounded-[16px] border-2 border-[#C9D6E3] bg-white p-3.5">
                <div className="flex flex-wrap gap-2">
                  <a
                    href={lastSmsUri}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#005CA9] px-3 py-2 text-[17px] font-bold text-white no-underline"
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" />
                    Rouvrir l&apos;application SMS
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopySms()}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-[#C9D6E3] bg-white px-3 py-2 text-[16px] font-semibold text-[#0F2A43]"
                  >
                    <Copy className="h-4 w-4 shrink-0" />
                    {copiedSms ? 'Copié' : 'Copier'}
                  </button>
                </div>
              </div>
            )}

            <a
              href={`tel:${EMERGENCY_CALL_NUMBER}`}
              className="block rounded-[18px] border-[3px] border-[#C8102E] bg-white px-4 py-3 text-center text-[22px] text-[#0F2A43] no-underline"
            >
              <span className="inline-flex items-center gap-2">
                <Phone className="h-5 w-5 text-[#C8102E]" />
                Appeler le
              </span>
              <strong className="block text-[40px] leading-[1.1] tracking-[2px] text-[#C8102E]">
                {EMERGENCY_CALL_NUMBER}
              </strong>
            </a>

            <button
              type="button"
              onClick={handleReset}
              className="flex min-h-[64px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[3px] border-[#C9D6E3] bg-white px-4 py-3 text-center text-[21px] font-semibold text-[#0F2A43] transition-transform active:scale-[0.98]"
            >
              <span>Nouvelle alerte</span>
              <small dir="rtl" className="text-[19px] font-medium text-[#4A6178]">
                تنبيه جديد
              </small>
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
