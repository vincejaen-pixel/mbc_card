import test from "node:test";
import assert from "node:assert/strict";
import {
  buildVCard,
  emailError,
  normalizePhone,
  orgForBrand,
  phoneError,
  vcardFilename,
} from "../js/vcard.js";
import { parseCardText } from "../js/parse.js";
import { endorsementHtml, logoRowHtml, svgWithClass } from "../js/logo.js";

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="MBC Media Group"></svg>`;

test("PH mobiles normalize to +63 and the spaced 09 display", () => {
  for (const input of ["09171234567", "0917 123 4567", "9171234567", "+639171234567", "+63 917 123 4567"]) {
    const phone = normalizePhone(input);
    assert.equal(phone.kind, "ph-mobile");
    assert.equal(phone.tel, "+639171234567");
    assert.equal(phone.display, "0917 123 4567");
  }
});

test("incomplete PH mobiles are rejected and other numbers are kept", () => {
  assert.match(phoneError("0917 123 456", { required: true }), /full PH mobile/);
  assert.equal(phoneError("", { required: true }), "Add a mobile number.");
  assert.equal(phoneError(""), "");
  const us = normalizePhone("+1 415 555 2671");
  assert.equal(us.kind, "international");
  assert.equal(us.tel, "+14155552671");
  const landline = normalizePhone("(02) 8888 1234");
  assert.equal(landline.kind, "other");
  assert.equal(landline.tel, "0288881234");
});

test("approved MBC vCard matches card.vcf shape", () => {
  const vcard = buildVCard({
    fullName: "Vince Jaen",
    title: "Vice President \u2013 Integrated Media",
    org: "MBC Media Group",
    phones: [{ tel: "+639285010554" }],
    emails: ["vince.jaen@mbcmediagroup.com"],
  });
  assert.equal(
    vcard,
    [
      "BEGIN:VCARD",
      "VERSION:3.0",
      "N:Jaen;Vince;;;",
      "FN:Vince Jaen",
      "ORG:MBC Media Group",
      "TITLE:Vice President \u2013 Integrated Media",
      "TEL;TYPE=CELL,VOICE:+639285010554",
      "EMAIL;TYPE=INTERNET:vince.jaen@mbcmediagroup.com",
      "END:VCARD",
      "",
    ].join("\r\n")
  );
});

test("station ORG is brand / MBC Media Group and a second phone is included", () => {
  assert.equal(orgForBrand({ id: "mbc", name: "MBC Media Group", cobrand: false }), "MBC Media Group");
  assert.equal(orgForBrand({ id: "love", name: "Love Radio 90.7", cobrand: true }), "Love Radio 90.7 / MBC Media Group");
  const vcard = buildVCard({
    fullName: "Maria Santos",
    title: "Account Manager",
    org: orgForBrand({ id: "dzrh", name: "DZRH", cobrand: true }),
    phones: [{ tel: "+639171234567" }, { tel: "+639181112222" }],
    emails: ["maria.santos@mbcmediagroup.com"],
  });
  assert.match(vcard, /ORG:DZRH \/ MBC Media Group/);
  assert.match(vcard, /TEL;TYPE=CELL,VOICE:\+639171234567/);
  assert.match(vcard, /TEL;TYPE=CELL,VOICE:\+639181112222/);
  assert.equal(vcardFilename("Maria Santos"), "Maria-Santos.vcf");
});

test("email check is light", () => {
  assert.equal(emailError(""), "");
  assert.equal(emailError("maria.santos@mbcmediagroup.com"), "");
  assert.match(emailError("maria@"), /incomplete/);
});

test("scanner parser pulls name, title, company, phone, email, and website", () => {
  const parsed = parseCardText(`
    JUAN DELA CRUZ
    Marketing Director
    ACME CORP
    0918 555 0142
    juan.delacruz@acme.com
    www.acme.com
  `);
  assert.equal(parsed.fullName, "Juan Dela Cruz");
  assert.equal(parsed.title, "Marketing Director");
  assert.equal(parsed.company, "ACME CORP");
  assert.deepEqual(parsed.phones, ["0918 555 0142"]);
  assert.deepEqual(parsed.emails, ["juan.delacruz@acme.com"]);
  assert.equal(parsed.website, "https://www.acme.com");
});

test("scanner ignores radio frequencies and keeps a title with an en dash", () => {
  const parsed = parseCardText(`
    Maria Santos
    Vice President \u2013 Integrated Media
    MBC Media Group
    YES FM 101.1
    0917 123 4567
    maria.santos@mbcmediagroup.com
  `);
  assert.equal(parsed.fullName, "Maria Santos");
  assert.equal(parsed.title, "Vice President \u2013 Integrated Media");
  assert.equal(parsed.company, "MBC Media Group");
  assert.deepEqual(parsed.phones, ["0917 123 4567"]);
  assert.equal(parsed.website, "");
});

test("logo row is a single mark and endorsement is station-only", () => {
  const mbc = { id: "mbc", name: "MBC Media Group", cobrand: false, src: "mbc-logo-white.svg" };
  const dzrh = { id: "dzrh", name: "DZRH", cobrand: true, src: "logo-dzrh-white.png" };
  const solo = logoRowHtml(mbc, SVG);
  assert.match(solo, /logo-row--solo/);
  assert.match(solo, /class="logo"/);
  assert.equal(endorsementHtml(mbc, SVG), "");
  const station = logoRowHtml(dzrh, SVG);
  assert.match(station, /logo-row--station/);
  assert.match(station, /assets\/logo-dzrh-white.png/);
  assert.doesNotMatch(station, /<svg/);
  const endo = endorsementHtml(dzrh, SVG);
  assert.match(endo, /class="endorsement"/);
  assert.match(endo, /aria-label="MBC Media Group"/);
  assert.match(endo, /aria-hidden="true"/);
  assert.match(endo, /mmg-mark/);
  const svgPart = endo.slice(endo.indexOf("<svg"));
  assert.doesNotMatch(svgPart, /aria-label/);
  assert.match(svgWithClass(SVG, "logo", false), /class="logo"/);
});
