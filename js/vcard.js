/**
 * vCard 3.0, Philippine mobile normalization, and light form checks.
 * Pure module: no DOM, safe to unit test. Personal data never leaves the device.
 */

export function escapeVCard(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\n|\r/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function splitName(fullName) {
  const parts = String(fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { first: "", last: "" };
  if (parts.length === 1) return { first: parts[0], last: "" };
  return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}

/**
 * ORG is the brand the person represents.
 * Station brands read "DZRH / MBC Media Group". The corporate card is just
 * "MBC Media Group" (the mark is already MBC, so it is not repeated).
 */
export function orgForBrand(brand) {
  if (!brand || brand.cobrand === false || brand.id === "mbc") return "MBC Media Group";
  return `${brand.name} / MBC Media Group`;
}

function digitsOf(value) {
  return String(value ?? "").replace(/\D/g, "");
}

/** National 10-digit PH mobile starting with 9, or null. */
export function phMobileCore(value) {
  let d = digitsOf(value);
  if (d.startsWith("63") && d.length === 12) d = d.slice(2);
  else if (d.startsWith("0") && d.length === 11) d = d.slice(1);
  return /^9\d{9}$/.test(d) ? d : null;
}

export function formatPHDisplay(core) {
  return `0${core.slice(0, 3)} ${core.slice(3, 6)} ${core.slice(6)}`;
}

/**
 * Normalize a phone for tel: links and vCard TEL.
 * PH mobiles become +63 and a spaced 09xx display. Other numbers are kept.
 */
export function normalizePhone(input) {
  const raw = String(input ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return null;
  const core = phMobileCore(raw);
  if (core) {
    return {
      tel: `+63${core}`,
      display: formatPHDisplay(core),
      kind: "ph-mobile",
    };
  }
  const digits = digitsOf(raw);
  const hasPlus = raw.startsWith("+");
  if (hasPlus && digits.length >= 8 && digits.length <= 15) {
    return { tel: `+${digits}`, display: raw, kind: "international" };
  }
  if (digits.length >= 7 && digits.length <= 15) {
    return { tel: digits, display: raw, kind: "other" };
  }
  return { tel: "", display: raw, kind: "invalid" };
}

function looksLikePHAttempt(raw) {
  const d = digitsOf(raw);
  if (!d) return false;
  if (d.startsWith("63")) return true;
  if (d.startsWith("09")) return true;
  if (d.startsWith("9") && !String(raw).trim().startsWith("+")) return true;
  return false;
}

export function phoneError(input, { required = false } = {}) {
  const raw = String(input ?? "").trim();
  if (!raw) return required ? "Add a mobile number." : "";
  if (looksLikePHAttempt(raw) && !phMobileCore(raw)) {
    return "Use a full PH mobile, like 0917 123 4567.";
  }
  const n = normalizePhone(raw);
  if (!n || n.kind === "invalid") return "That number looks too short.";
  return "";
}

export function emailError(input) {
  const v = String(input ?? "").trim();
  if (!v) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "That email looks incomplete.";
  return "";
}

export function nameError(input) {
  if (String(input ?? "").trim().length < 2) return "Add your name.";
  return "";
}

export function titleError(input) {
  if (!String(input ?? "").trim()) return "Add your position.";
  return "";
}

export function vcardFilename(fullName) {
  const base = String(fullName ?? "")
    .trim()
    .replace(/[^\w]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "contact"}.vcf`;
}

/**
 * vCard 3.0, CRLF, same shape as the approved card.vcf.
 * phones: [{ tel }] already normalized. emails: strings. url optional.
 */
export function buildVCard({ fullName, title, org, phones, emails, url, note }) {
  const name = String(fullName ?? "").trim();
  const { first, last } = splitName(name);
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCard(last)};${escapeVCard(first)};;;`,
    `FN:${escapeVCard(name)}`,
  ];
  const orgText = String(org ?? "").trim();
  if (orgText) lines.push(`ORG:${escapeVCard(orgText)}`);
  const titleText = String(title ?? "").trim();
  if (titleText) lines.push(`TITLE:${escapeVCard(titleText)}`);
  for (const phone of phones || []) {
    const tel = String(phone?.tel ?? "").trim();
    if (tel) lines.push(`TEL;TYPE=CELL,VOICE:${escapeVCard(tel)}`);
  }
  for (const email of emails || []) {
    const value = String(email ?? "").trim();
    if (value) lines.push(`EMAIL;TYPE=INTERNET:${value}`);
  }
  const site = String(url ?? "").trim();
  if (site) lines.push(`URL:${site}`);
  const noteText = String(note ?? "").trim();
  if (noteText) lines.push(`NOTE:${escapeVCard(noteText)}`);
  lines.push("END:VCARD");
  return lines.join("\r\n") + "\r\n";
}
