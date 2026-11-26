EMOTYPE — artwork fonts (Font Registry)
=======================================

Put the font files here. The file name (without extension) must match `base`
in src/lib/fontRegistry.js — these are the ORIGINAL names from Emotions.zip.
.woff2 / .woff / .ttf / .otf all work (the loader tries them in that order).

  SP_KinKuSi.*          SamphanCondensed.*     TorsilpYaLuemChan.*
  TorsilpPreatawan.*    SOV_BaanRai.*          SOV_SanYan.*
  SOV_Saifai.*          SOV_SangNgao.*

The fonts are NOT shipped in this zip (license check first). Copy them from
Emotions.zip into this folder. Missing files are fine: the artwork falls back
to Noto Sans Thai. UI / Reflection text always uses Noto Sans Thai.

Font Mapping v1 (Art Direction, LOCKED 17 Nov 2026)   preset → main / accent
  airy-display       (Solar Silk)       SOV BaanRai        / Torsilp Preatawan
  light-dissolving   (Mist Dissolve)    Torsilp YaLuemChan / Torsilp Preatawan
  angular-tension    (Burn Fracture)    SP KinKuSi         / Samphan Condensed
  controlled-offset     (Nervous Haze)     Torsilp Preatawan  / SOV SanYan
  balanced-air       (Gentle Veil)      Torsilp Preatawan  / SOV BaanRai
  compressed-readable  (Granular Liquid)  SOV SangNgao       / SOV Saifai
  sudden-reveal     (Radiant Bloom)    SOV SangNgao       / SOV BaanRai
  purposeful-slant   (Forward Tension)  Samphan Condensed  / Torsilp Preatawan

Per-preset Art Direction (ART_DIRECTION in fontRegistry.js):
  airy-display      stroke + dark contrast pad (BaanRai on bright palette)
  purposeful-slant  adaptive hero up to ×1.3, +0.03em tracking, line height 1.06
Fine-tune without touching the files: /dev/font-ab.html

Long text: each font has headMax / restMax (characters). Longer text → that
part falls back to Noto (see dev/font-compare.html, red "fallback" notes).

Compare with Noto: npm run dev → http://localhost:5173/dev/font-compare.html
                   (?preset=airy-display etc.)

License notes (checked 17 Nov 2026 — font files + download pages)
  SOV BaanRai / SanYan / Saifai / SangNgao
      SIL Open Font License 1.1 (license URL inside the font file).
      Web embedding + redistribution OK; keep the OFL text & credit.
  Samphan Condensed
      "CC BY" in the font file (Gunn Jearpladit / Nutchanon Satanyasuwan).
      OK with attribution.
  Torsilp YaLuemChan / Torsilp Preatawan
      fsType 0 (installable embedding), no license text inside the file.
      Listed as free on f0nt.com — keep the credit, save the download page.
  SP KinKuSi
      File says "© 2022 Supot Uprawan. All rights reserved." (no mark feature →
      likely v1). f0nt.com lists v2 as free for commercial use. Confirm
      web-embedding with the download page / author, and prefer the v2 file.

Credits are shown automatically in the site footer for the fonts that loaded
(loadedFontCredits() in fontRegistry.js). Also list them in the presentation.
Do not hot-link f0nt.com detail pages.
