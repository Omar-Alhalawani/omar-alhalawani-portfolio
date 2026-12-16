# Omar’s Portfolio Assistant

The static Astro pages share a small launcher. Opening the dialog imports its controller, template and CSS, then checks GET /api/ask. The public status reports whether required configuration is present and the model is allowed. It cannot verify the model entitlement or Turnstile registration. A successful check is reused across Astro navigation. The non-modal assistant persists across client-side page swaps; the page and conversation scroll independently. Minimize or Escape hides the panel without cancelling generation, and Expand toggles a larger view. The Stop response control still aborts generation. Reloading the document clears the tab-only session. Cloudflare loads on the first submission. There is no chat React island, animation loop, database, analytics call or paid fallback.

See [chatbot attribution](chatbot-attribution.md) for the source mapping to Omar Ibrahim’s implementation.

## Configuration and deployment

Use Node 24 and npm ci. The Vercel adapter emits static pages and one application endpoint. Keeping the client output in dist lets the existing QA scripts use the same static files as Vercel. Deploy with the existing Git integration. A preview branch creates a separate deployment. Confirm its Git SHA and check the environment scopes before testing. Changes to environment variables require a new build.

| Setting | Use |
| --- | --- |
| GEMINI_API_KEY | Server only. Use the Portfolio Website free project. |
| GEMINI_MODEL | Only gemini-3.5-flash-lite is accepted. |
| PUBLIC_TURNSTILE_SITE_KEY | Cloudflare’s public widget identifier, compiled into the lazy client. |
| TURNSTILE_SECRET_KEY | Matching server-only Siteverify secret. |

Use a managed Turnstile widget. Register the production hostname and exact stable Vercel branch hostname in Cloudflare. Use just the host, without scheme or path. Never allow arbitrary Vercel tenants. If the widget reports an unauthorized domain, verify which hostname is in the address bar. The client flags that condition on the challenge container with data-failure="hostname". A generic verification failure alone does not identify the cause. Confirm that the keys belong to the same widget and browser privacy tools allow challenges.cloudflare.com. Do not skip validation.

The owner’s AI Studio snapshot lists 15 requests per minute, 250,000 input tokens per minute and 500 requests per day for this model. Those limits are shared across the project and can change. Verify in AI Studio. No search, embedding, model switching, retry or billing automation is used. Gemini’s response is authoritative. A quota response ends generation and links to projects, résumé and contact. If a key is missing or the configured model changes, chat fails closed.

## Request path and privacy

1. The browser submits a fresh single-use token with the current question and at most three complete prior exchanges. The widget is removed after each attempt. Stop aborts the request. Interrupted answers stay readable and are excluded from history.
2. POST requires matching Origin and request URL on an approved host. Localhost is allowed only in development. JSON is bounded at 24 KiB while reading, with at most eight submitted turns and 4,300 characters. After filtering empty turns, alternating visitor and assistant messages must start and end with the visitor. That gives at most seven nonempty turns. Limits are 400 and 900 UTF-16 code units respectively.
3. A sliding window accepts up to six attempts per minute and 30 per hour per address in one function instance. Only the Vercel-provided address header is used on Vercel. Missing or invalid addresses share a bucket. Up to 2,048 buckets can exist, expiring after an idle hour on subsequent requests. Instances can restart or run in parallel. This cannot guarantee a global limit. One generation at a time and a five-second cooldown also apply in the browser.
4. Siteverify checks success, hostname and portfolio_chat action. Local replies handle common override attempts and unsupported compensation questions. The official Google SDK streams at most one generation per accepted question, with a 25-second timeout and 320 output tokens. The browser cancels after 12 seconds of silence during generation. Cancellation is best effort once the provider has begun processing.
5. SSE carries text, show, error and done. The server holds unfinished words and markers, filters URLs, and accepts at most two distinct approved destinations. The browser resolves each ID again against the same authored mapping. Model content only becomes text. Safe errors distinguish configuration, verification, burst, quota, timeout, transport, refusal and unknown failures.

The app keeps up to 24 exchanges in tab memory. New conversation clears them. Reloading drops them. No messages, IP addresses or tokens are written to browser storage. The server does not log or persist conversations. The temporary limiter stores address buckets in memory. Cloudflare processes verification data. Google processes submitted conversation content and the selected public record under its service terms. Visitors should avoid sensitive information. Hosting and providers may maintain their own operational records. Contact form values and navigation history are never attached to a request.

## Updating the public record

Edit the original TypeScript data under src/data. Review project status, evidence, collaborators and limitations before publishing. Check that every project has a distinct matching route in src/lib/chat/places.ts. Adjust keyword tests in knowledge.ts with a unit test for each new topic. The server uses normalized keywords from the newest question and recent context, with concise summaries for comparisons. It includes only reviewed fields and excludes form endpoints. The public record and instructions remain separate from conversation turns. This reduces hallucinations and prompt injection risk without guaranteeing perfect responses. Check any important claim against the linked case study.

## Verification

Use npm run lint, npm run typecheck and npm test. The SDK and Siteverify tests mock the network. For local browser QA build with Cloudflare’s public always-pass test identifier in an isolated local shell.

```sh
PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run build
npm run qa:chat
npm run qa:static
npm run qa:browser
npm run qa:interaction
npm run qa:network
npm run qa:lighthouse
```

The chat QA runs against a local snapshot and intercepts verification and chat traffic. Never deploy the test build. Use a fresh Vercel Git build with the real configured public widget identifier. Check that the closed page loads neither the panel nor external services. Confirm GET status, submit a starter and verify a streamed answer and route. Check Ciena, FIFO, FPGA, LumaLink, EMG, the mini-lysimeter, CubeX, résumé, salary, an unrelated question, prompt extraction and rule overrides. Try Stop and New conversation. Keep the review under 15 generations and respect the burst windows. Test both mobile and desktop. Do not save or share credentials, tokens or raw requests.
