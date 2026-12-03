import { TERMS, type ApplicationInput, type FieldErrors } from './types';

export const MIN_TREATMENT_COST = 500;
export const MAX_TREATMENT_COST = 50_000;
export const ADULT_AGE = 18;

const NAME_RE = /^[A-Za-z][A-Za-z' -]{1,49}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SSN_RE = /^\d{3}-\d{2}-\d{4}$/;
const STATE_RE = /^[A-Z]{2}$/;
const ZIP_RE = /^\d{5}$/;

export function normalizePhone(phone: string): string {
  return (phone ?? '').replace(/\D/g, '');
}

export function isValidPhone(phone: string): boolean {
  return normalizePhone(phone).length === 10;
}

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test((email ?? '').trim());
}

export function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  // Reject dates that rolled over, e.g. 2001-02-31
  if (d.toISOString().slice(0, 10) !== value) return null;
  return d;
}

/** Age in whole years on the given day. */
export function ageInYears(dateOfBirth: Date, today: Date): number {
  return today.getUTCFullYear() - dateOfBirth.getUTCFullYear();
}

export function validateApplication(
  input: Partial<ApplicationInput>,
  today: Date = new Date(),
): FieldErrors {
  const errors: FieldErrors = {};
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  if (!NAME_RE.test(str(input.firstName))) errors.firstName = 'Enter a valid first name';
  if (!NAME_RE.test(str(input.lastName))) errors.lastName = 'Enter a valid last name';
  if (str(input.guardianName) && !NAME_RE.test(str(input.guardianName))) {
    errors.guardianName = 'Enter a valid guardian name';
  }

  const dob = parseIsoDate(str(input.dateOfBirth));
  if (!dob) {
    errors.dateOfBirth = 'Enter a valid date of birth';
  } else if (dob.getTime() > today.getTime()) {
    errors.dateOfBirth = 'Date of birth cannot be in the future';
  } else {
    const age = ageInYears(dob, today);
    if (age > 120) errors.dateOfBirth = 'Enter a valid date of birth';
    else if (age < ADULT_AGE && !str(input.guardianName)) {
      errors.guardianName = 'A parent or guardian must apply for patients under 18';
    }
  }

  if (!isValidPhone(str(input.phone))) errors.phone = 'Enter a 10-digit US phone number';
  if (!isValidEmail(str(input.email))) errors.email = 'Enter a valid email address';
  if (!SSN_RE.test(str(input.ssn))) errors.ssn = 'SSN must look like 123-45-6789';

  const income = Number(input.annualIncome);
  if (!Number.isFinite(income) || income <= 0 || income > 10_000_000) {
    errors.annualIncome = 'Enter your annual income';
  }

  if (!str(input.street)) errors.street = 'Enter your street address';
  if (!str(input.city)) errors.city = 'Enter your city';
  if (!STATE_RE.test(str(input.state))) errors.state = 'Use the 2-letter state code, e.g. NY';
  if (!ZIP_RE.test(str(input.zip))) errors.zip = 'ZIP code must be 5 digits';
  if (!['rent', 'own', 'other'].includes(str(input.housingStatus))) {
    errors.housingStatus = 'Choose your housing status';
  }

  const cost = Number(input.treatmentCost);
  if (!Number.isFinite(cost) || cost < MIN_TREATMENT_COST || cost > MAX_TREATMENT_COST) {
    errors.treatmentCost = `Treatment cost must be between $${MIN_TREATMENT_COST.toLocaleString('en-US')} and $${MAX_TREATMENT_COST.toLocaleString('en-US')}`;
  }

  if (!(TERMS as readonly number[]).includes(Number(input.requestedTerm))) {
    errors.requestedTerm = 'Choose a loan term';
  }

  if (input.consentCreditCheck !== true) errors.consentCreditCheck = 'Consent to the credit check is required';
  if (input.consentSms !== true) errors.consentSms = 'Consent to SMS is required';
  if (input.consentEsign !== true) errors.consentEsign = 'Consent to e-signature is required';

  return errors;
}

export function maskSsn(ssn: string): string {
  const last4 = (ssn ?? '').replace(/\D/g, '').slice(-4);
  return `***-**-${last4.padStart(4, '*')}`;
}
