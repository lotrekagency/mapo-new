# @mapomodule/ai

AI-assisted data entry for Mapo backoffices. **Experimental**: the module installs the AI gateway on the app's Nitro server, with an encrypted storage for its state. The gateway answers signed-in users: `GET /_mapo/ai/status`; `POST /_mapo/ai/read`, which reads a file (text, Markdown, JSON, HTML, CSV, XLSX, PDF) into text, with readers an app can replace; `POST /_mapo/ai/read/link`, which fetches the page of a link, refusing the server's own network, and reads it the same way, both with the media the source refers to; `POST /_mapo/ai/media`, which fetches one of them for its ticket, and `POST /_mapo/ai/media/check`, which takes a file of the operator's, both checked by their bytes and cleaned before the browser gets them (Mapo creates no medium: the operator uploads it); `POST /_mapo/ai/run`, which asks a provider to fill a record from a source, or to extract the records it describes, and answers one outcome per field; and `POST /_mapo/ai/search`, off unless the app turns it on, where the model of a provider that searches (OpenAI, Anthropic) finds the pages of a record on the web with the provider's own search, for the operator to pick and read as links. Each call uses the key nearest the user: their own token where an admin allows it, a key the AI's admins assign to them, a group or everyone (`/_mapo/ai/keys`), or the project's, in the server's environment. Mapo ships a mock, providers for OpenAI's and Anthropic's models, and providers for models on your own servers, through Ollama or an OpenAI-compatible server; an app can register its own. On every detail page, **Magic Fill** opens a panel where the operator pastes a text, attaches files or gives links, sees what is sent and picks the model; the AI fills the empty fields, each value marked for review, and a banner sums up what it did, with Undo all. It proposes the source's media too, for the media fields and the images of rich text, and uploads those the operator applies to the app's media library, or reuses the one it holds from the same address. Where the app turns the search on, the panel's Find proposes the record's pages on the web, and the ones the operator ticks are read as links. In the app's components, `useMapoAiRead()` reads a file through `read` and a link through `read/link`, `useMapoAiSearch()` asks `search` for a record's pages, `useMapoAiMedia()` fetches a source's medium and checks a file of the operator's, and `useMapoAiFill()` fills a detail form through `run`: it writes each value a quote of the source verifies into an empty field, and leaves every other one to the operator. The module also adds an AI settings page, `/ai-settings`, or `<MapoAiSettings />` where the app wants it: each user picks a provider and a model, sees which key their calls use, saves their own token where allowed and checks the connection; the AI's admins assign the keys and change how the AI works in the whole app, within what the app allows, and read the usage, with costs where the app gives its prices. Routes, responses and options can change in any release while the package is experimental.

## Installation

Published on npm's `experimental` dist-tag only, with the meta-package [`mapomodule`](https://www.npmjs.com/package/mapomodule), which installs it when the app sets the `mapo.ai` key; without it, nothing of this package is loaded:

```bash
pnpm add mapomodule@experimental @nuxt/ui
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ["@nuxt/ui", "mapomodule"],

  mapo: {
    ai: {},
  },
});
```

On its own it reads the `mapoAi` key:

```bash
pnpm add @mapomodule/ai@experimental
```

The gateway knows the user from the backend session, through `userInfoApi`; the options `admin` and `users` say who administers the AI and who may use it, and `providers` which providers `run` may call. Its state is sealed with a secret of at least 32 characters, set at runtime in the server's environment: `NUXT_MAPO_AI_SECRET` (for example `openssl rand -base64 32`). The `next` dist-tag, where Mapo v2 is in beta, does not carry this package yet.

## Documentation

- [AI-assisted entry](https://lotrekagency.github.io/mapo-new/modules/ai)
- [Concepts](https://lotrekagency.github.io/mapo-new/guide/concepts): the packages and how they fit together
