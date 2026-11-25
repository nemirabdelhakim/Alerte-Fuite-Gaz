export type AlertSeverity = 'critique' | 'elevee' | 'moderee';

export type AlertStatus = 'nouvelle' | 'equipe_envoyee' | 'securisee' | 'cloturee';

export interface AlertMotifOption {
  id: string;
  label: string;
  arLabel: string;
  smsValue: string;
  severity: AlertSeverity;
}

export interface ParsedInvoiceQR {
  raw: string;
  invoiceRef: string;
  subscriberName: string;
  meterId: string;
  address: string;
  subscriberPhone: string;
}

export interface GasAlert {
  id: string;
  createdAt: string;
  updatedAt: string;
  invoiceRef: string;
  subscriberName: string;
  subscriberPhone: string;
  meterId: string;
  address: string;
  motifId: string;
  motifLabel: string;
  severity: AlertSeverity;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  smsTarget: string;
  smsBody: string;
  status: AlertStatus;
  dispatcherNote: string;
  source: string;
}

export const ADMIN_PHONE = '0661970668';
export const ADMIN_PHONES = [ADMIN_PHONE] as const;
export const EMERGENCY_CALL_NUMBER = '3303';
export const AGENCY_LABEL = 'Sonelgaz · Sidi Ali';

export const ALERT_MOTIFS: AlertMotifOption[] = [
  {
    id: 'odeur_gaz',
    label: 'Odeur de gaz',
    arLabel: 'رائحة الغاز',
    smsValue: 'Odeur de gaz',
    severity: 'critique',
  },
  {
    id: 'bruit_sifflement',
    label: 'Bruit ou sifflement',
    arLabel: 'صوت أو صفير',
    smsValue: 'Bruit ou sifflement',
    severity: 'critique',
  },
  {
    id: 'tuyau_compteur',
    label: 'Tuyau ou compteur abîmé',
    arLabel: 'أنبوب أو عداد متضرر',
    smsValue: 'Tuyau ou compteur abime',
    severity: 'elevee',
  },
  {
    id: 'autre_probleme',
    label: 'Autre problème',
    arLabel: 'مشكل آخر',
    smsValue: 'Autre probleme gaz',
    severity: 'moderee',
  },
];

export const STATUS_LABELS: Record<AlertStatus, string> = {
  nouvelle: 'Nouvelle alerte',
  equipe_envoyee: 'Équipe en route',
  securisee: 'Zone sécurisée',
  cloturee: 'Clôturée',
};

export const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  critique: 'Critique',
  elevee: 'Élevée',
  moderee: 'Modérée',
};
