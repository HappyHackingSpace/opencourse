// GSM 03.38 basic set plus the Turkish national single-shift characters (ç ğ ı İ ş Ş Ğ) that TT Mesaj sends as 7-bit.
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = "^{}\\[~]|€";
const TR_SHIFT = "çğıİşŞĞ";

export type SmsCount = { chars: number; segments: number; encoding: "gsm7" | "ucs2"; perSegment: number };

export function countSms(text: string): SmsCount {
  let units = 0;
  let gsm = true;
  for (const ch of text) {
    if (GSM_BASIC.includes(ch)) units += 1;
    else if (GSM_EXT.includes(ch) || TR_SHIFT.includes(ch)) units += 2;
    else {
      gsm = false;
      break;
    }
  }
  if (!gsm) {
    const chars = [...text].length;
    const per = chars <= 70 ? 70 : 67;
    return { chars, segments: Math.max(1, Math.ceil(chars / per)), encoding: "ucs2", perSegment: per };
  }
  const per = units <= 160 ? 160 : 153;
  return { chars: units, segments: Math.max(1, Math.ceil(units / per)), encoding: "gsm7", perSegment: per };
}

/** Replaces {var} placeholders; unknown variables stay visible so staff notice them in the preview. */
export function renderTemplate(body: string, vars: Record<string, string | number | null | undefined>): string {
  return body.replace(/\{(\w+)\}/g, (m, k) => {
    const v = vars[k];
    return v == null || v === "" ? m : String(v);
  });
}

