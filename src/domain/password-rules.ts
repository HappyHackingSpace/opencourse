export const MIN_PASSWORD_LENGTH = 10;

/** Rules for a password a person picks; returns the problem in Turkish, or null when it is fine. */
export function passwordProblem(pw: string, repeat: string, username?: string): string | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return `Parola en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
  if (pw.length > 128) return "Parola en fazla 128 karakter olabilir.";
  if (pw !== repeat) return "Parolalar eşleşmiyor.";
  if (new Set(pw).size < 4) return "Parola çok tekdüze; farklı karakterler kullanın.";
  if (username && pw.toLocaleLowerCase("tr").includes(username.toLocaleLowerCase("tr"))) return "Parola kullanıcı adını içermemeli.";
  return null;
}
