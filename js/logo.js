/**
 * Top mark + optional MMG endorsement.
 * Port of team-card-flow/logo_row.py. The card never pairs two logos on top.
 * Station brands: one station mark. MBC: the MMG mark, and no bottom mark.
 */

function escAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

export function svgWithClass(svg, className, decorative) {
  let out = String(svg ?? "");
  if (out.slice(0, 200).includes('class="')) {
    out = out.replace('class="', `class="${className} `);
  } else {
    out = out.replace("<svg", `<svg class="${className}"`);
  }
  if (decorative) {
    out = out.replace('role="img"', 'role="presentation"');
    if (!out.slice(0, 400).includes("aria-hidden=")) {
      out = out.replace("<svg", '<svg aria-hidden="true"');
    }
    out = out.replace(' aria-label="MBC Media Group"', "");
  }
  return out;
}

export function logoRowHtml(brand, mmgSvg, assetPrefix = "assets/") {
  const prefix = assetPrefix.endsWith("/") ? assetPrefix : assetPrefix + "/";
  if (!brand.cobrand) {
    return (
      `<div class="logo-row logo-row--solo" data-brand="${escAttr(brand.id)}">` +
      svgWithClass(mmgSvg, "logo", false) +
      `</div>`
    );
  }
  const src = prefix + brand.src;
  return (
    `<div class="logo-row logo-row--station" data-brand="${escAttr(brand.id)}">` +
    `<img src="${escAttr(src)}" alt="${escAttr(brand.name)}">` +
    `</div>`
  );
}

export function endorsementHtml(brand, mmgSvg) {
  if (!brand.cobrand) return "";
  return (
    `<div class="endorsement" data-brand="${escAttr(brand.id)}" aria-label="MBC Media Group">` +
    svgWithClass(mmgSvg, "mmg-mark", true) +
    `</div>`
  );
}
