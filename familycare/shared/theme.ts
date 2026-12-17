// Design tokens (spec §19): FamilyCare brand — warm, calm, human, accessible.
// The ONLY source of colors/spacing/typography — screens use these tokens.

export const theme = {
  // Identity: "FamilyCare" brand board. Deep family green, soft mint, warm
  // cream, dark forest ink and one terracotta accent.
  //   #245743 green · #DCE9DF mint · #F8F6EF cream · #26352D ink · #C47C61 terracotta
  // Key names are kept from the first palette so every screen upgrades at once:
  // `forest` is the brand green, `sageSoft` the mint, `accent` the terracotta.
  colors: {
    background: "#F8F6EF",
    surface: "#FFFFFF",
    surfaceMuted: "#EFEDE2",
    border: "#E3E1D3",
    text: "#26352D",
    textSecondary: "#5C6B62",
    forest: "#245743", // brand green: primary actions, hero
    forestDark: "#1A4332",
    sage: "#A9C7B3",
    sageSoft: "#DCE9DF", // brand mint
    beige: "#F4E3DA",
    accent: "#C47C61", // brand terracotta
    accentSoft: "#F4E3DA",
    accentInk: "#2E1B12", // readable text on terracotta and its tint
    danger: "#B3382A",
    dangerSoft: "#F7E1DC",
    warning: "#8A5A00",
    success: "#2F7D4F",
    successSoft: "#DCE9DF",
    heroMuted: "#BCD7C5", // secondary text on the green hero
    skeletonBase: "#E7E5D9",
    white: "#FFFFFF",
  },
  // Montserrat per weight. Leave undefined to use the system font; set after
  // adding the font files (docs/BRAND.md).
  fonts: {
    regular: undefined as string | undefined,
    semibold: undefined as string | undefined,
    bold: undefined as string | undefined,
  },
  spacing: {
    xs: 4,
    s: 8,
    m: 16,
    l: 24,
    xl: 32,
    xxl: 48,
  },
  radius: {
    s: 8,
    m: 14,
    l: 22,
    xl: 32,
    pill: 999,
  },
  shadow: {
    card: {
      shadowColor: "#245743",
      shadowOpacity: 0.07,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 2,
    },
  },
  typography: {
    display: { fontSize: 30, lineHeight: 38, fontWeight: "800" as const },
    title: { fontSize: 22, lineHeight: 30, fontWeight: "700" as const },
    heading: { fontSize: 18, lineHeight: 26, fontWeight: "700" as const },
    body: { fontSize: 16, lineHeight: 24, fontWeight: "400" as const },
    bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: "600" as const },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" as const },
  },
  // Parent experience (§6): larger type and much larger touch targets.
  parentScale: 1.25,
  touchTarget: {
    standard: 48,
    parent: 64,
  },
} as const;

export type Theme = typeof theme;
