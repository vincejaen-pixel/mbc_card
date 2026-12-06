/**
 * Heuristic read of a business card's OCR text.
 * The review screen is editable; this only proposes a starting point.
 */

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>()]+|(?:[a-z0-9-]+\.)+(?:com\.ph|com|net|org|ph|io|co)(?:\/[^\s<>()]*)?)/gi;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]*)?(?:\(?\d{1,4}\)?[\s.-]*)?(?:\d[\s().-]*){6,}\d/g;

const TITLE_RE =
  /\b(manager|director|president|vice|officer|engineer|consultant|specialist|coordinator|supervisor|analyst|designer|producer|editor|executive|assistant|associate|partner|founder|owner|head|lead|chief|ceo|coo|cfo|cto|cmo|svp|avp|\bvp\b|account|marketing|sales|operations|communications|anchor|reporter|host|talent|secretary|treasurer|chairman|chairperson|chair)\b/i;
const STRONG_COMPANY_RE =
  /\b(inc\.?|corp\.?|corporation|llc|ltd\.?|limited|company|group|holdings|enterprises|incorporated|plc|gmbh)\b/i;
const WEAK_COMPANY_RE = /\b(media|studio|network|broadcasting|radio|television|\btv\b)\b/i;
const LABEL_RE =
  /^(mobile|phone|tel\.?|telephone|email|e-mail|web|website|www|fax|direct|office|cell|company|name|title|position)$/i;

function allMatches(re, text) {
  return [...String(text).matchAll(new RegExp(re.source, re.flags))];
}

function cleanPhone(raw) {
  let s = String(raw).trim().replace(/\s+/g, " ");
  const digits = s.replace(/\D/g, "");
  if (digits.length >= 6 && /^[\d\s().+\-Oo]+$/.test(s)) s = s.replace(/[Oo]/g, "0");
  return s.replace(/[),.;]+$/g, "");
}

function phoneDigits(raw) {
  return cleanPhone(raw).replace(/\D/g, "");
}

function isFrequency(raw) {
  return /^\d{2,3}\.\d{1,2}$/.test(String(raw).trim());
}

function cleanUrl(raw) {
  let u = String(raw).trim().replace(/[),.;]+$/g, "");
  if (!u || EMAIL_RE.test(u)) return "";
  if (!/^https?:\/\//i.test(u)) {
    u = "https://" + u;
  }
  return u;
}

function softenCase(value) {
  const s = String(value ?? "").trim();
  if (!s) return "";
  const letters = s.replace(/[^A-Za-z]/g, "");
  if (!letters || letters !== letters.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function classify(line) {
  if (!line || LABEL_RE.test(line)) return "skip";
  const letters = (line.match(/[A-Za-z]/g) || []).length;
  if (letters < 2) return "skip";
  if (letters / line.length < 0.45 && !STRONG_COMPANY_RE.test(line)) return "skip";
  const words = line.split(/\s+/).filter(Boolean);
  const nameLike =
    words.length >= 2 &&
    words.length <= 5 &&
    words.every((word) => /^[A-Za-z][A-Za-z.'’\-]*$/.test(word));
  if (TITLE_RE.test(line) && !STRONG_COMPANY_RE.test(line)) return "title";
  if (STRONG_COMPANY_RE.test(line)) return "company";
  if (WEAK_COMPANY_RE.test(line) && (words.length <= 4 || line === line.toUpperCase())) return "company";
  if (nameLike) return "name";
  if (WEAK_COMPANY_RE.test(line)) return "company";
  return "other";
}

function stripLine(line) {
  return line
    .replace(new RegExp(EMAIL_RE.source, "gi"), " ")
    .replace(new RegExp(URL_RE.source, "gi"), " ")
    .replace(new RegExp(PHONE_RE.source, "g"), " ")
    .replace(/[|•·]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseCardText(text) {
  const source = String(text ?? "").replace(/\u00a0/g, " ");
  const emails = [];
  for (const match of allMatches(EMAIL_RE, source)) {
    const email = match[0].toLowerCase();
    if (!emails.includes(email)) emails.push(email);
  }

  const phones = [];
  const seenDigits = new Set();
  const lines = source.split(/\n/);
  for (const line of lines) {
    const withoutEmail = line.replace(new RegExp(EMAIL_RE.source, "gi"), " ");
    for (const match of allMatches(PHONE_RE, withoutEmail)) {
      const raw = cleanPhone(match[0]);
      if (isFrequency(raw)) continue;
      const digits = phoneDigits(raw);
      if (digits.length < 7 || digits.length > 15) continue;
      if (seenDigits.has(digits)) continue;
      seenDigits.add(digits);
      phones.push(raw);
    }
  }

  let website = "";
  const withoutEmails = source.replace(new RegExp(EMAIL_RE.source, "gi"), " ");
  for (const match of allMatches(URL_RE, withoutEmails)) {
    const url = cleanUrl(match[0]);
    if (url) {
      website = url;
      break;
    }
  }

  let name = "";
  let title = "";
  let company = "";
  const others = [];
  for (const original of lines) {
    const line = stripLine(original);
    const kind = classify(line);
    if (kind === "name" && !name) name = line;
    else if (kind === "title" && !title) title = line;
    else if (kind === "company" && !company) company = line;
    else if (kind === "other") others.push(line);
  }
  if (!name) {
    const fallback = others.find((line) => {
      const words = line.split(/\s+/);
      return words.length >= 1 && words.length <= 5 && (line.match(/[A-Za-z]/g) || []).length >= 2;
    });
    if (fallback) name = fallback;
  }

  return {
    fullName: softenCase(name),
    title: softenCase(title),
    company: company.trim(),
    phones: phones.slice(0, 3),
    emails: emails.slice(0, 2),
    website,
  };
}
