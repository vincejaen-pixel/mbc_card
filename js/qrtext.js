/**
 * Turn a scanned QR payload into a contact or a link.
 * vCard and MECARD skip OCR. Anything else that is a URL opens the link sheet.
 */

function unescapeVCard(value) {
  return String(value ?? "")
    .replace(/\\n/g, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

function unfold(text) {
  return String(text ?? "").replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
}

function emptyContact() {
  return {
    fullName: "",
    title: "",
    company: "",
    phones: [],
    emails: [],
    website: "",
    met: "",
  };
}

export function parseVCard(text) {
  const contact = emptyContact();
  const lines = unfold(text).split(/\r\n|\n|\r/);
  for (const line of lines) {
    const splitAt = line.indexOf(":");
    if (splitAt < 0) continue;
    const key = line.slice(0, splitAt).split(";")[0].trim().toUpperCase();
    const value = unescapeVCard(line.slice(splitAt + 1).trim());
    if (!value) continue;
    if (key === "FN") contact.fullName = value;
    else if (key === "N" && !contact.fullName) {
      const [family, given] = value.split(";");
      contact.fullName = [given, family].filter(Boolean).join(" ").trim();
    } else if (key === "TITLE") contact.title = value;
    else if (key === "ORG") contact.company = value.split(";")[0].trim();
    else if (key === "TEL") contact.phones.push(value);
    else if (key === "EMAIL") contact.emails.push(value);
    else if (key === "URL") contact.website = value;
    else if (key === "NOTE") contact.met = value;
  }
  return contact;
}

export function parseMeCard(text) {
  const contact = emptyContact();
  const body = String(text ?? "")
    .trim()
    .replace(/^MECARD:/i, "")
    .replace(/;;\s*$/, "");
  for (const part of body.split(";")) {
    const splitAt = part.indexOf(":");
    if (splitAt < 0) continue;
    const key = part.slice(0, splitAt).trim().toUpperCase();
    const value = part.slice(splitAt + 1).trim();
    if (!value) continue;
    if (key === "N") {
      if (value.includes(",")) {
        const [family, given] = value.split(",");
        contact.fullName = [given, family].filter(Boolean).join(" ").trim();
      } else {
        contact.fullName = value;
      }
    } else if (key === "TITLE" || key === "ROLE") contact.title = value;
    else if (key === "ORG") contact.company = value;
    else if (key === "TEL") contact.phones.push(value);
    else if (key === "EMAIL") contact.emails.push(value);
    else if (key === "URL") contact.website = value;
    else if (key === "NOTE") contact.met = value;
  }
  return contact;
}

export function normalizeQrUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw || /\s/.test(raw)) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^www\./i.test(raw)) return `https://${raw}`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#].*)?$/i.test(raw)) return `https://${raw}`;
  return "";
}

export function classifyQr(text) {
  const raw = String(text ?? "").trim();
  if (/^BEGIN:VCARD/i.test(raw)) return { kind: "contact", contact: parseVCard(raw) };
  if (/^MECARD:/i.test(raw)) return { kind: "contact", contact: parseMeCard(raw) };
  const url = normalizeQrUrl(raw);
  if (url) return { kind: "url", url };
  return { kind: "unknown", text: raw };
}
