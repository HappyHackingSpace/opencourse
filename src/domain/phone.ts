/** Normalizes Turkish mobile numbers to 05XXXXXXXXX. Returns null when not a mobile number. */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length === 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("5")) digits = `0${digits}`;
  return /^05\d{9}$/.test(digits) ? digits : null;
}

/** TT Mesaj expects 905XXXXXXXXX. */
export function toIntlPhone(phone: string): string {
  return `9${phone}`;
}

export function formatPhone(p: string | null | undefined): string {
  if (!p) return "-";
  return p.replace(/^(\d{4})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
}

export function maskPhone(p: string): string {
  return `${p.slice(0, 4)} *** ** ${p.slice(-2)}`;
}
