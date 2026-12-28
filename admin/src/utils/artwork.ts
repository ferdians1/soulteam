function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function makeAppIcon(
  symbol: string,
  colorA: string,
  colorB: string,
  accent = '#ffffff',
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${colorA}" />
      <stop offset="100%" stop-color="${colorB}" />
    </linearGradient>
    <radialGradient id="glow" cx="25%" cy="20%" r="65%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.32" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="160" height="160" rx="38" fill="url(#g)" />
  <rect width="160" height="160" rx="38" fill="url(#glow)" />
  <rect x="20" y="20" width="120" height="120" rx="28" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
  <text x="80" y="96" text-anchor="middle" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="56" font-weight="800" fill="${accent}" letter-spacing="-2">${symbol}</text>
</svg>`;
  return toDataUri(svg);
}

export function makeAppScreenshot(
  title: string,
  subtitle: string,
  colorA: string,
  colorB: string,
  variant: 'dashboard' | 'mobile' | 'kanban' | 'chart' = 'dashboard',
): string {
  const cards =
    variant === 'dashboard'
      ? `
      <rect x="48" y="138" width="164" height="74" rx="14" fill="rgba(255,255,255,0.14)" />
      <rect x="228" y="138" width="164" height="74" rx="14" fill="rgba(255,255,255,0.14)" />
      <rect x="408" y="138" width="164" height="74" rx="14" fill="rgba(255,255,255,0.14)" />
      <rect x="64" y="156" width="60" height="8" rx="4" fill="rgba(255,255,255,0.5)" />
      <rect x="64" y="176" width="108" height="18" rx="6" fill="rgba(255,255,255,0.92)" />
      <rect x="244" y="156" width="70" height="8" rx="4" fill="rgba(255,255,255,0.5)" />
      <rect x="244" y="176" width="96" height="18" rx="6" fill="rgba(255,255,255,0.92)" />
      <rect x="424" y="156" width="64" height="8" rx="4" fill="rgba(255,255,255,0.5)" />
      <rect x="424" y="176" width="114" height="18" rx="6" fill="rgba(255,255,255,0.92)" />
      <rect x="48" y="228" width="524" height="132" rx="16" fill="rgba(15,23,42,0.34)" stroke="rgba(255,255,255,0.16)" />
      <path d="M 76 322 Q 150 282 220 298 T 360 264 T 540 248" fill="none" stroke="rgba(255,255,255,0.92)" stroke-width="4" stroke-linecap="round" />
      <path d="M 76 322 Q 150 282 220 298 T 360 264 T 540 248 L 540 344 L 76 344 Z" fill="rgba(255,255,255,0.16)" />
      <circle cx="360" cy="264" r="7" fill="#fff" />
      <circle cx="540" cy="248" r="7" fill="#fff" />`
      : variant === 'mobile'
        ? `
      <rect x="210" y="128" width="200" height="248" rx="28" fill="rgba(15,23,42,0.65)" stroke="rgba(255,255,255,0.3)" stroke-width="3" />
      <rect x="276" y="140" width="68" height="8" rx="4" fill="rgba(255,255,255,0.35)" />
      <rect x="232" y="168" width="156" height="68" rx="14" fill="rgba(255,255,255,0.18)" />
      <rect x="246" y="186" width="84" height="10" rx="5" fill="rgba(255,255,255,0.8)" />
      <rect x="246" y="206" width="120" height="14" rx="5" fill="#fff" />
      <rect x="232" y="250" width="72" height="58" rx="12" fill="rgba(255,255,255,0.14)" />
      <rect x="316" y="250" width="72" height="58" rx="12" fill="rgba(255,255,255,0.14)" />
      <rect x="232" y="322" width="156" height="32" rx="10" fill="rgba(255,255,255,0.9)" />`
        : variant === 'kanban'
          ? `
      <rect x="48" y="138" width="164" height="222" rx="14" fill="rgba(15,23,42,0.34)" stroke="rgba(255,255,255,0.16)" />
      <rect x="228" y="138" width="164" height="222" rx="14" fill="rgba(15,23,42,0.34)" stroke="rgba(255,255,255,0.16)" />
      <rect x="408" y="138" width="164" height="222" rx="14" fill="rgba(15,23,42,0.34)" stroke="rgba(255,255,255,0.16)" />
      <rect x="64" y="158" width="132" height="54" rx="10" fill="rgba(255,255,255,0.18)" />
      <rect x="64" y="224" width="132" height="46" rx="10" fill="rgba(255,255,255,0.12)" />
      <rect x="244" y="158" width="132" height="66" rx="10" fill="rgba(255,255,255,0.22)" />
      <rect x="244" y="236" width="132" height="54" rx="10" fill="rgba(255,255,255,0.14)" />
      <rect x="424" y="158" width="132" height="48" rx="10" fill="rgba(16,185,129,0.35)" />
      <rect x="424" y="218" width="132" height="48" rx="10" fill="rgba(16,185,129,0.26)" />`
          : `
      <rect x="48" y="138" width="524" height="222" rx="16" fill="rgba(15,23,42,0.36)" stroke="rgba(255,255,255,0.18)" />
      <rect x="86" y="246" width="44" height="84" rx="8" fill="rgba(255,255,255,0.38)" />
      <rect x="150" y="210" width="44" height="120" rx="8" fill="rgba(255,255,255,0.55)" />
      <rect x="214" y="228" width="44" height="102" rx="8" fill="rgba(255,255,255,0.45)" />
      <rect x="278" y="176" width="44" height="154" rx="8" fill="rgba(255,255,255,0.88)" />
      <rect x="342" y="198" width="44" height="132" rx="8" fill="rgba(255,255,255,0.65)" />
      <rect x="406" y="162" width="44" height="168" rx="8" fill="rgba(255,255,255,0.95)" />
      <rect x="470" y="186" width="44" height="144" rx="8" fill="rgba(255,255,255,0.72)" />`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="390" viewBox="0 0 620 390">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${colorA}" />
      <stop offset="100%" stop-color="${colorB}" />
    </linearGradient>
    <radialGradient id="s" cx="80%" cy="15%" r="55%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="620" height="390" fill="url(#bg)" />
  <rect width="620" height="390" fill="url(#s)" />
  <circle cx="62" cy="48" r="7" fill="rgba(255,255,255,0.45)" />
  <circle cx="84" cy="48" r="7" fill="rgba(255,255,255,0.3)" />
  <circle cx="106" cy="48" r="7" fill="rgba(255,255,255,0.2)" />
  <text x="48" y="92" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="28" font-weight="800" fill="#ffffff">${title}</text>
  <text x="48" y="118" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="14" font-weight="500" fill="rgba(255,255,255,0.78)">${subtitle}</text>
  ${cards}
</svg>`;
  return toDataUri(svg);
}
