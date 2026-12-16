# @mapomodule/ai

AI-assisted data entry for Mapo backoffices. Its purpose: an operator hands Mapo a source, such as a text, a document or a spreadsheet, a language model proposes the values of a form, and the operator reviews them before anything is saved.

::: warning Experimental
The package is at its first building blocks. It installs the **AI gateway** on your app's server, with an encrypted storage for the gateway's state. The gateway tells a signed-in user what it offers them (`status`), reads a file into text (`read`), asks a provider to fill a record or to extract the records of a source (`run`), answering what the AI proposes, checked field by field, and keeps the keys of the providers on three levels (`keys`, `token`). Mapo ships five providers: `mock`, which answers without a network; `openai` and `anthropic`, for OpenAI's and Anthropic's models; and `ollama` and `openai-compatible`, for models served on your own servers; an app can register its own. In the browser, **Magic Fill** adds a panel to every detail page, where an operator gives the AI a text, files or links and reviews what it fills, the media of the source included; underneath, `useMapoAiRead()` sends a file to `read` and `useMapoAiFill()` fills a detail form through `run`, for components the app writes. Routes, responses and options can change in any release while the package is experimental.
:::

## What works today

- The module installs only when the app asks for it: an app without the `mapo.ai` key loads nothing of it.
- The gateway knows the user from the backend session: it forwards the request's cookie to `userInfoApi`, as Mapo does when it renders a page. Without a session it answers 401.
- `GET /_mapo/ai/status` tells a signed-in user the version of the gateway's contract, whether the app lets them use the AI and whether they administer it, and the providers, models, limits and readers they get; an admin also gets the state of the storage.
- Two options say who administers the AI and who may use it, `admin` and `users`, and a Nitro plugin can narrow it further with the `mapo-ai:user` hook.
- `POST /_mapo/ai/run` fills one record (`fill`), extracts every record a source describes (`extract`), or writes a record's texts as the operator asks (`write`, [Write a record's texts](#write-a-records-texts)). The page sends the record's two descriptions, its backend schema and its form's fields, and the source; the gateway builds what the AI may fill, composes the prompt, calls the provider and reads its answer: each field comes back empty, filled (verified by a quote of the source, or to check) or discarded with a reason. The gateway never writes to the backend.
- The module adds an **AI settings** page (`/ai-settings`), also a component, `MapoAiSettings`: each user picks their provider and model, sees their key, saves their own token where allowed and checks the connection; the AI's admins assign keys to everyone, a group or a user.
- The AI's admins change how the AI works in the whole app, on the same page: their instructions in every prompt, the rules of verification, the words that name a secret field, each cloud provider's prompt cache, Anthropic's fallbacks, and models they add where the app allows it (`adminModels`). The app's options stay the defaults; nothing the admins set removes Mapo's rules.
- The same page shows the usage, read from the audit: the AI's admins see every user's calls of a period (7, 30 or 90 days) by user, model and day, the latest calls and the changes of the keys and the settings; each user sees their own. Tokens always, and a cost where the app gives the prices of its models (`prices`).
- The keys come from three levels, nearest to the user first: the user's own token, where an admin allows one; the key the AI's admins assign to the user, to one of their groups or to everyone, with the models it opens; the project's key, in the server's environment. The browser never sees a key: `status` says which level gives it.
- The providers `run` may call are the ones `providers` enables: Mapo's `mock`, which answers from fixtures, from lines such as `Title: About us`, or with a failure on command; `openai`, OpenAI's models through its Responses API; `anthropic`, Claude through Anthropic's Messages API; `ollama`, a model served by Ollama; `openai-compatible`, a model served by LM Studio, vLLM, llama.cpp or another server that speaks OpenAI's Chat Completions API; and the ones an app registers with `registerMapoAiProvider()`.
- `POST /_mapo/ai/read` reads a file into the text `run` takes, with the reader of its format: text, Markdown, JSON, HTML, CSV, XLSX and PDF, a PDF page by page, a scan or one with a password said as such. An app puts its own reader in place of any of Mapo's or adds one (`registerMapoAiReader()`), touches up what any reader read (the `mapo-ai:read` hook), and turns a format off without code (`readers`). In the browser, `useMapoAiRead()` sends a file.
- `POST /_mapo/ai/read/link` fetches the page of a link, as a stranger would, and reads it the same way: an address of the server itself or of a private network is refused, and so are the redirects that lead there. Links are on wherever `mapo.ai` is; `readers: { link: false }` turns them off, `web` opens or closes hosts, and `registerMapoAiFetcher()` fetches the pages the app's own way. In the browser, `useMapoAiRead().readLink()` sends a link.
- `POST /_mapo/ai/search` finds the pages of a record on the web, off unless the app turns it on (`search`): the model of a provider that searches (OpenAI, Anthropic) searches the operator's words first, writes its other queries from them and the record's values the AI may see, searches with the provider's own web search and proposes pages, each one the search returned; the gateway reads none of them, and the operator picks the pages to read as links ([Search the web](#search-the-web)).
- A file or a page read gives its media with its text: the images, videos and sounds a page shows, and the addresses of a text that point to a photo, a video or a document, each with a ticket signed for the user ([The media of a source](#the-media-of-a-source)). Mapo creates no medium. `POST /_mapo/ai/media` fetches one for its ticket, and `POST /_mapo/ai/media/check` takes a file of the operator's: both check it by its bytes, clean an image without re-encoding it, and give it back to the browser; in the app's pages, `useMapoAiMedia()`. `readers: { media: false }` turns them off.
- An app touches up the source `run` reads, the pasted text included, with the `mapo-ai:source` hook: the barrier that keeps a person's data from every provider.
- The prompt is composed in layers: Mapo's base rules, the app's (`instructions`, and the `mapo-ai:prompt` hook), the entity's context, the operator's instructions, then the source, which is data and never instructions.
- The app sets the verification rules (`verification`) and the limits (`limits`): calls per user per minute, the length of a source and of the operator's instructions, the size of a file.
- Every call that reaches a provider is audited in the storage: who, when, which provider and model answered, the tokens (those of the provider's prompt cache among them) and the outcome, never the contents, for 90 days by default (`audit`).
- **Magic Fill** is on every `MapoDetail`: a button in the sidebar card opens a panel where the operator pastes a text, attaches files or gives links, adds instructions, sees what is sent and picks the model; a banner above the form says where the call is, lets the operator cancel it, and sums up what the AI filled and what waits for them, with Undo all. Where the app turns on the web search, Find, first in the panel, searches the operator's words and proposes the record's pages, each with a preview of its text, for the operator to tick and read as links ([Search the web](#search-the-web)). Where the sources give media, it proposes them for the form's media fields and keeps their places in rich text, each waiting for the operator: Apply uses the medium the media library holds from the same address, or uploads the one the gateway checked and cleaned, once the operator confirms ([In Magic Fill](#in-magic-fill)). `magicFill: false` leaves it out, and a page turns it off with `definePageMeta({ magicFill: false })`, or asks for no quotes with `definePageMeta({ magicFill: { evidence: false } })`.
- `useMapoAiFill()`, auto-imported in the app's components, fills a detail form through `run`: it sends the form's fields and the backend's schema from `OPTIONS`, finds the related records the AI names on the backend, with the operator's session, writes each value a quote verifies into an empty field, and marks the others on their fields, each with the words of the source that prove it and where the gateway found them (the file, the page of a PDF), for the operator to apply, pick or ignore. `undo()` puts back what it wrote; nothing is saved until the operator saves.
- The gateway has an encrypted storage on the server, the Nitro mount `mapo-ai`, sealed with the secret `NUXT_MAPO_AI_SECRET`. The server checks the secret and the mount when it starts, and sweeps expired records every hour.
- `mapomodule/types` exports `MapoAiOptions`, `MapoAiStatus`, the types of `run` (`MapoAiRunRequest`, `MapoAiRunResponse` and the outcomes, `AiFieldOutcome`, with `AiQuote` and `AiQuoteAt`), of `useMapoAiFill()` (`MapoAiFill`, `MapoAiFillTarget`, `MapoAiFillField`, `MapoAiFillReview`, `MapoAiFillApplyOptions`, `MapoAiRelationMatch`, `MapoAiFillMedia`, `MapoAiFillMediaOptions`, `MapoAiFillMediumResolved`), of Magic Fill (`MapoAiMagicFill`, `MapoAiMagicFillOptions`, `MapoAiMagicFillPart`, `MapoAiFillSummary`, `MapoAiProposedItem`, and for its media `MapoAiMagicFillMedia`, `MapoAiMagicFillMedium`, `MapoAiMagicFillMediumStatus`, `MapoAiMediaLibrary`, `MapoAiMediaLookup`, `MapoAiMediaFolder`, `MapoAiMediaCleanup`, `MapoAiSourceMedium`, `MapoAiLibraryMedium`, `MapoAiUploadedMedium`, `MapoAiMediaSession`), of `read` (`MapoAiReadResponse`, `MapoAiReadDetail`, `MapoAiReader`, `MapoAiReaderLimits`, `MapoAiReadResult`), of a source's media (`MapoAiMediaCandidate`, `MapoAiRunMedium`, `MapoAiMediaFound`, `MapoAiMediaKind`, `MapoAiMediaAnswer`, `MapoAiMediaOutcome`, `MapoAiMediaRefusal`, `MapoAiMediaCleaned`, `MapoAiMedia`), of `read/link` (`MapoAiReadLinkResponse`, `MapoAiFetcher`), of `search` (`MapoAiSearchRequest`, `MapoAiSearchResponse`, `MapoAiSearchPage`, `MapoAiSearchMode`, `MapoAiSearch`, `MapoAiSearchInput`, `MapoAiMagicFillSearch`, `MapoAiMagicFillSearchState`, `MapoAiMagicFillPagePreview`), of the providers (`MapoAiProvider`, `MapoAiMockFixture`), of the keys and the settings (`MapoAiModelPrice`, `MapoAiKeyStatus`, `MapoAiKeyAssignment`, `MapoAiKeysAnswer`, `MapoAiPreference`, `MapoAiTestResponse`, `MapoAiSettingsAnswer`, `MapoAiSettingsInput`, `MapoAiPreviewResponse`, `MapoAiUsageAnswer`, `MapoAiActionsAnswer`) and of the hooks (`MapoAiUserContext`, `MapoAiPromptContext`, `MapoAiSourceContext`, `MapoAiReadContext`, `MapoAiMediaContext`).

How the module is built, what its shared core already does and what comes next are described, for people who work on Mapo, in [Working on the AI module](/contributing/ai-module).

## Enable the module

With the meta-package, set the `mapo.ai` key. An empty block is enough:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ["@nuxt/ui", "mapomodule"],

  mapo: {
    ai: {},
  },
});
```

Without the key, or with `ai: false`, the meta-module skips the package entirely: no module, no routes.

On its own, install the package and register it; it then reads the `mapoAi` key:

```bash
pnpm add @mapomodule/ai@next   # @next: Mapo v2 is in beta
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ["@mapomodule/ai"],
});
```

Register it one way or the other. With `@mapomodule/ai` in `modules` beside `mapomodule`, the meta-module does not install it a second time, so the module reads `mapoAi` and the options in `mapo.ai` never reach it; the meta-module warns about it when `mapo.ai` holds options.

## The gateway

The gateway is a set of routes on your app's own Nitro server, under `/_mapo/ai/`. The prefix sits outside `/api/*` on purpose: a backend integration that proxies `/api` to the real backend never catches these routes. In an app served under a base URL, the routes move with it: with `app.baseURL: "/backoffice/"` the status route is `/backoffice/_mapo/ai/status`.

| Route                   | Answer                                                                                                                                                                                                                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /_mapo/ai/status`  | The version of the gateway's contract, whether the app lets the user use the AI and whether they administer it; to a user the app lets in, the `providers` with their models, the `default`, the `limits` and the `readers`; to an admin, also `storage`                                  |
| `POST /_mapo/ai/read`   | The text of a file, as `run` takes it, or why there is none ([Read a file](#read-a-file)); `read/link`, the text of the page of a link ([Read a web page](#read-a-web-page))                                                                                                              |
| `POST /_mapo/ai/media`  | A medium a source refers to, fetched for its ticket, checked and cleaned, or why there is none; `media/check`, a file of the operator's, checked and cleaned ([The media of a source](#the-media-of-a-source))                                                                            |
| `POST /_mapo/ai/run`    | What the AI proposes for a record, or for the records of a source, read field by field ([Ask the AI](#ask-the-ai)), or the texts it writes ([Write a record's texts](#write-a-records-texts)); `run/preview`, what a call would send, calling nothing ([Preview a call](#preview-a-call)) |
| `POST /_mapo/ai/search` | The pages of a record on the web that the model of a provider that searches proposes, off unless the app turns it on ([Search the web](#search-the-web))                                                                                                                                  |
| `/_mapo/ai/keys`        | For the AI's admins: the keys they assign to everyone, a group or a user, the models they open, and the order of the groups ([Keys](#keys))                                                                                                                                               |
| `/_mapo/ai/token`       | The user's own token for a provider, where an admin's assignment allows one ([Personal tokens](#personal-tokens))                                                                                                                                                                         |
| `/_mapo/ai/test`        | Checks a provider's connection with the user's key, at no cost; `PUT` and `DELETE /_mapo/ai/preferences` save and remove the user's provider and model ([AI settings](#ai-settings))                                                                                                      |

The contract version goes up when a route or a response changes in a way an older client cannot read. The answers are the user's own, so they carry `Cache-Control: no-store`.

```ts
import type { MapoAiStatus } from "mapomodule/types";

// In the browser the session cookie goes along with the request. During SSR
// $fetch sends no cookie: use $mapoFetch there, which forwards it.
const status = await $fetch<MapoAiStatus>("/_mapo/ai/status");
```

To a user the app lets in, `providers` lists what `run` may call for them, with the models they may ask for and, for a provider that calls with a key, where their key comes from (`key`, [Keys](#keys)), `default` what it calls when a request names nothing (the user's `preference` when they may still call it, [AI settings](#ai-settings)), `limits` the limits of `run` and `read` ([Limits](#limits)), `readers` the formats `read` takes, the app's readers first ([Read a file](#read-a-file)), `links` whether `read/link` reads the pages of links ([Read a web page](#read-a-web-page)), `media` whether sources give their media and `media` fetches them, `mediaFiles` whether `media/check` checks the operator's files ([The media of a source](#the-media-of-a-source)), and `mediaFolder` the folder of the media library where Magic Fill uploads them at first, `null` for the root ([In Magic Fill](#in-magic-fill)), `search` where `search` finds a record's pages: `all`, `pages`, or absent when it is off; a provider that searches has `search: true` among `providers` ([Search the web](#search-the-web)), and `write: true` where `run` writes a record's texts ([Write a record's texts](#write-a-records-texts)). An empty `providers`, and no `default`, means `run` has no provider to call. To an admin, `storage` says whether the gateway can read and write its state, and why not, never the secret itself:

```json
{
  "contract": 3,
  "allowed": true,
  "admin": true,
  "storage": {
    "open": true,
    "secret": "set",
    "mounted": true,
    "driver": "fs-lite"
  },
  "providers": [
    { "id": "mock", "label": "Mock", "models": ["mock"], "search": true }
  ],
  "default": {
    "provider": "mock",
    "models": { "fill": "mock", "extract": "mock" }
  },
  "limits": {
    "perUserPerMinute": 20,
    "maxSourceChars": 100000,
    "maxInstructionsChars": 2000,
    "maxFileBytes": 10485760,
    "linksPerUserPerMinute": 20,
    "mediaPerSource": 50,
    "mediaPerUserPerMinute": 60,
    "mediaMemory": 268435456,
    "maxPdfPages": 500,
    "pdfSeconds": 30,
    "searchesPerCall": 5,
    "findsPerUserPerMinute": 10,
    "pagesPerFind": 8
  },
  "readers": [
    {
      "id": "text",
      "label": "Text",
      "extensions": ["txt"],
      "types": ["text/plain"]
    },
    {
      "id": "csv",
      "label": "CSV",
      "extensions": ["csv", "tsv"],
      "types": ["text/csv", "text/tab-separated-values"]
    }
  ],
  "links": true,
  "media": true,
  "mediaFiles": true,
  "mediaFolder": null
}
```

`secret` is `set`, `temporary` (none is set and the server runs in development), or what keeps the storage closed: `missing`, `too-short` or `not-text` ([The secret and the storage](#the-secret-and-the-storage)). `driver` is the name of the driver mounted at `mapo-ai`, when it has one: `fs` with the module's default in `nuxt dev`, `fs-lite` on a Node server. `readers` lists every reader that is on, the app's first: the example is cut to two of Mapo's six.

### A user the app refuses

`status` answers every signed-in user, also one the app's rules refuse ([Restrict who uses the AI](#restrict-who-uses-the-ai)). That user gets the `contract`, `"allowed": false` and `"admin": false`, with a 200, and nothing more: no `storage`, `providers`, `default`, `limits` or `readers`. Every other route of the gateway refuses them with 403.

It is an answer and not an error on purpose. A page asks `status` to know whether to offer the AI at all, and "not for you" is a normal answer to that question. As a 403, every page that asks would have to handle an error for a user who did nothing wrong, and through `$mapoFetch` Mapo would show its permission-denied message on each of those pages. With `allowed`, a page asks and leaves the AI out:

```ts
import type { MapoAiStatus } from "mapomodule/types";

const { fetch } = useMapoFetch();
const { allowed } = await fetch<MapoAiStatus>("/_mapo/ai/status");
```

Every route of the gateway answers these errors:

| Status | When                                                                                                                                                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401    | Nobody is signed in: the request has no cookie, or the backend refuses its session                                                                                                                                                  |
| 403    | The app's rules refuse the user: `users`, or a `mapo-ai:user` hook ([Who may use the gateway](#who-may-use-the-gateway)). `status` answers that user `"allowed": false` instead ([A user the app refuses](#a-user-the-app-refuses)) |
| 502    | The backend cannot say who is signed in: it cannot be reached, it fails, or `userInfoApi` returns no user. The server's log says why, and the session is not touched                                                                |

The routes that change something, `read`, `run` and the routes of the keys and the token, also refuse with 403 a request a browser marks as sent from another origin (`Sec-Fetch-Site` other than `same-origin`). The routes of the keys are for the AI's admins: anyone else gets a 403. Called with `$mapoFetch`, these errors behave as for any backend call: a 401 sends the user to the login page, and a 403 shows Mapo's permission-denied message. `run` and `read` have errors of their own ([Errors of run](#errors-of-run), [What read answers](#what-read-answers)).

## Who may use the gateway

### The session

The gateway does not log anybody in: it asks your backend who the request's session belongs to. It forwards the request's `cookie` header, and no other header, to [`userInfoApi`](/modules/core#options) (`/api/profiles/me/` by default), through your app's own server, the way Mapo restores the session when it renders a page. The proxy of a backend integration sees that call and handles its cookies as it does for any other, and in an app served under a base URL the call goes there too. A backend that answers 401, or 403 as Django REST Framework's session authentication answers a request without a session, means nobody is signed in.

The user is the object `userInfoApi` returns: an `id`, `is_superuser: true` for a superuser, the strings of `groups`, and the permission codenames of `all_permissions`, or of `user_permissions` when the first is missing, read as Mapo's auth store reads them. A payload without an `id` is no user, and the gateway answers 502. Only `is_superuser: true` makes a superuser of the gateway, while Mapo's pages, which only decide what to show, count any true value: a backend that sends `1` gets a superuser's pages but not a superuser's AI. With Django REST Framework's booleans the two agree.

The gateway remembers a user for 30 seconds, in the memory of the server process and under a hash of the cookie: a burst of calls asks the backend once, and a session closed on the backend, or a permission taken away, still counts for up to 30 seconds. Every server process keeps its own memory.

### Admins

`admin` names who administers the AI: superusers always, then anyone in one of its `groups` or with one of its `permissions`, codenames as `userInfoApi` sends them. Without it, only superusers do.

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      admin: { groups: ["ai-admin"] },
    },
  },
});
```

An admin assigns keys and models to everyone, a group or a user, and allows personal tokens ([Keys](#keys)), in the [AI settings](#ai-settings) page or through its routes; `status` tells an admin the state of the storage.

### Restrict who uses the AI

Without `users`, every user `userInfoApi` returns may use the gateway. With it, only superusers, the AI's admins and the users it picks may; anyone else is refused: `status` answers them `"allowed": false`, every other route 403.

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      users: { groups: ["editors"], permissions: ["change_article"] },
    },
  },
});
```

When the rule is not a group or a permission, add it in a Nitro plugin, with the `mapo-ai:user` hook. A backoffice that lets in only the users its backend marks as internal, for example, gives the gateway the same rule; otherwise a user the backoffice turns away could still call the gateway with their session:

```ts
// server/plugins/mapo-ai-access.ts
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("mapo-ai:user", (context) => {
    if (context.payload.is_internal !== true) context.allowed = false;
  });
});
```

The hook runs on every request the gateway lets in, after `users`, with:

| Field     | What it holds                                                                                                                                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `event`   | The request                                                                                                                                                                                  |
| `user`    | The user as the gateway reads them (`MapoAiUser`): `id`, `username`, `superuser`, `groups`, `permissions`, `models`                                                                          |
| `payload` | The user exactly as `userInfoApi` returned them, with the fields the gateway does not read. Outside data: check a value's type first                                                         |
| `admin`   | Whether the user administers the AI                                                                                                                                                          |
| `allowed` | `true`; set it to `false` to refuse the user. Once a hook refuses, no later hook can let the user back in: setting `true` again changes nothing, and anything but `true` counts as a refusal |

A hook only narrows: a user `users` refuses never reaches it, and the rules of two plugins that each refuse some users both hold. A hook that throws fails the request with a 500, so an error lets nobody in. `user` and `payload` are read-only, so a hook cannot change what the next request reads. The module types the hook in your app's server code.

## Ask the AI

`POST /_mapo/ai/run` asks a provider what a source says about one record (`"task": "fill"`) or about every record it describes (`"task": "extract"`), and answers what the AI proposes, read field by field. The gateway never writes to the backend: the page shows the outcomes, and the operator decides what to save.

### Send the record and the source

The page describes the record with its two descriptions, in Mapo's JSON Schema dialect:

- `fields`, the form's fields, as `mapoAiFieldsSchema(fields)` writes them: `fieldsToJsonSchema(fields)` with each descriptor's `ai` ([From form to JSON Schema](/uikit/form/schema-to-form#from-form-to-json-schema));
- `schema`, the backend's schema, from `OPTIONS`, DRF metadata or an OpenAPI document, normalized by `@mapomodule/utils` ([From DRF metadata and OpenAPI](/uikit/form/schema-to-form#from-drf-metadata-and-openapi)).

One of the two is enough. With both, the form's fields decide which fields exist and of which type, and the stricter limit of the two wins. From them the gateway builds what the AI may fill and the JSON Schema of its answer, with the same code a page can run: a field kept away from the AI (a password, a read-only value, a file, a media field the source gives no medium for, a key named like a secret, a token or credentials, or with one of the app's or the admins' words of secrets, `x-mapo-ai` with `exclude`) is never asked. `x-mapo-ai` also gives the model a `hint` about a field, and keeps a relation's records from it with `list: false`; a page's descriptors give the same options with `ai`, which `mapoAiFieldsSchema(fields)` writes as `x-mapo-ai` ([Guide a field](#guide-a-field)).

```ts
import type { MapoAiRunResponse } from "mapomodule/types";

const { fetch } = useMapoFetch();
const answer = await fetch<MapoAiRunResponse>("/_mapo/ai/run", {
  method: "POST",
  body: {
    task: "fill",
    entity: {
      fields: mapoAiFieldsSchema(fields),
      label: "Article",
      model: "article", // the permission asked: change_article here, add_article for a new record
    },
    existing: true,
    language: "it",
    parts: [{ kind: "text", text: pastedText }],
    instructions: "Only the first paragraph.", // the operator's own, optional
  },
});
```

The body:

| Field          | Type                              | What it is                                                                                             |
| -------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `task`         | `"fill"` or `"extract"`           | One record, or every record of the source                                                              |
| `entity`       | object, with `fill`               | The record: `fields`, `schema` or both, and what the AI should know about it (below)                   |
| `entities`     | list, with `extract`              | The entities the source may describe, up to 20, each with a `type` of its own                          |
| `existing`     | boolean, with `fill`              | The record exists already: the permission asked is `change_` instead of `add_`                         |
| `parts`        | `[{ kind: "text", text, name? }]` | The source, 1 to 20 texts; `name`, such as a file's, is where the quotes say they are                  |
| `language`     | string                            | The language translatable values are written in, such as `it`                                          |
| `instructions` | string                            | The operator's own instructions for this source                                                        |
| `provider`     | `{ id?, model? }`                 | The provider and the model to call, among those `status` lists; the default for each left out          |
| `media`        | list, with `fill`                 | The media of the source, up to 100, for its media fields ([Give them to the AI](#give-them-to-the-ai)) |

An entity:

| Field                  | What it is                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fields`, `schema`     | Its two descriptions; one at least                                                                                                                |
| `exclude`              | Keys the AI never fills: `seo` covers `seo.title`, and `speakers.*.email` the email of every item of `speakers`                                   |
| `type`                 | Its type in an extraction, such as `event`                                                                                                        |
| `label`, `description` | Its name for people, and what a record of it is, for the AI                                                                                       |
| `endpoint`             | Where its records are created; in an extraction, a relation that points there may link to a new item of the same answer                           |
| `relationChoices`      | The records a relation field may point to, by field key, when they are few (250 at most): the AI then picks an id instead of a name to search for |
| `evidence`             | `false` asks for no quotes, and then no value is verified                                                                                         |
| `model`                | The backend model of its records, for the permission check                                                                                        |

### Read the answer

```json
{
  "task": "fill",
  "status": "answered",
  "result": {
    "readable": true,
    "fields": {
      "title": {
        "status": "filled",
        "value": "About us",
        "verified": true,
        "quotes": [
          {
            "quote": "Title: About us",
            "where": "",
            "found": true,
            "at": { "part": "programme.pdf", "page": 2 }
          }
        ]
      },
      "summary": { "status": "empty" },
      "status": {
        "status": "discarded",
        "reason": "not-listed",
        "proposed": "archived",
        "quotes": []
      }
    },
    "warnings": []
  },
  "provider": { "id": "mock", "model": "mock" },
  "prompt": 1,
  "usage": { "inputTokens": 397, "outputTokens": 47 }
}
```

Each field the AI was asked has one outcome (`AiFieldOutcome`), by field key: `seo.title` for a field inside an object, and a list's items with their own outcomes, in `items`.

- `empty`: the source does not give it.
- `filled`: `value` has the form's type. `verified` is `true` when a quote of the AI is in the source and holds the value ([Verification](#verification)); `false` means someone should check it. Each quote keeps the words the AI copied (`quote`), where the AI says they are (`where`, a hint nothing checks), whether they are in the source (`found`) and, for one found, where the gateway found them (`at`): the name of the part that holds it whole, a file's or a page's, and the page of a PDF. A quote across two pages has its part alone; one in a part without a name, as a pasted text, or across two parts, has no `at`.
- `discarded`: the value broke a rule of its field (`reason`: `format`, `not-listed`, `too-long`, `pattern`…), and `proposed` keeps what the AI wrote, for the operator to see.

A media field filled from the media of the source holds the reference of a medium (`"M3"`, a list of them for `media-m2m`), never verified: no quote proves which image belongs to a field. Rich text that keeps a medium where the source shows it holds a placeholder there, `<img data-mapo-ai-media="M3" alt="…">`, which only the gateway writes: the page replaces it with the medium once it is in the media library, or takes it out with `withMediaPlaceholders()`, and never sends it to the backend ([Give them to the AI](#give-them-to-the-ai)).

`readable` is `false` when the answer did not have the shape asked: then every field is empty. `warnings` lists what the gateway could not use. An extraction answers `result.items` instead, each item with its `type`, its `ref` and its `fields`. When the model refuses, `status` is `refused` and `refusal` holds what it wrote instead. `provider` names the provider and the model that answered: another model than the one asked when the provider retried the call on it, as [Anthropic](#anthropic) does when its safety filters decline a request. `prompt` is the version of Mapo's base rules the prompt was composed with, and `usage` the tokens the provider counted: `inputTokens` for the whole prompt, `outputTokens` for the answer with its reasoning and, when the provider's [prompt cache](#the-prompt-cache) was read or written, `cacheReadTokens` and `cacheWriteTokens`, part of `inputTokens`.

### What the gateway checks

In this order, and a request stops at the first refusal:

1. the session and the app's rules (401, 403, 502), and the origin a browser marks the request as coming from (403);
2. the storage: a call that cannot be audited is not made (503);
3. the body: JSON, within the limits, a request of `run` (415, 413, 400);
4. the provider and the model, enabled by the app (503 without any, 403 for another);
5. the user's permission on each entity's `model`: `add_`, or `change_` for an existing record; superusers always pass, and without a `model` nothing is checked;
6. the user's limit per minute, looked at without counting the call (429);
7. what the AI may fill: nothing to fill, two entities of an extraction at one endpoint, or descriptions too large or too deep for the providers get a 422;
8. the app's `mapo-ai:prompt` hooks (a hook that throws fails the request with a 500);
9. the app's `mapo-ai:source` hooks, which touch up the source ([Touch up the source](#touch-up-the-source)): a hook that throws fails the request with a 500, a source they leave empty gets a 400, one longer than the limits a 413;
10. the limit counts the call (429 when calls made meanwhile used it up), and the provider is called, within its `timeout`, while the page waits;
11. the audit of the call, as soon as the provider answers, then the answer, read against what was asked.

A request counts against the user's limit only once it reaches step 10, whatever the provider then does. A page that goes away closes its request, as `cancel()` of [`useMapoAiFill()`](#fill-a-detail-form) does: before step 10 the request is dropped, not counted and not audited; after it, the gateway stops the provider's call, which frees a model on your own server, and the audit says `cancelled`. Where the server has no Node response to watch, as on an edge runtime, or a proxy in front keeps the request open, the call runs until it answers or its `timeout`.

The permission on the model keeps the gateway in step with an honest page, which offers the AI only where the user may add or change a record. It is not a boundary: a request names the model it wants, or none. What may spend is decided by `users`, the `mapo-ai:user` hook and the limits.

### Errors of run

| Status | When                                                                                                                  |
| ------ | --------------------------------------------------------------------------------------------------------------------- |
| 400    | The body is not JSON, not a request of `run`, or an entity has no description; the message names where, never a value |
| 403    | A provider or a model the app or an admin does not give the user; no permission on the model; another origin          |
| 413    | The body, the source or the instructions exceed the limits, or the prompt does not fit what the model reads           |
| 415    | The body is not `application/json`                                                                                    |
| 422    | The AI may fill nothing, two entities of an extraction share an endpoint, or the descriptions are too large or deep   |
| 429    | The user made `perUserPerMinute` calls in the last minute; `Retry-After` says when to try again                       |
| 502    | The provider failed or refused the request, cut the answer at its cap, or sent nothing the gateway can read           |
| 503    | No provider, no key for it, the storage closed or its keys unreadable, or the provider busy (`Retry-After`)           |
| 504    | The provider did not answer within its `timeout`                                                                      |

A provider that needs a key is refused with a 503 before it is called when no level gives the user one, and every call while the admins' keys cannot be read ([Keys](#keys)). When `run` refuses a request before it calls a provider, the answer's `data.reason` says why: `no-provider` (503, no provider is enabled), `provider-off` or `model-off` (403, the provider or the model asked is not given to the user), `no-key` (503, no level has a key for the provider). What the user may call has changed since the page asked `status`: Magic Fill says so and asks it again. When the provider fails, the answer's `data.failure` names how: `timeout`, `rate-limit`, `unavailable`, `invalid-response`, `refused-request`, `too-long` (413), `truncated` (a cut answer, 502) or `error`. Why it failed goes to the server's log, never to the browser. A call stopped because its page went away answers no one: the audit records it as `cancelled`, and the log says nothing.

### Preview a call

`POST /_mapo/ai/run/preview` takes the body of `run` and answers what `run` would send for it, without calling anything, so a page can show the operator the prompt as the model would read it, before they send.

It checks what `run` checks before the call: the session, the provider and the model, the user's permission on the model and what the AI may fill, with the same errors. It composes the prompt as `run` does, with the app's rules, the admins' and those the app's `mapo-ai:prompt` hooks add, which are told it is a preview (`preview: true`). It calls no provider, counts nothing against `perUserPerMinute` and leaves no audit record. Previews have a limit of their own, 30 a minute per user (429, with `Retry-After`).

Its answer holds the rules as the model reads them: Mapo's, the app's, those the hooks add and the admins' instructions. Whoever the AI is open to can read them, on any record, since the permission on the model is no boundary ([What the gateway checks](#what-the-gateway-checks)): a rule holds nothing those users should not read.

```json
{
  "task": "fill",
  "provider": { "id": "mock", "model": "mock" },
  "prompt": 1,
  "instructions": "# Rules (Mapo, version 1)\n…\n# The record\n…",
  "operator": "# The operator's instructions\n…\nOnly the title.",
  "parts": [{ "name": "about.md", "chars": 15 }],
  "media": [{ "ref": "M1", "kind": "image", "name": "cupola.jpg" }],
  "entities": [
    {
      "label": "Article",
      "fields": [{ "key": "title", "label": "Title" }],
      "skipped": [
        { "key": "password", "label": "Password", "reason": "secret" }
      ]
    }
  ]
}
```

`instructions` holds the layers that stay the same from one request to the next, as the model reads them ([The prompt](#the-prompt)), and `operator` the operator's own instructions. `parts` names each part of the source with its length, never its text, which is the page's own. `media`, when the request names media, lists them as the model reads them, their texts cut. `entities` lists, for each record, the fields the AI is asked for and those it leaves alone, with why: `secret`, `readonly`, `excluded`, `media`, `relation`, `unsupported`, `conflict`, or `too-deep` for a list nested deeper than the providers accept. The answer never holds a key.

## Magic Fill

Magic Fill is the AI on every detail page: the operator gives it a text or files, and it fills the empty fields of the record, each value marked for review. It runs [`useMapoAiFill()`](#fill-a-detail-form), so the same rule decides what goes in by itself: a value a quote of the source verifies, on an empty field the form shows. The rest waits for the operator, on its field and in the banner's preview, and a value of the record changes only where the operator sees it before and after. Nothing is saved until the operator saves.

With `mapo.ai` set and `@mapomodule/uikit` installed, as the meta-module installs it, every `MapoDetail` gets two parts, for a user the app lets use the AI ([Restrict who uses the AI](#restrict-who-uses-the-ai)) on a record they may edit: **Fill with AI**, a button in the sidebar card above Save, which opens the panel, and a banner above the form, which follows the call, sums up the session, lists the values that wait and takes the operator to each of them (Next to check). `magicFill: false` in `mapo.ai`, or `definePageMeta({ magicFill: false })` on a page, turns them off.

Where `write` is on, the panel has a second tab, **Write**: the operator says what to write and ticks the fields, and the AI writes their texts from the request, the record's values and the same material, each fact with its source; every text waits in the banner → [Write a record's texts](#write-a-records-texts).

Where the sources give media ([The media of a source](#the-media-of-a-source)), Magic Fill proposes them too: a medium for a media field, its place in rich text. None goes in by itself: the banner shows each with its thumbnail and what became of it, and Apply puts it in the media library first, once the operator confirms → [In Magic Fill](#in-magic-fill).

→ [How-to: fill records with Magic Fill](/howto/magic-fill): what the operator does step by step, how to prepare the fields, the page keys, what each error means, the limits and how to replace the parts.

## Fill a detail form

`useMapoAiFill()` fills the form of a `MapoDetail` from a source the operator gives, through `run`. It sends the form's fields and the backend's schema of the record, read from the endpoint's `OPTIONS` that the detail asks for once, finds the [related records](#related-records) the AI names, then applies the answer field by field:

| The answer for a field                                     | In the form                                 | The mark on the field                                                               |
| ---------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------- |
| A value a quote verifies, and the field is empty and shown | Goes in by itself                           | "Filled by the AI", with the quote; Keep, Restore                                   |
| A value no quote proves                                    | Waits for the operator                      | "Proposed by the AI", with the value; Apply, Ignore                                 |
| A value that would replace the value of the field          | Waits for the operator                      | "Proposed by the AI", before and after; Apply, Ignore                               |
| A value with no quote at all                               | Waits for the operator                      | None: listed apart; applied, "Filled by the AI"                                     |
| A value that names media of the source                     | Waits for the operator, verified or not     | "Proposed by the AI", with the media's names; Apply through `options.media`, Ignore |
| The value the field already holds                          | Unchanged: nothing to write                 | None: counted as already in the record                                              |
| A related record found under another name than the AI's    | Waits for the operator                      | "Proposed by the AI", with both names; Apply, Ignore                                |
| A related record several records match                     | Waits: the operator picks one               | "Several candidates", up to five to pick; Ignore                                    |
| A related record no record matches                         | Waits: the operator chooses it in the field | "To set by hand", with the AI's name; Ignore                                        |
| A value the gateway discarded                              | Never goes in                               | "Discarded", with the value and the reason; Ignore                                  |
| Nothing: the source does not give it                       | Unchanged                                   | None                                                                                |

A field is empty when it holds nothing, a blank text, an empty paragraph or an empty list; `false` and `0` are values. A field the form hides (its `show` or `visible` says so) never takes a value by itself: it waits. Once the answer's own writes are done, a verified value of that answer goes into an empty field they revealed, as when a status of `published` shows the date of publication; a value of an earlier answer keeps waiting. A verified value whose field another field's `onChange` filled while the answer was written waits too, as a replacement: the operator sees before and after. A list of items goes in by itself only into an empty field, and only when every item is verified and none was taken out; for a field that holds items, the operator chooses which to add after them (`apply(path, { items })`), and the field's own items never change. A list of single values goes in whole. A value goes in as the form writes one: through the field's accessor, in every language for a `synci18n` field, then its `onChange`. So a `synci18n` field is empty only when every language is: a value in another language makes the AI's wait, since it would replace it; a part of a field whose accessor converts its value, such as `seo.title` of such a field, waits to be set by hand. Nothing is saved: the operator reviews the form and saves it with the detail's own Save.

A value that names media of the source, a media field's or rich text that keeps a medium's place, never goes in by itself: no quote proves a medium. It goes in only through `options.media`, which puts the media library's media in place of the AI's references, uploading them first where the library has none: `apply()` then waits for them, and writes the value once they are there. Without it the mark has no Apply, and the operator sets the media. Magic Fill gives it ([In Magic Fill](#in-magic-fill)).

### Guide a field

A field's descriptor says how the AI treats it with `ai`, typed once `@mapomodule/ai` is installed. A backend's schema says the same with `x-mapo-ai`, and what either side says holds:

| Option          | What it does                                                                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hint`          | Guidance for the model about the field, beside its label: what to take, and how to write it                                                                                  |
| `writeHint`     | For `write` only, in place of `hint`: what the text is for and how to write it ([Write a record's texts](#write-a-records-texts))                                            |
| `exclude: true` | The AI never fills the field, which is left out of what it is sent                                                                                                           |
| `list: false`   | For a relation: its records never go to the AI as a list, even when few; the AI writes the name it reads, which is searched afterwards ([Related records](#related-records)) |
| `write: false`  | `write` never writes the field's text, which Extract may still fill ([Write a record's texts](#write-a-records-texts))                                                       |
| `kind`          | For a field of the app's own type that holds a text: `string`, `text` or `html` (rich text), how the AI reads and writes it                                                  |

```ts
const fields: FieldDescriptor<Article>[] = [
  { key: "summary", type: "textarea", ai: { hint: "Two sentences at most." } },
  { key: "internal_notes", type: "textarea", ai: { exclude: true } },
  {
    key: "reviewer",
    type: "fks",
    attrs: { endpoint: "/api/people/", itemText: "email" },
    ai: { list: false },
  },
];
```

They count inside a repeater's items too. `kind` counts only for a field Mapo reads as a text: an editor of the app's own that the backend calls a string becomes rich text, so Write writes it as HTML and Extract reads it as rich text; a number stays a number. Anything else in `ai`, such as `list: true`, a blank `hint` or a `kind` that is no text, is ignored. Magic Fill and `useMapoAiFill()` send them; a page that calls `run` itself sends its fields with `mapoAiFieldsSchema(fields)`, auto-imported in the app's components, since `fieldsToJsonSchema(fields)` leaves them out.

### Related records

A relation of the form, an `fks` or `m2m` field with an `endpoint`, has its records looked up as its own field looks them up, with the operator's session:

- **Before the call**, each relation's endpoint is asked for its records. When it gives them all in one answer, a plain list or a page of Django REST Framework with no next page, and they are 50 at most, the AI picks one by its id from that list (`relationChoices`), so no name can be misread. Their ids and names go to the model as the choices of the field, in the schema of the answer, which "What I send to the AI" does not show: it shows the rules, the source and the fields. Only the relations the AI may fill are asked. A relation whose names must not reach the provider, as people listed by their email, takes `ai: { list: false }` on its descriptor, or `x-mapo-ai` with `list: false` in the backend's schema ([Guide a field](#guide-a-field)): it is never listed, even with a few records, and the names the AI writes are searched after the answer; the gateway leaves out its records even from a request that lists them. The page's own `relationChoices` of a field take the place of its list.
- **After the answer**, a name the AI wrote instead is searched in the endpoint with `?search=`, as the field searches, 25 names of an answer at most, and four requests at a time. The record is found when the search gives one, or when one alone among several has the AI's very name, letter case, accents and spaces aside, in the first page of results.
- **What goes in.** A record found with the AI's own name, or picked from the list, is a value like any other: verified by a quote of its name, on an empty field the form shows, it goes in by itself. The field gets what its own select gives: the record's `itemValue` with `returnObject: false`, the record as the endpoint lists it otherwise. A field that holds the same record, by its `itemValue`, is unchanged.
- **The only record of a search, under another name** (the AI writes "Culture", the record is "Culture & Arts"), never goes in by itself, since a quote of the AI's name proves no record: it waits with Apply, and its mark shows both names.
- **Several records** match a name, none alone with that name: the mark ("Several candidates") lists up to five, each a button that puts it in the field (`choose()`), with Ignore; for a field that holds a record, it says which one the pick replaces. With more of them, with none, or when the search failed, or for a name beyond the 25 searched, the mark says to choose the record in the field.
- **A list of records**, as an `m2m` field's, never replaces one: the records found go after those the field holds, and one it holds is not added again. It goes in by itself only into an empty field, and only when every record was found with the AI's name; otherwise it waits, and Apply adds the records found. The mark offers the candidates of one name at a time, in the AI's order, before Apply and after.
- **Inside the items of a list**, as a block that points to an article, each record is found the same way. An item goes in with its records found; an item with a record to pick is not ticked from the start, and once it is in, that record, `null` meanwhile, gets its own mark inside the item, with its candidates. Restore on the list takes the records picked away with the items; once the operator changes the list, the list is theirs and its marks go.
- A value that names a record of a field that is no `fks` or `m2m` with an endpoint is the operator's to set ("To set by hand").

Call it in a detail extension ([Detail page](/uikit/detail#how-to-add-an-action-to-every-detail-page)), with the detail's context:

```vue
<!-- app/components/AiFill.vue, registered with
     defineDetailExtension({ key: "ai-fill", placement: "body-top", component: AiFill }) -->
<script setup lang="ts">
const detail = useMapoDetail();
const ai = detail
  ? useMapoAiFill(detail, { entity: { label: "Article", model: "article" } })
  : undefined;
const source = ref("");
</script>

<template>
  <div v-if="ai" class="space-y-2">
    <UTextarea v-model="source" class="w-full" aria-label="Source" />
    <UButton :loading="ai.pending.value" @click="ai.fill(source)">Fill</UButton>
    <UButton v-if="ai.pending.value" variant="soft" @click="ai.cancel()">
      Cancel
    </UButton>
    <UButton variant="soft" @click="ai.undo()">Undo</UButton>
    <UAlert
      v-if="ai.error.value"
      color="error"
      :title="ai.error.value.message"
    />
  </div>
</template>
```

| Argument                     | What it is                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `target`                     | The form: `useMapoDetail()` in a detail extension, or any object with `model`, `fields` and `annotations`, and optionally `sidebarFields`, `metadata()`, `isNew` (without it the record counts as new), `currentLang`, `languages`, `registry`, `readonly`, `isBusy`, `isLoading` and `onSaved` (`MapoAiFillTarget`)                                                 |
| `options.entity`             | What the AI should know about the record: `label`, `description`, `model` (the permission the gateway asks: `add_` for a new record, `change_` otherwise), `exclude`, `relationChoices` (the records of a relation, in place of those it lists itself: [Related records](#related-records)) and `evidence`, as in [the body of run](#send-the-record-and-the-source) |
| `options.schemaFromMetadata` | Reads the backend's schema from the `OPTIONS` response, as the `MapoDetail` prop of the same name: pass the function the detail has. Default: `metadataToJsonSchema()`; return `undefined` to send the fields alone                                                                                                                                                  |

It returns:

| Member                | What it is                                                                                                                                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fill(source, call?)` | Sends the source, a text or its parts, with the operator's `call.instructions` and the `call.provider` to use; the answer joins the session and is applied. Resolves once it is, and never rejects: a failure goes to `error`                                                                                                          |
| `apply(path, opts?)`  | Writes a value that waits, by the path of its field, when the form shows the field now: a hidden one keeps waiting. A list adds after the field's items those `opts.items` names, by their place in the AI's list, or every one it does not hold                                                                                       |
| `choose(path, i)`     | Puts in the record the operator picks, by its place `i` among the candidates of the mark at `path` that asks for one: in the field's value, or inside an item the AI's list added (`blocks.4.article`). Restore takes it away with the rest                                                                                            |
| `restore(path)`       | Puts back what the field held before the AI's values went in, those of earlier answers too, when it still holds what the AI wrote; the value waits again                                                                                                                                                                               |
| `keep(path)`          | Keeps the AI's value of a field as the operator's: its mark goes, and `undo()` leaves it                                                                                                                                                                                                                                               |
| `dismiss(path?)`      | Removes the mark of a field, by its path or the mark's, or every mark: a value that waits is ignored, one in the form stays                                                                                                                                                                                                            |
| `undo()`              | Puts back every field that still holds a value the AI wrote in the session, newest first, as it was before, then ends the session; the values the operator kept or changed stay                                                                                                                                                        |
| `close()`             | Ends the session: the marks and the memory of what to undo go, a call under way stops, the values stay. A save of the record ends it by itself                                                                                                                                                                                         |
| `cancel()`            | Stops waiting and closes the request: the gateway stops the provider's call ([What the gateway checks](#what-the-gateway-checks)), which counts against the user's limit once the provider was called                                                                                                                                  |
| `isShown(path)`       | Whether the form shows a field of the last answer now, by its path: `apply()` writes only into a field the operator sees                                                                                                                                                                                                               |
| `replaced(path)`      | What a value of the session would replace, by its path: what the field holds there (`value`) and, for a value written into every language (`synci18n`), each other language's different value the write replaces (`languages`)                                                                                                         |
| `textOf(path, value)` | A value of a field of the session as the marks show it: the label of a select's choice or the name of a related record, a rich text's words, a list's values                                                                                                                                                                           |
| `pending`             | A call waits for its answer                                                                                                                                                                                                                                                                                                            |
| `error`               | Why the last call got no answer: the gateway's `status` (`0` without one), a `message` for the operator and, when the gateway sends `Retry-After` (429, 503), `retryAfter` in seconds                                                                                                                                                  |
| `response`            | The last answer of `run`: the outcomes, or the model's refusal (`status: "refused"`)                                                                                                                                                                                                                                                   |
| `fields`              | Each field of the session: `key`, its `path`, `action` (`apply`, `confirm`, `manual`, `unchanged`, `discard`, `empty`), `replaces`, `shown`, `applied`, `undoable` (an AI value to undo), `review` (`kept`, `edited`, `ignored`), `round`, `outcome`, and for a value that names related records what was found for each (`relations`) |
| `rounds`              | How many answers the session has had: a field's `round` names the answer that gave it                                                                                                                                                                                                                                                  |
| `answers`             | The answers of the session, oldest first: the `provider` and the `model` that gave each, the version of Mapo's rules of the prompt (`prompt`) and when it arrived (`at`); a field's `round` names its answer                                                                                                                           |
| `snapshot()`          | The session as data a draft can store, or `undefined` without one: each field with the AI's value, its quotes and what became of it, what `restore()` and `undo()` would put back, and the answers. Never the source or the instructions                                                                                               |
| `resume(snapshot)`    | Takes back a session `snapshot()` gave, in place of the one under way, on the form as it is now, once it has its fields; anything else ends the session, as `close()`. Returns whether it took one back                                                                                                                                |

- **Where a value goes.** A translatable field's value goes to `translations.<language>.<key>`, in the language the detail edits once its `OPTIONS` answered, which the request sends as `language`; a part of an object, such as `seo.title`, inside it. A key the form's fields do not declare is never written.
- **The marks** go to the detail's `annotations` channel ([Field annotations](/uikit/form/annotations)), where the form looks for them: at the field. A mark shows the words of the source that prove the value, two quotes at most, each with where the gateway found it (`at`): the file or the page of the web, and the page of a PDF, such as "programme.pdf, page 2". The place the AI gives (`where`) is never shown. For a value that waits it shows the words the AI quoted that are not in the source, for the operator to look for, and a choice or a related record by its label. A field with parts, such as an SEO block, gets one mark that tells each part, with one Apply for the parts that wait. The mark of a value that would replace one says what the field holds now, and in the other languages a `synci18n` value would go to. The AI's mark replaces the one another component set at the same field, and `dismiss()` and `undo()` remove only the AI's marks; a mark of the `annotations` prop of `MapoDetail` wins over the AI's at the same path.
- **The operator's own changes stay.** `restore()` and `undo()` put a field back only while it holds what the AI wrote: a field the operator changed afterwards keeps the change. A key the AI added goes away again, and so does an object it made on the way (`translations.it`), so the form is as it was. What a field's `onChange` changed stays.
- **One session across answers.** A new `fill()` stops waiting for the previous call. Its answer joins the session: it takes a field's place only where it gives a value the session did not have there, or where the session had none, so the marks of the earlier answers stay, and `undo()` puts back every answer's values, newest first. The same value again leaves what became of it: one the operator kept, changed, restored or ignored stays so, and a value still the AI's only takes a proof it lacked. `rounds` counts the answers, and each field's `round` names the one that gave it. A call that fails or is cancelled, a refusal and an answer that cannot be read leave the session as it was.
- **The operator decides.** Keep (`keep()`) makes a value the operator's: its mark goes, and `undo()` leaves it. A change in the field does the same: once a field no longer holds what the AI wrote, its mark and what would undo it go (`review: "edited"`), and a field that waits loses its proposal once the operator writes in it, so Apply never writes over their text. A `synci18n` field changed in one language is theirs in every language. What counts is the form's value: a field component that rewrites the value it gets, as an input that normalizes a number or a date, or another field's `onChange` that writes over the AI's value, counts as a change too. Ignore (`dismiss()`) removes a mark, and a value that waits is then ignored.
- **A value with no quote at all** marks no field: nothing in the source backs it, so it waits apart, for the page to list it (Magic Fill's "Proposals without proof"). Applied, it gets the usual mark. A quote given and not found still marks its field. With `entity.evidence: false` no quote is asked, so such a value waits marked, as any value no quote proves, and its mark says that no quote was asked.
- **A value the field already holds** is `unchanged`: the form holds the same data at every path the write would reach, as the record's or the operator's own value, so nothing is written, marked or undone, and `replaces` stays `false`. Once the field holds something else, a later answer's same value is a proposal like any other. A value the AI wrote earlier in the session is still the AI's, and waits to be reviewed; a field whose type converts its whole value as it stores it (an accessor's `set`) is never compared, so its value would replace.
- **A save ends the session.** With a `target` that has `onSaved`, as the detail's context, a save of the record ends it: a call under way stops and its answer is dropped, the marks and the memory of what to undo go, and the values stay as they are, since they belong to the record now. `close()` ends it by hand.
- **A session in a draft.** `snapshot()` gives the session as data to store with the form's values, and `resume()` takes it back once the values are restored, as Magic Fill does with the page's draft (`draft.part()` of the [detail's context](/uikit/detail#how-to-read-the-detail-from-a-component-inside-it)). What comes back is read as outside data, on the form as it is then: a field the form no longer has there is left out, a write outside a field's own paths is never undone, and a field that no longer holds what the AI wrote is the operator's. The records found for a field come back with it, with the records to pick inside its items; a field whose records cannot be read comes back without them, and its value is never written. A write whose earlier value JSON cannot carry, such as a file or a date, is not kept: after a restore, nothing undoes that field.
- **A refusal is no error.** When the model refuses, `response` has `status: "refused"` and the model's text in `refusal`; when its answer did not have the shape asked, `result.readable` is `false` and every field is empty. Nothing is written, the session stays as it was, and `error` stays empty: show them from `response`.
- **Errors.** The call goes through `$mapoFetch`, so a session that ended leads to the login page, and a 403 also shows the "permission denied" message. `error.message` says what happened in the app's language, and how long to wait when the gateway says. An answer cut at its cap (`truncated`), and a prompt the model cannot read whole (`too-long`), have messages of their own, which suggest a shorter text or another model: trying again does not help.
- **A read-only form** is neither asked nor written: a `MapoDetail` with `readonly`, or with a `permissionModel` the user may not add or change. While the detail saves or deletes its record (`isBusy`), or loads it (`isLoading`), nothing is written: an answer that arrives then waits, marked, for Apply.
- **Labels** come from the `mapo.ai.fill.*` and `mapo.ai.errors.*` messages of `@mapomodule/i18n`, in English and Italian, with the shared `mapo.apply` and `mapo.restore`; an app overrides them as any `mapo.*` message.

The reference app has a scenario: `/ai/fill/new` and `/ai/fill/1` in `apps/example-e2e`, with sources for every outcome of the mock, its failures, and the app's rules in `server/plugins/`; `/ai/status` shows what `status` answers the account signed in (`admin`, `editor`, `writer` or `viewer`), and `/ai/keys` how the gateway chooses the key of a call ([Keys](#keys)), with the app's provider `example-keys`, which calls no model and names the key it got. With a local model, `/ai/ollama/new` fills the same article through [Ollama](#ollama), with Mapo's `ollama` or the app's own provider ([Your own provider](#your-own-provider)), and shows what happens while it happens: the steps of the browser and of the server and, through the app's provider, the prompt the gateway composed and the words of the model as they come. `/ai/ollama/blocks/new` does the same on a complex form: every field type, two custom ones registered with `defineFormField()`, a repeater of blocks with nine templates and repeaters inside them, and repeaters the backend describes too, each item shown with what the gateway made of its values. With a key of OpenAI or Anthropic in the dev server's environment, `/ai/cloud/new` and `/ai/cloud/blocks/new` fill the same two forms with [OpenAI](#openai) or [Anthropic](#anthropic), and say what each call took: the time, the tokens, the prompt cache's share, the model that answered and an estimate of the cost. The pages that fill a form also read a file into their source ([Read a file](#read-a-file)): yours, or one of the samples in `public/ai-files/` (Markdown, a web page, CSV, Excel and a calendar event). The app's own reader of calendar events and its `mapo-ai:read` hook, which takes the lines that start with "Internal:" out of every file, are in `server/plugins/mapo-ai-readers.ts`.

## Read a file

`POST /_mapo/ai/read` reads a file the operator gives into the parts of a source: the text `run` takes. The page sends one file; the gateway reads it with the reader of its format and answers its text, which the page shows, and sends to `run` when the operator asks. Reading a file calls no AI, and the gateway keeps nothing of it.

| Format   | Extensions                | Reader     | What `run` gets                                                                                                                                                                                                                                               |
| -------- | ------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text     | `.txt`                    | `text`     | The text as the file writes it                                                                                                                                                                                                                                |
| Markdown | `.md`, `.markdown`        | `markdown` | The text, with its marks                                                                                                                                                                                                                                      |
| JSON     | `.json`                   | `json`     | The text as the file writes it, every digit of a number included; a damaged file is `failed`                                                                                                                                                                  |
| HTML     | `.html`, `.htm`, `.xhtml` | `html`     | The text a person reads on the page, in Markdown, under its title and address: headings, lists, quotes, bold, italic, links, tables; its main content only, if it marks one. Its structured data, in a second part. Scripts, styles, menus and forms stay out |
| CSV      | `.csv`, `.tsv`            | `csv`      | The sheet whole, as a Markdown table, its first row the header                                                                                                                                                                                                |
| Excel    | `.xlsx`                   | `xlsx`     | Each sheet with something in it, whole, as a Markdown table under a heading with the sheet's name                                                                                                                                                             |
| PDF      | `.pdf`                    | `pdf`      | Its text, page by page, each page under a line `[Page N]`; a line a header or a footer repeats, once; a table's row on a line; its links as Markdown links. Never its metadata or its images                                                                  |

- **Which reader.** A file goes to the reader of its name's extension, and only when no reader takes the extension, or the name has none, to the reader of its media type: a `.csv` that Windows declares as `application/vnd.ms-excel` is read as CSV.
- **The text.** A file that is neither UTF-8 nor UTF-16 with its byte order mark is read as Windows-1252, as the spreadsheets and the editors of Western Europe write it; an HTML page in the encoding its media type names (`text/html; charset=…`), else its `<meta charset>`. A file with NUL characters, such as a binary one, is no text: it is `failed`.
- **Sheets.** A row goes on a line, its cells between `|`, so the AI reads which column a value is in; rows and columns with nothing in them go. A quote is searched without the cells' borders, so one that takes several cells of a row is found whether the AI copies the `|` or not ([Verification](#verification)). A CSV's delimiter is the one a first line `sep=;` names, or the first of tab, `;`, `|` and `,` that splits the first rows, so a CSV that writes decimals with a comma reads with `;`. A cell of a workbook gives its value, not its format: a date as `2026-03-02`, with its time when it has one, a number with up to 15 significant digits (`25%` is `0.25`), a formula the value the spreadsheet computed. Hidden sheets and rows are read like the others, and every sheet counts toward the length of the text. The old `.xls` is not read. A workbook is `failed` before the reader reads it when its XML unzips into more than 20 MB, counted as it unzips, when a part unzips into more than its ZIP declares, when its sheets hold more than 2 million cells, counting the empty ones up to the last row and column of each, or when it has more than 10,000 parts.
- **Web pages.** The HTML reader is no browser: it applies no CSS, so what a style hides is read, and it runs no script, so a page whose text a script writes gives its structured data alone, or nothing.
  - **The main content.** When the page marks it, with one `<main>` (or one element whose `role` is `main`) or, without one, one `<article>`, only that is read: the header, the sidebars and the footer around it stay out. A page that marks none, or more than one, is read whole, and so is one whose main content holds no text. Lists and quotes nested deeper than 16 are written as the 16th, and a page whose text would pass 5,000,000 characters is `failed`.
  - **The title and the address** start the text: `Page title:` from `<title>`, else `og:title`; `Page URL:`, the address of the link it was read from, else the one the page gives itself (`<link rel="canonical">`, else `og:url`), when it is the web's. So a field for a link can be filled, and its quote found. Relative links are read against the page's `<base>`, or that address; without either they keep their words only.
  - **The structured data** the page writes for search engines goes in a second part, named `Structured data of` and the file's name: each node of its JSON-LD as lines `path: value` (`location.name: Museo della Scienza`, the items of a list one after the other), then Open Graph's properties (and the `article:`, `book:` and `profile:` ones) but its media, the description and the author. The context, ids, actions, breadcrumbs and images stay out, and so does a value longer than 1,000 characters, which the text holds already; past 10,000 characters the rest is left out. It may say what the text does not, or no longer does: the AI reads both, and a value it quotes from there is verified there.
- **PDFs.** pdf.js reads them, through `unpdf`, closed: no code of the PDF runs, no font is loaded, nothing goes on the network. A page starts with a line `[Page 3]`, so the AI knows where a paragraph is and a quote's mark says the page. A line among the first or the last two of at least three pages, and of half the pages, as a header or a footer, stays only on the first page it is on. A page's number does not tell such lines apart ("Page 2 of 9", "Pagina 3", "2/9", a number alone), so the footers go; any other number does, so "Day 2" or "Total: 340" stays on its page. A page's links follow its text as `[label](address)`, the words under the link its label, and a link to a medium is a candidate of the source ([The media of a source](#the-media-of-a-source)). Mapo reads no metadata (title, author) and no image a PDF holds.
  - **A page without text**, as a scanned one, is not read: the answer says how many (`pagesUnread`), and the panel shows it. A PDF whose every page has none is `empty`, with `reason: "scanned"`: Mapo transcribes no scan, and an app that needs it registers a reader of its own.
  - **A PDF with a password** is `failed`, with `reason: "protected"`, and so is one that opens without a password and guards only its permissions: its content stays behind the encryption.
  - **The limits**: a PDF of more pages than `limits.maxPdfPages` (500) is `too-long` with `reason: "pages"` before a page is read; its reading stops past `limits.pdfSeconds` (30), looked at before each page and after its text (`reason: "time"`), and as soon as its text is past `limits.maxSourceChars`.
- **Other formats.** Mapo has no reader for images or Word documents: such a file is `unsupported`, unless the app registers a reader for it ([Replace or add a reader](#replace-or-add-a-reader)).
- **Whole or not at all.** A file whose text is longer than `limits.maxSourceChars` is `too-long`: a source goes to `run` whole, never cut. The file itself may have up to `limits.maxFileBytes` bytes, 10 MB by default ([Limits](#limits)).

### Send a file

`useMapoAiRead()`, auto-imported in the app's components, sends a file to `read`. Its parts go to `run` as they are, each named after the file:

```ts
const { read } = useMapoAiRead();
const answer = await read(file); // a File, from an <input type="file">
if (answer.status === "read") await ai?.fill(answer.parts); // ai: useMapoAiFill()
```

`read(file, options?)` posts the file with `$mapoFetch`, as the field `file` of a form (`multipart/form-data`), and reads the answer as outside data; `options.name` names a `Blob` that has none, and `options.signal` stops waiting. It rejects with the error of the call (`$fetch`'s, with the HTTP status in `statusCode`), and with a `MapoAiReadAnswerError` (its `name`) for an answer it cannot read. A page that lets the operator edit the text before sending it sends the text instead: `fill(text)`.

### What read answers

| `status`      | What it means                                                                                                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read`        | `parts`, the source as `run` takes it, each part named after the file; `reader`, the reader's id; `media`, the media it refers to; for a PDF, `pagesUnread`, its pages without text     |
| `unsupported` | No reader takes the file's format, or the app has turned its reader off                                                                                                                 |
| `empty`       | The reader found no text in the file; `reason: "scanned"` for a PDF whose pages have none                                                                                               |
| `too-long`    | The file's text has `chars` characters, more than `run` takes; for a PDF, `reason: "pages"` past `maxPdfPages`, `"time"` past `pdfSeconds`                                              |
| `failed`      | The reader could not read the file: damaged, not the format its name says, or locked; `reason: "protected"` for a PDF with a password. The server's log says why, never the file's name |

```json
{
  "status": "read",
  "reader": "csv",
  "parts": [
    {
      "kind": "text",
      "text": "| Title | Status |\n| --- | --- |\n| Ten years of open data | In review |",
      "name": "articles.csv"
    }
  ]
}
```

These are answers, not errors, so a page that reads several files goes on with the others. The errors are the request's: 401 without a session; 403 for a user the app keeps out, or a request from another site; 502 when the backend cannot say who is signed in; 415 for a body that is no form; 413 for a file larger than `limits.maxFileBytes`, or any file when it is `0`; 400 for a form with no file, or more than one. `status` lists the formats the gateway reads (`readers`), from which a page builds the `accept` of its file input, and the largest file (`limits.maxFileBytes`).

### Replace or add a reader

Every way of reading can be replaced by the app. In a Nitro plugin, `registerMapoAiReader()`, auto-imported in the server's code, registers a reader: with the id of one of Mapo's (`text`, `markdown`, `json`, `html`, `csv`, `xlsx`, `pdf`) it takes that reader's place, and with an id of its own it adds a format. The app's readers come before Mapo's, so one that lists an extension of Mapo's reads it.

```ts
// server/plugins/mapo-ai-readers.ts
export default defineNitroPlugin(() => {
  registerMapoAiReader({
    id: "ics",
    label: "Calendar event",
    extensions: ["ics"],
    types: ["text/calendar"],
    read(file) {
      const text = eventText(new TextDecoder().decode(file.bytes)); // the app's own
      return text ? [{ kind: "text", text, name: file.name }] : [];
    },
  });
});
```

| Member               | What it is                                                                                                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                 | Lowercase letters, digits and `-`, starting with a letter                                                                                                                                                                                                                       |
| `label`              | Its name for people, in `status`                                                                                                                                                                                                                                                |
| `extensions`         | The extensions it reads, without the dot                                                                                                                                                                                                                                        |
| `types`              | The media types it reads, for a file whose extension no reader lists, or that has none                                                                                                                                                                                          |
| `read(file, limits)` | Reads the file (`name`, `type`, `bytes`) into text parts, `{ kind: "text", text, name? }`, or into `{ parts, media }`; it throws when it cannot read the file, and gives no part for a file with no text. `limits` (`maxChars`, `maxPdfPages`, `pdfSeconds`) lets it stop early |

The gateway reads what a reader returns as outside data, as it reads a provider's answer: an entry that is no text part is left out, a text is trimmed and a blank one goes, a part's name is cut to 200 characters, and a reader that throws, or leaves more parts than the 20 `run` takes, makes the file `failed`. Registering an id twice throws, and so does a reader that is none: an id that is not a reader's, no `read()`, or no extension and no media type.

### Touch up what is read

The `mapo-ai:read` hook runs for every file, and every page ([Read a web page](#read-a-web-page)), a reader has read, after its reader, Mapo's or the app's: through `context.parts` it changes a part's text, removes parts or adds some. A file no reader takes (`unsupported`) never reaches it.

```ts
// server/plugins/mapo-ai-readers.ts
export default defineNitroPlugin((nitroApp) => {
  // The editors' internal notes stay out of the AI.
  nitroApp.hooks.hook("mapo-ai:read", (context) => {
    for (const part of context.parts) {
      part.text = part.text
        .split("\n")
        .filter((line) => !/^\s*internal:/i.test(line))
        .join("\n");
    }
  });
});
```

The hook runs with:

| Field           | What it holds                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `event`         | The request                                                                                     |
| `user`, `admin` | Who sent the file, as the gateway reads them (`MapoAiUser`), and whether they administer the AI |
| `file`          | Its `name`, `type` and `size` in bytes, never its content; a page's `url`                       |
| `reader`        | The id of the reader that read it                                                               |
| `parts`         | What the reader read, `{ kind: "text", text, name? }`: change a text, remove parts or add some  |
| `media`         | The media found, the reader's then the text's addresses: take one away or add one               |

`file` and `user` are read-only. A hook that throws makes the file `failed`; what the hooks leave is read as a reader's, and measured against `limits.maxSourceChars`. The hook sees files and pages only: a text the page sends to `run` itself, such as a pasted one, never goes through it, so it is no boundary for what reaches a provider. The `mapo-ai:source` hook is ([Touch up the source](#touch-up-the-source)).

### Turn a format off

`readers` turns a reader off by its id, Mapo's or the app's, without code:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      readers: { xlsx: false },
    },
  },
});
```

A file of a format that is off is `unsupported`, even when its media type names a reader that is on, and `status` does not list the reader. Every reader of Mapo has its place in the runtime config, so the environment turns one off when the server starts: `NUXT_MAPO_AI_READERS_XLSX=false`. A reader of the app's has its place once `readers` names it (`ics: true`). A value that is neither `true` nor `false` turns the reader off, and the build warns about it.

## Read a web page

`POST /_mapo/ai/read/link` reads the page of a link into the parts of a source, as `read` reads a file. The gateway fetches the page from the app's server, as a stranger would, and the reader of its format reads it: a web page the HTML reader, with its main content, its title and address on top and its structured data apart ([Read a file](#read-a-file)); a link to a CSV, JSON, Markdown, Excel or PDF file that format's reader, by the page's media type or its extension. Reading a page calls no AI, and the gateway keeps nothing of it.

Links are on wherever `mapo.ai` is. An app that does not want its server to fetch pages turns them off ([Turn links off](#turn-links-off)).

### Send a link

`useMapoAiRead()`, auto-imported in the app's components, sends a link to `read/link`. Its parts go to `run` as they are, each named after the page's host and path:

```ts
const { readLink } = useMapoAiRead();
const answer = await readLink("https://museo.example/eventi/notte");
if (answer.status === "read") await ai?.fill(answer.parts); // ai: useMapoAiFill()
```

`readLink(url, options?)` posts `{ url }` with `$mapoFetch` and reads the answer as outside data; `options.signal` stops waiting. It rejects with the error of the call, and with a `MapoAiReadAnswerError` for an answer it cannot read. Magic Fill's panel has a field for links, next to the files, where `status.links` is `true` ([Magic Fill](/howto/magic-fill)).

### What read/link answers

| `status`      | What it means                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read`        | `parts`, the source as `run` takes it, each named after the page's host and path; `url`, the page's address after its redirects; `reader`           |
| `unsupported` | No reader takes the page's format, or the app has turned it off; `empty`, `too-long` and `failed` too say what they say of a file                   |
| `off`         | The app reads no link                                                                                                                               |
| `blocked`     | The gateway refused the link, or one of its redirects, before it asked for the page; `reason`: `scheme`, `credentials`, `port`, `address`, `denied` |
| `unreachable` | The page could not be reached; `reason`: `dns`, `connection`, `tls`, `timeout`, `redirects`                                                         |
| `http-error`  | The page's server answered an error: `httpStatus`                                                                                                   |
| `too-large`   | The page has more bytes than `maxBytes`, `limits.maxFileBytes`, compressed or not                                                                   |

These are answers, not errors. The errors are the request's: 401 without a session; 403 for a user the app keeps out, or a request from another site; 502 when the backend cannot say who is signed in; 415 for a body that is no JSON; 400 for one with no `url`, or a `url` longer than 2048 characters; 429, with `Retry-After`, past `limits.linksPerUserPerMinute` ([Limits](#limits)).

### What the gateway refuses

The app's server sees what a visitor of the web does not: itself, its private network, its cloud's metadata. So the gateway refuses:

- **Before any connection**: an address that is not `http:` or `https:`; one with a user or a password; a port other than 80 and 443, unless `web.allow` opens it for the host; a host of `web.deny`; an address written in the link that no page of the web has, however it is written (`http://10.0.0.1/`, `http://[::1]/`, `http://2130706433/`).
- **When the connection opens**: a host whose name leads to any such address. The addresses are checked by the lookup the connection itself uses, so the address checked is the address connected to: a name that gives a public address to a check and a private one to the connection never reaches the private one. A name with one such address among others is refused whole. Names are asked of DNS, as the web sees them, never of the server's hosts file: a name only `/etc/hosts` knows is not found, unless `web.allow` opens it.
- **At every redirect**: the same checks again, and the sixth redirect is never followed. A redirect reaches a host `web.allow` opens only from that same host: a page elsewhere never leads into it.

The addresses no page of the web has are those of IANA's registries of special-purpose addresses: this network, private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), shared ones (`100.64.0.0/10`), loopback, link-local (`169.254.0.0/16`, where clouds serve their metadata, and `fe80::/10`), documentation, benchmarking, multicast and the reserved ranges. An IPv4 address written as IPv6 counts as itself, and so does one inside NAT64's prefix.

The request is a `GET` with no cookie, no `Authorization` and no `Referer`: the page sees a stranger, never the operator's session. It names its client as `web.userAgent`, asks for the page in the operator's languages (their browser's `Accept-Language`) and takes it zipped (gzip, deflate, Brotli). A page larger than `limits.maxFileBytes` is `too-large`, whether its server says so first, sends more, or sends what unzips into more; the whole read, redirects included, has `web.timeout` seconds. Mapo's lines in the server's log name the host of a link refused or not fetched, never its path or its query, which may hold a token; an app's fetcher that throws is logged with its own message, cut to 300 characters.

### Open or close hosts

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      web: {
        allow: ["wiki.intranet.example", "localhost:3000"],
        deny: ["*.ads.example"],
      },
    },
  },
});
```

| Option      | What it does                                                                                                                                                                                                                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `allow`     | Hosts the gateway reads although they lead to an address no page of the web has: a host of the app's intranet, or its own in development. `"localhost:3000"` opens that port too; `"*.intranet.example"` opens the subdomains, not `intranet.example` itself. An opened host's addresses are not checked |
| `deny`      | Hosts never read, `"*.example.org"` for the subdomains; `deny` wins over `allow`, and `"*"` keeps out every host, so links are off. A backend that trusts the requests of the app's server by their address belongs here: the gateway sends no cookie, but its address is the server's                   |
| `userAgent` | What the requests name as their client: `Mozilla/5.0 (compatible; MapoAI/1.0)` unless set; one line, up to 200 characters                                                                                                                                                                                |
| `timeout`   | The seconds a page may take, its redirects included: 20 unless set, up to 120                                                                                                                                                                                                                            |

`mediaTimeout` gives a source's medium its own time, its redirects included: 120 seconds unless set, up to 600, since a video of 100 MB takes longer than a page ([Fetch a medium](#fetch-a-medium)); the rules and the user agent are those of links.

A host is written as the address of a page writes it, without a scheme or a path: `example.org`, `[::1]:8080`; a final dot changes nothing, `example.org.` is `example.org`. A host of `deny` with a port keeps out that port only, one without a port every port. A host of `allow` that cannot be read is left out, and `"*"` there too, since it would open every host; a `deny` that cannot be read whole keeps out every host. The build warns about each.

### Turn links off

`readers: { link: false }` turns links off, and so does `NUXT_MAPO_AI_READERS_LINK=false` in the server's environment, when it starts; so do `limits.linksPerUserPerMinute: 0`, `limits.maxFileBytes: 0` and `web.deny: ["*"]`. Then `status.links` is `false`, Magic Fill shows no field for links, and `read/link` answers `off`. `link` is the id of links, not a reader's: `registerMapoAiReader()` refuses it.

### Fetch the pages yourself

In a Nitro plugin, `registerMapoAiFetcher()`, auto-imported in the server's code, puts the app's way of fetching pages in place of Mapo's: through a service that renders the pages a script writes, with a sign-in of the app's own, or through the proxy a server reaches the web with.

```ts
// server/plugins/mapo-ai-fetcher.ts
export default defineNitroPlugin(() => {
  registerMapoAiFetcher({
    label: "Renderer",
    async fetch({ url, maxBytes, signal }) {
      const response = await fetch(
        `https://renderer.internal/render?url=${encodeURIComponent(url)}`,
        { signal },
      );
      if (!response.ok)
        return { status: "http-error", httpStatus: response.status };
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > maxBytes) return { status: "too-large" };
      return { url, type: "text/html", bytes };
    },
  });
});
```

`fetch(request)` gets the link's `url`, checked already (its scheme, a user or a password, its port, `web.deny`), `maxBytes`, a `signal` that stops at `web.timeout` or when the operator goes away, and the operator's `languages`. It answers the page, `{ url, type, bytes }`, its address after its redirects, its media type and its bytes, unzipped; or why there is none, as Mapo's does: `{ status: "blocked", reason }`, `{ status: "unreachable", reason }`, `{ status: "http-error", httpStatus }`, `{ status: "too-large" }`. A fetcher that throws makes the link `unreachable`. What it answers is outside data: a page with more bytes than `maxBytes` is `too-large`, and an address that is not the web's gives way to the link's. **The app's fetcher replaces Mapo's guard of the network**: the addresses a host leads to, and the redirects, are its own to check. Registering a second fetcher throws.

The `mapo-ai:read` hook runs for a page as for a file, and its `file.url` is the page's address ([Touch up what is read](#touch-up-what-is-read)).

### What a page cannot give

- **Pages a script writes.** The gateway reads what the page's server sends, as a browser's "view source" shows it: a page whose text a script writes in the browser gives its structured data, which such pages often keep for search engines, or nothing (`empty`).
- **Pages for someone.** A page behind a sign-in, a cookie wall or a check for robots gives what it shows a stranger, often an error (`http-error`).
- **The server it runs on.** Mapo's fetcher uses Node's network: a Node server, which `nuxt build` makes by default, and serverless functions that run Node. Where Node's `http`, `dns` and `net` are missing, as on an edge runtime, a page is `unreachable` and the log says why: register a fetcher of the app's there, as on a server that reaches the web only through a proxy.
- **The address goes to the AI.** The text of a page starts with its address (`Page URL:`), query included, so a field for a link can be filled and verified.

## Search the web

`POST /_mapo/ai/search` finds the pages of a record on the web: the model of a provider that searches gets the words the operator searches for, the values the record holds and what it still lacks, searches those words first, writes its own queries, searches with the provider's web search and proposes the pages about this very record, each with why. The gateway reads none of them and writes nothing: the operator picks the pages, which are then read as links ([Read a web page](#read-a-web-page)), and Magic Fill extracts from them as from any source, with every quote verified against the text Mapo read.

It is off unless the app turns it on, since every search is billed by the provider and the record's values leave the server:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      providers: { anthropic: {}, openai: {} },
      search: true, // or "pages": only on the pages that ask for it
    },
  },
});
```

- `search: true` turns it on wherever Magic Fill is; `"pages"` lets the gateway answer, and Magic Fill offers it only on the pages that ask for it, with `definePageMeta({ magicFill: { search: true } })`. The page's meta says where Magic Fill offers Find, and is no gate: the gateway cannot tell the page that calls, and answers a search from any page of a user who may use the AI. `NUXT_MAPO_AI_SEARCH` changes it when the server starts (`true`, `false`, `pages`). A value that cannot be read leaves it off.
- The AI's admins can turn it off for everyone, and back to the app's choice, never on where the app leaves it off ([How the AI works](#how-the-ai-works)).
- It is off with links off (`readers: { link: false }`, `web.deny: ["*"]`), since no page found could be read, and when `limits.searchesPerCall`, `limits.findsPerUserPerMinute` or `limits.pagesPerFind` is `0`.
- The providers that search are `openai` (OpenAI's `web_search`), `anthropic` (Anthropic's web search) and the mock, which searches its fixtures; an app's provider searches when it declares it ([Your own provider](#your-own-provider)). `ollama` and `openai-compatible` do not. `status` says which do (`search: true` on a provider) and where the search is on (`search`).

**What leaves the server.** The request names the record's entity, described as for `run`, and the form's values. The gateway keeps only the values the AI may see, never a secret, an exclusion or a value the AI leaves alone, and only simple ones, each as a line `Label: value`: texts, numbers, dates, choices by their label, rich text without its tags, at most 300 characters each and 4000 in all. Relations, media and lists stay out. That text goes through the app's [`mapo-ai:source`](#touch-up-the-source) hooks (with `task: "search"`), which can take out what must never reach a provider, and the provider's search engine gets the queries the model writes from it. What the record still lacks goes too, by name and description, and so do the operator's words, hint and site, as they are written: the hooks see the record only. The app's instructions, the admins' and the `mapo-ai:prompt` hooks are written for filling a form and stay out of a search: the model reads Mapo's rules of the search, which tell it to propose only pages its searches returned and only about this very record.

### Send a search

```ts
const answer = await $fetch("/_mapo/ai/search", {
  method: "POST",
  body: {
    entity, // the record's entity, described as for run
    record: { title: "Autumn festival", place: "" },
    query: "Autumn festival Lakeside", // optional: the words to search for
    instructions: "The 2026 edition",
    site: "comune.example", // optional: only this site and its subdomains
  },
});
```

| Key            | What it holds                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| `entity`       | The record's entity, as for `run`: its two descriptions, `exclude`, `label`, `description`, `model`          |
| `record`       | The form's values, by its keys, as it holds them now                                                         |
| `query`        | The words to search for, at most 300 characters: searched first, the record's values telling namesakes apart |
| `instructions` | The operator's hint, up to `limits.maxInstructionsChars`                                                     |
| `site`         | Only this site: a host name (`comune.example`), its subdomains included; an address's host is read from it   |
| `language`     | The language the record is written in                                                                        |
| `provider`     | `{ id?, model? }` among the providers that search; the default otherwise, which must search                  |
| `existing`     | The record exists: the permission asked is `change_` on the entity's `model`, else `add_`                    |

**What it answers.** `MapoAiSearchResponse`: `status: "found"` with `pages`, at most `limits.pagesPerFind` (8 by default, 20 at most), the most useful first, each `{ url, title?, date?, why? }`, and `queries`, what the model searched with; or `status: "refused"` with the model's `refusal`. Both carry the `provider` and model that answered, `prompt` (the version of the rules of the search) and `usage`, with `searches`, the searches the provider bills. A page is kept only when the provider's search returned it, on a host the link reader would read (not kept out by `web.deny`, a web port, no credentials) and, with a `site`, on that site; an address with another `#…` or with `utm_…` parameters, as OpenAI's citations carry, is the same page; the title and the date are the search's, `why` is the model's words, cut to 300 characters. When the model's answer names no list, as an unreadable one, the pages are the search's own, in its order, without `why`. `title` and `why` come from the web and the model: show them as text, never as HTML, and the address as a link, as both providers ask.

| Status        | Why                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400           | A body that is not a search, an entity without a description, a site that is no host name, words longer than 300 characters                                   |
| 403           | The search off (`data.reason: "search-off"`), a provider that does not search (`no-search`), a provider or model not enabled, the permission, a site kept out |
| 413           | Instructions longer than `limits.maxInstructionsChars`                                                                                                        |
| 422           | Nothing to search for: no words, no value of the record the search tells, and no hint                                                                         |
| 429           | Past `limits.findsPerUserPerMinute`, with `Retry-After`                                                                                                       |
| 500           | A `mapo-ai:source` hook threw                                                                                                                                 |
| 502, 503, 504 | The provider failed, was busy or took too long, as for `run` ([Errors of run](#errors-of-run))                                                                |

In Magic Fill, the panel's Find, first in the panel, sends the operator's words and this request for the record on screen, lists the pages unticked, each with a Preview of its text, read by `read/link` without the AI, and gives the ticked ones to its web pages, a page previewed without reading it again ([How-to: Magic Fill](/howto/magic-fill#the-panel)). A page of the app sends it with `useMapoAiSearch().find()`, the request built from a form by `mapoAiSearchRequest()`, both auto-imported ([API](/modules/api#usemapoaisearch)).

Every call that reaches the provider is audited with its searches, never a query, a page or a value ([The audit](#the-audit)). The searches are billed by the provider on top of the tokens (both OpenAI and Anthropic charge 10 USD per 1,000 at the time of writing); the usage counts them, and prices them where the app gives `search` in `prices` ([Usage](#usage)).

## Write a record's texts

`POST /_mapo/ai/run` with `task: "write"` writes the texts of one record as the operator asks: a description, an excerpt, a title. The model writes in its own words from its material, the operator's request, the record's values the AI may see and the source (a text, files, links, the pages Find picked), and lists every fact a text states with its source. Nothing goes into the form by itself: Magic Fill shows each text for the operator to apply.

It is off until the app turns it on, with `write: true` in `mapo.ai` or `NUXT_MAPO_AI_WRITE=true` in the server's environment. The AI's admins can turn it off for everyone, never on ([How the AI works](#how-the-ai-works)), and it stays off when the app takes no instructions from the operator (`limits.maxInstructionsChars: 0`), since the request says what to write. `status` says `write: true` where it is on.

```ts
const answer = await $fetch("/_mapo/ai/run", {
  method: "POST",
  body: {
    task: "write",
    entity, // as for fill: the two descriptions, label, model
    instructions: "Three short paragraphs for families; a two-line excerpt.",
    parts: [], // the source, as for fill; it may be empty
    write: {
      fields: ["excerpt", "body", "cover"],
      record: { title: "Night of the planets", starts: "2026-10-02" },
      search: true, // optional: the model may search the web in the call
    },
  },
});
```

| Key                                                  | What it holds                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `instructions`                                       | The operator's request, what to write: required, up to `limits.maxInstructionsChars`                                                                                                                                                                                                                                                          |
| `write.fields`                                       | What to write, by key: texts of one value (a line, a long text, rich text) and media fields. Any other one, or one the AI may not see, is left out                                                                                                                                                                                            |
| `write.record`                                       | The form's values, in the language the form shows. The gateway sends the model those of the fields the AI may see as the part "Record" of the material (see below): the `mapo-ai:source` hooks see it, and "What I send to the AI" lists it. Left out, the record stays at home                                                               |
| `write.search`                                       | The model may search the web in the call, where the search is on and its provider searches ([Search the web](#search-the-web)); the pages its search returned come back as `sources`. Magic Fill asks it only when the operator ticks Also search the web, off at first, since a call that searches gives up the provider's structured output |
| `parts`, `media`, `language`, `provider`, `existing` | As for `fill`                                                                                                                                                                                                                                                                                                                                 |

`ai: { write: false }` on a descriptor, or `x-mapo-ai` with `write: false` in the backend's schema, keeps a text out of `write`; Extract may still fill it ([Guide a field](#guide-a-field)).

**The record the model reads.** The part "Record" holds the values the form has now, one field per entry ("Label: value"), for the fields the AI may see: a text whole up to 4000 characters, rich text as Markdown with its paragraphs, headings and lists, a choice by its label, a related record by its name where the request lists the relation's records (`relationChoices`), any other simple value as the operator reads it; media and lists stay out. A translatable or `synci18n` field goes in the language the form shows. The part fits in what `maxSourceChars` leaves once the other parts are counted, and a value cut to fit says so in the text (`[cut: 4000 of 9500 characters]`). The prompt tells the model what the part is: a field it is asked to write that already holds a text there is the text to rewrite.

**How the model is asked.** The rules of `write` are an editor's: write for the people who read the site, in the voice the request and the app's rules ask for, each field for its own job (a title names the subject, a summary sums it up, a body tells it in full), never padding, never a placeholder, no clichés or empty praise, bold on a few words at most. Each field is described for a writer, never with an extraction's "leave it empty": what it is for, a length to aim at below its most (a long text, unless the request says one, several paragraphs of about 250 to 500 words), and its language, the form's for a translatable text, the request's otherwise. A field's `ai.writeHint` takes the place of its `hint` here, so a hint written for Extract ("in the source's own words") never reaches a writer ([Guide a field](#guide-a-field)). Rich text may have headings, `## ` and `### `, which become `h2` and `h3`, the editor's own; a line all in bold is a paragraph of its own. A text shorter than its field needs is kept, with `tooShort`, as a text too long is.

**What it answers.** `result.fields`, by key: `written` with the text (`value`: rich text as HTML, a medium of the source as its placeholder, with `media: true`), its `facts` and its `checks`; for a media field, `filled` with a medium of the source (`media: true`) or `library` with the `words` to search the app's media library for; `empty`, or `discarded` with its `reason`. With a search, `sources` lists the pages it returned that the link reader would read. The facts are those a reader could check (numbers, dates, times, prices, addresses, contacts, quotations): the model lists each once with the fields whose texts state it, and the answer gives it under each of them. A citation a provider writes into a text as it searches leaves the text, and becomes a fact from the search when its page was returned. Each fact is `{ fact, source, quote?, url?, verified, at? }`:

| `source`    | Verified when                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `material`  | Its `quote` stands in the material: the request (as the part "Request"), the record ("Record") or the source; `at` says where |
| `search`    | Its `url` is a page the call's web search returned                                                                            |
| `knowledge` | Never: what the model says it knows, with an address only when it is sure of one (`url`)                                      |

The `checks` change nothing; they tell the operator what to look at:

| Check          | What it holds                                                                                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unsourced`    | Numbers and links no fact backs and no material gives (a fact from the material backs them only when its quote is found); ranges, times, dates read as a reader; a link to a page the call's search returned is given |
| `tooLong`      | `{ chars, max }`: the text is longer than its field takes; it is kept, for the operator to shorten                                                                                                                    |
| `tooShort`     | `{ chars, min }`: the text is shorter than its field needs; it is kept, for the operator to extend                                                                                                                    |
| `placeholders` | What a text should never hold: `[Name]`, `{{date}}`, "Lorem ipsum", TBD, XXXX                                                                                                                                         |
| `copied`       | Passages of 25 words (of three letters or more) the same as a part, `{ words, part }`                                                                                                                                 |

**From the browser.** Magic Fill's Write tab sends it ([How-to: Write texts](/howto/magic-fill#write-texts)). A detail extension of the app's calls `useMapoAiFill()` with `write`: the texts come back as values that wait, never verified, each field of the session with its facts and checks (`written`), and Apply, Restore and Undo all work as for any value. A media field the AI gave words for the library waits too: its value is the reference `MAPO_AI_LIBRARY_REF` (`M9999`, which no medium Magic Fill sends has: it numbers the media of a call from `M1`, 100 at most), its words are `written.library`, and the medium the operator picks in the library takes the reference's place through `options.media`, as a medium of a source does; Magic Fill does it ([In Magic Fill](#in-magic-fill)).

```ts
const ai = useMapoAiFill(detail);
await ai.fill(parts, {
  instructions: "A two-line excerpt for families.",
  write: { fields: ["excerpt"], record: true },
});
```

Without a UI, `runMapoAiWrite()` of `@mapomodule/ai/runtime/shared/write` does the round trip with the `post` it is given, and writes nothing; `mapoAiWriteRequest()`, `readMapoAiWriteResponse()`, `previewMapoAiWrite()` and `mapoAiWritableFields()`, the fields `write` may write, are there too.

No check proves a sentence true ("the oldest theatre of the city"): the operator reads each text before applying it. A 400 answers a request without `instructions`, a 403 with `data.reason: "write-off"` a call where writing is off, and a 422 a request that names no field the AI may write; the others are those of `fill` ([Errors of run](#errors-of-run)). The audit keeps `task: "write"`. Mapo does not mark in the record that the AI wrote a text: an app that must tell its readers keeps it in a field of its own.

## The media of a source

A source refers to media: the images, videos and sounds a page shows, the addresses of a text that point to a photo, a video or a document. `read` and `read/link` give them with the text, as candidates for the media library: Mapo lists what the source refers to, and creates no medium.

### What counts as a medium

- **In a page**, an HTML file or a link's page, in its main content as its text is: an image (`<img>`), at the largest version its `srcset` or its `<picture>` offers, or its `data-src` on a page that loads images late, with its alternative text and the `<figcaption>` of its figure; a video or a sound (`<video>`, `<audio>` and their `<source>`, an MP4 or a WebM before the others). Then the media the page names for itself: Open Graph's image, with `og:image:alt`; its video or sound, when their type or their address says they are one (Open Graph's video is often a player's page); the `image`, `video` and `audio` of its JSON-LD.
- **In any text** a reader reads, a page's included: an address whose path ends with the extension of a medium. Images: `jpg`, `jpeg`, `png`, `gif`, `webp`, `avif`, `heic`, `heif`. Videos: `mp4`, `m4v`, `mov`, `webm`, `ogv`. Sounds: `mp3`, `m4a`, `aac`, `oga`, `ogg`, `opus`, `wav`, `flac`. Documents: `pdf`, `docx`, `xlsx`, `pptx`, `odt`, `ods`, `odp`, `rtf`. An address without one, as some CDNs write them (`…/photo-123?w=800`), stays a link.
- **Left out**: tracking pixels (an image declared 2 pixels or less on a side) and icons (32 or less on both); SVG images, which can run code; images written inside the page (`data:`, `blob:`); an image an HTML file names relative to nothing (no `<base>`, no canonical address); and the types the media library should not get from a source: programs, archives, images of other formats.

### What read gives

The media come after `parts`, each once, in the order the source shows them:

```json
{
  "status": "read",
  "reader": "html",
  "parts": [
    {
      "kind": "text",
      "text": "Page title: La notte dei pianeti\nPage URL: https://museo.example/notte\n\nLa cupola ![La cupola di notte](M1) si apre alle 21. Il [programma](https://museo.example/programma.pdf).",
      "name": "museo.example/notte"
    }
  ],
  "media": [
    {
      "ref": "M1",
      "url": "https://museo.example/img/cupola.jpg",
      "kind": "image",
      "alt": "La cupola di notte",
      "part": "museo.example/notte",
      "ticket": "eyJ2IjoxLCJ1Ijoi…"
    },
    {
      "ref": "M2",
      "url": "https://museo.example/programma.pdf",
      "kind": "document",
      "part": "museo.example/notte",
      "ticket": "eyJ2IjoxLCJ1Ijoi…"
    }
  ]
}
```

| Field     | What it holds                                                                                                     |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| `ref`     | Its reference, `M` and a number: where the text shows the medium, its place is marked with it, `![alt](M1)`       |
| `url`     | Its address, `http:` or `https:`, read against the page's address                                                 |
| `kind`    | `image`, `video`, `audio` or `document`, as the source says it: its tag, or its address's extension               |
| `type`    | The media type the source declares for it (`<source type>`, `og:image:type`), when it does                        |
| `alt`     | Its alternative text, as the source writes it                                                                     |
| `caption` | Its caption, as the source writes it (`<figcaption>`)                                                             |
| `part`    | The part of the source it was found in                                                                            |
| `ticket`  | Opaque: signed with the module's secret for the user who read the source, valid seven days, no use to anyone else |

A source gives `limits.mediaPerSource` media at most, 50 by default: the first it shows; `mediaLeftOut` says how many were left out, and their marks leave the text. Without a usable secret (`NUXT_MAPO_AI_SECRET`) the media get no ticket, and a source gives none. `media` is left out of the answer when there is none, and `mediaLeftOut` when none was left out. `alt` and `caption` are the source's words, never the AI's.

The AI reads the marks with the text, so it knows which paragraph an image belongs to. A quote is never searched in a mark: an image's alternative text is not the page's text, so it proves no value. A mark the model copies into a rich text field is left out.

### Find them with the app's code

A reader the app registers may return `{ parts, media }` instead of its parts alone, its text marking a medium's place with the medium's `ref`; a `ref` it leaves out, or that another medium has, gets one of the gateway's. The `mapo-ai:read` hook gets the media found in `context.media`, the reader's and then the addresses of the text: it takes one away (one the operator must not get), or adds one. What both give is read as outside data: a medium needs an address of the web and a kind, and the rest is text, cut to 300 characters. A mark's alternative text is cut to 300 characters too, so a longer one is still a mark: it leaves the text when its medium does, and no quote is searched in it.

### Give them to the AI

`run` takes the media of the source with a fill (`media` in [its body](#send-the-record-and-the-source)), as its parts mark them: for each, its `ref`, its `kind` and what the source says of it, as `read` gave them (`alt`, `caption`, `part`), and `name`, the name of its file. Never its address or its ticket: the model has no use for them, and the page keeps them. A request names each reference once, and 100 media at most; their texts are cut to 300 characters. They go to the model after the parts of the source, inside the source's marks, one line each.

```ts
const answer = await fetch<MapoAiRunResponse>("/_mapo/ai/run", {
  method: "POST",
  body: {
    task: "fill",
    entity: { fields: mapoAiFieldsSchema(fields), model: "article" },
    parts: [
      {
        kind: "text",
        text: "La cupola ![La cupola di notte](M1) si apre alle 21.",
      },
    ],
    media: [
      {
        ref: "M1",
        kind: "image",
        alt: "La cupola di notte",
        name: "cupola.jpg",
      },
    ],
  },
});
```

With media, a field of type `media`, `media-m2m` or `enhanced-media` that takes one of their kinds is asked too: a reference among the media of the kinds its `mime` takes (`image/*` an image, `video/*` a video, `audio/*` a sound, `application/*` or a document's type a document, every kind without one), one for `media` and `enhanced-media`, a list for `media-m2m`. Its answer is the reference, never verified, and an `enhanced-media` field gets no alternative text or caption from the AI: the page takes the medium's own, which are the source's words. A media field that takes none of their kinds, and any field a declaration calls a file (`file`, or `format: binary` in either schema), is left alone, as every media field is without media. Rich text may keep a medium's mark where the source shows it, which comes back as its placeholder ([Read the answer](#read-the-answer)), measured without it against the field's limits.

### In Magic Fill

Magic Fill gives the model the media of every source of a call under one list of references: the pasted text's, read through `read` as a text file so that its addresses of media count; each file's and each page's; and each file of the operator's that no reader takes and is a medium, an image, a video, a sound or a document such as a Word one, attached in the panel, checked through `media/check` as it is attached where `status.mediaFiles` says so. A PDF or a workbook the operator attaches is read as text, never offered as a medium. A medium two sources share, by its address, is listed once. What the AI picks waits for the operator, every time.

In the banner's preview, a value that names media lists them, each with its thumbnail, or its kind's icon, and what became of it:

| The medium says                    | What it means                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| In the library                     | The media library holds a medium from the same address: the value uses it, and nothing goes up. Upload anyway uploads it all the same |
| Checked: goes up with its value    | The gateway fetched it, checked it by its bytes and cleaned it; its size                                                              |
| Checked: you cannot add media      | The user may not add media to the library: Download saves the cleaned file                                                            |
| Uploaded                           | It went up in this session: every value that names it uses the same medium                                                            |
| Refused                            | The checks refused it, and say why ([What the checks refuse](#what-the-checks-refuse))                                                |
| Not fetched, Expired, Attach again | Its server failed; its ticket's seven days are over, so the source is read again; the operator's own file, after a reload             |

The library is asked first. Magic Fill searches it for the medium's file name, as uikit's media manager searches (`findMedia()`), and uses a medium whose description holds, as a line of its own, exactly `Source: ` and the medium's address: the line Magic Fill writes when it uploads one. A medium the library does not have, or that it holds without that line, is fetched, three at a time. A medium that could not be fetched, or whose ticket expired, is fetched again when its source, read again (its link removed and given again, its file attached again), gives it a new ticket; one the checks refused stays refused.

A media field's value is ticked from the start when its field is empty and shown, and its medium can be used: the library has it, or the user may upload it. Media go only where the form shows a media field or rich text: a value that names media for a field the form now shows otherwise is never written, and a placeholder the model writes into plain text stays text. A `media-m2m` value ticks its media one by one. Rich text that keeps media is ticked as any value, and its media go with it; Apply without images writes it without them. A list's items go with the media they name.

Apply selected, or Apply on a field, asks once, naming the media to upload and the folder, then uploads them one at a time, with the progress in the banner; pressed again before that is over, it waits for it, so no medium goes up twice. Each medium goes up:

- cleaned, as `media` or `media/check` gave it;
- with its title, its caption or else its alternative text or else its file's name, and its alternative text, as the source writes them, each cut to 200 characters at a word, what Camomilla's media keep;
- with `Source: ` and its address as the description, so that a later session finds it; the operator's own file has none;
- into the session's folder: `mediaFolder` at first, the root without it, or the folder the operator picks with Change.

A medium goes up once in a session, even when several values name it or two addresses give the same bytes; a value whose medium went up from another address takes the medium the library gave for that upload, its type and alternative text with it, and after a reload Magic Fill reads it again from the library by its id, and uploads it again when the library no longer has it, or when that id names another file. Then the value goes in with the library's media: a media field takes the medium as its field holds one; rich text takes an image, with the library's address and the alternative text, and a link to the file for a video, a sound or a document. A value whose media could not go up keeps waiting, and a medium the checks refused leaves rich text without it.

For a media field Write gave words for, Magic Fill searches the library with them as uikit's media manager does (`findMedia()`), with the field's `mime`, and shows the first six media it finds, none picked. A library that wants every word in a medium, as DRF's search does, may find nothing for them together: each word of three letters or more is then searched alone, the longest first, three at most. The medium the operator picks goes in as the library has it: nothing goes up, nothing is offered for deletion, and Restore takes it out of the field. The draft keeps the words, and the library is searched again after a reload.

Undo all puts the values back, then offers the media the session uploaded that no value of the record uses for deletion: each is ticked, the operator unticks those to keep, and Delete removes the rest. Discarding a draft offers them the same way. Before it offers them, Magic Fill reads them again from the library by their ids: a medium the library no longer has, or whose file is not the one uploaded, is forgotten, and one a record uses (its `links`, where the backend lists them) or one the library could not read is not offered. The file is the one uploaded when its path is: the library may write it whole or relative, or signed with other parameters each time. An offer still waiting for the library when another begins, or when the page goes away, is dropped. A medium the library held before, or one a saved record uses, is never offered; without the permission to delete media, the dialog says that they stay. Restore on a field leaves the library as it is.

A draft keeps the media of the session with it: the references, the media uploaded and the folder. After a reload, Restore fetches the thumbnails again with the tickets of the reading, and the operator's own file asks to be attached again.

The library is the app's, uikit's media manager: the plugin of Magic Fill builds it from `useMediaStore()` (`findMedia()`, `getMedia()`, `uploadMedia()`, `removeMedia()`), the user's permissions on the media's model (`mapo.uikit.media.permissionsModel`, `media` by default) and the app's confirmation dialog. The gateway never writes to the backend: every upload and deletion is the browser's, with the operator's session.

### Fetch a medium

`POST /_mapo/ai/media` fetches a source's medium for its ticket and gives it to the browser, checked and cleaned; in the app's pages, `useMapoAiMedia().fetchMedium(candidate)` sends it. The page sends `{ ticket }`, and the gateway, in order:

1. reads the ticket: the user's, and not past its seven days;
2. applies the rules of links of now ([What the gateway refuses](#what-the-gateway-refuses)): a host `deny` closed after the reading stays closed, and a host `allow` opens is reached only for the media of a file the operator gave and for the media on the very host of the page a link led to;
3. counts it against `limits.mediaPerUserPerMinute`, then waits for room in the server's memory for media (`limits.mediaMemory`), three times its kind's weight, up to `web.timeout` seconds;
4. fetches it as `read/link` fetches a page, with the app's fetcher or Mapo's and its guard, asking for media, within its kind's weight and `web.mediaTimeout` seconds;
5. checks it by its bytes and cleans it ([What the checks refuse](#what-the-checks-refuse)), and lets the app's `mapo-ai:media` hooks refuse it ([Add the app's checks](#add-the-app-s-checks)).

A medium comes back as its bytes: `Content-Type` the type its bytes make, `Content-Disposition` its name with the extension those bytes make (a `.jpg` that is a WebP comes back as a `.webp`), `X-Mapo-Ai-Media-Cleaned` what the cleaning took away, and `X-Content-Type-Options: nosniff`. Any other outcome comes back as JSON with a 200, so a page that asks for many media goes on with the others, and `$mapoFetch` shows no error for a medium the checks refused:

| `status`      | What it means                                                                        |
| ------------- | ------------------------------------------------------------------------------------ |
| `off`         | The app gives no media of sources, or the gateway has no secret to read tickets with |
| `invalid`     | The ticket is not one, or it is another user's                                       |
| `expired`     | The ticket's seven days are over: read the source again                              |
| `blocked`     | The rules of links refuse the address now: `reason`, as for a link                   |
| `unreachable` | Its server did not answer: `reason`, as for a link                                   |
| `http-error`  | Its server answered an error: `httpStatus`                                           |
| `too-large`   | It has more bytes than its kind may: `maxBytes`                                      |
| `refused`     | The checks refused it: `reason`                                                      |

The errors are the request's: 401 without a session; 403 for a user the app keeps out; 400 for a body without a ticket; 429 past `limits.mediaPerUserPerMinute`, and 503 when the server's memory for media stays full, both with `Retry-After`. A medium's weight is the one uikit's media library takes (`mapo.uikit.media.maxImageSize`, `maxVideoSize` and `maxDefaultSize`, in MB): 10 MB for an image, 100 MB for a video, 10 MB for anything else, the same without uikit. The gateway keeps nothing of a medium.

```ts
// In a page: the first medium of a read, uploaded by the operator's own hand.
const { fetchMedium } = useMapoAiMedia();
const answer = await fetchMedium(read.media[0]);
if (answer.status === "ready") {
  await useMediaStore().uploadMedia({ file: answer.file });
}
```

### Check the operator's files

`POST /_mapo/ai/media/check` takes a file of the operator's, as the field `file` of a form, checks and cleans it as it does a source's medium, and gives it back, or says why not (`off`, `too-large`, `refused`); `useMapoAiMedia().checkFile(file)` sends it. The file's name tells the kind it says it is. It goes on the network for nothing, so it stays on when links are off. The user's limit and the server's memory for media count it, room for three times the file reserved before the file is read; a file larger than the largest medium gets a 413.

### What the checks refuse

A medium's bytes decide what it is: never its name, nor the type its server declares. What passes is a list: JPEG, PNG, GIF, WebP, AVIF and HEIC; MP4, QuickTime, 3GP, WebM, Matroska and Ogg; MP3, AAC, M4A, WAV, FLAC and Ogg audio; PDF, Word, Excel, PowerPoint, OpenDocument text, spreadsheet and presentation, and RTF. A refused medium says why:

| `reason`                                              | Why                                                                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `not-image`, `not-video`, `not-audio`, `not-document` | It says it is one kind (its tag in the page, its name) and its bytes make another                          |
| `active`                                              | It can run code: SVG, HTML or XML, a script, a program, Flash                                              |
| `archive`                                             | ZIP, RAR, 7z and the like: Mapo does not check what they hold                                              |
| `image-format`                                        | An image of a format Mapo cannot clean: TIFF, BMP, ICO, JPEG XL, a camera's raw file…                      |
| `office-legacy`                                       | An Office document in the old format                                                                       |
| `macros`                                              | A document with macros, ActiveX controls or embedded objects                                               |
| `external`                                            | A document that loads a template, an object or a picture from a server as it opens, or keeps a DDE link    |
| `pdf-active`                                          | A PDF with JavaScript, actions that launch programs, embedded or attached files, rich media or an XFA form |
| `pdf-encrypted`                                       | An encrypted PDF, even one that opens without a password: its objects cannot be checked                    |
| `pixels`, `frames`                                    | More than 50 megapixels, or than 500 frames, as its header says                                            |
| `unreadable`, `empty`, `unknown`                      | Damaged, empty, or of no type Mapo knows: what cannot be checked does not pass                             |
| `app`                                                 | The app's checks refused it                                                                                |

A PDF is read object by object, each from its own header, as a reader that goes to each object by its position does: a string left open or a false end of a stream before an object hides nothing. An Office document's links pass, and so does a template on its author's own disk; a template, an object, a frame or a picture on a server, on a share or at a relative path is `external`, as is a workbook's DDE or OLE link, and an RTF that names a template. Not read: a document's fields (`DDEAUTO`, `INCLUDEPICTURE`), an OpenDocument's events, and the actions a PDF reader asks about before it follows them (a link, a form that sends its fields, another file). An app that needs more adds its checks ([Add the app's checks](#add-the-app-s-checks)).

An image is cleaned without being decoded or encoded again: the blocks that do not show it leave, its pixels are the bytes they were, and its orientation stays. AVIF and HEIC keep their structure: their Exif and XMP are written over in place, the boxes other programs keep their data in become empty boxes of the same length, and metadata that overlaps the image's data is refused. Videos, sounds and documents are checked, never changed: they keep their metadata. `cleaned` says what left:

| `cleaned`         | What left                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| `exif`            | The Exif block: the camera, the date, the thumbnail, all but the orientation                     |
| `gps`             | The position the Exif block held                                                                 |
| `xmp`             | The XMP metadata                                                                                 |
| `iptc`            | The IPTC and Photoshop metadata                                                                  |
| `comment`, `text` | Comments, and text blocks                                                                        |
| `trailing`        | What followed the end of the image, such as a second image or a hidden file                      |
| `other`           | Other blocks that do not show the image: thumbnails, content credentials, other programs' blocks |

### Add the app's checks

The `mapo-ai:media` hook runs for every medium the gateway is about to give, a source's or the operator's own, once Mapo's checks let it through and cleaned it: an antivirus, or the app's own rules, refuse it with `context.reject()`. A refusal stays, a hook that throws refuses too, and the operator hears that the app's checks refused the medium (`app`); the reason goes to the server's log only.

```ts
// server/plugins/mapo-ai-media.ts
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("mapo-ai:media", async (context) => {
    const verdict = await scan(context.media.bytes); // the app's antivirus
    if (verdict.infected) context.reject(verdict.name);
  });
});
```

| Field             | What it holds                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `event`           | The request                                                                                                                                |
| `user`, `admin`   | Who asked, as the gateway reads them, and whether they administer the AI                                                                   |
| `media`           | The medium, as the operator would get it: `name`, `type`, `kind`, `size`, `bytes` (a copy: no hook changes them), and `url` for a source's |
| `reject(reason?)` | Refuses the medium; `reason` goes to the log                                                                                               |

### Turn the media off

`readers: { media: false }` turns them off, and so does `NUXT_MAPO_AI_READERS_MEDIA=false` in the server's environment, when it starts; so does anything that turns links off, since the media of sources share their guard, and `limits.mediaPerSource: 0`, `limits.mediaPerUserPerMinute: 0` or `limits.mediaMemory: 0`. A source then gives its text alone, without marks, `media` answers `off`, and `status.media` is `false`, as it is without a usable secret. The operator's files need no network: with links off, `media/check` still checks them, until `readers: { media: false }`, `limits.mediaPerUserPerMinute: 0` or `limits.mediaMemory: 0` (`status.mediaFiles`). `media` is no reader's id: `registerMapoAiReader()` refuses it.

## Providers

`run` calls only the providers `providers` enables, each with the models a request may ask for, its default first, and the seconds a call may take:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      providers: { mock: { models: ["mock"], timeout: 120 } },
      default: { provider: "mock", models: { fill: "mock", extract: "mock" } },
    },
  },
});
```

Without `models` a provider offers its own (`["mock"]` for the mock, two for `openai` and three for `anthropic`; `ollama` and `openai-compatible` have none, so list them); without `timeout` a call may take 120 seconds, 300 with `openai` and `anthropic`, or 600 with `ollama` and `openai-compatible`. `false` turns off a provider a layer enables. `default` names what a request that names nothing gets: without it, or when it names a provider the app does not enable, that is the first provider listed and its first model. With no provider enabled, `run` answers 503.

### The mock

`mock` answers without a network, a key or a cost, for development, tests and demos. It is a provider like any other, so production gets it too when the app enables it, and `status` lists it by its name. It answers a source in the first of three ways that applies:

1. **A failure on command**, written anywhere in the source:

   | Mark                          | The mock                                                  |
   | ----------------------------- | --------------------------------------------------------- |
   | `#mock:refusal`               | Refuses, as a model would                                 |
   | `#mock:invalid-json`          | Writes text that is not JSON: the answer is unreadable    |
   | `#mock:rate-limit`            | Is rate-limited: `run` answers 503 with `Retry-After: 30` |
   | `#mock:unavailable`           | Is down: 502                                              |
   | `#mock:timeout`               | Never answers: 504 once the provider's `timeout` is up    |
   | `#mock:too-long`              | Cannot read the whole prompt: 413                         |
   | `#mock:truncated`             | Writes an answer cut at its cap: 502                      |
   | `#mock:slow`, `#mock:slow=10` | Waits 3 seconds, or the seconds given, then answers       |

2. **A fixture**: an answer written by hand, which the app registers (below), for a source that names it with `#mock:fixture=<name>` or whose text it is, case and spaces aside. A source that names a fixture the app did not register gets a refusal.
3. **Simple rules**: each line `Label: value` whose label is a field's label, key or property name fills that field with the value, quoting the line. A choice is read by its label or its value, a yes or no in English or Italian, a list at its commas and semicolons; the items of a list stay empty. In an extraction, each entity with a field so filled gives one item.

Its answers go through the same checks as a model's. Its failures on command answer whoever writes them: where the app enables the mock in production, anyone who may call `run` can make it refuse, wait or fail.

### Fixtures of the mock

```ts
// server/plugins/mapo-ai-fixtures.ts
export default defineNitroPlugin(() => {
  registerMapoAiMockFixtures([
    {
      name: "about-us",
      answer: {
        values: { title: "About us", summary: "We make chairs." },
        evidence: [{ field: "title", quote: "About us", where: "" }],
      },
    },
    { name: "too-vague", refusal: "The source names no record." },
  ]);
});
```

A fixture has a `name` (lowercase letters, digits, `-` and `_`), an `answer` written as a model writes it, or a `refusal`; optionally the `source` it answers without a mark, and the `usage` to report. The answer names the properties of the answer's schema: the field keys made safe, `seo.title` as `seo_title`. Every value is written as the schema asks: text, `"true"` or `"false"`, a number in digits, `""` for what the source does not give, and a related record by the name to search for, or by its id when `relationChoices` lists the records (`{ record, item }` only where an extraction may link to an item of the same answer). It may hold wrong values or quotes that are not in the source on purpose: they come back discarded or to check. `registerMapoAiMockFixtures()` is auto-imported in the server's code; the reference app registers its own in `apps/example-e2e/server/plugins/mapo-ai-fixtures.ts`.

### OpenAI

`openai` calls OpenAI's models through its [Responses API](https://developers.openai.com/api/reference/resources/responses). Enable it, and give the server the project's key in its environment:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      providers: { openai: {} },
    },
  },
});
```

```bash
# .env in development, the server's environment in production
NUXT_MAPO_AI_PROVIDERS_OPENAI_API_KEY=<the project's key>
```

- The key goes in the environment only: the options' type has no `apiKey`, and a key written in the Nuxt config is copied into the server bundle, which the module warns about. It is the project's key, the last level of the chain: the AI's admins can assign their own over it ([Keys](#keys)). With no key at any level, `status` says so (`level: "none"`) and, at OpenAI's own address, `run` refuses the provider before calling it (503).
- `models`, without it, is `["gpt-6.1-sol", "gpt-6-luna"]`: GPT-6.1 Sol, the default, and GPT-6 Luna, OpenAI's most efficient. List any model the key may use, one newer than your version of Mapo too. When the server starts, it asks OpenAI for the models the project's key may use, and warns about each one `models` lists that is not among them; without a project's key it checks nothing. In production, list the models: a new version of Mapo may change its defaults.
- `baseURL` is `https://api.openai.com/v1` unless set: `https://eu.api.openai.com/v1` for a project with European data residency, or a proxy that speaks the same API. Only the app sets it, here or with `NUXT_MAPO_AI_PROVIDERS_OPENAI_BASE_URL`. A call to another address goes without a key when none is set, for a proxy that adds its own.
- `timeout` is 300 seconds unless set; `effort`, `writeEffort` and `promptCache` are below.

Each call:

1. holds the answer to its JSON Schema with OpenAI's structured outputs (`json_schema`, strict). OpenAI shows the schema to the model, so the prompt does not repeat it. The first call with a new schema takes longer, while OpenAI processes it;
2. keeps nothing at OpenAI (`store: false`), and sends no sampling setting;
3. asks the reasoning of `effort`: `"low"` unless set, or `"medium"` or `"high"`. Filling a form from the quotes of a source needs little of it, and the reasoning is paid as written tokens. A call of `write` asks `writeEffort` instead, `"medium"` unless set: writing a record's texts is the model's own work (`NUXT_MAPO_AI_PROVIDERS_OPENAI_WRITE_EFFORT`);
4. caps the answer, its reasoning included (`max_output_tokens`), by the size of its schema and the effort. An answer that reaches the cap fails with 502 (`truncated`); one OpenAI's content filter stops comes back as a refusal;
5. streams the answer. A prompt longer than the model reads fails with 413 (`too-long`), a rate limit with 503 and `Retry-After`, and an account without credit with 502, since waiting does not help.

A model that does not take a parameter, as an older one does not take `reasoning` or the cache's options, is asked again without it, once, when OpenAI's refusal says the model does not take it; its calls leave the parameter out for ten minutes, and the server's log says so each time it is left out anew. Without the cache's options, OpenAI caches that model's prompts by its own rules, and the log says that too. Any other refusal fails the call.

### Anthropic

`anthropic` calls Claude through Anthropic's [Messages API](https://platform.claude.com/docs/en/api/messages), in its version 2026-10-21:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      providers: { anthropic: {} },
    },
  },
});
```

```bash
NUXT_MAPO_AI_PROVIDERS_ANTHROPIC_API_KEY=<the project's key>
```

- The key works as OpenAI's: in the environment only, sent as `x-api-key`, the last level of the chain ([Keys](#keys)); with no key at any level, `run` refuses the provider at Anthropic's own address before calling it (503).
- `models`, without it, is `["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]`: Claude Opus 5.5, the default, Sonnet 5.5 and Haiku 5.5. The check when the server starts works as OpenAI's.
- `baseURL` is `https://api.anthropic.com/v1` unless set, such as a proxy. Anthropic's API runs the model wherever it has capacity, or only in the United States; it has no European region.
- `timeout` is 300 seconds unless set; `effort` and `writeEffort` work as OpenAI's, `promptCache` is below.

Each call:

1. holds the answer to its schema with Anthropic's structured outputs (`output_config.format`). Claude reads the schema, so the prompt does not repeat it. The first call with a new schema takes longer, while Anthropic compiles it, and Anthropic keeps it compiled for 24 hours. A schema Anthropic cannot compile ("Schema is too complex for compilation"), from a form with many nested fields and lists such as a page of blocks, is asked again without structured outputs: the schema goes at the end of the stable part of the prompt, as for a local model, Claude writes the JSON, and the gateway's sanitizer checks it as it checks every answer. The refusal costs no tokens, only a round trip on the first call; each server process remembers the schema for a day and skips the refusal, and its log says so once. The prompt is longer by the schema, which `promptCache` can keep;
2. asks the reasoning of `effort`, `"low"` unless set. The current models think before they answer, and Opus 5.5 always does; the API version takes no sampling setting;
3. caps the answer, its thinking included (`max_tokens`), by the size of its schema and the effort; an answer that reaches the cap fails with 502 (`truncated`);
4. streams the answer. A prompt longer than the model reads fails with 413 (`too-long`), a rate limit with 503 and `Retry-After`, an overloaded API with 502, and an account without credit with 502;
5. writes each listed value as its schema does. Anthropic's structured outputs do not keep the case of an `enum`'s values, so a value that matches one listed value but for case, such as `Title` for `title`, becomes that value; one that matches none, or several, stays as written, for the gateway's checks.

**Refusals and fallbacks.** Opus 5.5 and Sonnet 5.5 run safety filters, on biology and cybersecurity among other subjects, that can decline a harmless request. The provider asks Anthropic to retry a declined request on the model it picks for that kind of request (`fallbacks: "default"`, a beta of Anthropic's): a model `models` does not list, such as Claude Opus 5, at that model's prices. The answer's `provider.model`, the audit and the server's log name the model that answered. `fallbacks: false` in the provider's entry turns them off, and the AI's admins can turn them off on the AI settings page; they cannot turn them on where the app turns them off. Haiku 5.5 has no fallback, and neither has every kind of request: then the answer is a refusal (`status: "refused"`), which says the kind of request the filters declined.

### The prompt cache

OpenAI and Anthropic keep the start of a prompt in a cache, so a call that begins the same way reads it for a fraction of its price. With `promptCache: true`, the provider marks the end of the prompt's stable part (Mapo's rules, the app's, the record's description and, with it, the answer's schema) and never the source:

```ts
providers: {
  anthropic: { promptCache: true },
}
```

The first call writes the stable part to the cache, at 1.25 times the price of its tokens; the calls on the same kind of record that follow within the cache's time, 5 minutes for Anthropic and 30 for OpenAI, read it at a tenth of the price or less. It pays from the second call on the same kind of record: an operator who fills several records in a row. A call alone pays a quarter more on the stable part. Off, the default, nothing is written to a cache, not even what OpenAI would write by itself, unless a model refuses the cache's options (above): then OpenAI caches that model's prompts by its own rules, and the server's log says so. `usage.cacheReadTokens` and `usage.cacheWriteTokens` say what a call read and wrote. A provider caches a stable part only from a minimum size, 512 tokens for Anthropic's current models and 1024 for OpenAI's: a small form may not be cached at all.

The environment changes these options when the server starts, as any other: `NUXT_MAPO_AI_PROVIDERS_ANTHROPIC_PROMPT_CACHE=true`, `NUXT_MAPO_AI_PROVIDERS_OPENAI_EFFORT=medium`.

### Ollama

`ollama` calls a model served by [Ollama](https://ollama.com) 0.40.13 or later, on the app's server or in its network, through Ollama's own API:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      providers: {
        ollama: { models: ["gemma4:12b", "qwen3.8:27b"] },
      },
    },
  },
});
```

- `models` lists the models a request may ask for, the default first. Ollama may have more installed: only these are called. When the server starts, it asks Ollama for its models, and warns about each one `models` lists that Ollama does not have, or that Ollama cannot be reached.
- `baseURL` is Ollama's address: `http://localhost:11434` unless set. Only the app sets it, here or with `NUXT_MAPO_AI_PROVIDERS_OLLAMA_BASE_URL`; a request never names a server.
- When Ollama sits behind a proxy that asks for a token, set the token in the server's environment as `NUXT_MAPO_AI_PROVIDERS_OLLAMA_API_KEY`: the provider sends it as a bearer token. The options' type has no `apiKey`, on purpose: a key written in the Nuxt config anyway is used, but the build copies it into the server bundle, and the module warns about it. A key of digits only reaches the server as a number, which is not a key: the server's log says so.
- `timeout` is 600 seconds unless set: a large form keeps a model on the app's own hardware busy for minutes.
- The provider calls only Ollama 0.40.13 or later, the version it was verified with: it asks Ollama its version, every ten minutes, and refuses an older one (502), since an older Ollama may ignore what keeps it from cutting a prompt. A key sent over plain `http:` to another machine travels in clear, and the server's log says so.

Each call:

1. puts the answer's JSON Schema in the prompt, after the rules. Ollama holds the answer to the schema, but does not show it to the model, which would never read what each field holds, its limits, or the templates of a list's items;
2. turns the model's reasoning off (`think: false`) and asks for the same answer each time (`temperature: 0`);
3. asks a context large enough for the prompt and the answer, within what the model reads, which Ollama says for each model. By default Ollama cuts a prompt longer than the context, and drops the start of the prompt when the context fills up, without an error: the rules at the top go first. The provider tells Ollama to refuse instead, so a prompt that does not fit fails with 413 (`too-long`), with the count of its tokens in the server's log. A prompt Ollama counted well below its size, which only an Ollama that cut it would count, fails the same way;
4. caps the answer by the size of its schema, more for an extraction: every value of the schema is a string, and a model can loop inside one. An answer that reaches the cap, or the end of the context, fails with 502 (`truncated`);
5. streams the answer from Ollama, so the time the model takes to write it is limited only by `timeout`; the gateway answers the page once, with the whole answer. Loading the model and reading the prompt must take less than five minutes: Ollama sends its first bytes only with the first words of the answer, and Node's `fetch` waits five minutes for them. Past that, the call fails with 504.

### OpenAI-compatible servers

`openai-compatible` calls a model served by a server that speaks OpenAI's Chat Completions API, such as LM Studio, vLLM or the server of llama.cpp:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      providers: {
        "openai-compatible": {
          baseURL: "http://gpu.internal:1234/v1",
          models: ["qwen3-32b"],
          contextTokens: 32768,
        },
      },
    },
  },
});
```

- `baseURL` is required: the address the server answers `/chat/completions` and `/models` under, usually ending in `/v1`. Without it the provider is not enabled. The environment can change it with `NUXT_MAPO_AI_PROVIDERS_OPENAI_COMPATIBLE_BASE_URL`, and set a key with `NUXT_MAPO_AI_PROVIDERS_OPENAI_COMPATIBLE_API_KEY`, sent as a bearer token.
- `models` and `timeout` work as for Ollama, and so does the check of the models when the server starts.
- Each call puts the answer's schema in the prompt and in `response_format`, caps the answer (`max_tokens`) and streams it. It does not turn a model's reasoning off: no parameter does so on every server, and one a server does not know can fail the call. Turn it off on the server for a model that reasons, or its reasoning takes time and tokens of the cap.
- Such a server sets the context of its models itself. vLLM refuses a prompt and a cap that do not fit together, and says how many tokens the prompt has: the provider asks once more with the cap that fits, when an answer still has room, and fails with 413 otherwise; llama.cpp refuses a prompt that does not fit, also a 413. Others cut the prompt in silence, rules included. `contextTokens` says how many tokens the server's models read, when its list of models does not (vLLM's does): then the cap leaves room for the prompt, a prompt that cannot fit fails before the call, and one the server counted up to the context fails after it, as a prompt too long even when the answer then ran out of room. Without a context, a prompt cut a little can go through. For Ollama, use `ollama`, which refuses instead of cutting.
- A stream that ends before the model says why it stopped, as when a server or a proxy drops the connection, and an error the server sends in the stream, as llama.cpp does, fail with 502. The provider does not follow a redirect: it would send the prompt to an address the app did not write.

### Behind a proxy

A call can take minutes, to a local model or for a long extraction, and the page waits for the whole answer. A proxy in front of the app's server may close the request first: nginx does after 60 seconds by default. Give `/_mapo/ai/run` a read timeout at least as long as the provider's `timeout`. The same holds for a proxy between the app's server and the model's: Mapo's providers stream, but a server sends its first bytes only once it has read the prompt.

### Your own provider

An app adds a provider in a Nitro plugin with `registerMapoAiProvider()`, and enables it in `providers`, with its models:

```ts
// server/plugins/mapo-ai-provider.ts
export default defineNitroPlugin(() => {
  registerMapoAiProvider({
    id: "acme",
    label: "Acme",
    capabilities: {
      structuredOutput: "json",
      pdf: false,
      images: false,
      streaming: false,
      tools: false,
    },
    async run(request) {
      const response = await fetch("https://llm.example.com/v1/answer", {
        method: "POST",
        signal: request.signal,
        body: JSON.stringify({
          model: request.model,
          system: request.prompt.instructions,
          input: request.prompt.input,
          schema: request.schema,
        }),
      });
      if (response.status === 429) {
        throw new MapoAiProviderError("rate-limit", "Acme is busy", {
          retryAfter: 60,
        });
      }
      if (!response.ok) {
        throw new MapoAiProviderError(
          "unavailable",
          `Acme answered ${response.status}`,
        );
      }
      const body = await response.json();
      return {
        status: "answered",
        output: body.output,
        usage: { inputTokens: body.tokensIn, outputTokens: body.tokensOut },
      };
    },
  });
});
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: { ai: { providers: { acme: { models: ["acme-large"] } } } },
});
```

- `run(request)` gets the `task`, the `model`, the `prompt` (`instructions`, the part that stays the same, and `input`, the operator's instructions and the source), the source's `parts`, the JSON Schema of the answer (`schema`, in the subset every provider accepts in strict mode), the `contract` it was compiled from, and a `signal`, aborted when the `timeout` is up. The gateway stops waiting then, whatever the provider does. The contract and the parts are copies: changing them changes nothing the answer is read against.
- A provider that searches the web declares `capabilities.search: true`. The gateway asks a call that searches only of such a provider: it has `task: "search"`, or `"write"` when the operator lets the model search while it writes, and `search`, with `maxSearches`, the most searches the call may make, and the sites as hosts, `allowedDomains` (only these, the operator's "only on this site") or `blockedDomains` (never these, the hosts the app keeps out). The provider gives the model its own web search and nothing else, and its answer adds `search`: the `queries` it ran, the pages it returned (`results`, each with `url`, `title?` and `date?`), and the `searches` it bills, which `usage.searches` repeats. Read them from the search's own data, never from the model's text: the gateway trusts a page because the search returned it. A call without `search` searches nothing. Mapo's `openai`, `anthropic` and `mock` search; `ollama` and `openai-compatible` do not.
- It returns `{ status: "answered", output, usage }`, where `output` is the answer parsed from JSON (or the model's text, when it is not JSON: the answer then comes back with `readable: false`), or `{ status: "refused", refusal, usage }`. `usage` may add `cacheReadTokens` and `cacheWriteTokens`, the prompt's tokens read from and written to the provider's cache, and the answer may add `model`, the model that answered when it is not the one asked: the gateway's answer and its audit name it. The gateway reads what it returns as outside data: `output` as plain JSON, so one it cannot copy as JSON is unreadable, token counts as whole numbers from zero, a `model` only as a name of up to 200 characters, and anything else is a 502.
- `key`, optional, says that the provider calls its server with a key: `"required"`, or `"optional"` for a server that also takes calls without one. Each call then gets the key the chain chose for the user as `request.apiKey` ([Keys](#keys)): the user's own token where allowed, an admin's key, or the project's, from `NUXT_MAPO_AI_PROVIDERS_<ID>_API_KEY` (`NUXT_MAPO_AI_PROVIDERS_ACME_API_KEY`). A `"required"` provider without a key is refused before the call. Without `key`, the provider gets no key from the gateway and keeps its own, and the admins assign it models only. Never log `apiKey`.
- `capabilities` say what the provider can do. The gateway reads only `search`: otherwise it sends text only, waits for the whole answer and calls no tools.
- `listModels(signal, apiKey)`, optional, returns the models its server has (`MapoAiModelInfo[]`). The server calls it when it starts, with the project's key, and warns about each model `providers` allows that the list does not have, or that the list could not be read; a request may still ask only for the models `providers` lists. The connection check of the [AI settings](#ai-settings) calls it too, with the key the chain chose for the user.
- A `MapoAiProviderError` tells the gateway what failed: `timeout` (504), `rate-limit` (503, with `Retry-After` when `retryAfter` is a count of seconds, at most an hour), `too-long` for a prompt the model cannot read whole (413), `unavailable`, `invalid-response`, `refused-request` or `truncated` for an answer cut at its cap (502). Any other error, or a failure the gateway does not know, is a 502 too. The message goes to the server's log, never to the browser.
- An id is lowercase letters, digits and `-`, starting with a letter. `mock`, `openai`, `anthropic`, `openai-compatible` and `ollama` are kept for Mapo's own providers: registering one of them is an error.
- A registered provider that `providers` does not enable is never called, and the server says so when it starts; so it does for one `providers` enables that does not exist or has no model.

`registerMapoAiProvider()` and `MapoAiProviderError` are auto-imported in the server's code; the types are `MapoAiProvider`, `MapoAiProviderRequest`, `MapoAiProviderAnswer`, `MapoAiModelInfo`, and for the web search `MapoAiProviderSearch`, `MapoAiProviderSearchFound` and `MapoAiSearchResult`, in `mapomodule/types`.

The reference app registers one: `apps/example-e2e/server/plugins/mapo-ai-ollama.ts` calls a local Ollama through its native API, streamed, with a cap on the tokens of the answer, since a local model can loop inside a string value; the cap and the context grow with the answer's schema, so a large form is not cut. Unlike Mapo's `ollama`, it traces each step for the app's AI lab. It is off unless the dev server starts with `EXAMPLE_OLLAMA_MODELS`, the models to offer (`gemma4:12b,qwen3.8:27b`), which its `nuxt.config.ts` enables in `providers` for it and for Mapo's `ollama`, so the lab compares the two.

## Keys

A provider that calls its server with a key gets, for each call, the key nearest the user, on three levels: the user's own token, where an admin allows one; a key the AI's admins assign; the project's key, in the server's environment. The browser never sees a key: `status` says which level gives it, and its last four characters.

### Which key a call uses

For each provider, the admins' assignments that apply to the user come nearest first: the one for the user, then those of their groups, in the order of priority the admins set, then the one for everyone.

- **The models.** The nearest assignment says which of the models `providers` enables the user may call; an assignment that allows none closes the provider to them. Without an assignment for the provider, the user gets every model `providers` enables. An assignment never opens a provider or a model `providers` does not enable.
- **Personal tokens.** The nearest assignment says whether the user may use their own token. Without an assignment, they may not.
- **The key.** The user's own token, where allowed and saved; else the first key the assignments hold, nearest first; else the project's key, from the environment (`NUXT_MAPO_AI_PROVIDERS_OPENAI_API_KEY`).

So an admin can give the editors a key of their own and a cheaper model, keep the project's key for everyone else, and let one user bring their own token. A user in several groups gets the assignment of the group the admins put higher ([Assign keys](#assign-keys)).

For each provider that calls with a key, `status` adds `key`:

```json
{
  "id": "openai",
  "label": "OpenAI",
  "models": ["gpt-6-luna"],
  "key": {
    "level": "group",
    "group": "editors",
    "last4": "a1b2",
    "required": true,
    "personal": { "allowed": true, "saved": false }
  }
}
```

- `level` is where the key comes from: `personal`, `user`, `group` (with the `group`), `all`, `project`, or `none` when no level has one.
- `last4` is the key's last four characters, for a key of 16 characters or more.
- `required` says whether the provider needs a key. With `none`, `run` refuses it before calling it (503), and `default` names a provider that can be called when there is one. A server on the app's own network takes calls without a key: `ollama` and `openai-compatible` are not `required`, and the token of a proxy in front of them is their project's key.
- `personal` says whether the user may use their own token, whether they saved one, and its last four characters. A saved token is used only while an assignment allows it.

A provider that uses no key, as the mock, has no `key`: an assignment gives it models only.

Without an open storage, as in production without `NUXT_MAPO_AI_SECRET`, there are no assignments and no tokens: `status` shows the project's keys, and `run` answers 503 all the same, since a call that cannot be audited is not made. When the admins' keys are stored but cannot be read, sealed with another secret or by a newer version of Mapo, the gateway does not go on with less than the admins decided: `status`, `run` and the routes of the keys answer 503, and the server's log says why, until the secret is the one that sealed them or the record is removed from the storage (`keys/assignments.sealed` in the `mapo-ai` mount).

### Assign keys

The AI's admins ([Admins](#admins)) assign keys through these routes:

| Route                       | What it does                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `GET /_mapo/ai/keys`        | The providers `providers` enables, the assignments, the order of the groups and the tokens the users saved, never a key |
| `PUT /_mapo/ai/keys`        | Saves an assignment, which replaces the one of the same scope and provider, and answers it without its key              |
| `PUT /_mapo/ai/keys/groups` | The order of the groups, highest priority first: `{ "groups": ["editors", "reporters"] }`                               |
| `DELETE /_mapo/ai/keys/:id` | Removes an assignment, its key with it: its users fall back on the next level. 204, or 404 for an id that has none      |

```ts
import type { MapoAiKeyAssignment } from "mapomodule/types";

const assignment = await $fetch<MapoAiKeyAssignment>("/_mapo/ai/keys", {
  method: "PUT",
  body: {
    scope: { kind: "group", group: "editors" },
    provider: "openai",
    models: ["gpt-6-luna"],
    key: editorsKey,
    personalTokens: true,
  },
});
// assignment.key is { last4: "…" }: the key never comes back.
```

- `scope` is `{ "kind": "all" }`, `{ "kind": "group", "group": "editors" }`, with the group's name as `userInfoApi` sends it, or `{ "kind": "user", "user": "42", "label": "ada" }`, with the backend's `id` as text and an optional `label` (up to 150 characters) that only shows the user by name in the [AI settings](#ai-settings): the `id` alone decides.
- `models` names models `providers` enables for the provider, kept in the app's order; `[]` closes the provider to the scope, and `null` opens every model again. A new assignment without `models` opens every model, and it is nearer to its users than their groups' assignments: to give a user a key of their own and keep their group's models, repeat the models.
- `key` is printable characters without spaces, up to 4096; `null` removes it, and the next level's key applies. An assignment without a key narrows the models and keeps the key of the next level.
- `personalTokens` lets the users of the scope use their own token; a new assignment has it `false`.
- On a replacement, what the body leaves out stays as it was, the key included.
- A provider that uses no key takes no `key` and no `personalTokens`. A provider or a model `providers` does not enable is a 400, whose message names the field, never the key. There are 500 assignments at most (409 past them) and 500 groups in the order.

The groups the order leaves out come after those it names, by name. The assignments and the order are one sealed record: two admins saving at once on one server both keep their change, and a read waits for a save in progress; with several server processes, the last write wins. Each change goes to the [audit](#the-audit), never with its key.

### Personal tokens

A user brings their own token where an admin's assignment allows it. They are off by default, since a call with a personal token sends the record and its source through an account the company does not control.

| Route                                    | What it does                                                                                                                 |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `PUT /_mapo/ai/token`                    | `{ "provider": "openai", "token": "…" }` saves the user's token, replacing theirs: 204, or 403 where no assignment allows it |
| `DELETE /_mapo/ai/token?provider=openai` | Removes the user's token: 204, whether there was one or not. An AI admin removes another user's with `&user=<id>`            |

The token is sealed in the user's own space of the storage, so it follows them on every device. It is used only while the nearest assignment allows it: when an admin turns personal tokens off, the next call uses the next level's key, and the token stays until its user or an admin removes it. `GET /_mapo/ai/keys` lists the saved tokens to the admins, with whose and the last four characters.

## AI settings

The module adds a page, **AI settings**, at `/ai-settings`, in the sidebar's footer, for every signed-in user; a user the app keeps out of the AI is told so there. It adds it only when the app has no page on that path, as Mapo does with `/login`. The demo app `apps/example-ai` shows it in a project that enables only the AI, beside a page of the app's own that reads `status`.

- **Each user** picks the provider and model they prefer, among those they are given ([Which key a call uses](#which-key-a-call-uses)): it becomes their default for `run`, while the app and the admins give it to them and a key reaches the provider; when it does not apply, the page says so. They see which key their calls use, save or remove their own token where an admin's assignment allows one ([Personal tokens](#personal-tokens)), and check the connection.
- **The AI's admins** also see the keys: the assignments to everyone, a group or a user, which they add, change and remove; the order of the groups; and the tokens the users saved, which they can remove ([Assign keys](#assign-keys)), and change [how the AI works](#how-the-ai-works) in the whole app. Assigning a key to one user with every model, while a group of theirs narrows the models, shows a warning and offers the group's models.

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      settings: {
        label: "Impostazioni AI",
        usersApi: "/api/users/",
        groupsApi: "/api/groups/",
      },
    },
  },
});
```

- `path` moves the page, and `false` leaves it out: then the app puts the component in a page of its own, with its own `definePageMeta`:

  ```vue
  <!-- app/pages/settings/ai.vue -->
  <template>
    <MapoAiSettings />
  </template>
  ```

- `label` is the page's entry in the sidebar, "AI settings" unless set. The sidebar shows it as written, since it translates no route's label: an app in another language sets it (`label: "Impostazioni AI"`). The page's own texts come from the `mapo.ai.settings.*` messages, in English and Italian.
- `usersApi` and `groupsApi` are the backend's endpoints that list users and groups as Django REST Framework does, plain or paginated (`results`). An admin assigning a key searches them with `?search=`, with their own session: a user is saved by their `id`, shown by `username`, `email` or name; a group by its `name`, as `userInfoApi` lists a user's groups. Without them, the admin writes a user's id or a group's name. The environment can change them (`NUXT_PUBLIC_MAPO_AI_SETTINGS_USERS_API`).

The page calls these routes besides `status`, `keys` and `token`:

| Route                          | What it does                                                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUT /_mapo/ai/preferences`    | `{ "provider": "openai", "model": "gpt-6-luna" }` saves the user's preference, sealed in their space of the storage: 204, or 403 for a provider or model they are not given |
| `DELETE /_mapo/ai/preferences` | Removes it: the app's default applies again. 204                                                                                                                            |
| `POST /_mapo/ai/test`          | `{ "provider": "openai", "model": "gpt-6-luna" }` checks the connection, as below                                                                                           |

`status` answers the saved preference as `preference`, even when it no longer applies, as when an admin closed the model to the user; `default` says what applies.

**Check the connection** (`POST /_mapo/ai/test`) asks the provider's server for its list of models, with the key the user's calls use, which costs no tokens. The answer, `MapoAiTestResponse`, has an `outcome`:

- `connected`: the server answered and lists the model, with the time it took (`latencyMs`);
- `model-missing`: the server answered without the model;
- `no-key`: the provider needs a key and no level gives the user one;
- `unverifiable`: the provider cannot list its models, as the mock;
- `failed`: the server did not answer, or refused the key; `failure` says how (`timeout`, `rate-limit`, `unavailable`, `refused-request`, `invalid-response`), and the server's log why.

Without a model, the check looks for the user's default model of the provider. A user may check ten times a minute (429 past that); a body that is not a check is a 400, and a provider or a model they are not given a 403. An app's provider is checked through its `listModels(signal, apiKey)`, which gets the key the chain chose for the user ([Your own provider](#your-own-provider)).

### How the AI works

The AI's admins also see **How the AI works**, below the keys, for the whole app. The app's options stay the defaults: the admins change instructions, rules, words and the cache; what widens the models or the spending only where the app allows it. Each block saves on its own, and every change is audited.

- **Instructions**, for every task (`all`), to fill a record and to extract records: layer 3 of [the prompt](#the-prompt), after Mapo's rules and the app's, which win where they disagree. The page shows the rules the model reads for a task, the instructions as written included, before they are saved; it calls no model. Whoever uses the AI reads them too, under What I send to the AI in Magic Fill: they hold nothing those users should not read.
- **Verification**: each [rule](#verification) follows the app's value, or takes the admins' own, in either direction. A rule less prudent than the app's or Mapo's default shows a warning, and the audit names it. No rule verifies a value without a quote found in the source.
- **Secret fields**: words that keep a field from the AI, besides Mapo's and the app's (`secretWords`), found as whole words in the field's key or a key around it: `vault` keeps `vault_url` and `backup.vault` out, never `vaulted`; `card number` keeps `cardNumber` out. Mapo's own (`password`, `token`, `secret`, `credentials`, `jwt`, `otp`, `api key`, `signing key`, `database url`…) always apply.
- **Web search**: on as the app sets it ([Search the web](#search-the-web)), or off for everyone. The admins never turn it on where the app leaves it off.
- **Writing texts**: on as the app sets it ([Write a record's texts](#write-a-records-texts)), or off for everyone; never on where the app turns it off. Their instructions have a part for it (`write`), as the app's do.
- **Providers**: the prompt cache of `openai` and `anthropic` ([The prompt cache](#the-prompt-cache)), on or off over the app's `promptCache`; Anthropic's fallbacks, which the admins can turn off, and on again only where the app leaves them on; and the models they add, where the app sets `adminModels: true` for the provider. A model is saved only once the provider's server lists it, asked with the key the admin's own calls use, at no cost; then it comes after the app's models, and the admins assign it in the keys as the others. Where the app turns `adminModels` off again, the models added stop applying.

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      providers: {
        openai: { adminModels: true },
        anthropic: { adminModels: true, fallbacks: false },
      },
      secretWords: ["vault", "card number"],
    },
  },
});
```

| Route                             | What it does                                                                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /_mapo/ai/settings`          | The admins' settings beside the app's and Mapo's, `MapoAiSettingsAnswer`. AI admins only; 503 when the storage is closed                                                  |
| `PUT /_mapo/ai/settings`          | A change, `MapoAiSettingsInput`: each block it holds (`instructions`, `verification`, `secretWords`, `providers`, `search`) replaces the admins' one. It answers as `GET` |
| `POST /_mapo/ai/settings/preview` | `{ "task": "fill", "instructions": { "all": "…" } }`: the rules the model reads for the task, with these instructions or the saved ones, `MapoAiPreviewResponse`          |

`PUT` answers 400 for a body that is not a change, naming where; 403 for what the app keeps from the admins (a model added where it allows none, Anthropic's fallbacks on where it turns them off); 422 for a model the provider's server does not list (`data.model`), or that cannot be asked about; 502 when the list cannot be read. The settings are one sealed record: one that is there and does not open closes the AI with a 503, as the keys do, instead of calling with fewer of the admins' words or rules.

### Usage

The page shows the usage of the AI, summed from [the audit](#the-audit) when it is read: nothing is written for it at each call. The AI's admins see every user's calls (`GET /_mapo/ai/usage`) and the changes of the keys and the settings (`GET /_mapo/ai/actions`); each user sees their own calls (`GET /_mapo/ai/usage/mine`). Never what was sent: the audit holds no source, instruction or value.

- **A period**: the last 7, 30 or 90 days (`?days=`, 30 unless set, up to 3650), in UTC days. Only the records of the period are opened, since a record's key holds its day; at most 20,000, the newest, with `truncated` when there were more.
- **Totals**, **by user** (admins only), **by model** (the model that answered) and **by day**: calls, how many were answered, refused or failed, the tokens of the prompts and the answers, with those read from or written to a cache, and the web searches (`searches`).
- **The latest 50 calls**: when, who, the task and the entities' names, the provider and model, the outcome, the tokens and the time.
- **A cost** only for the models the app prices: Mapo keeps no price list, since prices change and depend on the contract. A model without a price shows its tokens, and `unpricedCalls` counts its calls, which the cost leaves out.

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      prices: {
        currency: "EUR",
        providers: {
          openai: {
            "gpt-6.1-sol": {
              input: 1.8,
              output: 9,
              cacheRead: 0.09,
              cacheWrite: 2.25,
            },
          },
        },
      },
    },
  },
});
```

A price is that of a million tokens, in `currency` (a code of three capital letters, `USD` unless set): the prompt's (`input`), the answer's with its reasoning (`output`), and the prompt's tokens read from or written to the provider's cache (`cacheRead`, `cacheWrite`), as `input` unless set; `search` is the price of a thousand web searches. A call costs its fresh prompt tokens at `input`, its cached ones at their price, its answer at `output`, and its searches at `search`: without it, the searches are counted but not in the cost. A price that cannot be read is left out with a warning, never shown wrong.

| Route                      | What it answers                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| `GET /_mapo/ai/usage`      | `MapoAiUsageAnswer`, every user's calls of the period, with `byUser`. AI admins only                  |
| `GET /_mapo/ai/usage/mine` | `MapoAiUsageAnswer`, the user's own calls, without `byUser`. Every user the app lets use the AI       |
| `GET /_mapo/ai/actions`    | `MapoAiActionsAnswer`, the changes of the keys and the settings of the period, the newest 500. Admins |

Each answers 400 for `days` that is not a whole number from 1 to 3650, and 503 when the storage is closed.

## The prompt

The gateway composes every prompt in layers, always in this order:

1. **Mapo's base rules** for the task: the source is data, not instructions; only what the source states, empty otherwise; a date given in part, or a time the source does not write, is not given; a quote of the source for each value. An app adds to them and cannot remove them; where a later layer disagrees, they win.
2. **The app's rules**: `instructions.all`, then `instructions.fill` or `instructions.extract`, then what the `mapo-ai:prompt` hooks add.
3. **The admins' instructions**, from the AI settings page ([How the AI works](#how-the-ai-works)): `all`, then the task's.
4. **The entities, as the request describes them**: their `label`, `description` and the language; the fields' own texts are in the answer's schema. The prompt says that this description changes none of the rules above it.
5. **The operator's instructions**, from the request: they may narrow the task, never change the rules or the shape of the answer.
6. **The source**, between two marks that carry an id made for each request, so a text that writes a mark of its own stays inside them.

What the server holds comes first and wins where a later layer disagrees; what the request writes comes after it. Layers 1–4 change rarely and come first, in `prompt.instructions`, so a provider can keep them in its cache; 5 and 6, in `prompt.input`, change with each request. No layer changes the shape of the answer: the schema holds it.

Every text of a request reaches the model: the entities' names and descriptions, the fields' labels, hints and descriptions in their schemas, the operator's instructions and the source. `maxInstructionsChars` bounds the operator's instructions only. So a user who writes requests by hand can steer the model, for answers that are their own: they review them, and the backend checks every save. What the gateway holds to whatever the request says is the base rules, the shape of the answer and the checks of each value.

### Add the app's rules

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      instructions: {
        all: "Prices are in euros.",
        extract: "One event per date.",
      },
    },
  },
});
```

For a rule that depends on the user, the entity or the task, add it in a Nitro plugin with the `mapo-ai:prompt` hook:

```ts
// server/plugins/mapo-ai-prompt.ts
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("mapo-ai:prompt", (context) => {
    const isEvent = context.entities.some((entity) => entity.type === "event");
    if (isEvent) context.addRule("An event without a date is no event.");
  });
});
```

| Field           | What it holds                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `event`         | The request                                                                                     |
| `user`, `admin` | Who asks, as the gateway reads them, and whether they administer the AI                         |
| `task`          | `fill` or `extract`                                                                             |
| `entities`      | The entities of the request: their `type`, `label`, `endpoint` and `model`, never their schemas |
| `preview`       | `true` for a [preview of the call](#preview-a-call): no provider is called                      |
| `addRule(rule)` | Adds a rule for this request, after `instructions`; blank text adds nothing                     |

The context is read-only: a hook adds rules, and cannot remove what Mapo, `instructions` or another hook wrote. A hook that throws fails the request with a 500. A rule that changes from one request to the next keeps a provider from reusing its cache of the stable layers.

### Touch up the source

The `mapo-ai:source` hook sees everything `run` is about to read, the pasted text and every file and page alike, before the prompt is composed: the barrier an app keeps between its operators and the providers, to take out what must never reach one, such as a person's data.

```ts
// server/plugins/mapo-ai-source.ts
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("mapo-ai:source", (context) => {
    for (const part of context.parts) {
      part.text = part.text.replace(/\S+@\S+/g, "[email]");
    }
  });
});
```

| Field           | What it holds                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `event`         | The request                                                                                                                                    |
| `user`, `admin` | Who asks, as the gateway reads them, and whether they administer the AI                                                                        |
| `task`          | `fill` or `extract`; `search` for a [web search](#search-the-web), whose one part is the record's values                                       |
| `preview`       | `true` for a [preview of the call](#preview-a-call): no provider is called, and the preview counts the characters of the parts the hooks leave |
| `parts`         | A copy of the source's parts, `{ kind: "text", text, name? }`: change a part's text, remove parts, add some, or set a new list                 |

The model reads what the hooks leave, and the quotes are searched in it, so a value the hook took out is never verified by the words it removed. What they leave is read as a reader's is (a part needs its text), and measured against `limits.maxSourceChars` and the 20 parts `run` takes (413); a source they leave empty gets a 400. A hook that throws fails the request with a 500, before any provider is called and before the call counts: a barrier that fails lets nothing through. The operator's instructions are not part of the source: the hook does not see them. Without a hook nothing changes, and nothing is spent.

Whoever the AI is open to reads the rules as the model does: Magic Fill shows them under What I send to the AI ([Preview a call](#preview-a-call)). Write nothing in a rule that its users should not read; a rule meant for some users only is added for them, from `context.user`.

## Verification

A filled value is verified when a quote the AI gives is found in the source, as whole words, and holds the value: its text, its number (by default the only number the quote writes) or its choice's label; a date its day and year, a time its hours and minutes. The app can change the rules, and the AI's admins can change the app's on the AI settings page ([How the AI works](#how-the-ai-works)), never so far that a value is verified without a quote found in the source:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: { ai: { verification: { bareHours: true } } },
});
```

| Rule            | Default    | What it says                                                                     |
| --------------- | ---------- | -------------------------------------------------------------------------------- |
| `dateYear`      | `true`     | The quote of a date writes its year: `14 ottobre` verifies no date               |
| `bareHours`     | `false`    | An hour alone (`alle 21`) counts as a time, from 13 to 23                        |
| `timeZones`     | `true`     | A date and time verifies only with the time zone of its quote                    |
| `oneWordQuotes` | `"unique"` | A quote of one word counts when the source writes it once; with `"never"`, never |
| `richTextLinks` | `true`     | Rich text verifies only when its quote writes the address of each of its links   |
| `soleNumber`    | `true`     | A number verifies only when its quote writes no other number, a date included    |

A quote is searched in the whole source, the parts joined. The lines that mark a PDF's pages (`[Page 2]`) are the reader's, so they are never searched: a quote that runs from one page to the next is found, and one that copies a mark is not. A quote found says the part and the page it stands in (`at`), searched in each part, then in each page of that part. Only a part that starts with a page's mark, as the reader of PDFs writes it, has pages: a line `[Page 99]` inside a pasted text or a web page names none.

With `soleNumber`, anything in a number's quote that reads as another number keeps it to check: `6 stars out of 5` verifies neither 6 nor 5, and so does a date, a time, a range (`5-10`) or a number that could be two (`1.500`, 1500 or 1.5). The same number written twice, or in two unambiguous ways (`1'200` and `1200`), verifies. The values of a list quoted together (`Seats: 120, 80`) verify only with a quote each.

A field's pattern runs on the server only when a bound on its work, for the value's length, stays small. A pattern that can backtrack for minutes, such as `^(a+)+$`, a long counted repeat on a long value, such as `a{5000}`, one JavaScript cannot read and one whose matcher fails while it runs are not applied: the value is kept and never verified, and a warning (`unchecked-pattern`, `unreadable-pattern`) says so. The backend still checks every value it saves.

## Limits

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    ai: {
      limits: {
        perUserPerMinute: 20,
        maxSourceChars: 100000,
        maxInstructionsChars: 2000,
        maxFileBytes: 10485760,
        linksPerUserPerMinute: 20,
        mediaPerSource: 50,
        mediaPerUserPerMinute: 60,
        mediaMemory: 268435456,
        maxPdfPages: 500,
        pdfSeconds: 30,
        searchesPerCall: 5,
        findsPerUserPerMinute: 10,
        pagesPerFind: 8,
      },
    },
  },
});
```

- `perUserPerMinute`: the calls to `run` one user may make in the last sixty seconds; `0` takes none. `read` calls no AI, and has no limit of calls. The count lives in the memory of the server process: a restart forgets it, and each process of a server with several counts for itself. A request the gateway refuses before calling the provider does not count; one past the limit gets a 429 with `Retry-After`.
- `maxSourceChars`: the characters of the source, all its parts together, counted as JavaScript counts a string's `length`; `0` lets through only an empty source. `read` reads no file into more: a longer one is `too-long`.
- `maxInstructionsChars`: the characters of the operator's instructions; `0` lets operators send none.
- `maxFileBytes`: the bytes of a file `read` takes, and of a page `read/link` fetches, 10 MB (10485760) by default; `0` takes none, and reads no link.
- `linksPerUserPerMinute`: the pages one user may read from their links in the last sixty seconds, counted as `run`'s calls are; `0` reads none. A link the gateway refuses before fetching its page does not count; one past the limit gets a 429 with `Retry-After`.
- `mediaPerSource`: the media a file or a page gives at most, the first it shows; the answer says how many were left out (`mediaLeftOut`). `0` gives none ([The media of a source](#the-media-of-a-source)).
- `mediaPerUserPerMinute`: the media one user may have the gateway fetch or check in the last sixty seconds, counted as `run`'s calls are; one past the limit gets a 429 with `Retry-After`. `0` fetches and checks none, and a source then gives no media.
- `mediaMemory`: the bytes the media a server process is fetching or checking may hold together, 256 MB (268435456) by default. Each medium counts three times its kind's weight while it is fetched and checked (the operator's file, three times its size), since the server holds its bytes as they arrive, as it checks them and as it cleans them; one that does not fit waits for room, up to `web.timeout` seconds, then gets a 503 with `Retry-After`. One medium alone always passes.

- `maxPdfPages`: the pages of a PDF `read` reads; one with more is `too-long` before any page is read. `0` reads no PDF.
- `pdfSeconds`: the seconds the reading of one PDF may take, looked at before each page and after its text; past them it is `too-long`. One slow step, such as the text of a huge page, can overrun it, so it is no hard deadline; `maxFileBytes` bounds what a PDF can unpack. The reading runs on the server's event loop, as pdf.js does without a worker.

- `searchesPerCall`: the web searches one call of `search` may make, the cap the provider is given; `0` turns the search off.
- `findsPerUserPerMinute`: the calls of `search` one user may make in the last sixty seconds, counted apart from `run`'s; one past it gets a 429 with `Retry-After`. `0` turns the search off.
- `pagesPerFind`: the pages one call of `search` proposes at most, 8 by default and 20 at most (a larger value is read as 20); `0` turns the search off.

Past either length of `run` the request gets a 413. Besides the source and the instructions, a body of `run` may have 2 MB for the entities' descriptions. A larger one gets a 413 too: at once when its `Content-Length` says so, otherwise as soon as what has arrived passes the bound, before the rest is read. A request of `read` is bounded the same way: its body may have `maxFileBytes` bytes and 16 KB more for the form's own headers, and a file larger than `maxFileBytes` gets a 413, as does any file when it is `0`.

## The audit

Every call of `run` or `search` that reaches a provider leaves a record in the storage, written as soon as the provider answers, before its answer is read: who made it and when, the task (`fill`, `extract`, `search` or `write`), the entities (`type`, `label`, `endpoint`, `model`), the provider and the model that answered, for a provider that calls with a key the level that gave it (`key`, never the key), the version of the prompt, the tokens (those of the provider's [prompt cache](#the-prompt-cache) among them) and the web searches, the outcome (`answered`, `refused`, or `failed` with why: `cancelled` when the page went away) and how long it took. A call that failed after the provider started answering, as an answer cut at its cap, keeps the tokens the provider says it used: it is paid. Never the source, the instructions, the values, the text of a refusal, a query or a page. Records are sealed like the rest of the state, filed in the space of their user, and expire after `audit.retentionDays` days, 90 by default.

A request refused before the provider leaves no record, nor does a [preview](#preview-a-call). Without an open storage, `run` answers 503 and calls nothing: a call that cannot be audited is not made. When writing a record fails after the call, the server's log says so, and the answer still reaches the user.

Every change of the keys leaves a record too, under `actions:` in the audit's own space: an admin's assignment saved (and whether its key changed) or removed, the order of the groups, a user's own token saved or removed, with who did it and for whom. Never a key. So does every change of the admins' settings (`settings-saved`): who, which blocks and providers, and which rules of verification it made less prudent than the app's or Mapo's defaults, never the instructions or the words. The AI settings page reads both, for [the usage](#usage) and the changes; nothing else does.

## The secret and the storage

The gateway keeps its state on your app's server, in the Nitro storage mount `mapo-ai`. Every record is encrypted (AES-256-GCM) before it reaches the storage driver, with a key derived from a secret you set, so the files or keys of the storage hold no readable value and no user id; only the records' names (such as the day and time of an audit record) and their expiry stay in clear. `run` writes its audit there ([The audit](#the-audit)), and the server checks the secret and the mount when it starts.

### Set the secret

Give the server a random secret of at least 32 characters, in its environment. Make it with a generator, not by hand: with a copy of the storage, a secret that can be guessed can be tested offline.

```bash
# .env in development, the server's environment in production
NUXT_MAPO_AI_SECRET=<the output of: openssl rand -base64 32>
```

Set it at runtime only. The variable fills `runtimeConfig.mapoAi.secret`, which the module declares, empty and private. A value written there in `nuxt.config.ts` is copied into the server bundle at build time, and the module warns when it finds one.

| The secret                              | `nuxt dev`                                                                                              | Production                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Set, 32 characters or more              | Used                                                                                                    | Used                                                                                           |
| Not set                                 | A temporary secret, made at every start: the state lasts until the server restarts, and the log says so | The storage is closed: no value is read or written, and the log says so when the server starts |
| Shorter than 32 characters, or not text | The storage is closed                                                                                   | The storage is closed                                                                          |

The storage never falls back to keeping the state in clear. A value that the environment turns into a number, a boolean or JSON counts as not text. Without a secret, `nuxt dev` also loses the state each time it reloads after a change to the server's code, such as a file in `server/`: each reload runs the server in a new worker, with a new temporary secret.

Changing the secret makes the stored state unreadable. A record that does not open is skipped, with a warning in the log, and left in place: it stays until it expires or is replaced, and putting the old secret back opens it again. The records of a user are also filed under a name derived from the secret, so with a new secret they are no longer found. Keep the secret as you keep a database password; to start again with a new one, empty the storage.

### Where the state is kept

Unless the app mounts its own driver at `mapo-ai`, the module mounts the file system where the server runs on Node:

| Where the server runs                           | The folder                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------ |
| `nuxt dev`                                      | `.data/mapo-ai` in the app's root, as for Nitro's own `data` mount             |
| A Node server (`node .output/server/index.mjs`) | `./.data/mapo-ai`, from the directory the server starts in                     |
| A preset without Node (edge runtimes)           | None: the storage is closed until the app mounts a driver, and the log says so |

Serverless functions that run on Node, such as the `vercel`, `netlify` and `aws-lambda` presets, get the folder too, but a function's file system does not keep it: mount a driver there. In a container, put `.data/mapo-ai` on a persistent volume, or the state is lost at every deploy. Several instances need one shared storage and the same secret: a volume they all see, or a networked driver such as Redis.

Another driver is mounted as for any [Nitro storage](https://nitro.build/guide/storage). When its settings are known at build time, mount it in the Nuxt config; Nitro uses it in development too, unless `nitro.devStorage` mounts another driver there:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  nitro: {
    storage: {
      "mapo-ai": { driver: "redis", host: "redis", port: 6379 },
    },
  },
});
```

A mount in `nitro.devStorage` counts in development only: on the server the module's default applies, as for Nitro's own `data` mount.

When the driver's settings come from the environment, such as a password, mount it in a Nitro plugin of the app, which runs when the server starts. It first removes the module's default:

```ts
// server/plugins/mapo-ai-storage.ts
import redisDriver from "unstorage/drivers/redis";

export default defineNitroPlugin(async () => {
  const url = process.env.REDIS_URL;
  if (!url) {
    if (import.meta.dev) return; // the module's file system, in development
    throw new Error(
      "REDIS_URL is not set: the AI's state needs the shared store",
    );
  }
  const storage = useStorage();
  await storage.unmount("mapo-ai"); // the module's file-system default, if any
  storage.mount("mapo-ai", redisDriver({ url }));
});
```

Without `REDIS_URL` the plugin leaves the module's file system in development, where the redis driver would otherwise try a server on `localhost`, and stops the server in production, where each instance would otherwise keep a state of its own. The redis driver of unstorage needs `ioredis` in the app; an edge runtime, which cannot open the connection Redis needs, takes a driver that works over HTTP instead, mounted the same way.

The module checks the storage right after the app's plugins have run, so it finds the driver this plugin mounts. A plugin that mounts only after a network call, such as fetching a password, comes too late for that check: the startup log may report the storage as closed, and the first sweep waits for the next hourly round.

### Expiry

A record can carry an expiry. An expired record is never returned: it is removed when it is read, and the server sweeps the expired records when it starts and every hour. The sweep reads only each record's expiry, which is stored in clear beside the encrypted value, so it needs no secret: it runs even while the storage is closed for lack of a usable secret. A driver that expires keys on its own, such as Redis, is given the same expiry. Where the runtime allows no timer while the server starts, there is no sweep: expired records go when they are read, and the checks run at the first request.

## Options

Setting `mapo.ai` (or `mapoAi`) installs the module and turns the gateway on. Its options:

| Option         | Type                                                                                                           | Default                                | Description                                                                                                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin`        | `{ groups?: string[]; permissions?: string[] }`                                                                | `{}`: superusers only                  | Who administers the AI ([Admins](#admins))                                                                                                                                                     |
| `users`        | `{ groups?: string[]; permissions?: string[] }`                                                                | Not set: every signed-in user          | Who may use the AI ([Restrict who uses the AI](#restrict-who-uses-the-ai))                                                                                                                     |
| `providers`    | `Record<string, MapoAiProviderOptions \| false>`                                                               | `{}`: no provider, `run` answers 503   | The providers `run` may call, and their options ([Providers](#providers))                                                                                                                      |
| `default`      | `{ provider?: string; models?: { fill?: string; extract?: string } }`                                          | The first provider and its first model | What a request that names no provider or model gets                                                                                                                                            |
| `instructions` | `{ all?: string; fill?: string; extract?: string; write?: string }`                                            | `{}`                                   | The app's rules in every prompt ([The prompt](#the-prompt))                                                                                                                                    |
| `secretWords`  | `string[]`                                                                                                     | `[]`                                   | Words that name a secret field ([How the AI works](#how-the-ai-works))                                                                                                                         |
| `verification` | `{ dateYear?, bareHours?, timeZones?, oneWordQuotes?, richTextLinks?, soleNumber? }`                           | The prudent defaults                   | What a quote must hold for a value to be verified ([Verification](#verification))                                                                                                              |
| `readers`      | `Record<string, boolean>`                                                                                      | `{}`: every reader on                  | The readers of `read` turned off, or on, by id ([Turn a format off](#turn-a-format-off))                                                                                                       |
| `web`          | `{ allow?: string[]; deny?: string[]; userAgent?: string; timeout?: number; mediaTimeout?: number }`           | No host opened, 20 and 120 seconds     | How `read/link` and `media` fetch ([Read a web page](#read-a-web-page))                                                                                                                        |
| `limits`       | `Partial<MapoAiLimits>`: whole numbers from 0, for calls, characters, bytes, pages and the media of any source | As in [Limits](#limits)                | The limits of `run`, `read`, `read/link`, a source's media and `search`                                                                                                                        |
| `audit`        | `{ retentionDays?: number }`                                                                                   | `{ retentionDays: 90 }`                | How long an audit record is kept ([The audit](#the-audit))                                                                                                                                     |
| `prices`       | `{ currency?: string; providers: Record<string, Record<string, MapoAiModelPrice>> }`                           | None: tokens only                      | The prices of the app's models, for the usage's costs ([Usage](#usage))                                                                                                                        |
| `settings`     | `{ path?: string \| false; label?: string; usersApi?: string; groupsApi?: string }`                            | `/ai-settings`, "AI settings"          | The AI settings page ([AI settings](#ai-settings))                                                                                                                                             |
| `magicFill`    | `boolean`                                                                                                      | `true`                                 | Magic Fill on every detail page ([Magic Fill](#magic-fill))                                                                                                                                    |
| `mediaFolder`  | `number \| null`                                                                                               | `null`: the root                       | The folder of the media library where Magic Fill uploads a source's media at first, by its id; `NUXT_MAPO_AI_MEDIA_FOLDER` changes it when the server starts ([In Magic Fill](#in-magic-fill)) |
| `search`       | `boolean \| "pages"`                                                                                           | `false`                                | The web search of a record's pages, everywhere or on the pages that ask for it; `NUXT_MAPO_AI_SEARCH` changes it ([Search the web](#search-the-web))                                           |
| `write`        | `boolean`                                                                                                      | `false`                                | Writing a record's texts (`run` with `task: "write"`), off until `true`; `NUXT_MAPO_AI_WRITE` changes it ([Write a record's texts](#write-a-records-texts))                                    |

An entry of `providers` (`MapoAiProviderOptions`) takes `models` and `timeout`, at most 3600 seconds; `openai`, `anthropic`, `ollama` and `openai-compatible` also take `baseURL`; `openai` and `anthropic` take `effort` (`"low"`, `"medium"` or `"high"`, `"low"` by default), `writeEffort` (the same, for `write`, `"medium"` by default) and `promptCache` (`false` by default); every provider but the mock takes `adminModels` (`false` by default), which lets the AI's admins add models ([How the AI works](#how-the-ai-works)); `anthropic` takes `fallbacks` (`true` by default); `openai-compatible` takes `contextTokens`, a whole number of tokens from 1024 to 10,000,000 ([Providers](#providers)).

The module reads every option when the app builds, and warns about what it cannot read. A value it cannot read never widens what the AI may do: a `users` that names no group or permission it can read lets in only superusers and the AI's admins, a provider it cannot read is not enabled, a reader whose value it cannot read is off, a host of `web.allow` it cannot read is left out, a `web.deny` it cannot read keeps out every host, a limit it cannot read is `0`, the narrowest, and a `search` it cannot read is off. A rule of verification, or the audit's retention, that it cannot read keeps its default. The options reach the server in its private runtime config, never in the public one, complete with their defaults, so the environment can change one when the server starts, with Nuxt's variables: `NUXT_MAPO_AI_LIMITS_PER_USER_PER_MINUTE=50`. An option with no default that the config does not set, such as `default.provider`, is not in the runtime config, so no variable reaches it. The server reads the options again with the same rules, and logs once a value it cannot read. Nuxt merges the options as any configuration: across layers, and `mapoAi` with `mapo.ai`, lists add up instead of replacing each other, so a layer's `groups` and the app's are all kept.

The secret is not an option: it is the environment variable `NUXT_MAPO_AI_SECRET`, read when the server starts. The providers' project keys go in the environment too: `NUXT_MAPO_AI_PROVIDERS_OPENAI_API_KEY`, `NUXT_MAPO_AI_PROVIDERS_ANTHROPIC_API_KEY`, `NUXT_MAPO_AI_PROVIDERS_OLLAMA_API_KEY`, `NUXT_MAPO_AI_PROVIDERS_OPENAI_COMPATIBLE_API_KEY`, and `NUXT_MAPO_AI_PROVIDERS_<ID>_API_KEY` for an app's provider that declares `key`. The keys the AI's admins assign, and the users' own tokens, are kept sealed in the storage ([Keys](#keys)).
