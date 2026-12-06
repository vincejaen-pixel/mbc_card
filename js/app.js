import {
  buildVCard,
  emailError,
  nameError,
  normalizePhone,
  orgForBrand,
  phoneError,
  titleError,
  vcardFilename,
} from "./vcard.js";
import { parseCardText } from "./parse.js";
import { endorsementHtml, logoRowHtml } from "./logo.js";

const STORAGE_KEY = "mbc-card.v1";
const TIP_KEY = "mbc-card.install-tip";
const TESSERACT_SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

const PHONE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.7 3.85c.42-.42 1-.63 1.58-.52l2.05.44c.72.16 1.2.8 1.28 1.54l.28 2.18c.07.6-.18 1.2-.66 1.54l-1.38.98a.5.5 0 0 0-.18.6 13.1 13.1 0 0 0 5.74 5.74c.2.1.45.05.6-.18l.98-1.38c.34-.48.94-.73 1.54-.66l2.18.28c.74.08 1.38.56 1.54 1.28l.44 2.05c.11.58-.1 1.16-.52 1.58l-.9.9c-.7.7-1.72 1.02-2.72.72C9.9 20.14 3.86 14.1 2.4 6.47c-.3-1 .02-2.02.72-2.72l.9-.9Z"/></svg>`;
const MAIL_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.25" y="5.25" width="17.5" height="13.5" rx="2"/><path d="m4.2 7.2 7.1 5.05a1.2 1.2 0 0 0 1.4 0L19.8 7.2"/></svg>`;
const SCAN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4H5.5A1.5 1.5 0 0 0 4 5.5V7"/><path d="M17 4h1.5A1.5 1.5 0 0 1 20 5.5V7"/><path d="M7 20H5.5A1.5 1.5 0 0 1 4 18.5V17"/><path d="M17 20h1.5a1.5 1.5 0 0 0 1.5-1.5V17"/><path d="M4 12h16"/></svg>`;
const EDIT_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L18.5 9.5a2.12 2.12 0 0 0-3-3L5 17v3z"/><path d="m13.2 6.8 3 3"/></svg>`;

const state = {
  brands: [],
  layout: null,
  mmgSvg: "",
  person: null,
  editing: false,
  view: "welcome",
  preview: null,
  tip: false,
  installEvent: null,
  review: null,
  scanNote: "",
  scanPreview: "",
  scanStatus: "",
  scanToken: 0,
  worker: null,
  holdTimer: 0,
};

const app = document.getElementById("app");

function $(selector, root = app) {
  return root.querySelector(selector);
}

function loadPerson() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.fullName !== "string" || !data.fullName.trim()) return null;
    return {
      brandId: data.brandId || "mbc",
      fullName: data.fullName,
      title: data.title || "",
      phone: data.phone || "",
      phone2: data.phone2 || "",
      email: data.email || "",
    };
  } catch {
    return null;
  }
}

function savePerson(person) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...person }));
}

function tipSeen() {
  try {
    return localStorage.getItem(TIP_KEY) === "1";
  } catch {
    return true;
  }
}

function markTipSeen() {
  try {
    localStorage.setItem(TIP_KEY, "1");
  } catch {
    /* private mode */
  }
}

function inStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function platform() {
  if (state.preview?.os === "ios" || state.preview?.os === "android") return state.preview.os;
  const ua = navigator.userAgent || "";
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (iOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function readPreview() {
  const q = new URLSearchParams(location.search);
  const keys = ["view", "brand", "name", "title", "phone", "phone2", "email", "company", "website", "os", "raw"];
  if (!keys.some((key) => q.get(key))) return null;
  return {
    view: q.get("view") || (q.get("name") ? "card" : "welcome"),
    os: q.get("os") || "",
    person: {
      brandId: q.get("brand") || "mbc",
      fullName: q.get("name") || "",
      title: q.get("title") || "",
      phone: q.get("phone") || "",
      phone2: q.get("phone2") || "",
      email: q.get("email") || "",
    },
    company: q.get("company") || "",
    website: q.get("website") || "",
    raw: q.get("raw") || "",
  };
}

function brandById(id) {
  return state.brands.find((brand) => brand.id === id) || state.brands[0];
}

function show(view) {
  state.view = view;
  render();
  fillCardText();
  fillReviewRaw();
  if (state.view === "form") {
    const phone = $("#phone");
    if (phone) updatePhoneHint(phone);
  }
}

function render() {
  const view = state.view;
  if (view === "welcome") app.innerHTML = renderWelcome();
  else if (view === "form") app.innerHTML = renderForm();
  else if (view === "card") app.innerHTML = renderCard();
  else if (view === "scan") app.innerHTML = renderScan();
  else if (view === "review") app.innerHTML = renderReview();
  else app.innerHTML = renderWelcome();
  document.title = view === "card" && state.person?.fullName
    ? `${state.person.fullName} — ${brandById(state.person.brandId).name}`
    : "MBC Card";
}

function renderWelcome() {
  return `
    <div class="phone" data-screen="welcome">
      <section class="view-welcome">
        <img class="welcome-logo" src="assets/mbc-logo-white.svg" alt="MBC Media Group">
        <p class="lede">Your MBC digital card in 30 seconds</p>
        <button class="btn-primary btn-wide" type="button" data-action="create">Create my card</button>
      </section>
    </div>`;
}

function brandChips(selectedId) {
  return state.brands.map((brand) => {
    const src = brand.cobrand ? `assets/${brand.src}` : "assets/mbc-logo-white.svg";
    const checked = brand.id === selectedId ? "checked" : "";
    return `
      <label class="brand-chip">
        <input type="radio" name="brand" value="${brand.id}" ${checked}>
        <span class="mark"><img src="${src}" alt=""></span>
        <span class="brand-name">${escapeText(brand.name)}</span>
      </label>`;
  }).join("");
}

function renderForm() {
  const seed = state.editing && state.person
    ? state.person
    : state.preview?.view === "form"
      ? state.preview.person
      : { brandId: "mbc", fullName: "", title: "", phone: "", phone2: "", email: "" };
  const phone2open = Boolean(seed.phone2);
  const heading = state.editing ? "Edit details" : "Your details";
  const submit = state.editing ? "Save card" : "Generate card";
  return `
    <div class="phone" data-screen="form">
      <section class="view-form">
        <header class="screen-head">
          <button class="text-btn" type="button" data-action="back">‹ Back</button>
          <h1>${heading}</h1>
        </header>
        <form class="stack-form" id="details-form" novalidate>
          <div class="brand-block">
            <div>
              <div class="brand-kicker">Brand</div>
              <p class="brand-help">Pick the brand you represent.</p>
            </div>
            <div class="brand-grid" role="radiogroup" aria-label="Brand">${brandChips(seed.brandId || "mbc")}</div>
            <small class="error" data-error-for="brand"></small>
          </div>
          ${field("Full name", "fullName", seed.fullName, { autocomplete: "name", placeholder: "Maria Santos", autocapitalize: "words" })}
          ${field("Position / Title", "title", seed.title, { autocomplete: "organization-title", placeholder: "Account Manager", autocapitalize: "words" })}
          ${field("Phone", "phone", seed.phone, { autocomplete: "tel", inputmode: "tel", placeholder: "0917 123 4567", hint: true })}
          <div id="phone2-field" ${phone2open ? "" : "hidden"}>
            ${field("Second phone", "phone2", seed.phone2, { autocomplete: "tel", inputmode: "tel", placeholder: "Optional" })}
          </div>
          ${phone2open ? "" : `<button class="linkish" type="button" data-action="add-phone2" id="add-phone2">+ Add a second number</button>`}
          ${field("Email", "email", seed.email, { autocomplete: "email", inputmode: "email", placeholder: "name@mbcmediagroup.com", autocapitalize: "off" })}
          <button class="btn-primary" type="submit">${submit}</button>
          <p class="fine">Your details stay on this phone. Nothing is uploaded.</p>
        </form>
      </section>
    </div>`;
}

function field(label, name, value, opts = {}) {
  const attrs = [
    `name="${name}"`,
    `id="${name}"`,
    `value="${escapeAttr(value || "")}"`,
    opts.autocomplete ? `autocomplete="${opts.autocomplete}"` : "",
    opts.inputmode ? `inputmode="${opts.inputmode}"` : "",
    opts.placeholder ? `placeholder="${escapeAttr(opts.placeholder)}"` : "",
    opts.autocapitalize ? `autocapitalize="${opts.autocapitalize}"` : "",
    `aria-describedby="err-${name}"`,
  ].filter(Boolean).join(" ");
  return `
    <label class="field">
      <span>${label}</span>
      <input ${attrs}>
      ${opts.hint ? `<small class="hint" data-hint-for="${name}"></small>` : ""}
      <small class="error" id="err-${name}" data-error-for="${name}"></small>
    </label>`;
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function contactPhones(person) {
  return [person.phone, person.phone2]
    .map((value) => normalizePhone(value))
    .filter((phone) => phone && phone.kind !== "invalid" && phone.tel);
}

function makeQrSvg(payload) {
  const qrcode = globalThis.qrcode;
  if (typeof qrcode !== "function") throw new Error("QR library missing");
  qrcode.stringToBytes = (value) => Array.from(new TextEncoder().encode(value));
  let lastErr;
  for (let type = 4; type <= 20; type += 1) {
    try {
      const qr = qrcode(type, "M");
      qr.addData(payload);
      qr.make();
      return qr.createSvgTag({ scalable: true, margin: 0 });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("QR generation failed");
}

function renderCard() {
  const person = state.person;
  const brand = brandById(person.brandId);
  const phones = contactPhones(person);
  const email = (person.email || "").trim();
  const vcard = buildVCard({
    fullName: person.fullName.trim(),
    title: person.title.trim(),
    org: orgForBrand(brand),
    phones,
    emails: email ? [email] : [],
  });
  let qr = "";
  try {
    qr = makeQrSvg(vcard);
  } catch (err) {
    console.error(err);
  }

  const phoneRows = phones.map((phone) => row(PHONE_ICON, `tel:${phone.tel}`, phone.display, `Call ${phone.display}`)).join("");
  const emailRow = email ? row(MAIL_ICON, `mailto:${email}`, email, `Email ${email}`) : "";
  const logo = logoRowHtml(brand, state.mmgSvg, "assets/");
  const endorsement = endorsementHtml(brand, state.mmgSvg);

  return `
    <div class="phone" data-screen="card" data-brand="${escapeAttr(brand.id)}">
      <section class="view-card">
        <div class="card-body">
          <article class="card" aria-label="Digital business card for ${escapeAttr(person.fullName)}">
            <div class="stack" data-hold="edit">
              ${logo}
              <section class="identity">
                <h1 class="name"></h1>
                <p class="title"></p>
              </section>
              <hr class="rule">
              <section class="contacts">${phoneRows}${emailRow}</section>
              <figure class="qr-block">
                <div class="qr-pad" id="qr" role="img" aria-label="QR code. Scanning it adds this contact.">${qr}</div>
              </figure>
              ${endorsement}
            </div>
          </article>
        </div>
        <div class="dock">
          <button type="button" data-action="scan">${SCAN_ICON}<span>Scan a card</span></button>
          <button type="button" data-action="edit">${EDIT_ICON}<span>Edit</span></button>
        </div>
      </section>
      ${state.tip ? renderTip() : ""}
    </div>`;
}

function row(icon, href, label, aria) {
  return `<a class="row" href="${escapeAttr(href)}" aria-label="${escapeAttr(aria)}">${icon}<span></span></a>`;
}

function fillCardText() {
  if (state.view !== "card" || !state.person) return;
  const person = state.person;
  const name = $(".name");
  const title = $(".title");
  if (name) name.textContent = person.fullName.trim();
  if (title) title.textContent = person.title.trim();
  const phones = contactPhones(person);
  const email = (person.email || "").trim();
  const labels = [...phones.map((phone) => phone.display), ...(email ? [email] : [])];
  const spans = app.querySelectorAll(".contacts .row span");
  spans.forEach((span, index) => {
    span.textContent = labels[index] || "";
  });
  const svg = $("#qr svg");
  if (svg) {
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.setAttribute("aria-hidden", "true");
  }
}

function renderTip() {
  const os = platform();
  let title = "Add MBC Card to your Home Screen";
  let body = "";
  let steps = "";
  let primary = `<button class="btn-primary" type="button" data-action="dismiss-tip">Continue</button>`;
  if (os === "ios") {
    steps = `<ol>
      <li>In Safari, tap the Share button (the square with an arrow).</li>
      <li>Scroll down and tap Add to Home Screen.</li>
      <li>Tap Add. Your card then opens full screen and works offline.</li>
    </ol>`;
  } else if (os === "android") {
    title = "Install MBC Card";
    body = `<p>Add it to your home screen. It opens like an app and works offline.</p>`;
    if (state.installEvent) {
      primary = `<button class="btn-primary" type="button" data-action="install">Install</button>`;
      steps = "";
    } else {
      steps = `<ol>
        <li>Open the browser menu (⋮).</li>
        <li>Tap Add to Home screen or Install app.</li>
        <li>Confirm. Your card then works offline.</li>
      </ol>`;
    }
  } else {
    title = "Add it on your phone";
    body = `<p>Open this page in Safari on iPhone or Chrome on Android, then add it to your Home Screen. The card stays on this device either way.</p>`;
  }
  return `
    <div class="sheet-backdrop" data-screen="install">
      <div class="sheet" role="dialog" aria-labelledby="tip-title">
        <div class="sheet-handle"></div>
        <h2 id="tip-title">${title}</h2>
        ${body}
        ${steps}
        ${primary}
        <button class="linkish" type="button" data-action="dismiss-tip">Not now</button>
      </div>
    </div>`;
}

function renderScan() {
  const status = state.scanStatus || "Align the card inside the frame";
  const preview = state.scanPreview
    ? `<img src="${escapeAttr(state.scanPreview)}" alt="Business card photo">`
    : "";
  return `
    <div class="phone" data-screen="scan">
      <section class="view-scan">
        <header class="screen-head">
          <button class="text-btn" type="button" data-action="back">‹ Back</button>
          <h1>Scan a card</h1>
        </header>
        <div class="scan-stage">
          <div class="finder" aria-hidden="true">
            ${preview}
            <span class="corner tl"></span>
            <span class="corner tr"></span>
            <span class="corner bl"></span>
            <span class="corner br"></span>
          </div>
          <p class="finder-caption" id="scan-status">${escapeText(status)}</p>
          <div class="scan-actions">
            <button class="shutter" type="button" data-action="shutter" aria-label="Take a photo of a card"></button>
            <button class="linkish" type="button" data-action="gallery">Choose a photo</button>
          </div>
        </div>
        <input id="camera-input" type="file" accept="image/*" capture="environment" hidden>
        <input id="gallery-input" type="file" accept="image/*" hidden>
      </section>
    </div>`;
}

function escapeText(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function reviewModel() {
  if (state.review) return state.review;
  if (state.preview?.view === "review") {
    const phones = [state.preview.person.phone, state.preview.person.phone2].filter(Boolean);
    const emails = [state.preview.person.email].filter(Boolean);
    return {
      fullName: state.preview.person.fullName,
      title: state.preview.person.title,
      company: state.preview.company,
      phones,
      emails,
      website: state.preview.website,
      rawText: state.preview.raw,
      note: "",
    };
  }
  return { fullName: "", title: "", company: "", phones: [], emails: [], website: "", rawText: "", note: "" };
}

function renderReview() {
  const model = reviewModel();
  const phones = model.phones.length ? model.phones : [""];
  const emails = model.emails.length ? model.emails : [""];
  const phoneFields = phones.map((value, index) => {
    const name = index === 0 ? "phone" : `phone${index + 1}`;
    const label = index === 0 ? "Phone" : `Phone ${index + 1}`;
    return field(label, name, value, { inputmode: "tel", autocomplete: "tel" });
  }).join("");
  const emailFields = emails.map((value, index) => {
    const name = index === 0 ? "email" : `email${index + 1}`;
    const label = index === 0 ? "Email" : `Email ${index + 1}`;
    return field(label, name, value, { inputmode: "email", autocomplete: "email" });
  }).join("");
  const website = model.website
    ? field("Website", "website", model.website, { inputmode: "url", autocomplete: "url" })
    : "";
  const note = model.note ? `<p class="banner">${escapeText(model.note)}</p>` : "";
  const raw = model.rawText
    ? `<details class="raw"><summary>Scanned text</summary><pre></pre></details>`
    : "";
  return `
    <div class="phone" data-screen="review">
      <section class="view-review">
        <header class="screen-head">
          <button class="text-btn" type="button" data-action="back">‹ Back</button>
          <h1>Review details</h1>
          <p class="sub">Check and fix anything before saving.</p>
        </header>
        ${note}
        <form class="stack-form" id="review-form" novalidate>
          ${field("Full name", "fullName", model.fullName, { autocomplete: "name", autocapitalize: "words" })}
          ${field("Position / Title", "title", model.title, { autocomplete: "organization-title", autocapitalize: "words" })}
          ${field("Company", "company", model.company, { autocomplete: "organization", autocapitalize: "words" })}
          ${phoneFields}
          ${emailFields}
          ${website}
          <button class="btn-primary" type="submit">Save to Contacts</button>
          <p class="fine" id="save-note" hidden>If the contact did not open, check Downloads for the .vcf file and open it.</p>
          <button class="linkish" type="button" data-action="retake">Scan again</button>
        </form>
        ${raw}
      </section>
    </div>`;
}

function fillReviewRaw() {
  const pre = app.querySelector(".raw pre");
  const model = reviewModel();
  if (pre && model.rawText) pre.textContent = model.rawText;
}

function setFieldError(form, name, message) {
  const slot = form.querySelector(`[data-error-for="${name}"]`);
  if (slot) slot.textContent = message || "";
  const input = form.elements[name];
  if (input && input.setAttribute) input.setAttribute("aria-invalid", message ? "true" : "false");
}

function firstErrorFocus(form) {
  const bad = form.querySelector("[aria-invalid='true']");
  if (bad) bad.focus();
}

function onDetailsSubmit(form) {
  const data = {
    brandId: form.elements.brand.value,
    fullName: form.elements.fullName.value.trim(),
    title: form.elements.title.value.trim(),
    phone: form.elements.phone.value.trim(),
    phone2: form.elements.phone2 ? form.elements.phone2.value.trim() : "",
    email: form.elements.email.value.trim(),
  };
  const errors = {
    brand: data.brandId ? "" : "Pick a brand.",
    fullName: nameError(data.fullName),
    title: titleError(data.title),
    phone: phoneError(data.phone, { required: true }),
    phone2: phoneError(data.phone2),
    email: emailError(data.email),
  };
  for (const [name, message] of Object.entries(errors)) setFieldError(form, name, message);
  if (Object.values(errors).some(Boolean)) {
    firstErrorFocus(form);
    return;
  }
  try {
    savePerson(data);
  } catch {
    setFieldError(form, "fullName", "This browser is blocking on-device storage, so the card can't be saved.");
    return;
  }
  const firstSave = !state.person?.fullName;
  state.person = data;
  state.editing = false;
  state.preview = null;
  state.tip = firstSave && !tipSeen() && !inStandalone();
  if (location.search) history.replaceState(null, "", location.pathname);
  show("card");
}

function collectLabeled(form, base) {
  const values = [];
  for (const element of form.elements) {
    if (!element.name) continue;
    if (element.name === base || element.name.startsWith(base)) {
      const value = element.value.trim();
      if (value && (element.name === base || /^\D+\d+$/.test(element.name))) values.push(value);
    }
  }
  return values;
}

function onReviewSubmit(form) {
  const fullName = form.elements.fullName.value.trim();
  const title = form.elements.title.value.trim();
  const company = form.elements.company.value.trim();
  const phoneValues = [];
  const emailValues = [];
  for (const element of form.elements) {
    if (element.name === "phone" || /^phone\d+$/.test(element.name)) {
      if (element.value.trim()) phoneValues.push(element.value.trim());
    }
    if (element.name === "email" || /^email\d+$/.test(element.name)) {
      if (element.value.trim()) emailValues.push(element.value.trim());
    }
  }
  const website = form.elements.website ? form.elements.website.value.trim() : "";
  setFieldError(form, "fullName", "");
  setFieldError(form, "email", emailError(emailValues[0] || ""));
  setFieldError(form, "phone", phoneError(phoneValues[0] || ""));
  if (!fullName && phoneValues.length === 0 && emailValues.length === 0) {
    setFieldError(form, "fullName", "Add a name, phone, or email before saving.");
    firstErrorFocus(form);
    return;
  }
  if (emailError(emailValues[0] || "") || phoneError(phoneValues[0] || "")) {
    firstErrorFocus(form);
    return;
  }
  const phones = phoneValues
    .map((value) => normalizePhone(value))
    .filter((phone) => phone && phone.kind !== "invalid" && phone.tel);
  const vcard = buildVCard({
    fullName,
    title,
    org: company,
    phones,
    emails: emailValues,
    url: website,
  });
  openVCard(vcard, vcardFilename(fullName || company || "contact"));
  const note = $("#save-note");
  if (note) note.hidden = false;
}

function openVCard(vcard, filename) {
  const file = new File([vcard], filename, { type: "text/vcard" });
  const url = URL.createObjectURL(file);
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (iOS) {
    window.location.href = url;
    return;
  }
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function updatePhoneHint(input) {
  const hint = input.closest(".field")?.querySelector(".hint");
  if (!hint) return;
  const phone = normalizePhone(input.value);
  hint.textContent = phone && phone.kind === "ph-mobile" ? `${phone.display} · ${phone.tel}` : "";
}

function goBack() {
  if (state.view === "form") {
    show(state.person?.fullName ? "card" : "welcome");
    return;
  }
  if (state.view === "review") {
    state.scanToken += 1;
    show("scan");
    return;
  }
  if (state.view === "scan") {
    state.scanToken += 1;
    show(state.person?.fullName ? "card" : "welcome");
  }
}

async function onInstall() {
  const prompt = state.installEvent;
  markTipSeen();
  state.tip = false;
  if (prompt) {
    state.installEvent = null;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      /* dismissed */
    }
  }
  show("card");
}

function onDismissTip() {
  markTipSeen();
  state.tip = false;
  show("card");
}

app.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || !app.contains(button)) return;
  const action = button.dataset.action;
  if (action === "create") {
    state.editing = false;
    show("form");
  } else if (action === "edit") {
    state.editing = true;
    state.tip = false;
    show("form");
  } else if (action === "scan") {
    state.scanStatus = "";
    state.scanPreview = "";
    show("scan");
  } else if (action === "back") {
    goBack();
  } else if (action === "add-phone2") {
    const slot = $("#phone2-field");
    if (slot) slot.hidden = false;
    button.hidden = true;
    $("#phone2")?.focus();
  } else if (action === "shutter") {
    $("#camera-input")?.click();
  } else if (action === "gallery") {
    $("#gallery-input")?.click();
  } else if (action === "retake") {
    state.review = null;
    state.scanPreview = "";
    state.scanStatus = "";
    show("scan");
  } else if (action === "dismiss-tip") {
    onDismissTip();
  } else if (action === "install") {
    onInstall();
  }
});

app.addEventListener("submit", (event) => {
  if (event.target.id === "details-form") {
    event.preventDefault();
    onDetailsSubmit(event.target);
  } else if (event.target.id === "review-form") {
    event.preventDefault();
    onReviewSubmit(event.target);
  }
});

app.addEventListener("input", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.name || !input.form) return;
  if (input.name === "phone" || input.name === "phone2") updatePhoneHint(input);
  setFieldError(input.form, input.name, "");
});

app.addEventListener("change", (event) => {
  if (event.target.id === "camera-input" || event.target.id === "gallery-input") {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file) readCardImage(file);
  }
});

app.addEventListener("pointerdown", (event) => {
  const hold = event.target.closest("[data-hold='edit']");
  if (!hold || event.target.closest("a, button")) return;
  clearTimeout(state.holdTimer);
  const startX = event.clientX;
  const startY = event.clientY;
  const cancel = () => {
    clearTimeout(state.holdTimer);
    hold.removeEventListener("pointerup", cancel);
    hold.removeEventListener("pointercancel", cancel);
    hold.removeEventListener("pointermove", move);
  };
  const move = (ev) => {
    if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) cancel();
  };
  hold.addEventListener("pointerup", cancel);
  hold.addEventListener("pointercancel", cancel);
  hold.addEventListener("pointermove", move);
  state.holdTimer = setTimeout(() => {
    cancel();
    state.editing = true;
    state.tip = false;
    show("form");
  }, 650);
});

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (globalThis.Tesseract) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load the scanner."));
    document.head.appendChild(script);
  });
}

let progressHandler = () => {};

async function getWorker() {
  if (!state.worker) {
    await loadScript(TESSERACT_SRC);
    state.worker = await globalThis.Tesseract.createWorker("eng", 1, {
      logger: (message) => progressHandler(message),
    });
  }
  return state.worker;
}

function friendlyProgress(message) {
  if (!message || !message.status) return "Reading the card…";
  const pct = typeof message.progress === "number" ? ` ${Math.round(message.progress * 100)}%` : "";
  if (message.status === "recognizing text") return `Reading the card…${pct}`;
  return `Preparing the scanner…${pct}`;
}

async function prepareImage(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 1800;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    return blob || file;
  } catch {
    return file;
  }
}

async function readCardImage(file) {
  const token = ++state.scanToken;
  if (state.scanPreview) URL.revokeObjectURL(state.scanPreview);
  state.scanPreview = URL.createObjectURL(file);
  state.scanStatus = "Preparing the scanner…";
  show("scan");
  try {
    const image = await prepareImage(file);
    if (token !== state.scanToken) return;
    progressHandler = (message) => {
      if (token !== state.scanToken) return;
      const label = $("#scan-status");
      if (label) label.textContent = friendlyProgress(message);
    };
    const worker = await getWorker();
    if (token !== state.scanToken) return;
    const result = await worker.recognize(image);
    if (token !== state.scanToken) return;
    const text = result?.data?.text || "";
    const parsed = parseCardText(text);
    const empty = !parsed.fullName && parsed.phones.length === 0 && parsed.emails.length === 0;
    state.review = {
      ...parsed,
      rawText: text.trim(),
      note: empty ? "We couldn't read that photo. Type the details in." : "",
    };
    show("review");
  } catch (err) {
    if (token !== state.scanToken) return;
    console.error(err);
    state.review = {
      fullName: "",
      title: "",
      company: "",
      phones: [],
      emails: [],
      website: "",
      rawText: "",
      note: "The scanner couldn't start. You can still type the details in. Check that you're online the first time you scan.",
    };
    show("review");
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "http:" && location.protocol !== "https:") return;
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch((err) => {
    console.error(err);
  });
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  state.installEvent = event;
});

async function boot() {
  const preview = readPreview();
  state.preview = preview;
  const [catalog, svg] = await Promise.all([
    fetch("brands.json").then((response) => {
      if (!response.ok) throw new Error("brands");
      return response.json();
    }),
    fetch("assets/mbc-logo-white.svg").then((response) => {
      if (!response.ok) throw new Error("logo");
      return response.text();
    }),
  ]);
  state.brands = catalog.brands;
  state.layout = catalog.layout;
  state.mmgSvg = svg;
  if (preview) {
    const views = new Set(["welcome", "form", "card", "scan", "review"]);
    const view = views.has(preview.view) ? preview.view : "welcome";
    state.person = view === "card" ? preview.person : loadPerson();
    state.tip = view === "card" && Boolean(preview.os);
    show(view);
  } else {
    state.person = loadPerson();
    show(state.person ? "card" : "welcome");
  }
  registerServiceWorker();
}

boot().catch((err) => {
  console.error(err);
  app.className = "phone";
  app.innerHTML = `<div class="boot"><p>MBC Card couldn't load. Check your connection and reload.</p></div>`;
});
