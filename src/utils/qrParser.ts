import { ADMIN_PHONE, ALERT_MOTIFS, AlertSeverity, ParsedInvoiceQR } from '../types';

/**
 * Extrait UNIQUEMENT la référence facture Sonelgaz (ex : 279011350015199)
 * depuis le contenu brut complet d'un Data Matrix ou d'un QR code.
 */
export function extractInvoiceReference(rawValue: string): string {
  const raw = rawValue.trim();
  if (!raw) return '';

  // 1. Format JSON éventuel
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const data = JSON.parse(raw) as Record<string, unknown>;
      const candidate = String(
        data.ref ?? data.reference ?? data.facture ?? data.invoiceRef ?? ''
      ).trim();
      if (candidate) {
        const digits15 = candidate.match(/(\d{15})/);
        return digits15 ? digits15[1] : candidate.slice(0, 40);
      }
    } catch {
      // Fallback
    }
  }

  // 2. Étiquette explicite REF: / FAC: / Ref=
  const labeledMatch = raw.match(/(?:^|[|;\s\r\n])(?:REF|FAC|REFERENCE)\s*[:=]\s*([A-Z0-9-]{4,40})/i);
  if (labeledMatch) {
    const val = labeledMatch[1].trim();
    const digits15 = val.match(/(\d{15})/);
    return digits15 ? digits15[1] : val;
  }

  // 3. Référence Sonelgaz standard à 15 chiffres isolée (ex: 279011350015199)
  const isolated15 = raw.match(/(?:^|[^\d])(\d{15})(?:[^\d]|$)/);
  if (isolated15) {
    return isolated15[1];
  }

  // 4. Référence Mostaganem / Sidi Ali commençant par 279 + 12 chiffres même collée sans séparateur
  const sonelgaz279 = raw.match(/(279\d{12})/);
  if (sonelgaz279) {
    return sonelgaz279[1];
  }

  // 5. Autre référence numérique longue (12 à 18 chiffres) hors date à 8 chiffres
  const isolatedLongDigits = raw.match(/(?:^|[^\d])(\d{12,18})(?:[^\d]|$)/);
  if (isolatedLongDigits) {
    return isolatedLongDigits[1];
  }

  // 6. Premier champ si délimité par | ou ;
  if (raw.includes('|') || raw.includes(';')) {
    const first = raw.split(/[|;]/)[0]?.trim() ?? '';
    if (first) return first.slice(0, 40);
  }

  // 7. Premier jeton alphanumérique si chaîne multi-champs avec espaces/retours ligne
  const firstToken = raw.split(/[\s\r\n]+/)[0]?.trim() ?? '';
  return (firstToken || raw).slice(0, 40);
}

export function parseInvoiceQrPayload(rawValue: string): ParsedInvoiceQR {
  const raw = rawValue.trim();
  const invoiceRef = extractInvoiceReference(raw);

  if (!raw) {
    return {
      raw: '',
      invoiceRef: '',
      subscriberName: '',
      meterId: '',
      address: '',
      subscriberPhone: '',
    };
  }

  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const data = JSON.parse(raw) as Record<string, unknown>;
      return {
        raw,
        invoiceRef,
        subscriberName: String(data.nom ?? data.name ?? data.abonne ?? data.subscriberName ?? '').trim(),
        meterId: String(data.compteur ?? data.meter ?? data.meterId ?? '').trim(),
        address: String(data.adresse ?? data.address ?? data.adr ?? '').trim(),
        subscriberPhone: String(data.tel ?? data.phone ?? data.telephone ?? '').trim(),
      };
    } catch {
      // Fallback
    }
  }

  if (raw.includes('|')) {
    const parts = raw.split('|').map((p) => p.trim()).filter(Boolean);
    let subscriberName = '';
    let meterId = '';
    let address = '';
    let subscriberPhone = '';

    for (const part of parts) {
      const upper = part.toUpperCase();
      if (upper.startsWith('NOM:')) {
        subscriberName = part.slice(4).trim();
      } else if (upper.startsWith('COMPTEUR:') || upper.startsWith('CPT:')) {
        meterId = part.slice(part.indexOf(':') + 1).trim();
      } else if (upper.startsWith('ADR:') || upper.startsWith('ADRESSE:')) {
        address = part.slice(part.indexOf(':') + 1).trim();
      } else if (upper.startsWith('TEL:')) {
        subscriberPhone = part.slice(4).trim();
      }
    }

    return {
      raw,
      invoiceRef,
      subscriberName,
      meterId,
      address,
      subscriberPhone,
    };
  }

  return {
    raw,
    invoiceRef,
    subscriberName: '',
    meterId: '',
    address: '',
    subscriberPhone: '',
  };
}

export function formatAlertDate(date: Date = new Date()): string {
  const pad = (n: number) => (n < 10 ? '0' : '') + n;
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function buildSmsAlertBody(params: {
  invoiceRef: string;
  motifLabel: string;
  latitude: number | null;
  longitude: number | null;
  senderPhone?: string;
  date?: Date;
}): string {
  const lines = [
    'ALERTE FUITE GAZ',
    `Ref: ${params.invoiceRef || '—'}`,
    `Motif: ${params.motifLabel}`,
  ];

  const cleanPhone = params.senderPhone?.trim();
  if (cleanPhone) {
    lines.push(`Tel: ${cleanPhone}`);
  }

  lines.push(`Date: ${formatAlertDate(params.date ?? new Date())}`);

  if (params.latitude !== null && params.longitude !== null) {
    lines.push(`Position: https://maps.google.com/?q=${params.latitude.toFixed(6)},${params.longitude.toFixed(6)}`);
  } else {
    lines.push('Position: non disponible');
  }

  return lines.join('\n');
}

export function buildSmsUri(body: string, targetPhone: string = ADMIN_PHONE): string {
  const sanitized = targetPhone.replace(/[^\d+]/g, '');
  return `sms:${sanitized}?body=${encodeURIComponent(body)}`;
}

export interface ParsedIncomingSms {
  invoiceRef: string;
  motifId: string;
  motifLabel: string;
  severity: AlertSeverity;
  latitude: number | null;
  longitude: number | null;
  subscriberPhone: string;
  rawSms: string;
}

export function parseIncomingSmsText(rawText: string, senderPhone = ''): ParsedIncomingSms {
  const text = rawText.trim();
  const refMatch = text.match(/Ref(?:\s*Facture)?\s*:\s*(.+)/i);
  const motifMatch = text.match(/Motif\s*:\s*(.+)/i);
  const coordMatch = text.match(/(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  const telMatch = text.match(/Tel(?:\s*Abonne)?\s*:\s*([+\d\s]+)/i);

  const rawRef = refMatch ? refMatch[1].trim() : '';
  const extractedRef = extractInvoiceReference(rawRef);

  const motifText = motifMatch ? motifMatch[1].trim() : 'Odeur de gaz';
  const matchedMotif = ALERT_MOTIFS.find(
    (m) =>
      m.label.toLowerCase() === motifText.toLowerCase() ||
      m.smsValue.toLowerCase() === motifText.toLowerCase()
  );

  const latitude = coordMatch ? parseFloat(coordMatch[1]) : null;
  const longitude = coordMatch ? parseFloat(coordMatch[2]) : null;

  return {
    invoiceRef: extractedRef || rawRef || 'SMS-RECU',
    motifId: matchedMotif?.id ?? 'autre_probleme',
    motifLabel: matchedMotif?.label ?? motifText,
    severity: matchedMotif?.severity ?? 'critique',
    latitude: latitude !== null && Number.isFinite(latitude) ? latitude : null,
    longitude: longitude !== null && Number.isFinite(longitude) ? longitude : null,
    subscriberPhone: telMatch ? telMatch[1].trim() : senderPhone.trim(),
    rawSms: text,
  };
}
