# FamilyCare brand

Source: the brand board supplied by the owner (logo, palette, Montserrat, bottom navigation, rounded cards).

## Palette (see `shared/theme.ts`)
| Role | Hex | Token |
|---|---|---|
| Family green (primary) | `#245743` | `forest` |
| Mint (tints, secondary buttons) | `#DCE9DF` | `sageSoft` |
| Cream (background) | `#F8F6EF` | `background` |
| Forest ink (text) | `#26352D` | `text` |
| Terracotta (accent, key calls to action) | `#C47C61` | `accent` |

Text on terracotta uses the dark `accentInk` for contrast. Token names were kept from the first palette so every screen changes at once.

## Logo and icons
- `assets/brand/logo-mark.png`: transparent logo mark used in the app (welcome, sign-in, sign-up, dashboard).
- `assets/icon.png`, `android-icon-*.png`, `splash-icon.png`, `favicon.png` were generated from the logo in the brand board.
- **The board image is low resolution, so these are placeholders.** Before a store release replace them with the original vector/high-resolution logo: a 1024×1024 icon, a transparent foreground for the Android adaptive icon (keep the mark inside the central 66%), a one-colour monochrome version, and the splash mark.

## Typography: Montserrat (not active yet)
The font files are not in the repository and could not be downloaded here, so the app uses the system font. To switch:
1. `npx expo install expo-font @expo-google-fonts/montserrat`
2. In `app/_layout.tsx` load `Montserrat_400Regular`, `Montserrat_600SemiBold`, `Montserrat_700Bold` with `useFonts` and keep the splash screen visible until they load.
3. Set `theme.fonts` in `shared/theme.ts` to those three names. `AppText` already applies them per weight; nothing else changes.
Check Arabic: Montserrat has no Arabic glyphs, so Arabic text falls back to the system font. Consider pairing it with an Arabic family such as Cairo or Tajawal for `ar`.

## Navigation
Bottom bar: Home, Family (group), a raised **+** to share a moment, Alerts, More (settings). It appears on the main screens only (`shared/ui/BottomNav.tsx`, wired in `app/(app)/_layout.tsx`). Icons are system emoji; replace with a vector icon set later in `shared/ui/Icon.tsx` and `BottomNav.tsx`.
