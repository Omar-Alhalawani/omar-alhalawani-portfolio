# Portfolio assistant attribution

The reference is Omar Ibrahim’s [personal portfolio](https://github.com/omaribrahim6/personal-portfolio/tree/5c29776698d43c77957a3f2f9e902eb92e191c81). The README at that revision declares MIT. There was no standalone license file at the repository root. This implementation adapts the architecture and interaction patterns with freshly written code. No source blocks, illustrations, personal information, character assets or animation code were copied.

| Ibrahim’s Next.js implementation | This Astro implementation |
| --- | --- |
| app/api/ask/route.ts | api/ask.ts and lib/chat/server.ts adapt the streamed JSON protocol, cancellation and burst limits. Each call additionally requires origin and Turnstile validation. |
| app/api/ask/dossier.ts | lib/chat/knowledge.ts builds a third-person record by topic. Approved page markers open portfolio routes instead of scrolling a single page. |
| app/content.ts | Typed data under src/data supplies the public record. |
| app/components/mini/MiniOmar.tsx | PortfolioAssistant.astro and a lazy TypeScript controller carry over suggestions, stop, reset, focus, silence timeout and safe text rendering. |
| app/components/mini/mini.module.css | Native dialog with a scrollable transcript and pinned composer using this site’s typography and colors. |
| docs/mini-omar.md | Deployment and fallback concepts inform the local operating guide. |

Only the chat API needs on-demand rendering. The art, project demonstrations and navigation stay independent of the assistant.
