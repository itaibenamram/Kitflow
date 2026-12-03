# Kitflow Brand Palette

All core brand colors are taken directly from the existing Kitflow design tokens in `docs/index.html` and `docs/kitflow-plugin.html`. Shading highlights, deep shadow stops, and neutral tile surfaces are derived from those swatches and documented separately below.

## Source Brand Swatches (exact values)

| Token / Role | HEX | Usage |
| --- | --- | --- |
| Brand Lavender (start) | `#B8A6FF` | Upper highlight stop of `--brand`, top of kit pillar & upper flow ribbon |
| Brand Iris (mid / core) | `#6D69EF` | Core `--brand` anchor, pillar base & ribbon transition |
| Brand Peach (end) | `#FFB38A` | Warm forward terminal stop on the lower flow ribbon |
| Accent (Light UI) | `#5A57D6` | Deeper iris stop on lower flow & light-mode accent |
| Accent (Dark UI) | `#8D8AFF` | Luminous iris highlight on dark UI |
| Surface Background (Dark) | `#0D0E12` | Deep tile base & dark-mode canvas |
| Surface Panel (Dark) | `#15161C` | Dark tile midtone & monochrome tile reference |
| Surface Border (Dark) | `#282934` | Subtle minimal tile hairline |
| Surface Background (Light) | `#F7F7FA` | Light-mode canvas & glass tile midtone |
| Surface Panel (Light) | `#FFFFFF` | Pure white light-mode surface & specular rim light |
| Border Line2 (Light) | `#D2D2DF` | Light-surface glass tile outer hairline |
| Ink (Light UI) | `#15151A` | Monochrome silhouette & light-UI wordmark |
| Ink (Dark UI) | `#EEEEF4` | Dark-UI wordmark |

## Derived Shading, Highlight & Surface Values

These values are **derived** from the source swatches above for 3D satin lighting, glass translucency, and fold cast shadows (not independent brand colors):

| Derived Role | HEX / Opacity | Derivation |
| --- | --- | --- |
| Satin Pillar Top Highlight | `#D4C9FF` | Lightened tint of `#B8A6FF` |
| Satin Upper Tip Highlight | `#E3DBFF` | Lightened specular tint of `#B8A6FF` |
| Satin Mid-Iris | `#8581F6` / `#7F7CF4` | Interpolated between `#8D8AFF` and `#6D69EF` |
| Satin Fold Transition | `#C98AC7` | Mid-ramp blend between `#6D69EF` and `#FFB38A` |
| Satin Lower Deep Stop | `#4A47BA` / `#5350C9` | Darkened shade of `#5A57D6` for recessed depth |
| Satin Tile Top Bevel | `#1E202C` / `#14151D` | Lifted neutral dark stops from `#15161C` / `#0D0E12` |
| Tile Border Glow | `#9A96FF` (`20%`–`28%`) | Tinted edge highlight from `#8D8AFF` |
| Fold Cast Shadow | `#080912` (`55%` → `0%`) | Deepened neutral shadow from `#0D0E12` |
| Transparent Mark Peach Tip | `#F79D72` | Slightly deepened `#FFB38A` for crisp contrast on `#F7F7FA` |
