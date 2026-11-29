/** Digits with country code for tel: and WhatsApp links; 10-digit numbers are treated as Canada/US (+1). */
export function toInternationalPhone(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `1${digits}` : digits;
}
