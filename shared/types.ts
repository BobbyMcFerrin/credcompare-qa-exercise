export type ApplicationStatus =
  | 'link_sent'
  | 'expired'
  | 'approved'
  | 'declined'
  | 'accepted'
  | 'refunded';

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  link_sent: 'Link sent',
  expired: 'Expired',
  approved: 'Approved',
  declined: 'Declined',
  accepted: 'Accepted',
  refunded: 'Refunded',
};

export type HousingStatus = 'rent' | 'own' | 'other';

export const TERMS = [6, 12, 24, 36, 48, 60] as const;

export interface ApplicationInput {
  firstName: string;
  lastName: string;
  guardianName?: string;
  dateOfBirth: string; // YYYY-MM-DD
  phone: string;
  email: string;
  ssn: string; // ###-##-####
  annualIncome: number;
  street: string;
  city: string;
  state: string;
  zip: string;
  housingStatus: HousingStatus;
  treatmentCost: number;
  requestedTerm: number;
  consentCreditCheck: boolean;
  consentSms: boolean;
  consentEsign: boolean;
}

export interface Lender {
  id: number;
  name: string;
  tier: number;
  type: 'installment' | 'revolving';
  minCreditScore: number;
  minIncome: number;
  minAmount: number;
  maxAmount: number;
  baseApr: number;
  terms: number[];
}

export interface Offer {
  id: number;
  lenderId: number;
  lenderName: string;
  tier: number;
  apr: number;
  termMonths: number;
  amount: number;
  monthlyPayment: number;
  totalRepayment: number;
  swap: boolean;
  accepted: boolean;
}

export interface Decision {
  step: number;
  lenderId: number;
  lenderName: string;
  tier: number;
  approved: boolean;
  reasons: string[];
}

export type FieldErrors = Partial<Record<keyof ApplicationInput, string>>;
