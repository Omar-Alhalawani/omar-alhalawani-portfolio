# Omar Alhalawani · Engineering portfolio

[Public site](https://omar-alhalawani-portfolio.vercel.app/) · [Repository](https://github.com/Omar-Alhalawani/omar-alhalawani-portfolio)

This static Astro site presents ASIC verification, RTL, FPGA, embedded systems, and instrumentation work. The hardware illustrations are conceptual. No employer designs appear in the models.

## How the visuals work

- The homepage combines three aligned Blender renders. The exploded view separates the die, substrate, and PCB with CSS. Labels and a keyboard-accessible switch sit above the images. The initial composition works with JavaScript disabled.
- The verification graphic connects an RTL block and a reference model to the scoreboard. Selecting a stage explains the next check.
- Six project illustrations link directly to case studies. Each pairs a purpose-built signal or hardware diagram with a description. The FIFO and FPGA examples hydrate on visibility. The FIFO case study keeps the public testbench, waveform plots, and raw evidence separate from the interactive model.
- The contact globe starts as static SVG. Dragging or using the slider projects the geographic data again. Three.js supplies vector math on this route. The site has no WebGL render loop.

## Content and resume

The supplied Master Resume informs broader content but is never committed or publicly hosted. Public project source takes precedence for implementation details. CubeX, JPacman, and Robot Dog remain clearly in progress. FIFO simultaneous-transfer capability is distinguished from the public testbench's narrower evidence. Mini-Lysimeter rates are omitted without public corroboration. EMG signals are explicitly synthetic.

The only public resume is the unchanged supplied ASIC PDF at `/resume/Omar_Alhalawani_ASIC_Resume.pdf` (SHA-256 `d08af79e099aee625ded17228042a7df109f1c6a919c3f9dc35acd5722d5a7f6`). The preview is a rendering of its single page. Open and download use the original file. Contact retains the Formspree integration. QA intercepts submissions and sends no email.

## Setup

Use Node 24 or later. No API key, database, or secret configuration is required.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

## Performance and validation

The comparison uses local production builds of [the previous version](https://github.com/Omar-Alhalawani/omar-alhalawani-portfolio/commit/a348cfe5c97a087ae9d2696c6636da33f90e8bbb) and the redesign. Lighthouse ran in Chromium with software graphics. Software rendering and host load can amplify the cost of WebGL, especially in the baseline. Treat these as individual lab samples. Real-user INP requires field data.

| Homepage metric | Previous | Redesign |
| --- | ---: | ---: |
| Mobile performance | 64 | 99 |
| Desktop performance | 58 | 97 |
| Mobile largest contentful paint | 2.80 s | 1.88 s |
| Desktop largest contentful paint | 1.03 s | 0.43 s |
| Mobile layout shift | 0.00042 | 0 |
| Compressed external JavaScript at 390 px | 394,529 B | 6,736 B |

Accessibility, best practices, and SEO scored 100 in both redesign runs. The 390 px sample sums encoded JavaScript response bodies up to the homepage screenshot. It excludes HTTP headers and inline scripts. The local test server uses the site’s public indexing settings. A protected preview may send different headers.

Build before running the browser checks. Most checks use a temporary server with the static output. Set `QA_OUTPUT` to keep separate screenshot and Lighthouse runs. The browser and Lighthouse scripts also accept `QA_BASE_URL`.

| Command | Checks |
| --- | --- |
| `npm run qa:static` | Internal references, page metadata, sitemap, public indexing configuration, icons, social image, and résumé hash |
| `npm run qa:browser` | 92 layout combinations from 320 to 3440 px, 12 axe audits, and 9 behavior groups including mocked contact submissions |
| `npm run qa:interaction` | Chip layers, globe interaction, and delayed demo controls |
| `npm run qa:network` | Script delivery and route-specific graphics loading |
| `npm run qa:lighthouse` | Desktop and emulated mobile homepage |
| `node scripts/studio-snapshots.mjs` | Matching 390 × 844, 768 × 1024, and 1440 × 960 screenshots plus resource sizes |

Earlier WebGL-specific checks and reports in `scripts` and `docs` are historical. The table describes the current checks.

## Editing the portfolio

| Path | Responsibility |
| --- | --- |
| `src/pages`, `src/layouts`, `src/styles` | Pages, shell, design tokens, typography, and responsive layouts |
| `src/data` | Experience, projects, skills, and contact geography |
| `src/components/Package.astro`, `VerificationVisual.astro` | Exploded assembly and verification stages |
| `src/components/ArchitectureDiagram.astro` | Project diagrams and their text equivalents |
| `src/components/Globe.astro`, `src/lib/globe-view.ts` | Accessible controls and SVG projection |
| `src/lib/fifo.ts`, `src/lib/fpga.ts` | Interactive models |
| `public/studio` | Compressed images for the site |

The renders are checked in. Normal development and deployment require only Node and the npm dependencies. To rebuild the artwork from the project root, use Blender 4.3 with Cycles and ImageMagick's `convert` command.

```sh
blender -b -t 3 --factory-startup -P scripts/render-package.py
blender -b -t 3 --factory-startup -P scripts/render-instruments.py
blender -b -t 3 --factory-startup -P scripts/render-signals.py -- fifo daq emg
node scripts/studio-thumbnails.mjs
npm run build
npm run og
npm run build
```

## Deployment

The existing Vercel project uses Astro at the repository root and publishes `dist`. Keep preview work on a separate branch. The production branch is `main`. The canonical URL uses `VERCEL_PROJECT_PRODUCTION_URL` with the public site as the fallback, so preview hostnames stay out of the sitemap.
