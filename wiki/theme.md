# Kitchen theme

The 48px header and installed app share a crossed silver fork and knife on terracotta. Run `python3 scripts/render-icons.py` with Chrome, Playwright and Pillow to regenerate the five RGB PNGs from the [SVG](../assets/icon.svg). The maskable tile omits the rim and keeps the utensils inside the central 40%-radius circle.

Compare the [previous header](../docs/screenshots/before-icon-390.png) with the [current header](../docs/screenshots/kitchen-after-390.png).

Kaelen’s December 29 direction pairs a butcher-block counter and gingham header with cream frosted glass. The [stylesheet](../src/styles.css) uses system serif headings, terracotta for active controls, copper for course details and herb green for the liked badge. Reduced transparency switches to opaque surfaces and a plain warm background.

The wood grain and joints are embedded in CSS. The [course icons](../src/app.js) are decorative inline SVGs, so [category buttons](recipe-browsing.md) announce the course and count. Both ship with the offline shell.

Compare the 390px Library [before](../docs/screenshots/kitchen-before-390.png) and [after](../docs/screenshots/kitchen-after-390.png).
