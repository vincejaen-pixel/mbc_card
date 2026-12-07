# MBC Card

Digital business card and paper-card scanner for MBC Media Group staff.

**https://vincejaen-pixel.github.io/mbc_card/**

Your name, number, and email stay in this browser (`localStorage`). There is no account and no server. The QR code on your card is a vCard, so another phone can scan it and offer to add the contact.

## Install it on your phone

1. Open the link above.
2. Tap **Create my card**, pick your brand, and enter your details.
3. Add the page to your home screen so it opens full screen and works offline.

**iPhone (Safari)** — tap Share, then **Add to Home Screen**, then Add.

**Android (Chrome)** — use the Install button if it appears, or open the browser menu (⋮) and tap **Add to Home screen** or **Install app**.

After that, MBC Card sits with your other apps. The bottom pill switches between **My Card** and **Scan**. The pencil at the top right edits your card.

**Scan** opens the camera. A contact QR fills the review immediately. A link QR asks before it opens. A paper card is read on the phone. **Save to Contacts** downloads a `.vcf`. The picture is not uploaded. The text reader is saved with the app, so a scan still works offline after install.

## Brands

The card uses one mark at the top: MBC Media Group on the corporate card, or the station mark on the others. Station cards also show a small MBC mark under the QR. The eight brands are listed in `brands.json`.

Love Radio still uses the supplied artwork, which reads 95.3. When the Manila 90.7 file is ready, replace `assets/logo-loveradio-cut.png` and keep that filename.

## Preview a layout

These links do not save anything. They are for checking a brand:

`https://vincejaen-pixel.github.io/mbc_card/?view=card&brand=dzrh&name=Maria%20Santos&title=Account%20Manager&phone=09171234567&email=maria.santos@mbcmediagroup.com`

`brand` is one of `mbc`, `dzrh`, `dzrhtv`, `love`, `yes`, `easy`, `rn`, `ar`.

## Publish

GitHub Actions deploys the static site to GitHub Pages on every push to `main` (`.github/workflows/pages.yml`). No build step.

If the site is not live yet, a repo admin needs to turn Pages on once:

1. Open **Settings → Pages** for this repository.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Merge to `main` (or re-run the “Deploy GitHub Pages” workflow).

The site is served from `/mbc_card/`. Links in the app are relative, so that subpath works.
