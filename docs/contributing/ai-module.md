# Working on the AI module

How `@mapomodule/ai` is built, why it is built this way, what it does well and where it falls short, and how to extend it. What the package offers to app developers is on [AI-assisted entry](/modules/ai); this page is about its source and its design. The package is experimental and grows one piece at a time: the page describes the code as it is, and its last section says what comes next.

## Where the module is going

The module is meant to help an operator enter data with a language model, in two ways:

- **Magic Fill**, to fill the form of one record from a text, a file or a page, with the media they refer to;
- **Import AI**, to extract several related records from a long source.

In both, the model only proposes: the operator reviews every value before anything is saved, and the gateway never writes to the backend.

Magic Fill is complete; Import AI is not started. The package installs the gateway, behind the backend session: `status`; `read`, which reads a file into text with Mapo's readers or the app's, and `read/link`, which fetches the page of a link and reads it the same way; `run`, which builds what the AI is asked from a record's descriptions, calls a provider (the `mock`, a model in OpenAI's or Anthropic's cloud through `openai` or `anthropic`, a model on the app's own servers through `ollama` or `openai-compatible`, or one the app registers) and answers the outcome of each field, with an audit of every call in an encrypted storage on the server; and the routes of the keys, where the AI's admins assign provider keys and models and each user may save a token of their own, so that each call uses the key nearest its user. In the browser, `useMapoAiFill()` fills a detail form through `run` and `useMapoAiRead()` sends a file to `read` and a link to `read/link`: Magic Fill is built on them, with its panel, banner and preview on every detail page, and puts a source's media into the app's media library only when the operator applies them, and the AI settings page calls the routes of the keys. Under them is the shared core both features run on: what the AI may fill in a record, what it is asked, and how its answer is checked. The core is pure TypeScript; the types of its results are public, since `run` answers them.

Magic Fill also finds a record's pages on the web, where the app turns it on (`search`, [Searching the web](#searching-the-web)). What comes next is in [Next and nice to have](#next-and-nice-to-have): the import of several records.

## How a value travels

```text
backend schema ──┐
                 ├──► entity model ──► contract ──► prompt ──► provider ──► answer ──► sanitizer ──► one outcome per field
form fields ─────┘    entity.ts        contract.ts  prompts/   providers/   unknown    sanitize.ts   empty | filled | discarded
                      └──────────────────── the gateway, POST /_mapo/ai/run ─────────────────────┘
                                                                                                        │
                                       the form ◄── verified on an empty field: in; the rest: marked ◄──┘
                                                    useMapoAiFill(), fill.ts
```

Before them, a file the operator gives becomes text: `POST /_mapo/ai/read` reads it with the reader of its format, and the page sends that text as the source of `run` ([Reading files](#reading-files)).

1. **The entity model** says which fields the AI may fill, with their kind of value, limits and choices, and which fields it must leave alone, with the reason.
2. **The contract** is the strict JSON Schema the model's answer must follow, the same for every provider, with the fields behind it.
3. **The provider** gets the prompt the gateway composed in layers, the source and the contract's schema, and returns the model's answer. Mapo ships the `mock`, which answers without a model, two providers for models in a cloud, `openai` and `anthropic`, and two for models on the app's own servers, `ollama` and `openai-compatible`; an app can register its own.
4. **The sanitizer** reads the answer as outside data, turns each value into the form's type, discards what breaks a rule, and checks each value against the quotes the model gives from the source.
5. **The page** applies the outcomes: `useMapoAiFill()` writes a verified value into an empty field, and marks every other one for the operator.

A filled value is either **verified** or **to check**, and the difference matters: `useMapoAiFill()` applies a verified value on an empty field without a preview, and shows everything else to the operator first; Magic Fill will keep that rule. Many of the core's rules exist to keep that word honest.

## The package

| File                              | Role                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/module.ts`                   | The Nuxt module: routes, plugins, server and app imports, private runtime config, hook types                                 |
| `src/storage.ts`                  | At build time, the storage's default mount                                                                                   |
| `src/access.ts`                   | At build time, the `admin` and `users` options                                                                               |
| `src/settings.ts`                 | At build time, the `settings` option: the settings page's path and label, the users' and groups' endpoints                   |
| `src/runtime/server/routes/`      | The gateway's Nitro handlers, one file per route                                                                             |
| `src/runtime/server/auth/`        | Who calls the gateway: the session, the rules, the hook                                                                      |
| `src/runtime/server/run/`         | The `run` route's request, contract, options, policy, limit, audit and operation                                             |
| `src/runtime/server/providers/`   | The provider interface, the registry, the mock and the providers for cloud and local models                                  |
| `src/runtime/server/readers/`     | The readers of files, their registry, and the `read` route's request and operation                                           |
| `src/runtime/server/links/`       | The pages of links: the rules, Mapo's fetcher on Node with the guard of the network, the app's fetcher, the operation        |
| `src/runtime/server/media/`       | A source's media found, their tickets, whether they are on                                                                   |
| `src/runtime/server/media/check/` | The checks of a media file: its type from its bytes, an image cleaned without re-encoding, a document's code                 |
| `src/runtime/server/keys/`        | The chain of keys, the admins' assignments in one sealed record, the users' own tokens, the key routes' wiring               |
| `src/runtime/server/settings/`    | The settings page's server: the preference, the check of a connection, the admins' settings                                  |
| `src/runtime/server/usage/`       | The usage and the changes, read from the audit and summed when read; their costs                                             |
| `src/runtime/server/body.ts`      | A request's body read up to a bound, for `run`, `read`, `read/link` and the routes of the keys                               |
| `src/runtime/server/zip.ts`       | A ZIP's directory, and one part unzipped within a bound: for the XLSX reader and the checks of media                         |
| `src/runtime/server/prompts/`     | Mapo's base rules and the prompt in layers                                                                                   |
| `src/runtime/server/storage/`     | The sealed storage of the gateway's state                                                                                    |
| `src/runtime/server/plugins/`     | When the server starts: the storage's checks and sweeps, the providers `run` will not call                                   |
| `src/runtime/shared/entity.ts`    | The entity model                                                                                                             |
| `src/runtime/shared/contract.ts`  | The contract compiler                                                                                                        |
| `src/runtime/shared/sanitize.ts`  | The sanitizer and the verification rules                                                                                     |
| `src/runtime/shared/citations.ts` | Finding a quote in the source, and a value in a quote                                                                        |
| `src/runtime/shared/markdown.ts`  | Restricted Markdown, the rich text the model writes                                                                          |
| `src/runtime/shared/dialect.ts`   | The `x-mapo-ai` keyword: a `hint` for the model, `exclude`, `list: false`; a descriptor's `ai` read the same way             |
| `src/runtime/shared/patterns.ts`  | The bound on a pattern's work, before the sanitizer runs it                                                                  |
| `src/runtime/shared/gateway.ts`   | The gateway's response types and the contract version                                                                        |
| `src/runtime/shared/fill.ts`      | The browser's half of `run`: the request, the answer read, what goes into the form                                           |
| `src/runtime/shared/read.ts`      | The browser's half of `read` and `read/link`: the file sent as a form, the link as JSON, the answers read                    |
| `src/runtime/shared/media.ts`     | The kinds of media, why the checks refuse a file, what the cleaning of an image takes away                                   |
| `src/runtime/shared/settings.ts`  | The settings page's reading of the backend's users and groups, as DRF lists them                                             |
| `src/runtime/composables/`        | `useMapoAiFill()`: an answer applied to a detail form, with marks, undo and errors; `useMapoAiRead()`: a file sent to `read` |
| `src/runtime/components/`         | `MapoAiSettings` and its parts, with Nuxt UI; `settingsClient.ts` in `composables/` is their client                          |
| `src/runtime/pages/`              | `ai-settings.vue`, the page the module adds when the app has none on its path                                                |

The rules for the code are in `packages/@mapomodule/ai/AGENTS.md`: `runtime/shared` stays free of Nuxt, Nitro, Vue and Node imports, secrets stay on the server, outside data is `unknown` until a validator reads it, nothing that keeps the AI out may be lost, one schema serves every provider, the state is sealed and fails closed, no pattern runs unbounded, `run` builds what it asks and spends last, and the page writes only what the answer verifies on an empty field.

## The entity model

`buildAiEntity({ schema, fields }, { exclude })` reads two JSON Schemas in Mapo's dialect:

- the **backend's**, from `OPTIONS`, DRF metadata or an OpenAPI document, normalized by `@mapomodule/utils` ([JSON Schema and forms](/uikit/form/schema-to-form#from-drf-metadata-and-openapi));
- the **form's fields**, as `mapoAiFieldsSchema()` writes them: `fieldsToJsonSchema()` with each descriptor's `ai` as `x-mapo-ai`, auto-imported for a page that calls `run` itself.

Both are read with the form's own reader, `useFormFromSchema`, so the AI sees the field types the form shows. With both sources, the form's fields decide which fields exist and of which type; the backend adds its limits, and on each side the stricter limit wins. A disagreement the merge cannot settle becomes a warning for the developer (`type-conflict`, `readonly-conflict`, `choices-conflict`, `limits-conflict`, `unreadable-source`, which names the nested value when it is in one: `speakers.*`) or a field the AI leaves alone.

### Nested values

- **An object** the form shows as one field, the SEO block or an object read from a schema, is filled through its own fields, under dotted keys: `seo` gives `seo.title`, `seo.description` and `seo.permalink`. The form's object decides which fields exist when it lists them; an object type of the app's lists none, and then the backend's object does. The fields of an optional object are optional.
- **A repeater** becomes a `list` field. Its `items` are read as an entity of their own, from the items of both sources, with every rule of this page: a secret, a read-only value or a file inside an item stays out, and a media field inside an item picks a medium only as any media field does. When the items vary, each template (`_template`) is read on its own, and `_template` is no field. Of two templates with the same key, the last counts, as in the form's reader.
- **The map field** becomes `coordinates`: one value, `{ lat, lng }`. A part kept out keeps the whole point out: `exclude: ["place.lat"]`, or a secret or an exclusion on `place.lng` in the backend.
- Objects and lists are followed one inside the other down to eight levels, more than a real form has. A schema that contains itself is followed once, and the list that would repeat it stays out. The contract then keeps what the providers accept.
- `exclude` reaches inside: `speakers.email`, or `speakers.*.email`, keeps the email of every speaker out; `speakers.*` and `seo.*` keep the whole list or object out.
- A translatable repeater or object is one value per language, and so is everything inside it.

A nested value is read from one declaration of each source, but what keeps the AI out is read from all of them, on both sides: every declaration on the way to the value, union branches and conditions included, and the items of every list (`speakers.*.pin`). A key names a secret with the keys around it, templates included: `key` in an object, a list or a template `api` is `api.key`.

### What keeps the AI out

| Reason        | When                                                                                                                                                                                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `secret`      | `writeOnly`, `noDraft`, a `password` format or input, or a key that names a password, a token, a secret, credentials, an API, signing or session key, a JWT, an OTP, a database URL (`new_password`, `auth_token`, `apiKey`, `api.key`, `smtp_pass`), or one of the app's and the admins' words (`secretWords`)           |
| `readonly`    | The form does not let the operator change it                                                                                                                                                                                                                                                                              |
| `excluded`    | `x-mapo-ai: { exclude: true }` on either side, or the `exclude` option                                                                                                                                                                                                                                                    |
| `media`       | A file or a media, on either side                                                                                                                                                                                                                                                                                         |
| `relation`    | A relation whose endpoint is unknown, so no record can be looked up                                                                                                                                                                                                                                                       |
| `unsupported` | A list without choices, a value without a JSON type, a `$ref` to nothing, a value of unknown shape (`field:` types, an object without properties), a repeater with nothing to fill. When every field of a repeater's items is left alone for one reason, the repeater takes that reason: a list of media alone is `media` |
| `conflict`    | The form and the backend leave no valid value: no shared choice, or limits that exclude each other                                                                                                                                                                                                                        |

A flag that keeps the AI out counts wherever a schema writes it: beside a union or inside one of its branches, behind a `$ref`, on an object around a dotted key, in a part of the schema the form's reader cannot read, inside the items of a list, or in another declaration of a nested value. The reader resolves schemas for display and drops some of these flags; the entity model looks through every variant instead. Losing one would hand a password or a read-only value to the model, so when in doubt the model leaves the field out.

### Strengths and weaknesses

- **One model for both sources**, built by the same reader as the form: the AI never fills a field the form does not show, nor with a type the form would refuse.
- **The keep-out rules fail closed**: a schema the reader cannot read keeps the AI out of what it cannot read, instead of letting it in.
- **Secrets by name are a net, not a guarantee.** DRF's `OPTIONS` does not publish `write_only`: without `noDraft` or a password input, a secret is recognised only by the words of its key, which cover the common names but not every one. Mark secret fields explicitly, or add the words of the key to `secretWords` (the app's option, the admins' page).
- **Nested values follow the same rules.** The items of a list are entities of their own, built by the same code as the record, and what the declarations around them say reaches them by path. A secret's name counts with the keys around it, and a point with its parts.
- **A nested value takes its limits from one declaration.** Its keep-out flags come from every declaration, but a second declaration of an object or a list adds no limit to its fields.

## The contract

`compileFillContract(source, options)` asks for the values of one record. `compileExtractContract(sources, options)` asks for the items of one or more entities, each with a `ref` that other items can link to. A source is the entity model with a `label`, a `description`, the `endpoint` its records live at, the `relationChoices` (the records a relation may point to, when they are few enough to list) and `evidence`, the quotes from the source, asked for by default. `options.language` is the language of translatable values. A relation inside a list's items finds its records in `relationChoices` under its path, `*` standing for the item: `speakers.*.organisation`.

### One schema for every provider

The answer's schema stays inside what every provider accepts in strict mode: objects whose keys are all required, strings, arrays and string `enum`s; no `null`, no numeric or length limits, no formats. A value the source does not give is `""` or an empty list. What the schema cannot say (formats, limits, long lists of choices, the rich text's markup) goes in each property's description, and the sanitizer enforces it.

The compiler measures the schema it builds against the providers' limits (at most 250 values in one `enum` and 1000 in the whole schema, 5000 properties, 100,000 characters of names and values) and moves the longest lists into the descriptions until the schema fits. When nothing more can move, it throws rather than build a contract a provider would reject.

### Lists, templates and depth

A list is an array of items. Each item is an object with its fields, named in the item (`name`, `role`), and its own `evidence`, so a quote never needs an index to find its item. When the items vary, the item also has `_template`, one of the templates; a template's fields carry its key (`hero_title`), and the description tells the model to leave them empty in the other kinds of item. `evidence` and `_template` are the item's own names: a field called `evidence` becomes `evidence_2`. The record's `evidence` names the record's own values only.

Nesting is counted as the tests count it: every schema on the deepest way through the answer, the root and the leaf included, at most ten. With quotes, Magic Fill holds two lists one inside the other and Import AI one, since its records sit two levels lower; a list that would go deeper is left out and listed in the entity's `omitted`, with its path (`blocks.*.gallery`). A point of a map is asked for as `"latitude, longitude"`, and only when the source writes both numbers.

Lists and points changed the shape of the answer: `AI_CONTRACT_FORMAT_VERSION` is 2.

### Strengths and weaknesses

- **One shape for every provider** means one sanitizer and one set of tests, whichever model answers.
- **A limit written only in a description can be ignored by the model.** The sanitizer then discards the value with its reason: a broken limit costs a value, never a wrong save.
- **A large entity makes a large prompt.** With the schema in the prompt, a form of about 200 fields measured some 28,500 tokens on a local model.
- **Depth is counted the prudent way.** The providers do not say whether a leaf or an array counts as a level; counting both keeps every provider safe, at the price of one level of lists in Import AI. The branches of Import AI's one `anyOf` count at the union's level; counted one level lower, Import AI would still fit, at exactly ten.

## The sanitizer

`sanitizeFillAnswer(contract, answer, options)` and `sanitizeExtractAnswer(contract, answer, options)` read the answer as outside data, property by property, and never throw on it. Each field gets one outcome:

| Outcome     | What it carries                                                                                                                                                             |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `empty`     | Nothing: the source does not give the value                                                                                                                                 |
| `filled`    | The value typed for the form, its quotes, and `verified`. For a list, the values taken out (`dropped`) and whether it is shorter than its minimum (`tooFew`), both to check |
| `discarded` | The reason (`format`, `not-listed`, `too-short`, `too-long`, `too-low`, `too-high`, `step`, `pattern`, `too-many-values`) and what the model wrote, for the operator to see |

Values come back as the form saves them: numbers, booleans, normalized dates and times, choices mapped back to their value (`"1"` becomes `1`), relations as `{ id }`, `{ search }` or `{ item }`, a point as `{ lat, lng }`. Rich text arrives as restricted Markdown and becomes HTML from a closed list of tags, `p`, `ul`, `ol`, `li`, `strong`, `em`, and `a` with an `http` or `https` address; everything else becomes escaped text, so no HTML the model writes reaches the page. What the answer has that cannot be used becomes a warning, with its path in the answer. A field's pattern runs only within a bound on its work ([Patterns from outside](#patterns-from-outside)): a value whose pattern could not be tested is kept and never verified.

A list's outcome holds its items: each with its template, the outcome of each of its fields and its own `verified`. An item without a value is skipped, since models pad lists; one that is not an object, names no template of the list, or has every value discarded is taken out (`dropped`). An item is verified when every value it gives is, none was discarded and it has every value its fields require; an item that repeats one before it, or follows a template, is not, since no quote proves a second item or which kind of block it is. A list is verified only when every item is, none was taken out and it is long enough; too many items discard it (`too-many-values`). Its value is the items as the form saves them, dotted keys as nested objects and `_template` when the items vary, every key as data (`__proto__` included). `outcomesByPath(fields)` gives every outcome under the path of its value in the form, the way the form's annotations are keyed: `speakers.0.name`, with the indexes of the list's value. A value inside a list is applied with its list: only the list's own `verified` lets Magic Fill skip the preview.

### Patterns from outside

The sanitizer tests a field's patterns on the AI's values, and the patterns come from the schemas, which may come from outside. JavaScript's matcher backtracks: `^(a+)+$` takes about a second on 28 characters, and twice as long with each two more, and a counted repeat such as `a{5000}` walks the value one character at a time, from every position. Before a pattern runs, `patterns.ts` reads it into its parts and bounds, for the value's length, the ways each part can match and the steps it takes to try them all, as a backtracking matcher would:

- a sequence tries the rest after each way of its first part, and alternatives add up;
- a repeat walks its rounds and gives them back; a repeat of something that matches several ways multiplies them at each round, and a repeat of something that can match nothing is not bounded by the value's length;
- a back-reference has no bound;
- a pattern without `^` is tried from every position.

A test runs when its bound is at most ten million steps, and the tests of one answer share fifty million. A value whose pattern could not be tested is kept and never verified: one too costly, one JavaScript cannot read, and one whose matcher fails while it runs, as it does when a value is long enough to exhaust its stack. The bound is rough on purpose: it may call a harmless pattern costly, as `^([a-z]|[0-9])+$`.

## Verification

A filled value is **verified** when a quote the model gives is found in the source and holds the value. Without the source's text, nothing is verified.

### Finding a quote

A quote is searched as whole words, once the differences a copy brings are evened out: case, Unicode forms, typographic quotes and dashes, runs of spaces, the borders of a table's cells (`|`, as the readers of sheets write a row), and the words a PDF splits at the end of a line. Without the borders a quote that takes two cells of a row was found only when the model copied the `|` too, so a value a sheet repeats in one word (a category, a status) could hardly be verified. A quote that skips words with `...` is found when each of its parts is, in order. It needs at least two words or numbers, or one word that the source writes only once: `impilabile` can be found, `il` never.

### Where a quote was found

`run` gives the verification the source's parts as well as their text joined (`SanitizeOptions.parts`), so a quote found says where it stands (`AiQuote.at`, R211, B7): the first part that holds it whole, by its name, and, in a part that starts with a page's mark, as the reader of PDFs writes it, the first page that does: a line `[Page 99]` inside a pasted text or a web page names no page. The marks of a PDF's pages (`[Page 2]`, `pageMarkOf()`) are the reader's words: they are taken out before any search, so a quote across two pages is found, and has its part without a page. A quote across two parts, or in a part without a name and without pages (a pasted text), has no place. The search runs only for a quote found, on readings of each part and each page built once per answer, so it costs about as much as the search in the whole source.

The model's `where` stays in the answer as it wrote it, a hint nothing checks, and the mark no longer shows it: a model that says "page 9" for a quote on page 2 misled the operator. The mark and Magic Fill's preview show `at` instead (`mapoAiQuotePlace()`): "programme.pdf, page 2", the part alone, or the page alone. `at` is an optional field of the answer, so a page of before ignores it and the contract's version stays.

### What a found quote must hold

| Value                   | The quote must hold                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text, email, colour     | The whole value, as whole words, also once the quote's Markdown markup is removed. A summary longer than its quotes is never verified                                                                                                                                                                                                                                         |
| Address                 | The whole address, with its scheme or without: not a longer path, a query or another host (`teatro.it/biglietti/2027`, `teatro.it/biglietti?evento=42`, `www.teatro.it`)                                                                                                                                                                                                      |
| Rich text               | Its words, and the address of each of its links                                                                                                                                                                                                                                                                                                                               |
| Number                  | The number, written in a way that reads as one number only: `12,5` is 12.5, while `1.500` (1500 or 1.5) verifies nothing; by default (`soleNumber`) the only number of the quote, so `6 stars out of 5` verifies neither 6 nor 5, and a date, a time, a range or `1.500` beside it counts as another number                                                                   |
| Choice, listed record   | Its label, or its value when the value is a word                                                                                                                                                                                                                                                                                                                              |
| Name to search for      | The name                                                                                                                                                                                                                                                                                                                                                                      |
| Date                    | The day, the month and the year: in digits that read one way (`14/10/2026`, `10/14/2026`, never `03/04/2026`), or with the month in words (`14 ottobre 2026`, `October 14th, 2026`, `14. Oktober 2026`). A year in two digits is no year                                                                                                                                      |
| Time                    | The hours and the minutes: `21:00`, `21.30`, `21h30`, `9:30 pm`, `9 pm`                                                                                                                                                                                                                                                                                                       |
| Date and time           | One day only, the time, and on that very time the value's time zone: the same offset (`21:00Z`, `T21:00:00+02:00`, `21:00 UTC+2`), or none, with no zone written elsewhere in the quote                                                                                                                                                                                       |
| Point of a map          | Its two coordinates in a row, each with decimals, a degree sign or a hemisphere letter (`N`, `S`, `E`, `W`, `O`) before or after it; the letters say which is the latitude, otherwise it comes first. `45,4642 N e 9,1900 E` and `9.1900 E, 45.4642 N` verify `45.4642, 9.1900`; the numbers swapped, a number twice or two numbers apart (`45 posti, 9 euro`) verify nothing |
| List                    | Every value of every item, through the quotes of its own item; an item that repeats another, follows a template or lacks a value its fields require is never verified                                                                                                                                                                                                         |
| Yes/no, link to an item | Nothing more than being found, with two words or more                                                                                                                                                                                                                                                                                                                         |

A quote of one word verifies only a value it is whole: a text, a label or a number, never a yes/no, a date, a time or a link to an item.

### The verification rules

What a quote must hold is a set of named rules with prudent defaults, `DEFAULT_VERIFICATION_RULES`, which the sanitizer takes as `options.rules`. `verificationRulesOf(value)` reads them from a value of any shape, such as stored settings: a rule given with a value of the wrong type keeps its default, so a malformed setting never loosens the check. No rule can verify a value without a quote found in the source.

| Rule            | Default    | Changed                                                                                                         |
| --------------- | ---------- | --------------------------------------------------------------------------------------------------------------- |
| `dateYear`      | `true`     | `false`: the day is enough, and `14 ottobre` verifies 14 October of any year                                    |
| `bareHours`     | `false`    | `true`: an hour alone from 13 to 23 counts (`alle 21`), when the quote writes no other time and no other number |
| `timeZones`     | `true`     | `false`: the time zone of a date and time is not compared                                                       |
| `oneWordQuotes` | `"unique"` | `"never"`: a quote of one word is never found                                                                   |
| `richTextLinks` | `true`     | `false`: rich text is verified by its words alone                                                               |
| `soleNumber`    | `true`     | `false`: a number verifies when its quote writes it, whatever other numbers the quote writes                    |

The app changes them with the `verification` option, which `run` applies to every answer. They will also become a setting that admins can change, for the whole app or for one entity.

### Strengths and weaknesses

- **It fails safe.** Whatever it cannot read leaves the value to check. Against answers recorded from two local models, none of the values they got wrong comes out verified, the midnight, the year and the time zone they invented included.
- **It proves that a value is in the source, not that it belongs to this field.** A model that puts the right words in the wrong field, with the right quote, still gets a verified value.
- **Month names come from `Intl`**, in Italian, English, French, German, Spanish, Portuguese and Dutch, as the runtime writes them, full and short. A date in words in another language never verifies, and stays to check; so do a time zone named by letters (`CET`) and a time in words (`alle nove`). In the quote of a date and time, `12.50` reads as a time.
- **One quote, one moment.** A quote that writes two days never verifies a date and time, because the time could belong to either; a time zone counts only on the time it follows.
- **Strict rules cost reviews.** An Italian `alle 21` is not a time unless `bareHours` is on, and an ambiguous number such as `1.500` never verifies.
- **A point verifies only as a pair of decimal degrees.** Labels between the numbers (`lat 45.46, lng 9.19`), degrees with minutes and seconds (`45°27′51″N`) and whole degrees (`45, 9`) verify nothing, and the point stays to check.
- **A templated list always needs a look.** Which kind of block an item is, is the model's choice: no quote can prove it.

## The storage

The gateway's state lives on the app's server, in the Nitro mount `mapo-ai`, and every record is sealed before it reaches the driver. The audit of `run`, the admins' assignments of keys and the users' own tokens are written there. The gateway's routes reach it through `useMapoAiStorage(event)`, which reads the secret through the request's event (on Cloudflare Workers the environment arrives with the request) and throws a 503 while the storage is closed.

| File                                    | Role                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/storage.ts`                        | At build time: mounts the file system at `mapo-ai` when the app mounts nothing there                                    |
| `src/runtime/server/storage/sealed.ts`  | Envelopes, a key per purpose, users, expiry and the sweep; pure, as `runtime/shared` is                                 |
| `src/runtime/server/storage/secret.ts`  | `NUXT_MAPO_AI_SECRET`, read as outside data, and what the log says about it                                             |
| `src/runtime/server/storage/nitro.ts`   | The wiring to the mount and the runtime config: `useMapoAiStorage(event)`, and `mapoAiStorageState(event)` for `status` |
| `src/runtime/server/plugins/storage.ts` | When the server starts, after the app's plugins: the checks, the first and hourly sweep                                 |

### A sealed record

What the driver stores for one record, here the file `staging/b1.sealed` of the default mount:

```json
{
  "v": 1,
  "kid": "5a67ec5c27baeea6",
  "iv": "Ml-g-E0c1r8Vz28N",
  "ct": "RPjxm0a7Y1Vd…",
  "exp": 1800000005000
}
```

- `ct` is the value, as JSON, encrypted with AES-256-GCM, with its tag; `iv` is a random 12-byte nonce, new at every write.
- The key is derived from the secret with HKDF, one for each purpose of `STORAGE_PURPOSES` (`audit`, `keys`, `tokens`, `settings`, `catalog`, `staging`). `kid` names the key without revealing it, so a record sealed with another secret or for another purpose is told apart from a damaged one. The derivation leaves the envelope's version out: a new format of the envelope keeps the keys and the users' spaces.
- The seal also authenticates the record's path in the mount, the envelope's version and its expiry, `exp`, which stays in clear for the sweep: a record copied to another key or user, or whose expiry was moved, does not open.
- Every record's name on the driver ends with `.sealed`. No key segment has a dot, so a record never takes the name of the folder of the records under it: a batch `b1` and its drafts `b1:d1` are `b1.sealed` and `b1/d1.sealed` on a file system.
- What comes back is outside data: `get(key, read)` hands it to the caller's validator, and returns `undefined` when there is nothing, when it has expired, when it does not open or when the validator refuses it.

Everything is WebCrypto, with no Node import, so the same code runs on every server runtime Nitro targets.

### Purposes and users

`createSealedStorage({ storage, secret }).store(purpose)` holds the records of one purpose, and `forUser(id)` resolves to those of one user within it, filed under `u:` and a keyed hash (HMAC) of the id: neither file names nor keys say who the users are. The purpose's own store lists, reads and removes every user's records too, as the admins' list of saved tokens does; it never writes in a user's space, which only `forUser()` does.

A key is up to 8 segments of lowercase letters, digits, `_` and `-`, each up to 64 characters, joined by `:`, and none is a name Windows keeps for a device (`con`, `nul`, `com1`…). Lowercase because a case-insensitive file system would merge `B1` and `b1`; a route checks an id from a request before it makes a key of it.

### Expiry and the sweep

`set(key, value, { expiresAt })` gives a record its expiry, in epoch milliseconds, later than now or `set` throws a `RangeError`. An expired record is never returned, and is removed when it is read. `sweepExpired()` removes every expired record of the mount, reading only `exp`, so it needs no secret and runs while the storage is closed; the plugin runs it when the server starts and every hour, and skips a round while nothing is mounted, so a driver mounted later is swept from the next round. A driver with its own expiry, such as Redis, also gets `ttl`, in seconds.

The plugin starts on a zero `setTimeout`, once the app's own plugins have run (Nitro runs the plugins of modules before the app's): an app can mount its driver at `mapo-ai` from a plugin, with a password read from the environment, in place of the module's default.

Some runtimes allow no timer while the server starts: Cloudflare Workers run the plugins in their global scope, where a timer throws, and a plugin that throws stops the server. The plugin catches it: the checks run on the first request, with its event, which carries the environment there, and expired records go only when they are read. The tests cover it with a `setTimeout` that throws; it has not run on workerd.

### Without a secret

| `NUXT_MAPO_AI_SECRET`                                                    | `readMapoAiSecret()`      | The storage                |
| ------------------------------------------------------------------------ | ------------------------- | -------------------------- |
| 32 characters or more                                                    | `set`                     | Open                       |
| Not set, in `nuxt dev`                                                   | `temporary`, for this run | Open, and lost at restart  |
| Not set, in production                                                   | `missing`                 | Closed                     |
| Shorter, or not text (the environment can turn it into a number or JSON) | `too-short`, `not-text`   | Closed, in development too |

In `nuxt dev` a run also ends when the server code reloads: Nitro starts a new worker, which makes a new temporary secret.

Closed means no value is read or written: `useMapoAiStorage(event)` throws a 503, and the log says why when the server starts. Only the sweep still runs, since it reads `exp` alone. A secret that is set but unusable is never replaced by a temporary one, which would hide the mistake.

Without a mount, the storage is closed too, rather than kept in the memory of one process. The default mount follows the rules of Nitro's own `data` mount, and its `node` flag: `nuxt dev` and every preset that runs on Node get the folder, serverless functions included, where it does not outlive the instance; the other presets get nothing. A mount the app declares in `devStorage` alone counts in development only.

### Strengths and weaknesses

- **It fails closed.** Without a usable secret or a mount no value is read or written: no fallback to clear text, nor to one process's memory.
- **It never deletes what it cannot read.** A secret changed by mistake leaves the state unreadable but intact, and the old secret opens it again. The other side: after a deliberate change, the old records stay until they expire, and those without an expiry until someone empties the storage.
- **A user's space depends on the secret.** With a new secret, every user gets a new space, and their old records are no longer found.
- **One secret at a time**: there is no rotation yet.
- **The secret's strength is all there is.** HKDF does not slow down guessing, and the key id lets a copy of the storage test a guessed secret offline: the secret must be random, not a passphrase.
- **The sweep reads every record** of the mount once an hour: right for the hundreds of records of a backoffice, slow for millions.
- **Last write wins.** Nothing locks a record: of two writes to one key at the same time, the second stays, and a record written again between the read and the removal of an expired one is removed too.
- **Several instances need a shared driver**, and one secret. The file-system default fits one server, or a volume all of them see.
- **No sweep where timers are not allowed at startup**, such as Cloudflare Workers: expired records go only when they are read.
- **The default trusts Nitro's `node` flag**, not whether the file system keeps what is written: a serverless function on Node (`vercel`, `netlify`, `aws-lambda`) gets a folder that does not last, and the app must mount a driver.

## Authentication

Every route of the gateway starts with one of three functions of `auth/nitro.ts`:

- `requireMapoAiSession(event)` for a route that acts: it refuses with 403 a user the app's rules refuse;
- `requireMapoAiAdmin(event)` for what only the AI's admins may do;
- `readMapoAiCaller(event)` for `status`, which answers a refused user (`allowed: false`) instead of refusing them.

The gateway keeps no session of its own: the backend says who is signed in, as it does for the rest of the backoffice.

| File                                 | Role                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| `src/runtime/server/auth/user.ts`    | The user read from `userInfoApi`'s answer, and the rules: admin, users, a model's permission |
| `src/runtime/server/auth/session.ts` | The answer of the backend for a cookie, and 30 seconds of memory of it; pure                 |
| `src/runtime/server/auth/nitro.ts`   | The wiring: Nitro's local fetch, the runtime config, the hook, the cross-site check          |
| `src/runtime/server/auth/hooks.ts`   | The `mapo-ai:user`, `mapo-ai:prompt` and `mapo-ai:read` hooks, typed for server code         |
| `src/access.ts`                      | At build time: `admin` and `users` read, with a warning for what cannot be read              |

### How a request is let in

1. **A request that changes something must come from the app's pages.** For any method but GET, HEAD and OPTIONS, a `Sec-Fetch-Site` other than `same-origin` gets a 403 before the backend is asked: the session cookie would otherwise let another site spend the user's AI. A client that sends no `Sec-Fetch-Site` is let through: no browser, an old one, or a page served over plain HTTP.
2. **The session.** The request's `cookie` header, and nothing else, goes to `userInfoApi` (from `runtimeConfig.public.mapoCore`, core's default otherwise) through `useNitroApp().localFetch`, under `app.baseURL`: the same path core's session restore takes, so the app's own proxy to the backend sees the call and handles its cookies as for any other. A URL with a protocol goes straight to the backend it names. A `userInfoApi` among the gateway's own routes would make every request call itself without end: the gateway refuses it, with a 502 and the reason in the log.
3. **The backend's answer.** 401, or 403 as DRF's session authentication answers an anonymous request, means nobody is signed in: the gateway answers 401. Anything else that is not a user, such as a 5xx, a page that is not JSON, an object without an `id` or a backend that cannot be reached, gets a 502 and a line in the server's log. It is never a 401, which would send the browser to the login page for a backend that is only down.
4. **The user** is read with zod, as outside data: an object with an `id`, text or a number. The other fields are read leniently and never grant more than they say: only `is_superuser: true` makes a superuser, only strings are groups, and the permissions are read by `userPermissions()` of `@mapomodule/utils`, which the auth store uses too, so the gateway and the interface read the same permissions. On superusers the gateway is stricter: the interface takes any true value of `is_superuser`, the gateway only `true`. The user and the payload are frozen, deep: they are remembered and handed to hooks.
5. **The memory.** A user the backend returned is remembered for 30 seconds under a SHA-256 of the cookie, never the cookie itself, at most 1000 of them, the oldest going first; requests that arrive together with one cookie share one call. A refusal or a failure is not remembered.
6. **The rules.** `admin`: superusers, and whom its groups or permissions pick. `users`: unset, everyone; set, superusers, the admins and whom it picks. Both are read again at every request from the private runtime config, where the environment may have replaced them: a rule that cannot be read picks nobody but superusers (and, for `users`, the admins), and the log says so once.
7. **The app's hooks.** `mapo-ai:user` runs on every request `users` lets in, the remembered ones too, with the request, the user, the payload and whether the user is an admin. A hook refuses with `allowed = false`. The context's `allowed` is a latch: once it is false, setting it again changes nothing, and anything but `true` is a refusal, so the rules of two plugins that each refuse some users both hold. A hook that throws fails the request with a 500.
8. **The answer.** A user the rules or a hook refuse is refused with 403 by `requireMapoAiSession`, and administers nothing. `status` answers them instead, with `allowed: false`.

### Why `status` answers a refused user

A page asks `status` to know whether to offer the AI at all, and "not for you" is a normal answer to that question, not a failure. As a 403 it would be an error on every page that asks, for a user who did nothing wrong, and through `$mapoFetch` core would show its permission-denied message on each of them. So `status` keeps the 401 for a missing session (the user must sign in, and `$mapoFetch` sends them to the login page) and answers a refusal with `allowed: false`; the routes that act keep the 403, because a call there from a refused user is a request that must not run.

`requireModelPermission(session, model, action)` refuses a call on a record of a model the user may not fill: `add_` for a new record, `change_` for an existing one, superusers always passing. `run` calls it with the `model` of each entity of the request, which the page declares; without one there is nothing to check. It keeps the gateway in step with an honest interface, which offers the AI only where the user may add or change; a crafted request can name another model, or none.

### Strengths and weaknesses

- **The backend stays the authority.** The gateway asks it, by the same path as core's session restore, so it works behind any backend integration that proxies `/api`, and a session the backend closes is closed for the gateway within 30 seconds.
- **Thirty seconds of trust.** A closed session, or a permission taken away, still counts for up to 30 seconds. The memory is per process: every server instance asks on its own, and a restart forgets everything.
- **Errors of the backend are not logouts.** A 502 leaves the browser's session alone; the log says what the backend answered.
- **Configuration fails closed.** A rule that cannot be read, at build time or at runtime, picks fewer users, never more.
- **The model comes from the browser.** The check keeps the gateway in step with an honest interface, and protects neither the data nor the cost: a crafted request can name a model the user may fill, or none, and is not checked. The gateway never writes to the backend, and the backend decides every save; what bounds the cost is `users`, the `mapo-ai:user` hook, the per-user limit of `run` and its audit.
- **The cross-site check trusts `Sec-Fetch-Site`.** Every current browser sends it, but only to HTTPS and `localhost`: on a site served over plain HTTP, and from an old browser, only the cookie's `SameSite` stands in the way. There is no `Origin` check, because a proxy in front of the app can change the host the server sees.
- **Groups are strings**, as the auth store reads them: a backend that sends group objects or pks matches no group, in the gateway as in the interface.
- **One backend call per session every 30 seconds, and every hook on every request**: a hook that asks something slow should keep its own memory.
- **One line in the log per request while the backend is down**, as for core's session restore: nothing folds them together.

## The run route

`POST /_mapo/ai/run` is the first route that spends. Its pieces:

| File                                      | Role                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `src/runtime/server/routes/run.post.ts`   | The route: the session, the body, the operation, stopped if its page goes away; `Retry-After` on 429 and 503 |
| `src/runtime/server/run/request.ts`       | The body as outside data: JSON by its type, a size bound before it is read, zod on the envelope              |
| `src/runtime/server/run/contract.ts`      | The contract, built by the gateway from the request's two descriptions                                       |
| `src/runtime/server/run/options.ts`       | The options of `run`, read at build time and again at runtime with the same rules; pure                      |
| `src/runtime/server/run/policy.ts`        | Which provider and model a request gets; pure                                                                |
| `src/runtime/server/run/limiter.ts`       | Each user's calls of the last minute, in the memory of the process; pure                                     |
| `src/runtime/server/run/audit.ts`         | The audit record: its key, its validator, its write                                                          |
| `src/runtime/server/run/run.ts`           | The operation and its preview (`run-preview.post.ts`), with their dependencies passed in                     |
| `src/runtime/server/run/nitro.ts`         | The wiring: the runtime config, the registry, the storage, the limiter, the `mapo-ai:prompt` hooks           |
| `src/runtime/server/providers/`           | The interface (`types.ts`), the registry (`registry.ts`), the mock (`mock.ts`), the cloud and local models   |
| `src/runtime/server/prompts/`             | Mapo's base rules, versioned (`base.ts`), and the composition in layers (`compose.ts`)                       |
| `src/runtime/server/plugins/providers.ts` | When the server starts: the providers that will not be called, in the log                                    |
| `src/runtime/shared/patterns.ts`          | The bound on a pattern's work, before the sanitizer runs it                                                  |

### Who builds the contract

The page sends the two descriptions of each record, its backend schema and its form's fields, and the gateway builds the entity model and the contract itself, with the same code the page can run. The first design had the browser compile the contract and send it. A contract, though, is a derived object with many rules inside it, its property names, its choices, its templates, the schema the provider gets, and the sanitizer relies on all of them: checking one that a browser sends means writing the compiler again as a validator, and keeping the two in step at every change. The two descriptions are JSON Schemas, which the entity model already reads as outside data, property by property, counting what keeps the AI out wherever it is written. So the rules of a contract hold by construction, and zod reads only the envelope of the request.

- **What it buys**: a request can only send other descriptions; it cannot make the sanitizer read a contract whose names, choices or limits disagree with its schema.
- **What it does not**: the descriptions still come from the page. A crafted request can leave out an exclusion, and the AI then proposes a value the developer kept away from it, to a user who could type it anyway; the backend checks every save. Descriptions the server knows by itself would come with a catalog of entities.
- **What it costs**: the body carries two schemas instead of one contract, and the server builds the model at each call, in milliseconds. Schemas built to make the reader slow (chains of `$ref`, deep lists, twenty thousand fields) stayed under 150 ms in the tests of the step; the body's size bounds them.

### The order of the checks

`runMapoAi()` keeps what costs for last. The provider, the model and the permission on the record's model come first; then the user's limit is looked at, without counting, so a user past it costs no contract and no hook; then the contract and the `mapo-ai:prompt` hooks; only then does the limit count the call. A refused request never uses up the limit, and only a call that reached the provider is audited, as soon as the provider answers, before the answer is read: a call made and paid for is counted even if reading its answer fails. The storage is opened before the body is read: without it the call is not made, since it could not be audited. `requireModelPermission()` asks `add_` on each entity's `model`, or `change_` for an existing record, and checks nothing without a model: a page that fills no backend model can use the AI.

The route watches its response: when it closes before the answer is written, the page has gone away (its `cancel()`, a closed tab), and an abort signal reaches `runMapoAi()`. Found before the limit counts, the request is dropped: no count, no call, no audit. Found while the provider works, it aborts the provider's signal as the timeout does, with another reason, so the audit says `cancelled` instead of `timeout`, and the log stays quiet: an operator who cancels is no failure. A provider's own error never says `cancelled`: only the gateway does. Watching the response needs Node's: on an edge runtime the call runs to its end, and so it does behind a proxy that keeps the request open when the browser closes it.

`previewMapoAiRun()` shares the first half with `runMapoAi()` (`prepareRun()`: provider, model, permission, contract, hooks) and stops at the prompt: it answers the layers the model would read, the parts of the source by name and length, and the fields asked and kept away (`compiledOf()` keeps the entity model the contract was compiled from, with its skipped fields). It calls no provider and audits nothing; the hooks are told it is a preview. It counts against a limit of its own, 30 previews a minute, never against `run`'s: opening "What I send to the AI" must not cost the operator a call, and the limit still bounds what a client can make the server compile.

### Providers

A provider implements `MapoAiProvider`: an id, its capabilities, optionally its own models, and `run(request)`, which gets the composed prompt, the source's parts, the schema, the contract and an abort signal. Each call gets its provider's `timeout`: the gateway aborts the signal when it is up, and stops waiting whatever the provider does. The provider gets copies of the contract and of the source, so what it does to them never changes what its answer is read against, and what it returns is outside data: the answer is read as plain JSON (a getter, a prototype or a cycle makes it unreadable), the tokens as whole numbers from zero, and the `model` that answered only as a name of up to 200 characters. A `MapoAiProviderError` says which failure to answer: 504, 503 with `Retry-After` (a count of seconds from zero, at most an hour), 413 for a prompt the model cannot read whole, or 502, and the answer names it in `data.failure`; a failure the gateway does not know is a 502, audited as `error`.

The registry holds Mapo's providers and the app's. Registering makes a provider available; only `mapo.ai.providers` makes it usable, so one place says what may spend, and at start the server's log names the providers that will not be called. An app cannot register an id Mapo keeps (`mock`, `openai`, `anthropic`, `openai-compatible`, `ollama`), so an update of Mapo never takes over an app's provider.

The interface holds what the providers that call a server need: whether they call with a key (`key`, `"required"` or `"optional"`) and, for a call, the key the chain chose (`apiKey`, [Keys](#keys)), the models a server lists (`listModels()`, called when the server starts), the context and the images of each model (`MapoAiModelInfo`), a time limit, and in an answer the model that answered, when it is not the one asked, and the counts of the provider's prompt cache. The capabilities are declared and, but for `search`, not read yet: the gateway sends text only, waits for the whole answer and calls no tool.

A provider may search the web during a call (`capabilities.search`): a capability of the call, not a task of its own, so a later task that writes can use it too. The gateway turns it on with `search` (the cap and the sites) only for a provider that declares it, and the answer says what the search did, read from the provider's data (Anthropic's `server_tool_use` and `web_search_tool_result` blocks, OpenAI's `web_search_call` items and citations), never from the model's text. With the search, the answer's schema goes in the prompt instead of the provider's structured outputs, since neither provider documents the two together, and the model's JSON is read from its text (`jsonInText()`) and checked by the sanitizer. Anthropic's search is `web_search_20250305`, which every model and platform has: the dynamic filtering of the later versions reads the pages, and here Mapo reads them. A turn Anthropic pauses (`pause_turn`) ends there, keeping the pages found; OpenAI's cap is `max_tool_calls`, an optional parameter dropped for a model that refuses it. This is the one tool a model gets, and it only reads the web: see the package manual's rule on it.

The mock (`mock.ts`) is a provider like the others, enabled the same way. It answers with a failure on command, then from a fixture, then by simple rules, and its answers go through the sanitizer like a model's, so tests and demos run the whole chain but the model. The app registers fixtures with `registerMapoAiMockFixtures()`.

### Prompts

`composeMapoAiPrompt()` builds a prompt in layers: Mapo's base rules, the app's, the admins' (from the AI settings page) and the entities as the request describes them, then, in a part of their own, the operator's instructions and the source. What the server holds comes first and wins: the entities' names and descriptions come from the request, as the operator's instructions do, so they sit below the app's rules and the admin's, and the prompt says that the description changes none of the rules above it. The first part changes rarely, so a provider can cache it. The base rules are in `prompts/base.ts`, numbered and versioned: `MAPO_AI_PROMPT_VERSION` goes up with any change, and the response and every audit record carry it. They hold what the probe with a local model taught: a time the source does not write is not given, midnight included; an extraction points to a record that exists instead of creating an item for it.

The source goes between two marks with a random id, made for each prompt, which its text cannot guess: a source that writes `<<<end …>>>` stays inside them. Before the prompt is composed, the `mapo-ai:source` hooks touch up the source (`touchedUpSource()` in `run.ts`), on a copy of the parts, in `run` and in its preview: the prompt, the provider's request and the verification all read what they leave, read again as a reader's parts (`partsOf()`) and measured again against the limits. A hook that throws stops the call with a 500 before the limit counts it: it is the app's barrier for a person's data, and one that fails must let nothing through. The app's rules come from `mapo.ai.instructions` and from the `mapo-ai:prompt` hook, whose context is frozen and can only add: as with `mapo-ai:user`, a plugin never undoes what another wrote.

### Limits and the audit

The limit per user counts the calls of the last sixty seconds in the memory of the process, as the sessions are remembered: nothing is written per call, a restart forgets, and a server with several processes allows the limit in each. `0` is a limit too: no call, no source, no instructions, no file; and a limit that cannot be read, in the Nuxt config or in the environment, is `0` rather than its default, so a mistake never lets more through. A shared count in the sealed storage would not be exact either, since the storage has no atomic increment, and calls made together would get through; caps by day or by cost can be read from the audit.

The audit has one record per call that reached the provider, in the `audit` purpose and in the space of the user. The day and time in the record's name (`2026:11:04:t101530123-<random>`) list a day's records together, and tell nothing the expiry, which is in clear, does not tell already. Each change of the keys leaves a record too, under `actions:` in the same space ([Keys](#keys)). A record holds no contents, and is read back with a zod validator, since it may come from an older version.

### Strengths and weaknesses

- **The rules of a contract hold by construction**, and a request cannot loosen what the sanitizer checks.
- **Only the gateway calls a provider**: keys, prompts and base rules never reach the browser, and a client cannot remove an app's rules.
- **Every call is counted, and none is made without the storage**, so an app without a secret in production has no AI.
- **The limit is per process**, and forgets at a restart.
- **A provider the gateway stopped waiting for may go on**: the signal asks it to stop, nothing forces it. Mapo's providers stop their `fetch`; a call the browser leaves stops only where the server sees its request close.
- **The descriptions come from the page.** What the AI may fill is what the page says, read with the gateway's own rules.
- **Every text of a request reaches the model**: the entities' names and descriptions, the fields' labels, hints and descriptions in the schemas, the operator's instructions, the source. They come after what the server holds, but a user who crafts requests can steer the model for their own answers, which they review and the backend checks; `maxInstructionsChars` bounds the operator's instructions only.
- **Patterns get a rough bound**: on long values some harmless patterns are not applied, and their values are not verified.
- **No streaming to the browser**: the providers stream from their server, but the browser waits for the whole answer, and a local model with a large schema can take minutes.

## Local models

Two of Mapo's providers call a model on the app's own servers: `ollama`, through Ollama's own API, and `openai-compatible`, through OpenAI's Chat Completions API, as LM Studio, vLLM and the server of llama.cpp speak it.

| File                                               | Role                                                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `src/runtime/server/providers/ollama.ts`           | The `ollama` provider: the model's details, the context of each call, the streamed answer           |
| `src/runtime/server/providers/openaiCompatible.ts` | The `openai-compatible` provider: `response_format`, the streamed events, the checks of the context |
| `src/runtime/server/providers/http.ts`             | The calls: failures told apart, an error's text, a stream read line by line within a bound          |
| `src/runtime/server/providers/local.ts`            | What both share: the server's address, the schema in the prompt, the tokens, the models' details    |

### Without an SDK

The providers call their servers with `fetch`: one or two endpoints each, a body built by hand, and the answer read as outside data, line by line. No package is added to every app that installs Mapo, the code runs on every runtime Nitro targets, and the same reading rules hold for every server. The price is ours to pay: when an API changes, the provider changes with it, and the tests on recorded answers say where. An SDK's types would not have spared the validation either, since an answer is outside data whatever its type says.

### Where the server is, and its key

Only the app says where a server is: `baseURL` in `mapo.ai.providers`, `http://localhost:11434` for Ollama unless set, or the environment (`NUXT_MAPO_AI_PROVIDERS_OLLAMA_BASE_URL`). A request never names a server, and no admin sets one either: an address written from outside would let the gateway call any server of its network. An address is read as outside data (`serverURL()`): `http:` or `https:`, without credentials, query or fragment; one that cannot be read leaves the provider off. A key, for a server behind a proxy, comes from the environment (`NUXT_MAPO_AI_PROVIDERS_OLLAMA_API_KEY`): the module puts an empty `apiKey` in the private runtime config of each such provider, so Nuxt has a place to fill, and `providerKeyOf()` reads it apart from the options, so it never travels with them; a key of digits only, which Nuxt reads as a number, and a key sent over plain `http:` to another machine are said in the log, never the key. `mapoAiProvider(id, settings)` builds Mapo's providers from these settings at each request; what a server says about its models is kept ten minutes, by address. A provider never follows a redirect, which would send the prompt elsewhere, and of an error's JSON body it logs only the message: a validation error can repeat the request, source included.

### What a call to Ollama does

A probe on Ollama 0.40.13 showed why the provider is shaped as it is: a prompt of 13,912 tokens sent with a context of 512 reached the model as 258 tokens, with a 200 and no error, and the rules at the top of the prompt were gone. When the context fills while the model writes, Ollama also drops the start of the prompt to go on. So every call sends `truncate: false`, and Ollama refuses a prompt that does not fit with a 400 that says how many tokens it has, and `shift: false`, and a full context ends the answer. Both are fields of Ollama's chat request that its API reference does not list, so the provider calls only the version it was verified with, 0.40.13, or a later one, and still checks after the call that Ollama read the whole prompt. Each call:

1. reads Ollama's version (`/api/version`) and the model's limit from `/api/show`, under a key named for its architecture (`qwen2.context_length`), both kept ten minutes; an older Ollama is refused, and asked again at the next call, so an update counts at once;
2. puts the answer's schema in the prompt: `format` holds the answer to it, but the model never sees it, and without it a model does not read what each field holds. On a page of blocks, a model without the schema wrote a field name of its own and invented values, and with it filled six blocks of the right templates;
3. asks a context for the prompt, estimated on the high side, and the answer: a power of two from 8192, at most the model's, since a new size reloads the model on the server. When Ollama counts more tokens than the estimate, the provider asks once more with room for Ollama's count, and fails with `too-long` when the model has none;
4. caps the answer (`num_predict`) by the size of its schema, more for an extraction. Every value of the schema is a string, so the constrained answer does not stop a model that loops inside one, as one did in a probe: the cap does, and an answer that reaches it fails with `truncated`;
5. turns the reasoning off (`think: false`), asks for the same answer each time (`temperature: 0`), and streams the answer. Node's `fetch` waits five minutes for a server's first bytes, whatever the gateway's `timeout` says, and Ollama sends them with the first words of the answer: streaming takes the writing out of those five minutes, but loading the model and reading the prompt stay in them. A probe measured 71 seconds before the first bytes, for 28,907 tokens of prompt on a 7B model. Past five minutes the call fails as a timeout, and the log names the cause;
6. after the call, fails with `too-long` when Ollama counted the prompt below a sixth of its characters. Ollama's count includes the tokens it kept in its cache (a recorded answer counts 173 tokens, 172 of them cached), so a prompt read again is counted whole.

### The checks of an OpenAI-compatible server

Such a server sets its models' context itself, and does not take one per call. vLLM refuses a prompt and a cap (`max_tokens`) that do not fit together, and says how many tokens the prompt has, in one of two wordings ("5000 in the messages", "your request has 5000 input tokens"): the provider asks once more with the cap that fits, when at least 1024 tokens are left for the answer. llama.cpp refuses a prompt that does not fit without a count. Both become `too-long`; others cut the prompt in silence, as Ollama's own `/v1` does. The provider checks what it can:

- with the context known, from the server's list of models (vLLM's `max_model_len`) or from the app (`contextTokens`), the cap leaves room for the prompt, a prompt that cannot fit fails before the call, and one the server counted up to the context, with no room left for an answer, fails after it;
- after every call, a prompt counted below a sixth of its characters was cut;
- these come before a cut answer: a prompt cut to fill the context, after which the answer ran out of room, is a prompt too long;
- a stream that ends before a `finish_reason`, and an `error:` event, which llama.cpp sends when it fails while it answers, fail as `unavailable`; a server that sends no counts, with a known context, is said once in the log.

Without a known context the second check is the only one, and it is weak: in the probe a prompt of 73,620 tokens, made of short tokens, came back counted as 16,386, above a sixth of its characters, and went through until `contextTokens` was set. Characters say too little about tokens to do better: a token held from 1.2 to more than 4 characters in the probes. The provider does not turn reasoning off either, since no parameter does so on every server and one a server does not know can fail the call.

### When the server starts

The providers plugin asks every provider `run` may call that lists its models (`listModels()`) for them, and warns about each model `mapo.ai.providers` allows that the list does not have, or that the server cannot be reached; neither stops the start. A model without a tag is listed by Ollama with `:latest`, so the list has both names.

### Strengths and weaknesses

- **A prompt never reaches Ollama's model cut**, on the version the provider was verified with, and an answer never comes back cut as if it were whole: both are failures with a name, 413 and 502, which the page tells apart.
- **Ollama's two flags are not in its API reference.** A later Ollama could drop them; the check after the call would then catch only a gross cut, as on an OpenAI-compatible server without a known context.
- **Five minutes for the first bytes**: a model that loads and reads a long prompt for longer cannot be called, whatever `timeout` says. Lifting the limit takes undici's own `Agent`, a package.
- **No dependency**, and the same code on every runtime.
- **A server's address and key are the app's alone**, read from its config or its environment.
- **An OpenAI-compatible server without a known context can cut a prompt a little too long**, rules included; `contextTokens` closes the gap.
- **Estimates, not counts**: the context asked of Ollama may be larger than needed, costing memory, or smaller, costing a second call; Ollama has no route that counts tokens.
- **A model that reasons on an OpenAI-compatible server** spends time and tokens of the cap on it, unless the server turns it off.
- **The models' details are kept per process**, ten minutes: a model pulled again with another context is seen late.

## Cloud models

Two of Mapo's providers call a model in a provider's cloud: `openai`, through OpenAI's Responses API, and `anthropic`, through Anthropic's Messages API, in its version 2026-10-21.

| File                                        | Role                                                                                                                        |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `src/runtime/server/providers/openai.ts`    | The `openai` provider: the body of `/responses`, its streamed events, the end of a response (completed, incomplete, failed) |
| `src/runtime/server/providers/anthropic.ts` | The `anthropic` provider: the body of `/messages`, its streamed events, refusals, fallbacks and the case of enum values     |
| `src/runtime/server/providers/cloud.ts`     | What both share: their addresses, the effort, the cap with the reasoning's room, the key, the failures, refused parameters  |

### What they share with the local ones, and what not

They call their APIs through `http.ts`, like the local providers: the same failures, no redirect followed, a stream read within a bound, and an error's message only, with what looks like a key masked (`maskKeys()`), since OpenAI repeats the key it refuses, masked but for its last characters. Their options are read by the same reader (`SERVER_PROVIDERS` in `run/options.ts`, where `isCloud` gives them `effort` and `promptCache`), and their project's keys, the last level of the chain of keys ([Keys](#keys)), come from the environment in the same way (`NUXT_MAPO_AI_PROVIDERS_OPENAI_API_KEY`, `NUXT_MAPO_AI_PROVIDERS_ANTHROPIC_API_KEY`).

They differ where the APIs do:

- **The schema is not in the prompt.** Both providers show it to the model: OpenAI renders `text.format` into the prompt (its prompt cache counts it in the prefix), and Anthropic adds a system prompt with the schema, its descriptions included. Repeating it would pay for it twice; the schema of a large form weighs tens of thousands of tokens.
- **No check of the context.** The APIs refuse a prompt that does not fit, with a message the provider reads as `too-long` (`CONTEXT_REFUSAL`); they never cut it in silence.
- **The cap counts the reasoning.** `max_output_tokens` and `max_tokens` include what the model thinks before it answers, so the cap is the answer's room, from the schema, plus a room for the reasoning that grows with the effort (`cloudAnswerTokens()`): 8192 tokens for `low`, 16,384 for `medium`, 32,768 for `high`.
- **A key, for the provider's own servers.** A call to `api.openai.com`, `eu.api.openai.com` or `api.anthropic.com` without a key fails before it is made, with the variable to set in the log (`needsKey()`); a call to another address goes without one, for a proxy that adds its own.
- **Nothing to turn off.** Both stream, so Node's five minutes for the first bytes cover only the first token, which a cloud sends in seconds.

### What a call does

To OpenAI, `POST /responses`: the stable part of the prompt as a developer message and the variable part as the user's, `text.format` with the schema (`json_schema`, strict), `store: false`, `reasoning.effort`, `max_output_tokens`, and `prompt_cache_options` in explicit mode. The stream's text comes in `response.output_text.delta`, a refusal in `response.refusal.delta`, and the response ends with `response.completed`, `response.incomplete` (`max_output_tokens` is `truncated`, `content_filter` a refusal) or `response.failed`; an `error` event fails the call.

To Anthropic, `POST /messages` with `anthropic-version: 2026-10-21`: the stable part as the system prompt and the variable part as the user's message, `output_config` with the schema and the effort, `max_tokens`, and `fallbacks: "default"` with its beta header. No `temperature`, `top_p` or `top_k`, which the version refuses, and no `thinking`: the current models think by default, and Opus 5.5 cannot stop. The stream's text comes in the `text_delta`s of text blocks (the thinking blocks are not the answer), the counts in `message_start` and `message_delta`, and why the model stopped in `message_delta`: `max_tokens` is `truncated`, `refusal` a refusal, `model_context_window_exceeded` `too-long`. A schema Anthropic cannot compile, which it refuses with "Schema is too complex for compilation" past internal limits it does not publish (a page of blocks has 108 properties, eight levels and 126 listed values; its three published limits, on strict tools, optional parameters and unions, the contract never reaches), is asked again without `output_config.format`, with the schema after the stable part of the prompt (`instructionsWithSchema()`, as for the local models), and the text is read as JSON even inside a block of code or among words (`jsonInText()`). The provider remembers such a schema for a day, in the memory of the process, by server, model and a hash of the schema, at most 500 of them, so the next calls skip the refused one, and it warns once per schema, even when two calls meet the refusal together. Any refusal that names the schema or its grammar with its size or its compilation counts, since Anthropic's wording may change; a refusal of anything else is never asked again. The answer's text is then read with each listed value written as the schema writes it (`withEnumCase()` in `cloud.ts`): Anthropic does not guarantee the case of an `enum`'s values, so a string that matches one listed value but for case becomes that value, and one that matches none, or several, stays as it is, for the sanitizer to read.

### The effort

Both providers ask `low` unless the app says otherwise (`effort: "medium" | "high"`). Filling a form from the quotes of a source is routine work, and the sanitizer checks every value against its quote, so a deeper reasoning buys little and costs written tokens and time. `low` is the one value every current model of both providers takes: OpenAI's Sol and Astra have no `none`, and Opus 5.5 thinks at every effort. The option is read like any other, so the environment changes it (`NUXT_MAPO_AI_PROVIDERS_OPENAI_EFFORT=medium`).

### The prompt cache

Off by default, on with `promptCache: true`. When on, the provider marks the end of the stable part of the prompt, Mapo's rules, the app's, the entities' descriptions and with them the schema, and never the source: `cache_control` on Anthropic's system block, `prompt_cache_breakpoint` on OpenAI's developer message. The first call writes that part at 1.25 times its price, and the calls that follow within the cache's time, 5 minutes for Anthropic and 30 for OpenAI, read it at 0.05 to 0.1 times: it pays from the second call on the same kind of record, and costs a quarter more on the stable part of a call alone.

Off has to mean off on OpenAI: its models from GPT-5.6 cache by themselves, with a breakpoint at the end of the latest user message, the source included, and bill the writing. So the provider sends `prompt_cache_options: { mode: "explicit" }`, which writes only at the breakpoints it marks, with every call (until a model refuses it, below), and marks none without `promptCache`. Anthropic writes nothing without a mark. `usage.cacheReadTokens` and `usage.cacheWriteTokens`, part of `inputTokens`, say what a call read and wrote, in the answer and the audit.

### Refusals and fallbacks

Opus 5.5 and Sonnet 5.5 run safety filters that can decline a harmless request, with `stop_reason: "refusal"` and a category (`bio`, `cyber`…). Every call to Anthropic asks for its fallbacks (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`): Anthropic retries a declined request, in the same stream, on the model it picks for that category, such as Claude Opus 5. That model is not in the app's list, and costs its own price, so the provider says which one answered. It knows a request fell back from a `fallback` block, or, for a request served by the fallback model again, which has no block, from an attempt of type `fallback_message` among its counts; it takes the model from that billed attempt first, then from the block, then from the message's start, which may carry the asked model's full, dated name. The answer then carries `model`, `run` puts it in its answer's `provider.model` and in the audit, and the provider says it in the log. The counts add up every attempt, the declined one too. Haiku 5.5 has no fallback, and some categories have none either: then the answer is a refusal, with the category. A server that does not take the fallbacks, such as a proxy to a cloud that has none, refuses them once, and the provider leaves them out (below).

### Parameters a model does not take

The app may list any model, one newer or older than Mapo's defaults. An older model may not take an effort (`reasoning` for OpenAI, `effort` for Anthropic), OpenAI's cache options, or Anthropic's fallbacks: the server refuses the call with a 400 that says the model does not take the parameter. `callCloud()` in `cloud.ts`, which both providers call, then leaves that parameter out and asks once more, at most once for each parameter. It reads a refusal by OpenAI's code and `param` when the error names them (`unsupported_parameter` on `reasoning.effort`), otherwise by words that name the parameter together with "unsupported", "unknown" or "not permitted": a refusal that only names it, such as a schema error about a field called `reasoning`, or a refusal of the cache's breakpoint alone, fails the call instead. A refusal for the money, the rate or the context is never read as one of a parameter. The parameter left out is remembered, by server and model, for ten minutes, only once a call without it is taken, so the next calls go without it; the log says so each time it is remembered, with what the calls lose: without OpenAI's cache options, OpenAI caches the model's prompts by its own rules, and may bill the writing. Only these optional parameters can go: never `store: false`, the schema or the cap.

A failure after the call was taken, as an answer cut at its cap or an error in the stream, carries the usage the provider had read (`MapoAiProviderError.usage`), and the model that answered when Anthropic's fallback did (`model`): `run` audits a failed call with them, since it is paid. The providers mask the key in every text of a server that reaches the log: the exact key, which a proxy may repeat, and what looks like one (`ProviderServer.mask()`).

### Strengths and weaknesses

- **Strict structured outputs on both**: the answer has the shape asked, or the provider says why not; except a schema Anthropic cannot compile, asked with the schema in the prompt and checked by the sanitizer alone, as for an OpenAI-compatible server.
- **The model that answered is named**, in the answer, the audit and the log, even when Anthropic's fallback answered.
- **No dependency**, and the same code on every runtime, as for the local models.
- **The tests read answers written from the API references, not recorded** (`documented/`): the first real call can show a difference, and the AI lab is where it shows.
- **OpenAI's cache options are new**, documented for its models from GPT-5.6; an older model costs one refused call before they are left out.
- **Anthropic's enums are not exact**: the provider rewrites a value that differs from a listed one only by case, and walks the answer along the schema to do it (objects, arrays, an `anyOf` of objects); a value that differs otherwise reaches the sanitizer as written.
- **The fallback cannot be turned off**: a model the app does not list may answer, at its own price. The counts of a fallback add up two models' tokens under the name of the one that answered.
- **No count of the tokens before a call**: a long source goes to the API, which refuses it; Anthropic's free `count_tokens` would tell first, at the price of a call.
- **`low` may miss a hard mapping** that a deeper reasoning would get; `effort` raises it for the app, not per request.
- **Anthropic's API has no European region**; OpenAI's European endpoint asks for a project made in Europe.

## Reading files

`POST /_mapo/ai/read` turns a file into text parts, the source `run` takes. The page sends the file, shows the text, and sends it to `run`: the two routes stay apart, and `run` takes text only.

| File                                     | Role                                                                                                        |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/runtime/server/readers/types.ts`    | `MapoAiReader`, the file a reader gets, the context of the `mapo-ai:read` hook                              |
| `src/runtime/server/readers/registry.ts` | Mapo's readers, `registerMapoAiReader()`, the order of the readers, the reader of a file                    |
| `src/runtime/server/readers/text.ts`     | The bytes as text (UTF-8, UTF-16, Windows-1252), and the readers of text, Markdown and JSON                 |
| `src/runtime/server/readers/html.ts`     | HTML into Markdown, with a tokenizer of its own                                                             |
| `src/runtime/server/readers/sheets.ts`   | CSV and XLSX into Markdown tables, the CSV parser, the bound on what an XLSX unzips                         |
| `src/runtime/server/readers/pdf.ts`      | A PDF into text, page by page, with `unpdf`: the pages marked, a header's lines once, the links, the limits |
| `src/runtime/server/readers/refused.ts`  | `MapoAiReadRefused`: a reader's answer with its reason (a scan, a password, too many pages)                 |
| `src/runtime/server/readers/read.ts`     | The operation: the reader, the hooks, the parts read as outside data, the measure                           |
| `src/runtime/server/readers/upload.ts`   | The request: one file in a form, read within the bound                                                      |
| `src/runtime/server/readers/nitro.ts`    | The wiring: the readers that are on, the limits, the hooks                                                  |

### Why text, and why a route of its own

Every reader writes text. The formats of the first readers are text already, or tables, and a text reaches every provider the same way, a local model's too. The quotes are then verified on the text the model read: a model that read a page's HTML would quote words a tag splits, which the verification cannot find. The page gets the text before it sends it, so the operator sees what the AI will read, and can cut it. `read` keeps nothing, so no file waits on the server, with its storage and its expiry; the text crosses the browser twice, a few hundred kilobytes at most.

### PDFs

A PDF is read as text too, by a reader of its own (`pdf.ts`, R208–R215), so it reaches every provider, a local model's too, and its quotes are verified on what the model read. Sending the file itself to the providers that read PDFs would leave the local ones out and give no text to verify a quote on.

- **pdf.js, through `unpdf`, at an exact version** (1.9.1): the text of a PDF needs its fonts' encodings, its content streams and its object streams, which no small parser reads well. `unpdf` bundles pdf.js for servers, with no worker and no canvas; 1.9.1 runs on Node 22, the 2.x line needs Node 24. It is imported only when a PDF arrives, so an app that reads none does not load it.
- **Closed**: no `eval` (`isEvalSupported: false`), no fonts loaded or looked up on the system, no network, no worker. A PDF's JavaScript never runs: pdf.js reads text without running scripts. Without a worker the reading runs on the server's event loop, so it is bounded: a PDF of more than `maxPdfPages` pages (500) is refused before a page is read, the time (`pdfSeconds`, 30) is looked at before each page and after its text, and the text as it grows, against `maxSourceChars`. One slow step can still overrun the time: a worker that can be stopped would make it a hard deadline, at the cost of a thread per PDF.
- **Pages marked** with a line `[Page N]`: the model knows where a paragraph is, and a quote can say its page. The line is the reader's, never the PDF's.
- **Lines in pdf.js's order**, a new line where pdf.js ends one. pdf.js puts a space between the cells of a table's row, so a row stays one line and a quote across two cells is found. The order is the content stream's: a page in two columns can mix them where the PDF wrote them so.
- **A header's or a footer's lines once**: a line among the first or the last two of at least three pages, and of half the pages, stays only on the first. Without it a programme of twenty pages repeats its title twenty times, and a quote of it proves nothing more. A page's number does not tell such lines apart ("Page 2 of 9", "Pagina 3", "2/9", a number alone), any other number does: a first version collapsed every number, and the review found it dropped "Day 2" at the top of a programme's page, or "Total: 340" at its foot, with nothing to say so. A line of a body that happens to stand, word for word, at a page's edge on half the pages goes too, which is rare.
- **Links as Markdown links**, after the page's text: a link's label is the text under its rectangle, so a link to a photo becomes a candidate of the source, as an address in a text does. Only addresses of the web; `(`, `)` and spaces are encoded so Markdown keeps them whole.
- **It reads what it can**: a page without text (fewer than three characters), as a scan, is left out and counted (`pagesUnread`), so a PDF that mixes scans and text still gives its text. A PDF whose every page has none is `empty` with `reason: "scanned"`.
- **Encrypted, refused**: a PDF with a password is `failed` with `reason: "protected"`, and so is one that opens without a password and guards only its permissions, as the media checks refuse it: the reader does not decide which permissions to honour.
- **No metadata and no images**: a PDF's title and author are often a template's or a tool's, and a model would take them for the document's. Its images are not decoded.
- **The reasons travel**: a reader throws `MapoAiReadRefused` with the answer it wants (`empty`, `too-long`, `failed` with a reason), `read` answers it with the reader's id, and the panel says it on the file's line.

Cons: one slow step, such as the text of a huge page, is not cut short by the time; columns and text boxes keep the order the PDF wrote; a scan says nothing (a transcription is a proposal, in [Nice to have](#nice-to-have)); `unpdf` adds about 2.5 MB to the server's bundle, loaded only with a PDF.

### Which reader reads a file

A file goes to the reader of its name's extension, then, when no reader takes the extension, to the reader of its declared media type. The extension comes first because the declared type is the browser's guess: Windows declares a `.csv` as `application/vnd.ms-excel` where Excel is installed. Neither is trusted: each reader checks the content (a NUL character is no text, an XLSX is a ZIP, JSON parses), and a file that is not what its name says is `failed`.

The app's readers come before Mapo's, in the order the app registers them, and a reader with the id of one of Mapo's takes its place. Three ways change the reading, one role each: a reader of the app replaces how a format is read, the `mapo-ai:read` hook touches up what any reader read, and `mapo.ai.readers` turns a format off without code. A format that is off stays off: `readerOf()` takes the first reader that is on among those that list the extension, and looks at the media type only when no reader lists the extension, on or off, so a `.csv` is never read as plain text because `csv` is off and the browser declared `text/plain`.

### What the gateway checks

- **The size, before it parses.** The body is read up to `maxFileBytes` plus 16 KB for the form, and refused as soon as it passes (`readLimitedBytes()` in `body.ts`, which `run` shares); the runtime then parses the form (`Response.formData()`), which must hold one file in the field `file`.
- **What a reader or a hook gives.** Both may be the app's code, so their parts are outside data (`partsOf()` in `read.ts`): text parts only, trimmed, a name cut to 200 characters; more parts than the 20 `run` takes is `failed`.
- **Whole or not at all.** A text longer than `maxSourceChars` is `too-long`, never cut: a cut sheet would lose its last rows, and a cut page its end, without a word.
- **What a workbook unzips.** An XLSX is a ZIP: a few kilobytes can unzip into gigabytes, and `read-excel-file` holds what it unzips in memory, sizing its output by what the ZIP's directory declares. `checkWorkbook()` unzips the XML first, as a stream (`DecompressionStream`, on every runtime, with no dependency), each part up to the size its directory declares and all of them up to 20 MB: a part that unzips into more than it declares is a damaged or crafted file, refused before it is all unzipped. It reads the directory from the last end record, as the unzipper does, and refuses more than 10,000 entries; a ZIP64 directory is refused too, since its counts and offsets read as too many entries or as damaged.
- **The cells of a workbook.** `read-excel-file` fills a sheet's grid in memory, every row as wide as the widest, from the first row to the last: one cell in the last column (`XFD`) of each row costs 16,384 cells a row, from a file of a few kilobytes. `checkWorkbook()` counts the rows and the cells of the XML it unzipped, by their references and as they come, and refuses more than 2 million.
- **No file's name in the log.** A name can say whose data a file holds: a failure is logged with the reader's id and the file's size.

### The readers

- **Text, Markdown, JSON**: the text as the file writes it. JSON is parsed only to tell a damaged file, never written again: `JSON.stringify` would round a 20-digit id.
- **HTML**: a tokenizer of its own, with no DOM, which Nitro's runtimes do not have, and no dependency. It writes Markdown, so the AI can carry headings, lists, links, bold and italic into a rich text field, whose restricted Markdown takes them. It skips what a person does not read, a menu (`nav`) included; it keeps a link's address to the web, an email or a phone, for a URL or an email field; a table becomes a Markdown table, a table in a cell its words. It decodes Latin-1's and typography's named characters, every numeric one, and Windows-1252's own range (`&#146;`) as browsers do.
  - **Two readings of a page.** `scanHtml()` walks the tags once for each, with the same rules of what to skip. The first (`scanPage()`) finds the title, the `<meta>` it keeps, the canonical address, the `<base>`, the JSON-LD and how many `<main>` and `<article>` the page has; the second writes the text, of the region alone when there is one (`inRegion()`). A region with no text is written again as the whole page, so the worst case reads a page three times, in a time that still grows with it.
  - **The bounds of the writing.** Lists and quotes nested deeper than 16 are written as the 16th: each paragraph carries its lists' indent and its quotes' marks, and a page of under a megabyte nested without end ran the server out of memory. The text written stops at 5,000,000 characters, more than any source `run` takes, and the page is `failed`.
  - **The main content** is the page's one `<main>` (or `role="main"`), else its one `<article>`. Several of them mean a list, such as a page of news, so the page is read whole: the reader never guesses which is the content. The header and the footer of a page that marks nothing still reach the AI.
  - **The title and the address** go on top of the text as lines (`Page title:`, `Page URL:`), not in the part's name, so a quote can carry them and a URL field be verified. The labels are not a field's, so the mock's "Label: value" rule never fills a field with them.
  - **The structured data** is a second part, named first with `Structured data of`, since the prompt cuts a part's name to 120 characters. JSON-LD is read with `JSON.parse` within bounds (20 blocks of 500,000 characters at most, eight levels), written as `path: value` lines, a list's items one after the other; what says nothing of the content stays out by key (`@context`, `@id`, `potentialAction`, `breadcrumb`) and by type (`BreadcrumbList`, `ImageObject`, `SearchAction`, WordPress's parts), and a value longer than 1,000 characters is in the text already. The lines stop at 10,000 characters, at a line's end. A page whose text a script writes often keeps its JSON-LD for search engines, so the reader gives that alone rather than nothing.
- **CSV**: a parser of its own, RFC 4180 in forty lines, where `papaparse` would add a package and its types. The delimiter is Excel's `sep=` line, else the first of tab, `;`, `|` and `,` that splits the first row and half of the first twenty: `;` before `,`, since a CSV that writes decimals with a comma separates with `;`.
- **XLSX**: `read-excel-file` (MIT), in its `universal` build, which unzips with `fflate` and parses with a SAX parser: plain JavaScript, on every runtime of Nitro. It is imported with the first workbook, so a server that reads none never loads it. A cell gives its value: a date in ISO form, a number with 15 significant digits, as a spreadsheet keeps it.

### Strengths and weaknesses

- **One text for every provider**, verified as the model read it, and shown to the operator first.
- **Every way of reading can be replaced** by the app, Mapo's included, and any turned off without code.
- **One dependency**, for XLSX, loaded only when a workbook comes.
- **A sheet goes whole**: a large one is `too-long` rather than sampled, and a workbook counts all its sheets: the operator cannot pick one sheet yet.
- **A cell's format is lost**: `25%` reads `0.25`, an amount its number; hidden rows and sheets are read.
- **The HTML reader is no browser**: it does not apply the CSS (`display: none` is read) nor run the scripts, and it knows a page's content only where the page marks it, with one `<main>` or one `<article>`; elsewhere a page's header and footer reach the AI.
- **The structured data can disagree with the text**: a page may update one and not the other. Both reach the AI, each in its part, and nothing tells the model which to trust.
- **The hook is no boundary**: a text the page sends to `run` itself never goes through it. The boundary is `run`'s own hook, `mapo-ai:source`, which sees every part, pasted text included ([Prompts](#prompts)).
- **No limit of calls on `read`**: it calls no AI, but a large workbook costs the server memory and time.

## Reading links

`POST /_mapo/ai/read/link` fetches the page of a link and reads it as `read` reads a file: a link is not a format, but another way to the readers. The page goes to the reader of its media type, or of its path's extension, so the HTML reader reads a web page, and a link to a CSV or a workbook is read as the file would be.

| File                                          | Role                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `src/runtime/server/links/types.ts`           | `MapoAiFetcher`: what a fetcher gets and answers                                                                         |
| `src/runtime/server/links/rules.ts`           | What an address may be before any connection, the hosts of `allow` and `deny`, a page's name; pure                       |
| `src/runtime/server/links/node.ts`            | Mapo's fetcher, on Node: the addresses no page of the web has, the lookup the connection uses, the redirects, the bounds |
| `src/runtime/server/links/registry.ts`        | `registerMapoAiFetcher()`                                                                                                |
| `src/runtime/server/links/link.ts`            | The operation: the rules, the count, the fetch, what a fetcher answers read as outside data, then `read`'s operation     |
| `src/runtime/server/links/nitro.ts`           | The wiring: the options, the limit per user, the fetcher, `read`'s readers and hooks                                     |
| `src/runtime/server/routes/read-link.post.ts` | The route: the session, the body, `Retry-After` past the limit                                                           |

### Why the gateway fetches the page

A page of the app cannot fetch another site's page: the browser's rules on other origins stop it. The gateway can, from the app's server, and that is why it needs a guard: `read/link` is the first route that calls an address a user chooses. Mapo's providers call only the addresses the app writes (`baseURL`), never one from a request; a link comes from a request by definition.

### The guard

Who can make a server fetch an address gets the server's view of the network: the server itself (Ollama on `localhost:11434`), its private network, the backend from inside, a cloud's metadata at `169.254.169.254`, which hands out the server's credentials. `read/link` answers the page's text, so a fetch the gateway does not refuse is a read (server-side request forgery). The guard, in order:

1. **The rules** (`rules.ts`, pure): `http:` or `https:` only, no user or password, the web's ports unless `allow` opens one for its host, and `deny`, which wins. The address is read with `new URL()`, as a browser reads it, so `http://2130706433/` and `http://0x7f.1/` are `127.0.0.1` before any check.
2. **An address written in the link** is checked before any connection (`addressRefusal()`): Node looks up nothing for it.
3. **A name** is asked of DNS through c-ares (`Resolver` of `node:dns/promises`, a timeout of 3 seconds, two tries), not `dns.lookup()`, which takes one of libuv's four threads for each name: names that answer slowly, sent on purpose, would stall the files, the crypto and the unzipping of the whole server. c-ares reads no hosts file, so a name only `/etc/hosts` knows is not found unless `allow` opens it. It is checked by the `lookup` of the connection itself (`guardedLookup()`). Node calls it to open the socket, so the addresses it checks are those the socket connects to, and a DNS that answers a public address to a first lookup and a private one to the next (DNS rebinding) cannot pass. A name with one special address among others is refused whole: Node tries the addresses in turn ("happy eyeballs"), and any of them may be the one connected to.
4. **Every redirect** goes through 1 to 3 again, followed by hand, five at most, never by the HTTP client. A host `allow` opens is left to the app only for the operator's link and for a redirect that stays on it (`isHopOpened()`): a public page that redirects to `localhost:3000`, or to an intranet's host, is checked as any address is. Hosts compare without the final dot of a fully qualified name, so `evil.example.` is the `evil.example` of `deny`.
5. **The request** carries no cookie, no `Authorization` and no `Referer`, on a connection of its own (`agent: false`): nothing of the operator's, or of another request, travels with it.
6. **The size and the time**: a `content-length` above `maxFileBytes` is refused before the body; the body is counted as it comes; gzip, deflate and Brotli unzip with `maxOutputLength`, so a zip bomb stops at the bound; one `AbortSignal.timeout()` covers the whole read, redirects included.

The ranges are those of IANA's registries of special-purpose addresses, IPv4's and IPv6's (SIIT's `::ffff:0:0:0/96` included), in a `net.BlockList`, which also reads an IPv4 address written as IPv6 (`::ffff:127.0.0.1`) as itself. NAT64's well-known prefix (`64:ff9b::/96`) is read as the IPv4 address it carries: refused whole, it would cut a server on an IPv6-only network off from every IPv4 site; let through whole, it would reach `127.0.0.1` through a NAT64 gateway.

### Mapo's fetcher, on Node

Node's `http` and `https` take a `lookup`; the standard `fetch` does not (Node's undici takes a dispatcher instead, from a package Mapo does not depend on). So Mapo's fetcher uses Node, with no dependency, and `nitro.ts` imports it only when a page is read: a server that reads no link never loads it, and one without Node's modules fails then, with `unreachable` and the reason in the log, not when it starts. An app on such a runtime, or behind a proxy, registers a fetcher of its own: it replaces the half of the guard that needs the network, while the rules still apply before it.

### On by default

Links are on wherever `mapo.ai` is, as every reader is: an operator expects to give a link where they give a text or a file. The guard is what makes that default acceptable, and the app turns links off with `readers: { link: false }`, `NUXT_MAPO_AI_READERS_LINK=false`, a limit at 0 or `deny: ["*"]`; `status.links` says what applies, so Magic Fill shows the field only where it works. An option that cannot be read fails closed: a `deny` the server cannot read whole keeps out every host, a host of `allow` it cannot read is left out.

### Strengths and weaknesses

- **One way of reading**: a page is read by the readers of files, with their bounds, the app's readers and the `mapo-ai:read` hook, which sees the page's `url`.
- **No dependency**, and the guard checks the address the socket uses, not the one a first lookup gave.
- **Pages a script writes** reach the AI as their server sends them, often with only their structured data. A renderer is the app's to add, as its fetcher.
- **Node only, and no proxy**: Mapo's fetcher needs Node's network and does not read `HTTP_PROXY`; an edge runtime, or a server that reaches the web through a proxy, needs the app's fetcher.
- **The limit is per process**, as `run`'s.
- **`allow` opens a host whole**: its addresses are no longer checked, so it is for hosts the app owns; a wildcard opens every name under it.
- **The page's address goes to the provider** with the text, query included: a link with a token in it gives the token to the AI's provider too.

## Searching the web

`POST /_mapo/ai/search` finds the pages of a record on the web with the web search of the provider the operator uses. The model writes its queries and proposes pages; the operator picks them, and the browser reads them as links (`read/link`), so the pages Magic Fill extracts from are read by Mapo, and every quote is verified on the text it read, with OpenAI as with Anthropic.

| File                                       | Role                                                                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `src/runtime/server/providers/search.ts`   | What the providers share: the sites a search tool is told, the pages and queries read as outside data, whether a provider searches       |
| `src/runtime/server/search/request.ts`     | The body, read with zod: the entity as `run` reads it, the form's values as an object of keys                                            |
| `src/runtime/server/search/record.ts`      | The record the search starts from: the simple values of the fields the AI may see, cut, and the fields still empty; pure                 |
| `src/runtime/server/search/search.ts`      | The operation: the switch, the provider, the permission, the site, the limit, the record, the hooks, the call, the audit, the pages kept |
| `src/runtime/server/search/nitro.ts`       | The wiring: the user's policy with the admins' settings, the audit, a limit of its own, the `mapo-ai:source` hooks                       |
| `src/runtime/server/routes/search.post.ts` | The route: the session, the body, `Retry-After`                                                                                          |
| `src/runtime/server/prompts/base.ts`       | `searchRules()`, with their own version (`MAPO_AI_SEARCH_PROMPT_VERSION`), so a change never shows in the audit of `fill` and `extract`  |

### Why the provider searches, and why in two steps

The model finds pages with its provider's search, and Mapo reads them. Mapo could have searched through a search API the app chooses (Brave, SearXNG), which works with every provider, local ones included, but every app would need one more contract and key; the providers already have a search, and the model writes better queries than a record's title. One call could also search, read and fill at once, but OpenAI gives back only the addresses of the pages it read, never their text, so its values could not be verified; and a page about a namesake passes any check of the quotes. In two steps the operator picks the pages, Mapo reads them, and the verification is the one of any link.

### What the model gets, and what it cannot do

- **The record**: the values of the fields the entity model keeps (`buildAiEntity()` through `compiledOf()`, so secrets and exclusions are out before a value is read), simple ones only, read through own properties, as one part named `Record`. The `mapo-ai:source` hooks see it with `task: "search"` and can take a value out: it is the first time a record's values leave the server, and the barrier is the same as for a source.
- **The operator's words** (`query`, up to 300 characters), which the model searches first; **the fields still to find**, by name and description; the operator's hint; the site.
- **Only the search's rules**: the app's instructions, the admins' and the `mapo-ai:prompt` hooks are written for filling a form, so they stay out, and a prompt hook that switches on `task` never sees a value it does not know.
- **One tool**, the provider's web search, capped (`searchesPerCall`) and told the sites: only the operator's, or never the hosts of `web.deny`. The provider fetches the pages on its own servers, so the link guard of the gateway does not apply to the search; it applies when the operator's pages are read.

### What the gateway keeps of the answer

A page counts only when the provider's search returned it (`MapoAiProviderSearchFound`, read from the provider's data): an address the model writes of its own is dropped, so a hidden instruction in a page cannot add a page of its choice. The pages kept are those the link reader would read (`refusalOf()`), on the site when there is one, each once, `limits.pagesPerFind` at most (8 by default, 20 at most), in the model's order; the title and the date are the search's, the reason is the model's, cut and shown as text. An answer that names no list (a JSON that cannot be read, a turn Anthropic paused) gives the search's own pages without a reason, rather than nothing.

### On, off, and what it costs

`mapo.ai.search` is `false` by default: `true` for every Magic Fill, `"pages"` for the pages that ask for it. The admins turn it off and back, never on. It is off with links off, since the pages could not be read, and with any of its three limits (`searchesPerCall`, `findsPerUserPerMinute`, `pagesPerFind`) at `0`. Each call counts against `findsPerUserPerMinute`, apart from `run`'s limit, and is audited with `task: "search"` and `usage.searches`, never a query or a page; the usage prices the searches where the app gives `search` in a model's price.

### Strengths and weaknesses

- The model has a tool for the first time, one that only reads the web, on the provider's servers: a page found can steer the model's choices, never an action, and never a page the search did not return.
- The record's values reach the provider's search engine through the queries: the `mapo-ai:source` hook is the barrier, and the option is off by default.
- The local models do not search.
- The answer's JSON is read from the text: neither provider documents its structured outputs with its search, and a probe with real keys will say whether they go together.

## Writing texts

`run` with `task: "write"` (Scrivi) is the one task whose answer is not in the source: the model writes in its own words, from the operator's request, the record's values and the source. What keeps it honest is not a quote of the whole value, which no text has, but the facts inside it: the answer lists every fact a text states with its source, and code checks what it can.

### Why facts with their sources

A written text has no quote that proves it. Its facts do: the ones a reader could check, a number, a date, a time, a price, an address, a contact, a quotation (not every name of a person or a place: a list of those filled half of an answer and the banner with trivia). The answer lists each one once, with the fields whose texts state it, and with where it comes from: the material (with the exact words, verified as a quote is, the operator's request included as the part "Request"), a page the call's web search returned (verified by its address among the pages the provider's data returned), or what the model knows (with an address only when the model is sure of one, never verified: asked for one every time, models made them up). The operator decided the model may use what it knows, as long as it says so. Beside the facts, the code reads the text itself: the numbers and links no fact of the answer backs and no part of the material gives (`unsourced`, the numbers the model slipped in unsaid, which untick the text; a fact it declares from what it knows shows as such, to check, and unticks nothing; one it says the material gives, whose quote is not there, backs no number, R256), a length past the field's most (kept: a text 12 characters too long is the operator's to shorten, not a reason to throw the call away), placeholders, and passages of 25 words or more the same as the material (`copied`). Every check flags and none changes the text; every written value waits for the operator.

### A writer's prompt

`write` borrows nothing of an extraction's prompt. Its base rules are an editor's (`WRITE_RULES`, with their own version): the readers of the site, the voice the request and the app ask for, each field for its own job, no padding, no clichés, bold on a few words. Its fields are described by `describeForWriting()`, never by `describe()`, whose last sentences tell an extractor to leave a value empty when the source does not give it, or rather than guess: a writer who reads them may leave a field empty, or write it thin. The description says what the field is for, a length to aim at below its most, and its language. A field's `writeHint` takes the place of its `hint`, which is often written for an extraction ("in the source's own words"). Rich text of `write` keeps `##` and `###` as `h2` and `h3` (`markdownToHtml(…, { headings })`), which the editor has, and makes a line all in bold a paragraph of its own; an extraction keeps reading headings as text, so its quotes and verification never change. A text past its most length, or short of its least, is kept with its check (`tooLong`, `tooShort`): the operator fixes a length by editing, while a format or a pattern is a reason to discard.

### Checks that a reader would agree with

The checks of `writeChecks.ts` flag what a reader of the record could find invented, so a flag that a reader would not raise costs more than it saves: it unticks a good text. The number check reads both sides as a reader does (`forNumbers()`): a dash between digits is a range or a separator, never a minus, so `1452-1519` and the ISO date `2026-10-02` give their own numbers; a time is its hour and minutes, `21:00` the `21` of "at 21"; the digits of an address, an email or a list's numbering are not numbers the text states. A fact any text of the answer lists sources the numbers of every text that repeats it. The copied check counts words of three letters or more, so a fact restated in one sentence is not a copy; the placeholder check leaves editorial brackets (`[1]`, `[sic]`, `[…]`) and the numeral `XXX` alone. A line break the model escaped twice (`\n`) becomes a line break before anything is checked, in a text that has no real line break: one that has keeps a backslash and an `n` as written (a path, a described escape). A provider's citation leaves a text only in a call that searched; elsewhere a link in parentheses is the model's own, and the check of links weighs it. The banner marks what the checks flag as they read it (`mapoAiWrittenPieces()`): a number by its value, never inside another number, an address or a list's numbering.

### The material, and what leaves the server

The record goes only as the part "Record" that `writeRecordOf()` (`server/run/record.ts`) builds on the server from the entity model: the fields the AI may see, texts whole up to 4000 characters each, rich text as Markdown with its paragraphs and headings, a related record by its name where the request lists the relation's records, within what `maxSourceChars` leaves once the other parts are counted, and every cut said in the text (`[cut: N of M characters]`). The browser sends the record by the form's language (`mapoAiWriteRecord()`): a translatable or `synci18n` field from `translations.<language>`. Find keeps its own record, simple values cut to 300 characters (`searchRecordOf()`): a search needs a few words of the record, a writer the whole of it. The prompt says what the part is: the record as it is now, a ticked field's text the one to rewrite. It goes before the `mapo-ai:source` hooks, so the app's barrier sees it, and "What I send to the AI" lists it. The request is required: it says what to write, so an app that takes no instructions (`maxInstructionsChars: 0`) has no `write`.

### Searching while writing

Where the search is on and the provider searches, a call of `write` may search, with Find's cap and kept-out hosts (`writeSearchOf()`), when it asks for it (`write.search`): Magic Fill asks only when the operator ticks "Also search the web", off at first, since a call that searches gives up the provider's structured output and reads its JSON from the text, which is slower, costs more and fails more. A citation OpenAI writes into a text as it searches (`([site](…))`) leaves the text, and becomes a fact from the search when its page is among those the call returned; a link to such a page is no `unsourced` link. The pages come back as `sources`, without the model's judgement: the facts taken from them are verified only by their address, since Mapo never read the pages. The operator can read them as links and write again, and then the facts are quoted from the material.

### Strengths and weaknesses

- **Strengths**: one route, one envelope, one audit with the other tasks; a contract in the same portable subset; facts checked where code can check them; nothing applied by itself.
- **Weaknesses**: a fact written in words ("the oldest theatre of the city") passes every check; a fact the model says it knows is its word; a model that lists no facts writes a text whose numbers the `unsourced` check still catches, but not its claims. The evaluation set measures what a reader notices first in a text ([The evaluation set](#the-evaluation-set)), never whether a claim in words is true.

## Finding a source's media

`read` and `read/link` give, with a source's text, the media it refers to: what its reader found (a page's images, videos and sounds) and the addresses of its text that point to a medium. They are found, never fetched: a reading calls no other address. `media` fetches one later, for its ticket, and `media/check` takes a file of the operator's; both check and clean it before the browser gets it.

| File                                      | Role                                                                                                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/runtime/server/readers/html.ts`      | A page's media: an image's largest version, a player's playable source, a figure's caption, what the head names; each one's place marked in the text                  |
| `src/runtime/server/media/find.ts`        | The addresses of a text that point to a medium (`addressMedia()`); one candidate for each address, a reference each, the limit, the marks that stay (`settleMedia()`) |
| `src/runtime/server/media/ticket.ts`      | The tickets, issued and read: an HMAC with a key derived from the secret                                                                                              |
| `src/runtime/server/media/options.ts`     | Whether the media are on                                                                                                                                              |
| `src/runtime/server/media/nitro.ts`       | The wiring: the switch, the limit, the tickets for the request's user                                                                                                 |
| `src/runtime/server/media/fetch.ts`       | The operations of `media` and `media/check`: the ticket, the rules of now, the limit, the memory, the fetch, the checks, the name                                     |
| `src/runtime/server/media/budget.ts`      | The memory of a process's media: a line, first come first served, with a wait                                                                                         |
| `src/runtime/server/routes/media.post.ts` | The route of a source's medium, and `media-check.post.ts`, the operator's file; `media/answer.ts`, their answers                                                      |
| `src/runtime/shared/media.ts`             | The candidates, the extensions of a medium, the marks, the candidates read in the browser                                                                             |

### The marks

The text keeps a medium's place with a mark, `![alt](M3)`: Markdown's image, with the medium's reference for its address. The model reads which paragraph an image belongs to, and an answer can name a medium by its reference, never by an address it would invent. The marks come out where they would mislead: of the source the quotes are searched in (an image's alternative text is not the page's text), of the rich text the model writes, and of the text of a source that gives no media. Every part of Mapo reads a mark with an alternative text of 300 characters at most, as the reader of HTML writes it: `withMediaMarksCut()` cuts a longer one, which an app's reader, a hook or the model may write, after the hooks of `read`, before the quotes are searched and before the rich text is read. Without the cut, such a mark would be words: searched for quotes, and left in the text when its medium is left out. An address in a text stays as it is written, since a link field takes it and its quote must be found.

### One candidate for each address

The same image may appear twice on a page, or be its Open Graph image too: one candidate for each address, the first met, with the reference of its first mark. The reader of HTML numbers the media in the order it meets them; the gateway gives a reference to an app's medium without one, and to one whose reference another medium took. Past `limits.mediaPerSource` the rest are left out, with their marks.

### The tickets

A medium's address is outside data: a page chooses it, and a fetch of it reaches whatever it points to. So the gateway will fetch for a ticket, never for an address (R172): for each candidate it signs the user, the address, the kind, where it was found and when it expires, with an HMAC whose key HKDF derives from the module's secret, with a purpose of its own (`mapo-ai/media-ticket`). A ticket proves itself, and the gateway keeps nothing: a draft can hold a candidate for days, and so will an Import AI batch (R176). It opens nothing alone: the fetch checks the session, the permission and the rules of links of its own moment, so a host that `deny` closes after the ticket was given stays closed. Where it was found (`OPERATOR_ORIGIN`, `#operator`, a value no host can be, or a page's host) lets `allow` open a host for the operator's own files and for the pages of that host only, as `isHopOpened()` does for redirects.

### Fetching and checking

`fetchSourceMedium()` goes, in order, through the switch, the ticket, the rules of links of its moment, the user's limit, the memory, the fetcher and the checks: what costs comes last, as in `run`. The fetcher is built for the rules of each fetch (`fetcherFor()`): a medium found in a page of another host gets the rules without `allow`, so Mapo's guard of the network, which opens the private addresses of an opened host, opens none for it. The checks, and `file-type` with them, are imported with the first medium, so a server that fetches none never loads them.

A medium comes back as its bytes, and every other outcome as JSON with a 200, as `read/link` answers. `$mapoFetch` resets the session on a 401 and shows "Permission denied" on a 403: as errors, an expired ticket or a medium the checks refused would reach the operator as Mapo's error messages, and a page that asks for many media would stop at the first. The browser tells a file from an outcome by the answer's type (`readMediaAnswer()`); the requests' own errors stay errors: the session, the body, the limit (429) and the memory (503).

The memory is a line, first come first served (`budget.ts`): a medium reserves three times its kind's weight (`MEDIA_COPIES`) before it is fetched, and gives it back however it ends: the server holds its bytes as they arrive, as it checks them and as it cleans them, and the operator's file as the request, the form and the file. One that does not fit waits up to `web.timeout`, then gets a 503 with `Retry-After`; one medium alone passes even past the budget, so a budget smaller than a video does not shut videos out. `media/check` reserves three times the file's declared size (`Content-Length`, at most the largest medium's weight, which it takes when none is declared) before reading the request's body, which is the file. A `mapo-ai:media` hook gets a copy of the bytes, made when it first reads them: a hook can only refuse.

### Media in the answer

`run` takes the media of the source with a fill (`media`): reference, kind, the source's alternative text and caption, the part and the file's name, never the address or the ticket. They reach three places.

- **The entity model** (`buildAiEntity(…, { mediaKinds })`): a field of type `media`, `media-m2m` or `enhanced-media` becomes a field of kind `media`, with `media: { shape, kinds }`, when its `mime` takes one of the kinds the source gives. Everything else stays as it was: without media every media field is left alone, `media`, so a request without media compiles the same contract as before. A file stays out at any rate, wherever a declaration says so (`file`, `format: binary`): the side's `file` flag is read and passed on as `media` is, on both sides of the merge (rule 8 of the package's manual).
- **The contract** (`AiContractSource.media`, `AiFillContract.media`, format 3): a media field's choices are the references of the media of its kinds, an `enum` as a short relation's records are; rich text gets `marks`, every reference, and its rule says to keep a medium's mark where the source shows it. No quote is asked for a medium (`quotableFields()`). The prompt lists the media after the parts, between marks of their own (`compose.ts`).
- **The sanitizer**: a medium is a listed reference whose probe is `unchecked`, so it is never verified and the page never applies it by itself. In rich text, `markdownToHtml(…, { media })` turns the mark of a listed reference into `<img data-mapo-ai-media="M3" alt="…">`; the model cannot write one, since everything else is escaped, and a mark of another reference goes as before. The limits of rich text are measured without the placeholders (`withMediaPlaceholders()`), and the plan never applies rich text that holds one (`actionOf()` in `fill.ts`): it waits, as R169 asks, for the operator to upload its media.

An `enhanced-media` field gets the reference alone: its alternative text and caption are the medium's own, which the page takes from the candidate. Asking the model for them would let it write words the source does not give, and a quote cannot verify a part of an object.

### Strengths and weaknesses

- **No network while reading**: a medium is found, never fetched, and a reading costs what it did.
- **The model names media, never addresses**: an answer cannot point the gateway to an address no source gave.
- **No state**: a ticket needs no storage, and every process of a server reads every ticket. A new secret makes them all invalid.
- **A ticket shows its facts**: base64url JSON, readable by the user it was given to, who knows them already.
- **What a script writes into a page is not seen**, as its text is not (an image a script adds, a CSS background); an app's fetcher that renders pages finds them.
- **An address without an extension stays a link**, as some CDNs write them: telling would take a request for every link.
- **The memory and the limit are per process**, as `run`'s limit: a server of several processes holds several budgets.
- **A medium goes through the server twice**: the gateway fetches it, the browser uploads it. The gateway never writes to the backend, so the upload is the operator's, with their session.

## Media checks

A source may refer to images, videos and documents that the record's media fields could take: the checks stand between such a file and the media library. A file passes only by what its bytes make, and an image leaves without what does not show it. `media` and `media/check` call them ([Finding a source's media](#finding-a-source-s-media)), and the app's `mapo-ai:media` hooks run after them, on what passed.

| File                                        | Role                                                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `src/runtime/server/media/check/check.ts`   | The operation, `checkMediaFile()`: the type, the kind the file says it is, the limits, then the cleaning or the check     |
| `src/runtime/server/media/check/sniff.ts`   | The type from the bytes: `file-type` for binary formats, markup and scripts read here; what passes, why the rest does not |
| `src/runtime/server/media/check/jpeg.ts`    | The cleaning of a JPEG, segment by segment; `png.ts`, `gif.ts` and `webp.ts` do the same with their chunks and blocks     |
| `src/runtime/server/media/check/isobmff.ts` | The cleaning of an AVIF or HEIC image in place, through the positions its `iloc` box writes                               |
| `src/runtime/server/media/check/exif.ts`    | The orientation and the position an Exif block holds, and the Exif block that keeps the orientation alone                 |
| `src/runtime/server/media/check/pdf.ts`     | The names of a PDF, each object read from its own header, its object streams unzipped                                     |
| `src/runtime/server/media/check/office.ts`  | The code an Office document or an OpenDocument carries, and what it loads from outside; `rtf.ts`, an RTF's                |
| `src/runtime/server/media/check/bytes.ts`   | Bytes read within bounds, a stream unzipped within a bound                                                                |

### The type from the bytes

A file's name and the type its server declares are hints at most: a CDN serves a WebP at an address that ends in `.jpg`, and a page can put anything behind an `<img>` tag. `file-type` reads the binary formats: it knows hundreds, tells a Word document from one with macros by the type its `[Content_Types].xml` declares, and bounds what it reads and unzips of a file it does not trust (a megabyte for an entry of a ZIP). Markup (SVG, HTML, XML) and scripts (`#!`) are text, which it does not read, so they are read here, first. What passes is a list: JPEG, PNG, GIF, WebP, AVIF and HEIC; MP4, QuickTime, 3GP, WebM, Matroska and Ogg; MP3, AAC, M4A, WAV, FLAC and Ogg audio; PDF, Word, Excel, PowerPoint, OpenDocument text, spreadsheet and presentation, RTF. A file that says it is one kind (`image`, `video`, `audio`, `document`) and whose bytes make another is refused (`not-image`…); within its kind it takes the type its bytes make, so a `.jpg` that is a WebP passes as a WebP. The rest is refused with its reason: what can run code, archives, images of other formats, the old Office format, and, for anything Mapo does not know, `unknown`.

### Cleaning without re-encoding

Decoding an image and encoding it again would clean it most thoroughly, and write a new file: Mapo creates no media, and a decoder is the largest surface an image offers to an attack. The cleaners read the structure every format keeps around its pixels, blocks with a type and a length, and leave out the blocks that do not show the image; the image data passes byte for byte.

- **JPEG**: out go Exif, XMP, IPTC and Photoshop's blocks, comments, the other programs' blocks and whatever follows the end of the image (the second image of an MPO, a file appended to it); JFIF, the color profile, Adobe's color transform, the tables and the scans stay, a progressive JPEG's scans included.
- **PNG**: out go the text chunks, Exif, the time, the chunks no decoder needs and whatever follows `IEND`; the image data, the palette, the transparency, the color chunks and an APNG's animation stay, with their CRCs. An unknown critical chunk is refused: no decoder would show the image as it was meant.
- **GIF**: out go comments, plain text, the other programs' blocks (XMP among them) and whatever follows the trailer; the frames, their timing and the loop stay.
- **WebP**: out go `EXIF`, `XMP ` and unknown chunks; the extended header stops announcing them, and the RIFF its old size. A WebP without image data is refused.
- **AVIF and HEIC**: their boxes write the positions of other boxes, so taking a box away would mean writing every position again. The Exif and XMP items are written over instead, in place, with neutral bytes of the same length: an empty Exif, an empty XMP packet padded with spaces. Nothing moves, in `mdat` or in `idat`, and it is written range by range, never built at the item's length. An item made of other items is refused, and so are metadata that overlap themselves or another item's data (written over, they would cost more than the file, or change the image) and an id given to two items. The boxes other programs keep their data in (`uuid`, and `udta` and `meta` in a sequence's `moov` and tracks) become `free` boxes of the same length, filled with zeros.

The orientation stays: an Exif block with the orientation alone takes the place of a JPEG's, a PNG's or a WebP's Exif when the image is turned, and AVIF and HEIC keep theirs in their own properties. The headers give the size and the frames, refused past 50 megapixels and 500 frames: a decompression bomb is a small file that says it is huge, and the browser and the backend's thumbnails would decode it.

### Documents, videos and sounds

They are checked, never changed, so they keep their metadata (a PDF's author, the position of a phone's video). A PDF is read object by object, each from its own header (`12 0 obj`) and the trailer from its keyword, as a reader that goes to each object by its position does: a lexer that read the file from its start could be led astray by a string left open or a false `endstream`, and miss the objects after it. Inside an object comments and strings are skipped and a name written with `#xx` codes is read as the name it makes. An object stream, which holds objects, is unzipped (Flate, up to 64 MB in all) and each of its objects read from the position its header gives; its count and first position must be integers its dictionary writes, not references. Readings that overlap read bytes again: together they may read the file four times over, or it is refused. The names that make a PDF act on its own refuse it (JavaScript, a program launched, embedded or attached files, rich media, an XFA form); `/Encrypt` refuses it before its object streams are read, since an encrypted PDF hides them, even one that opens without a password. An Office document is refused when its ZIP holds macros under any type, ActiveX controls, embedded OLE objects, embedded documents with macros or Excel 4 macro sheets, an OpenDocument when it holds Basic or scripts, an RTF when it embeds or links an object (`macros`). An Office document is `external` when one of its relationships loads, as it opens, a template, an object, a frame, a subdocument, a picture or another workbook from anything but a local path (`C:\…`, `file:///C:/…`), read with XML's references decoded, or a workbook keeps a DDE or OLE link (`xl/externalLinks/`); an RTF is when it names a template at all, since RTF writes a path in too many ways to tell a local one. Links and media played on demand pass. Not read: a document's fields (`DDEAUTO`, `INCLUDEPICTURE`), an OpenDocument's events, the actions a PDF reader asks about before following them. A video or a sound passes by its type.

### Strengths and weaknesses

- **The pixels are the bytes they were**: a cleaning cannot lose quality, change colors or add an artifact.
- **One small dependency**, `file-type`, and the same code on every runtime: web APIs only, no decoder, no process.
- **What cannot be checked does not pass**: a damaged file that a viewer would forgive, an encrypted PDF, an image of a format Mapo cannot clean. The media library takes them from the operator's own upload.
- **Videos, sounds and documents keep their metadata**: only their type and their code are checked.
- **The PDF check reads names, not behaviour**: a PDF that names JavaScript where no reader would run it is refused too, and an object stream through a filter other than Flate is refused as unreadable.
- **The documents' checks are a list**: fields, an OpenDocument's events and a PDF's links and forms are not read; an app's antivirus goes in the `mapo-ai:media` hook.

## Keys

A provider that calls its server with a key gets, for each call, the key nearest the user: their own token, where an admin's assignment allows one; a key the AI's admins assigned to the user, to one of their groups or to everyone; the project's, from the environment. The admins' assignments also narrow the models. The browser never gets a key: `status` says the level and the last four characters.

| File                                     | Role                                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `src/runtime/server/keys/assignments.ts` | The record of the assignments and its changes, the routes' bodies read with zod, `last4()`; pure          |
| `src/runtime/server/keys/chain.ts`       | `providerAccess()`: the models, the personal tokens and the key of one provider for one user; pure        |
| `src/runtime/server/keys/store.ts`       | The record and the tokens in the sealed storage; the changes one at a time; 503 for a record unreadable   |
| `src/runtime/server/keys/nitro.ts`       | The routes' storage, who acts, the audit of each change                                                   |
| `src/runtime/server/run/policy.ts`       | `policyForUser()`: the app's policy narrowed for one user, the defaults chosen again, the 503 without key |
| `src/runtime/server/run/nitro.ts`        | `mapoAiUserPolicy()`: the record and the tokens read, Mapo's providers built again with the user's key    |

### The chain

For each provider, `applyingAssignments()` lists the assignments that apply to the user, nearest first: theirs (by the backend's `id`), their groups' (by name, in the admins' order, then the others by name), everyone's. The nearest decides two things, the models, within those `mapo.ai.providers` enables and in its order, and whether personal tokens are allowed; without an assignment, every model and no personal token. The key is decided apart, climbing: the user's token where allowed, the first assignment that holds a key, the project's. So an assignment can narrow the models without a key of its own, and a group's key serves a user whose own assignment only narrows the models. The other way round is a trap: an assignment that only gives a user a key, with no `models`, opens every model to them, though their group's limits them; the docs tell admins to repeat the models.

The developer admits and the admin assigns: an assignment never opens a provider or a model the options do not enable. An assignment of a model the app no longer enables stays in the record, and the chain drops the model; one that allows no model closes the provider to its scope, and `status` no longer lists it for those users.

`policyForUser()` applies the chain to the app's policy, which `mapoAiPolicy()` still builds for everyone, as the server's start and the admins' routes need it. Mapo's providers hold their key from when they are built, so `mapoAiUserPolicy()` builds them again, at each request, with the user's key; an app's provider is the same object, and gets the key with each call as `request.apiKey`. A provider that needs a key and has none at any level is refused before the call, with a 503 (`canCall()`), and the defaults prefer a provider that can be called.

### Where the keys are kept

The assignments and the order of the groups are one record, `assignments` in the `keys` purpose: a change is one write, a reader never sees half of one, and an assignment is unique by scope and provider by construction. The routes change it one at a time in a process (`changeKeys()`), and a read waits for a change in progress (`readKeys()`), since a driver such as the file system's writes in place and a read in the middle would find half a record. Across processes the last write wins, as for any record of the storage, and a record that does not open is read once more after 50 ms, for a write of another process, before it closes the AI. Five hundred assignments and five hundred groups bound it.

A user's token is a record of their own space in the `tokens` purpose, under the provider's id, with who saved it: the admins list the tokens through the purpose's own store, which reads every user's space, and the hash of the space never needs reversing.

The record is read at each request of `status`, `run` and the token's route. One that is there and does not open, sealed with another secret or by a newer version, closes the AI with a 503: an assignment can close a model or a provider, and going on without it would give users more than the admins decided. Without an open storage there is no record to miss: `status` shows the project's keys, and `run` refuses every call anyway, since it could not audit one.

### What goes out, and what never does

- **No key in an answer.** `status` and `GET keys` answer `last4`, and only for a key of 16 characters or more. The routes' errors name the field, never its value: zod's message is replaced for `key` and `token`.
- **No key in a log or an audit record.** The audit keeps the level of a call's key, and each change of the keys under `actions:` (who, what, for whom, whether the key changed).
- **A key is printable ASCII without spaces**: it goes into a header, where a line break would end it.
- **A key over plain `http:`** to another machine is said in the log, whatever level gave it.

### Strengths and weaknesses

- **One rule decides the models, another the key**, both easy to test: the nearest assignment, and the first key up.
- **Personal tokens are off until an admin allows them**, since a call with one sends the company's data through an account it does not control.
- **The AI fails closed** when the admins' keys cannot be read; recovering means the old secret or removing the record.
- **The last write wins across processes**: two admins saving on two processes at the same moment can lose one change.
- **A token's provider must call with a key**: a provider that uses none takes no key and no token in an assignment.
- **The admin names a user by the backend's id**, which the settings page will have to offer by name.
- **The nearest assignment decides the models alone**: a user's assignment that sets only a key opens every model to them; the settings page should repeat the group's models as a default.

## The AI settings page

The module adds a page at `/ai-settings` (`src/settings.ts` reads the option; `module.ts` adds it with `extendPages` only when the app has no page on that path, as uikit does with `/login`), and registers its interface as a public component, `MapoAiSettings`, for an app that sets the path to `false` and mounts it in a page of its own. The page's meta carries the layout, the `auth` middleware and the sidebar's label, icon and footer: a page loaded from `node_modules` gets no `definePageMeta()` auto-import.

| File                                                  | Role                                                                                          |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `src/runtime/components/MapoAiSettings.vue`           | Asks `status`; shows the user's part, and the admins' part to the AI's admins                 |
| `src/runtime/components/MapoAiSettingsPersonal.vue`   | The preference, the key in use, the user's own token, the check of the connection             |
| `src/runtime/components/MapoAiSettingsKeys.vue`       | The assignments, the order of the groups, the users' tokens                                   |
| `src/runtime/components/MapoAiSettingsAssignment.vue` | The dialog that saves an assignment; the warning when one user's assignment widens the models |
| `src/runtime/components/MapoAiSettingsPrincipal.vue`  | Picks a user or a group: searched in the app's endpoint, or written by hand                   |
| `src/runtime/composables/settingsClient.ts`           | `$mapoFetch`, the translations and the endpoints, shared by the parts; not public             |
| `src/runtime/server/settings/preferences.ts`          | The user's preference, sealed in their space of the `settings` purpose                        |
| `src/runtime/server/settings/connection.ts`           | `checkConnection()`: the provider's models listed with the user's key; pure                   |
| `src/runtime/components/MapoAiSettingsBehaviour.vue`  | How the AI works, for the admins; parts `…Instructions`, `…Rules`, `…Secrets`, `…Providers`   |
| `src/runtime/server/settings/admin.ts`                | The admins' record: read, a change checked, applied to `run`; pure                            |
| `src/runtime/server/settings/store.ts`                | The record in the `settings` purpose, one change at a time, 503                               |
| `src/runtime/components/MapoAiSettingsUsage.vue`      | The usage of a period: everyone's for the admins, the user's own                              |
| `src/runtime/components/MapoAiSettingsActions.vue`    | The changes of the keys and the settings, for the admins                                      |
| `src/runtime/server/usage/report.ts`                  | The period, the cost of a call, the sums by user, model and day; pure                         |
| `src/runtime/server/usage/read.ts`                    | The records of a period from the audit: only those of its days                                |

### The preference

A user's provider and model are a record of their own space, `preferences` in the `settings` purpose. `mapoAiUserPolicy()` reads it with the keys and the tokens, and `policyForUser()` makes it the defaults of both tasks only while the provider offers the user that model and can be called; otherwise the app's defaults apply, and the record stays, so a model an admin opens again comes back. `status` answers the record as `preference` and what applies as `default`, so the page can say both. Saving one the user is not given is a 403: the check runs on the user's own policy, keys and assignments included.

### The check of a connection

`POST /_mapo/ai/test` builds the user's policy, as `run` does, and calls the provider's `listModels(signal, apiKey)` with the key the chain chose: Mapo's providers are built again with it, an app's gets it as the second argument. Listing the models costs no tokens, and tells the four things the page needs: the server answers, the key is taken, the model is there, and how long it took. A provider that needs a key and has none is `no-key` without a call; one without `listModels` is `unverifiable`. A failure is answered by its kind (`MapoAiProviderFailure`), and its message goes to the log only. Ten checks a minute per user, counted in the memory of the process, apart from the calls of `run`.

### How the AI works, for the admins

One sealed record, `admin` in the `settings` purpose, outside every user's space, holds the admins' instructions, rules of verification, words of secrets and each provider's settings. `withAdminSettings()` applies it to the app's options at each request, in `mapoAiUserPolicy()` and `mapoAiAppPolicy()`: the admins' instructions become layer 3 of the prompt (`adminInstructions`), their rules go over the app's, their words after the app's (`secretWords`, which `contractOf()` passes to `buildAiEntity()`), their prompt cache over the app's, Anthropic's fallbacks on only where both leave them on, and the models they added after the app's (`addedModels`, which `policyOf()` appends) only where the app still sets `adminModels`. `withSettingsInput()` checks a change against what the app allows (400, 403); `PUT /_mapo/ai/settings` asks the provider's server first for each new model, with the admin's own key, through `listedModels()`, the same listing as the check of a connection. A record that does not open closes the AI with a 503, as the keys' does: a word that keeps a field out, or a stricter rule, must not vanish in silence.

- **Strengths**: the app keeps the frame (`adminModels`, `fallbacks`), and the admins work within it without a deploy; the preview shows the rules the model reads, with the instructions not saved yet; the audit names every looser rule; the words of secrets reach nested objects and lists' items.
- **Weaknesses**: the words of secrets are matched on keys only, never on labels; a model the admins added that the provider later drops fails at the call, not when the server starts (the startup check knows the app's models only); the settings hold for the whole app, not for one entity (those come with the catalog).

### The usage

The usage is summed from the audit when the page asks for it (`usage/report.ts`), never at each call: `run` keeps writing one sealed record per call, in its user's space, and nothing else. `readUsageRecords()` lists the keys of the audit (every user's under `u:`, or one user's space) and opens only those of the period, since a key ends in its UTC day and time (`2026:11:06:t101530123-9f2c1e7a`); the newest 20,000 at most, with `truncated` past that. The log of the changes reads the `actions:` records the same way, the newest 500. A cost exists only where the app prices the model that answered (`mapo.ai.prices`), with the cache's tokens at their own price; Mapo keeps no list, so a stale price is never Mapo's. `AUDIT_RECORD_VERSION` stays 1: no release wrote an older format, and the first change after the first release raises it, keeping the older readable.

- **Strengths**: nothing more to write per call, no counter to drift between processes; the period bounds what is opened; a user reads only their own space, which the keyed hash of their id names.
- **Weaknesses**: each look lists every key the audit keeps, up to its retention, and opens the period's records, 50 at a time and 20,000 at most, on a file system one file each; the days are UTC days; the costs are as good as the app's prices.

### Users and groups by name

The backend has no endpoint Mapo knows for its users, so the app names its own (`settings.usersApi`, `settings.groupsApi`, public runtime config), and the page searches it with `?search=` through `$mapoFetch`, with the admin's session: the backend decides who may list its users. `principalsOf()` reads the answer as DRF writes it, plain or paginated, a user by `id` and the first of `username`, `email` or name, a group by `name`. A user's assignment keeps that name as `scope.label`, to show it; the chain matches the id alone. Without an endpoint, the admin writes the id or the name.

### Styling

The components use Nuxt UI and Tailwind utilities. Tailwind generates only the classes it finds in the sources it scans, so uikit's `main.css`, the stylesheet with `@import "tailwindcss"`, has a `@source` for `ai/src/runtime/components`, as it has for form's components; an app without the package has no such folder, and Tailwind skips a missing source.

### Strengths and weaknesses

- **One page for every app, and a component for the others**: the page works with no code; an app that wants it elsewhere sets `path: false`.
- **The check is free and fast**, and proves the key and the model; it does not prove that a call with a large schema goes through, which only a call would.
- **The preference never widens anything**: it applies only within what the user is given.
- **Labels in two languages**, from `mapo.ai.settings.*`; the sidebar's label is a plain text, `settings.label`, since the sidebar does not translate route labels.
- **Lint**: the components carry the Vue template formatting warnings that Prettier and ESLint disagree on, as form and uikit do.
- **No component tests**: the logic the components rely on is tested in the server and in `shared/settings.ts`; the page itself is checked live, in `apps/example-ai`, which turns the module on as a project does; `apps/example-e2e` turns the page off (`settings: { path: false }`) and keeps its keys lab.

## Filling a form

`useMapoAiFill()` is the browser's half of `run`, and what Magic Fill is built on: it fills the form of a `MapoDetail` from a source, without a panel of its own; an app can use it alone. A page gives it the detail's context, and calls `fill()` with what the operator pasted.

| File                                       | Role                                                                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `src/runtime/shared/fill.ts`               | Pure: the request from the two descriptions, the answer read as outside data, the plan, the model's paths                        |
| `src/runtime/shared/relations.ts`          | Pure: the form's relations, their records listed before the call and searched after, the value they give                         |
| `src/runtime/composables/useMapoAiFill.ts` | The composable: the plan applied to the detail, the marks, `restore()` and `undo()`, waiting and failing                         |
| `src/runtime/shared/fillSession.ts`        | Pure: the session as a draft keeps it, its format and its reader as outside data                                                 |
| `src/runtime/shared/write.ts`              | Pure: the request of `write` from a form, its answer read as a fill's, the fields it may write, the checks in words, its preview |

### What goes in by itself

For each field of the answer, `planMapoAiFill()` decides one action: `apply` for a verified value on an empty field, `confirm` for a value no quote proves or one that would replace what the field holds, `manual` for a related record nobody found, `unchanged` for a value the field already holds as its own, `discard` for a value the gateway discarded, `empty` for what the source does not give. Only `apply` writes by itself, and only into a field still empty when its turn comes: an earlier write's `onChange` may have filled it, and the value then waits as a replacement (`confirm`). A verified value cannot be worse than an empty field, while a value that replaces one asks the operator to compare, and a related record goes in only once it is found with the AI's own name ([Related records](#related-records)): before, it is a name the form cannot take. A field is empty when it holds nothing, a blank text, an empty paragraph of the editor or an empty list; `false` and `0` are values, so a switch the backend sets to `false` keeps it until the operator applies. A field the form hides (`show`, `visible`) waits too: the operator would not see a value go in. A part of a field whose accessor converts the whole value (`seo.title` of such a field) is `manual`: it cannot be written alone. A related record is looked for anywhere in a value, not only in what a list's items say, and a list of items whose answer lacks the outcome of each item is not read at all. A list of single values goes in whole. A list of items goes in by itself only into an empty field, by its own `verified`, which holds only when every item is verified, none was taken out and the list is long enough. For a field that holds items it never `replaces` (R131): `apply(path, { items })` adds the chosen items after the field's own (`listWith()`), which stay the same objects, so the repeater keeps them mounted; an item the field holds already (`isItemHeld()`: one of the field's items holds every value it gives, `_template` included, at every depth, whatever else it has, as an id or an image, and whatever the order of keys and of a nested list's items) is never added again, nor an item the AI gives twice, and a list whose every item is held is `unchanged`. A `synci18n` list writes the items of the language the detail edits, with the added ones, into every language, as the form writes a `synci18n` value: other languages that held other items get these. The write records the list as it was, so Restore takes the added items back and the proposal waits again (R133). A list's mark applies the items `verifiedItemsToAdd()` gives, the verified ones the field does not hold (R135), or says to choose them.

`unchanged` (R128) comes from the form, not from the answer: the plan asks `holds(key, value)` of the form, which the composable answers with the same data, as JSON, at every path the write would reach, every language of a `synci18n` field included. A field holding a value the AI wrote in the session never says so: that value is still the AI's, to review (P4). A field whose type converts its whole value as it stores it (an accessor's `set`) is not compared either, since the composable would have to call `set` to know, and a value it cannot compare is a replacement, as before. An `unchanged` field writes nothing, marks nothing, is not followed for the operator's changes and is not ignored by `dismiss()`: the summary counts it, as already in the record. Since it was no proposal, it is no decision either: once the field holds something else, a later answer's same value is news (`isNews()`), and the rule applies to it as to any value. A form without `holds()`, as a tool's, gets no `unchanged`.

### Related records

The records are looked up in the browser (R140), with the operator's session, as the form's own relation field looks them up: the gateway has no session of the operator's and never reaches the backend. `runMapoAiFill()` does it when it is given `get` (`$mapoFetch`), around the call, in `shared/relations.ts`, pure:

- **Before the call**, `listMapoAiRelations()` asks each `fks` and `m2m` field with an `endpoint` for its records, once per endpoint, those inside the items of a list included (`blocks.*.article`, per template). A relation whose records come whole in one answer and are 50 at most goes to the request as `relationChoices`, so the AI picks an id from a closed list, which the contract already knew how to ask and the sanitizer to verify (the record's name in the quote). More records, pages, a record without a usable id or name, a path whose templates disagree, or a failure leave the relation to the search. "What I send to the AI" lists the records the same way (`withRelationLists()`), so the gateway composes what `run` would; the records go in the schema of the answer, as the field's `enum`, which the preview does not show.
- **After the answer**, `resolveMapoAiRelations()` searches each name the AI wrote with `?search=`, once per name and endpoint, 25 names at most (`MAPO_AI_RELATION_SEARCH_MAX`, a name beyond is `failed`), and gives a match per record named, by where the value names it (`at`: `""`, `2`, `1.organisation`). A record is found when the search gives one, or when one alone among several has the AI's very name, letter case, accents and spaces aside (R141); a single record under another name is `renamed` (R145); several are `ambiguous`, with up to five `candidates` and their `count`; none, or a search that failed (`failed`), is `none`. A value with a record of a field the form does not look up gets no matches, and stays `manual`.
- **The plan** takes the matches (`relations` of the entry): a value goes in by itself only when every record was found with the AI's name (`isRelationResolved()`), a record found under another name waits, and a value with nothing found is `manual`. The value the field takes (`proposalOf()`, `relationValueOf()`) puts each record found in place of the AI's: the record's `itemValue` with `returnObject: false`, the record as the endpoint lists it otherwise; a record not found leaves a list of records, and is `null` inside an item. `unchanged` compares records by their `itemValue`, since the form may hold a record with other properties than the endpoint's.
- **A list of records** (`isRecordList()`) joins the field's own, as a list's items do (R143, after R131): `recordsWith()` adds the records found that the field does not hold, by `itemValue`.
- **A record to pick** keeps its candidates in the match, and the operator's pick apart (`choice`), so Restore forgets the pick and the mark offers the candidates again (`effectiveMatch()`). A list of records offers the candidates of one name at a time (`pickAt()`), so its buttons are always one name's; a pick for a field that holds a record says which one it replaces. A pick in a value that waits writes it, as Apply; in a list of records already in, or inside an item the AI's list added (R144), it is one more write of the session (`rewrite()`), of the whole field, so Restore and `undo()` take it away with the rest, newest first, and a change of the operator anywhere in the list is still read as theirs. The place of a record inside an item comes with the write that adds the item (`path` of the match, `blocks.4.article`), and its mark sits there. A pick into a value already in is written only while the field holds what the AI wrote last: a list the operator changed is theirs, and a place inside it may be another item now.
- **The session in a draft** keeps the matches with each field: the format is 2, and the reader still reads 1, whose relations were the operator's to set. A field whose value names records and whose matches cannot be read comes back `manual`: Apply would write the names themselves.
- **The requests** go four at a time, with the call's signal; a `get` that throws at once fails like one that fails later, so neither operation rejects.
- **Only the relations the AI may fill are listed**: `withRelationLists()` builds the entity as the gateway will (`buildAiEntity()`, with the descriptors' `ai` as `x-mapo-ai`, `mapoAiFieldsSchema()`), and asks for no list of a relation kept from the AI or with `list: false` (R148, B63). The contract leaves out the records of such a relation even from a request that lists them, so a backend's `x-mapo-ai` is a guarantee whatever the page sends. The app's and the admins' words of secrets are the gateway's alone: a relation they keep out may still be listed, and the gateway ignores its list.

### Why the page builds the request

The page holds both descriptions: the fields it renders, written with `mapoAiFieldsSchema()`, and the backend's schema, read from the `OPTIONS` the detail asks for once (`metadata()`), with `metadataToJsonSchema()` or the page's own `schemaFromMetadata`. The gateway builds the entity model and the contract from them, as for any request of `run`. When `OPTIONS` fails, the fields alone describe the record: the form's own keep-out rules still hold, and every value goes into a field of the form, which the operator reviews before saving. The composable reads the fields, the language and whether the record is new only once `OPTIONS` answered: a detail that takes its languages or its fields from it (Camomilla, `experimentalFieldsFromSchema`) has them then, and not before.

`runMapoAiFill()` is the whole round trip without a UI: it builds the request, posts it through the `post` it is given, reads the answer and plans it, writing nothing. The composable adds the state, the marks and the writes. A tool of a future agent can call the operation with its own `post` and its own form.

### The answer as outside data

The page reads the answer of `run` with a validator, `readMapoAiFillResponse()`, as the gateway reads a provider's: the server may run another version of the gateway, or a backend its own, and the composable writes what it reads into a form. An outcome it cannot read is left out, so nothing of it reaches the form; an answer that is no fill answer at all is an error. Keys stay data, `__proto__` included.

### Writing into the form

A field's value is at the path the form reads it from: its key, `translations.<language>.<key>` for a translatable field in the language the detail edits (the rule of the form's `valuePath()`, which a test keeps in step), and `seo.title` inside its object. The composable writes only the keys the form's fields declare (`declaredKeys()` of the schema it sent: `title.x` or `speakers.length` are not keys), through own properties, never through a segment that leads to a prototype, and a copy of the value. It writes as the form's `setFieldValue()` does, which it cannot call: through the accessor of the field or of its type in the registry, in every language for a `synci18n` field, then the field's `onChange`.

Each write remembers what the path held, whether the key was there and which objects it made on the way (`translations.it`). `restore()` and `undo()` put a path back only while it holds what was written, compared as JSON: a value the operator changed afterwards stays theirs. A key the write added goes away again, and an object it made goes too once empty, so an undone form is the form it was, and the detail no longer counts it as changed. The form is read when the answer arrives, so a field the operator filled meanwhile counts as filled. A read-only form is neither asked nor written, and nothing is written while the detail saves or deletes its record (`isBusy`): the save may load the record back over a value, and leave a mark on a field that no longer holds it.

### The marks

The marks go to the detail's `annotations` channel, at the path the form looks at: the field's value path. A field with parts gets one mark for all of them (the form shows no mark at `seo.title`), which tells each part and applies or restores them together. The proof of a list comes from the quotes of its items, and its mark says when values were taken out or the list is too short. The composable keeps the marks it set and removes only those: a mark of another extension at another field stays, and one at the same field is replaced: it does not come back when the AI's goes. A mark of the page's `annotations` prop wins over the channel at the same path, so it hides the AI's. Each mark carries the actions of its field: Keep and Restore for a value that went in, Apply and Ignore for one that waits, the candidates of a record to pick with Ignore, Ignore alone for a record nobody found or a discarded value. A mark shows the words of the source that prove a value, two quotes at most, each with where the gateway found it (`at`: the part, the page of a PDF), never the `where` the AI gives, which nothing checks. For a value that waits, it shows the words the AI quoted that are not in the source, for the operator to look for. A choice and a related record show by their labels (`textOf()`, B59). The mark of a value that would replace one says what it replaces (R126): `replaced(path)` gives the field's value now, read at its path, and, for a value written into every language (`synci18n`), each other language's value that is not empty and differs from both, so `en: …` follows the value of the language the form edits; plain words stay for a field whose path and languages show nothing. So wherever a replacement is applied, the mark or Magic Fill's preview, the operator sees before and after. The labels come from the app's `$i18n` (`mapo.ai.fill.*`, and the shared `mapo.apply` and `mapo.restore`), read without a dependency on `@mapomodule/i18n`: without it, a label is its key.

`toCheck` lists the marks that ask for the operator, in the order of the form: the body's fields, then the sidebar's, the items of a list by their place (`formPlaceOf()`). `asksOperator()` follows the branches of `markOf()`: a value that waits, a record to pick, a value to set by hand; a value in the form only while a record of it is still to pick; never a discarded one. `nextToCheck(after)` walks them for Magic Fill's Next to check (R149), which calls the detail's `revealField()`, the form's own (`revealField()` of `useMapoForm()`): the tab, the group and the item open, and the field takes the focus.

### One session across answers

The composable keeps a session per form, not an answer (R111–R117). An answer joins it (`join()`): a field takes the session's place at its path only when it is news (`isNews()`), a value the session did not have there or a discard where it had found nothing; `rounds` counts the answers and each field's `round` names the one that gave it, so Magic Fill's banner says "No new value found." when the last answer gave no field of its round a value. The same value again leaves the operator's decision as it is, so a value kept, changed, restored or ignored does not come back, and a value still the AI's takes the new answer's proof only when that verifies it, so a proof is never lost. A refusal, and an answer that cannot be read, are shown and do not join. Each write goes on a stack per field, numbered in the session: `restore()` takes off all of them, newest first, so the field is as it was before the AI; `undo()` puts back every write of every field newest first, each only while its paths hold what it wrote, then ends the session. A field whose new proposal waits over an earlier answer's value in the form is `undoable`: its mark offers Restore, and the banner Undo all.

The operator's decisions end the AI's claim on a field: `keep()` (R113), a change in the field (R114) and `dismiss()` set the field's `review` (`kept`, `edited`, `ignored`); a kept or changed value leaves the stack, so `undo()` never touches it, and its mark goes. A change is read on the model, with a computed watched by the composable: a value in the form that no longer holds what was written, or a field that waits and no longer holds what it held once the composable's own writes were done. That snapshot is taken again after every write, `apply()` and `restore()` (`retakeWaiting()`), since a field's `onChange` may write into another one, and so is whether the proposal would replace a value. A value whose data has no JSON form when it is written, as a `BigInt` from an accessor, tells no change and is left alone. So a component that rewrites its own value counts as the operator, and so does another field's `onChange` that writes over a value the AI wrote: the editor no longer does when only its read-only state changes (`setEditable(…, false)`, B9). A `synci18n` field changed in one language is the operator's in all of them.

After an answer's direct writes, a pass that only promotes looks again at the verified values of that answer that waited for a hidden field (R116): one whose field the writes revealed, empty and shown now, goes in, and the pass runs again while a write changes what the form shows. A value of an earlier answer keeps waiting: nothing goes in by itself after the answer that gave it. A value with no quote at all marks no field (R115, `isUnprovenValue()`), and Magic Fill lists it apart. A target with `onSaved`, as the detail's context, ends the session on each save (R117): `close()` stops a call under way, whose answer is dropped, removes the marks and forgets the stack, and the values stay, since they are the record's now. Nothing is written while the detail loads (`isLoading`).

### The session in a draft

`snapshot()` writes the session as data (`MAPO_AI_FILL_SESSION_FORMAT` in `shared/fillSession.ts`): each field as the session holds it, with its outcome (the value and its quotes), what became of it, what it held while it waited (`held`) and its stack of writes, each record with what the path held before; and the answers, with the provider, the model, the prompt's version and the time. The source, the files and the instructions are never in it. `resume()` reads it back as outside data (`readMapoAiFillSession()`), then on the form as it is: a field comes back only where its key, at the descriptor that declares it now and in a language the form edits, leads to the same path; a record of a write only at the field's own paths, with the objects it made on the way to them, so undoing writes nowhere else. The same comparison that finds an operator's change then makes a value theirs when the restored form holds something else. A write whose earlier value JSON cannot carry back as it was (a file, a date) is left out, and its field can no longer be undone: writing text back where a file was would be wrong.

Magic Fill keeps the session as a part of the detail's draft (`draft.part()` of uikit's context), and asks the draft to save at each change of the session (`draft.touch()`): one lifecycle with the values, under the user, for 24 hours, gone with Discard and Save. A draft restored during a call takes its place: the call stops. The session comes back once the detail's `metadata()` answers, so a form whose fields come from `OPTIONS` has them; and it lives while Magic Fill's state does, that is while one of its parts is on the page.

### Waiting and failing

The call goes through `$mapoFetch` when the app has it, so a session that ended leads to the login page as anywhere in Mapo, and through `$fetch` otherwise. `cancel()`, a new `fill()` and the end of the component's scope stop the browser's wait and close the request: the gateway notices the response closing unfinished and stops the provider's call (a model on the app's own server is free again), which counts against the user's limit once the provider was called and is audited as `cancelled`. A request whose page went away before the provider was called is dropped, neither counted nor audited. A call that fails or is cancelled, and a refusal, leave the session as it was. An error keeps the gateway's status and its `Retry-After`, with a message from `mapo.ai.errors.*`; a `FetchError` without a status is the network, any other failure (the app's own `schemaFromMetadata` throwing) is a failure. A refusal before any call names its `reason` (`data.reason` of `run`: `no-key`, `model-off`, `provider-off`, `no-provider`), with a message that says what to do instead of "try again", and Magic Fill asks `status` again: a key or a model went away while the page was open. A provider's refusal of the request (`refused-request`) has its own message too: trying again changes nothing.

### Strengths and weaknesses

- **One rule decides what goes in by itself**, in a pure function with its tests: Magic Fill's panel runs on the same rule.
- **The browser trusts no answer**: it reads it as outside data, and writes only at the paths it sent.
- **The operator's work is never undone**: `restore()` and `undo()` put back only what the AI wrote and the field still holds, and a value the operator kept or changed leaves the memory of `undo()` at once.
- **The operator decides once**: Keep, a change in the field and Ignore end the AI's claim on it; a save ends the session.
- **A related record goes in only once found**: picked from a closed list, or found by its very name, and proved by a quote of that name; a record under another name, several or none wait for the operator, who picks among the candidates on the mark.
- **The relations cost requests**: before each Extract, one per relation's endpoint, and after it one per name to search, 25 at most, four at a time. Composing "What I send to the AI" lists the records again.
- **The names of a short list go to the provider**: up to 50 per relation, in the schema of the answer, which "What I send to the AI" does not show. A relation whose names must not leave, as people by their email, is kept from the AI as a whole with `ai: { exclude: true }`, or, to keep only its records from the provider, with `ai: { list: false }`: the AI then writes the name it reads and Magic Fill searches it after the answer. A search relies on the endpoint's `?search=`, as the form's own field does: an endpoint without `search_fields` answers its first page, where the AI's very name may still be found, and otherwise gives candidates that do not match. An exact name is looked for in the first page of results only.
- **A record of the page's own `relationChoices`** is written as `{ itemValue, itemText }` where the field saves records: the page lists no more of it.
- **A list adds, never replaces**: the chosen items go after the field's own, which never change; an item the field holds is not added twice. To take items out, the operator removes them in the form.
- **The marks and the memory of `undo()` live in the page, and in its draft**: a page without drafts forgets them at a reload; with drafts, `snapshot()` and `resume()` carry them, the quotes included, in clear in the browser's storage.
- **`false` counts as a value**: a `false` someone wrote, the operator, a draft or the app's code, keeps a verified `true` waiting. A new record of `MapoDetail` starts empty and no field writes a default, so an untouched switch is empty and takes a verified `true` by itself.
- **Cancel stops the provider only where the server sees the request close**: on a Node server, directly or behind a proxy that closes its request too. On an edge runtime, or behind a proxy that keeps the request open, a cancelled call runs on and costs.
- **A change is read on the model**: a field whose component rewrites its value by itself would count as the operator's change and lose its mark. The editor rewrote its HTML when only its read-only state changed: fixed (B9); a component of an app that rewrites on mount would show the same.
- **Undo all ends the session**: the proposals go with the marks, and seeing them again takes a new extraction.
- **A value without any quote marks no field**: a page that does not list the session's `fields` apart, as Magic Fill does, hides those proposals from the operator.
- **The form's write is copied, not called**: `useMapoForm()` keeps `setFieldValue()` to itself, so the composable repeats its steps (accessor, `synci18n`, `onChange`) and must follow it when it changes. It does not mark the field as touched, so the form's own validation of that field waits for Save.

## Magic Fill

Magic Fill is the browser's part that an operator uses: a button and a banner on every `MapoDetail`, a panel, and what they share. It adds no rule of its own about what goes into a form: it runs `useMapoAiFill()`, so the rule of [Filling a form](#filling-a-form) holds.

| File                                                | Role                                                                                                                                                                                                |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/module.ts`                                     | The option `magicFill`, the components by name, the page's key typed, the plugin generated in the app                                                                                               |
| `src/runtime/shared/magicFill.ts`                   | Pure: `status` read, the models, the source, What I send, the summary and the preview's ticks                                                                                                       |
| `src/runtime/shared/mediaFill.ts`                   | Pure: the sources' media joined under one list, what the model reads of them, a medium's title and source line, its HTML, the media fields of a form, a library's medium read, the media of a draft |
| `src/runtime/composables/useMapoAiMagicFill.ts`     | One state per detail: source, files, model, the call and its phases, the summary, the ticks                                                                                                         |
| `src/runtime/composables/magicFillMedia.ts`         | The media of a session: the library looked up, the fetches, the ticks, the uploads, the cleaning; the handler of `useMapoAiFill()`'s `media`                                                        |
| `src/runtime/composables/useMapoAiStatus.ts`        | What `status` answers, read once per app and asked again on every detail                                                                                                                            |
| `src/runtime/components/MapoAiMagicFillAction.vue`  | The button in the sidebar card (`actions`)                                                                                                                                                          |
| `src/runtime/components/MapoAiMagicFillBanner.vue`  | The banner above the form (`body-top`): the call, its errors, the summary, the preview, Undo all                                                                                                    |
| `src/runtime/components/MapoAiMagicFillPanel.vue`   | The panel: the tabs Extract and Scrivi, Scrivi's request, fields and record, text, files, links, Find, instructions, What I send, the model, the tab's button                                       |
| `src/runtime/shared/search.ts`                      | Pure: the request of `search` built from a form, its answer read as outside data                                                                                                                    |
| `src/runtime/components/MapoAiMagicFillPreview.vue` | What I send to the AI, from `run/preview`                                                                                                                                                           |
| `src/runtime/components/MapoAiMagicFillCleanup.vue` | The dialog that offers the session's media for deletion, after Undo all or a discarded draft                                                                                                        |

### How it reaches every detail

The package does not depend on uikit, and its runtime files are type-checked outside Nuxt, where `#imports` does not resolve. So the module generates a plugin in the app (`addPluginTemplate`), once every module is set up and only when `@mapomodule/uikit` is installed: the plugin imports `defineDetailExtension()` and `useMapoDetail()` from the app's `#imports`, and the components from `#components`, where an override of `app/mapooverride/` takes their place. Each extension is a small component that hands the detail's context to Magic Fill's as the prop `detail`: the context fits `MapoAiMagicFillDetail` by its shape, and `modelName`, `permissionModel` and `schemaFromMetadata` came into the context for this. The extensions' `visible` reads the route's `meta.magicFill`, so `definePageMeta({ magicFill: false })` turns a page off, reactively; the `extensions` prop of `MapoDetail` filters them by key.

### One state per detail

The button and the banner are rendered apart, and the slideover unmounts its content when closed, so the state cannot live in a component: `useMapoAiMagicFill(detail)` keeps it in a `WeakMap` keyed by the detail's context, built in a detached effect scope and counted by the components that use it. The last one to go stops the scope, which cancels a call and stops the files being read and the preview. The first of Magic Fill's own components mounted renders the panel (`joinMagicFill()`, which also tells the banner whether a button is there): a page that shows only one of the two still has the panel. A part the app replaced says what it is with `useMapoAiMagicFill(detail, { part })` (R118): it counts for `hasAction`, so the banner shows no button of its own beside the app's, and never hosts the panel, which Magic Fill's own parts keep rendering.

### The call

`extract()` awaits the detail's `metadata()` first, which `MapoDetail` asks once and shares, so the phase "describing" is honest and `useMapoAiFill()` finds the answer ready; then "waiting", with the time it takes. `cancel()` aborts the request, and the gateway stops the provider's call when it sees the request close ([The run route](#the-run-route)). "What I send" posts the same body to `run/preview`, built from the same descriptions, with an empty part when the operator has written nothing yet: `run` takes one part at least. The preview keeps what it was asked with (the parts, the instructions, the choice, the form's fields, its language and the record), compared by identity: a change marks it `stale`, and the section, opened again, asks only when it has nothing current to show, so typing and reopening spend nothing against the previews' limit.

### Find

Find is a second way to links, not a source of its own. Its `search` state asks the gateway's `search` (see [Searching the web](#searching-the-web)) with the request `mapoAiSearchRequest()` builds from the detail as `run`'s is built, and the words the operator writes in the search field (`search.query`, Enter searches; Find is first in the panel, even on an empty record): the form's descriptors, the schema of the `OPTIONS` when they answer, and the record's plain values, cut, which the gateway filters by the fields the AI may see. The pages come back unticked; `addTicked()` gives the ticked ones to `attachLink()`, in the model's order, so each is read by `read/link`, its media found, and Extract reads it as any page. `preview(url)` reads a page of the answer through `read/link` for its first characters, without the AI; the preview is kept in `previews`, and a page added to the links is not read a second time. It is offered where `status.search` is `all` and the page does not turn it off, or `pages` and the page turns it on (`definePageMeta({ magicFill: { search } })`), and only while the chosen provider says it searches; a refusal of the gateway that names a reason asks `status` again, as `run`'s do. The operator's instructions are its hint: the same field serves Find and Extract.

### Scrivi

Scrivi (R237–R249) is a second tab of the same panel, beside Extract, on the same material: Find first, then the text, the files and the links, which a call of Scrivi sends as its source. The tab adds the operator's request (required: it goes as the call's `instructions`, which stay Extract's alone), the fields to write and the record's checkbox. `write.fields` lists what `mapoAiWritableFields()` lets through, the texts of one value and the media fields, never one with `write: false`, read from the form's descriptors and, once the panel shows the tab, the schema of the `OPTIONS`; a field the form hides or does not have is left out, and so is a part the form cannot take alone, as `seo.title` of an SEO field whose accessor converts the field whole (`formField()` of `useMapoAiFill()`, which says the path, whether it holds a value, whether it shows and whether it takes a value of its own, `takes`). The ticks started on the empty long texts (`text`, `html`) and the empty media fields (R240); R254 changed them ([The preview of the values that wait](#the-preview-of-the-values-that-wait)). The model searches as it writes where Find is offered (R241), so the switch is the same, and only when the operator ticks Also search the web, off at first (R253).

The answer joins the session as a fill's: `readMapoAiWriteResponse()` makes each text written a `filled` value, never verified, with no quote, and keeps its facts and checks beside it (`MapoAiFillEntry.written`), so `planMapoAiFill()` makes it `confirm` and Apply, Restore, Keep, Undo all and the draft work as for any value; nothing new decides what goes in. The session's format went to 4 for `written`, and a draft of format 1–3 is still read. The mark says that the AI wrote the text, how many of its facts a source verifies and what the checks found; the banner lists the facts one by one. The pages of the search come back as `sources`, in the banner with Add to links, which gives them to `attachLink()`: read by Mapo, a second call quotes them as material. A refusal `write-off` asks `status` again, and the panel goes back to Extract when Scrivi is no longer offered. A media field the AI gave words for the library becomes a value that waits too, in `runMapoAiWrite()`, which knows the form's media fields: its value is `MAPO_AI_LIBRARY_REF` (`M9999`: Magic Fill numbers the media of a call from `M1` and sends 100 at most, so none of its sources' media has it; a medium of the source under that reference, from another client, stays a source's medium, since only a value with `written.library` is a pick), its words are `written.library`. `magicFillMedia.ts` searches the library with the words and the field's `mime` (`searchLibrary()`: when they find nothing together, each word alone, the longest first, three at most, since DRF's search wants every word in a medium), keeps six media, and stands the one the operator picks in for that reference (`pickMedium()`): it is `in-library`, so the ticks, `applyFields()` and `resolve()` of the media's path write it as any medium the library has, without an upload, and Restore and Undo all take it back. The pick is not kept in the draft, the words are: the library is searched again after a reload (R246).

### The preview of the values that wait

The banner lists the values that wait in four groups (R125, R245): to fill, written, to replace and without proof. `summarizeMapoAiFill()` puts each value in one: `toReplace` when its field holds a value, proven or not, since what matters first is that a value of the record would go; else `written` for a text Scrivi wrote, which no quote proves and whose facts say where it comes from, so it is never `not-proven`; else `unproven` when the AI quoted nothing for it (R115); else `toFill`. Each value carries what the field holds now (`current`, from `replaced()`), read on the model when the summary is computed, with the other languages a `synci18n` value would replace (`languages`), and the words that prove it when it is verified. `mapoAiPreselected()` says which are ticked from the start (R127): the values for empty fields the form shows, which take no value away, the texts written included, but one the checks say to fix first: longer than its field takes (R243), with numbers or links no source gives, or with placeholders (the review of 17b); a passage copied is no reason to wait. A fact's address is a link only when the search returned it: one the model gave of its own is shown whole, never one click away. The operator's ticks live in Magic Fill's state, keyed by the value they were given for, its path and its data: a value that stops waiting, applied, ignored or changed by the operator, takes its tick with it at once (a synchronous watcher of the session's fields), so a value restored or proposed anew starts from the preview's own tick. A tick is also keyed by whether the value would replace one, so a tick given to fill an empty field never carries over to a replacement. `applySelected()` looks at each ticked path again just before it calls `apply()`: a write may change what waits, as another field's `onChange` filling a field ticked as empty, whose value would then replace what the `onChange` wrote. `ignoreWaiting()` calls `dismiss()` for each value that waits: the same operations as the marks, so the rule of [Filling a form](#filling-a-form) still decides, and a hidden field is never written. The values left unticked keep waiting (R129): an empty box is no decision, so they stay marked until the operator decides or saves (P4). A list of items waits with each item (`list` on the value: its place, its template, whether it is verified and whether the field holds it), and its items have ticks of their own, keyed by the list's path, the item's place and its data; the list's tick is drawn from them, half when some are ticked. `applySelected()` passes a list's ticked items to `apply(path, { items })`, and the list's proposal is used (R133).

A text written shows whole in the banner before it goes in (R254): the operator cannot judge a body by its first 80 characters, and applying it to read it, then Restore, is no review. It shows as a reader reads it, plain text with a line for each paragraph, heading and item (`readableText()`), never as HTML, with the numbers, links and placeholders the checks flag marked; a short text is open, a long one opens on a click. Its facts are behind one line that counts the verified and those to check, so the text comes first. Write's ticks start from what the operator is likely to want: on a new record every empty text, the title too; on a record that exists, the empty long texts; a media field only when the material gives a medium of a kind it takes, since words for the library alone filled the banner with images nobody asked for.

A value that names related records is listed as the field would take it, with the records found (`proposalOf()`), and the ticks are keyed by that value. A list of records names in `adds` the records a write would add, the field's own left out (`recordsToAdd()`, B64), and counts in `held` the records of the AI's list the field holds already, each once (`recordsHeld()`), which the banner says. It says when a record was found under another name (`renamed`), never ticked from the start, and when records are still to pick (`to-pick`); an item of a list with a record to pick is not ticked from the start either. A page that turns the quotes off (`definePageMeta({ magicFill: { evidence: false } })`, R146, after D26) sends `evidence: false`: no value is then `unproven`, since no quote was asked, and every one waits, marked, to fill or to replace.

The preview is in the banner, not in the panel the design first drew it in: the panel is a modal slideover, which keeps the form inert and closes when the answer arrives (R105), while the banner sits above the form, stays while something waits, and comes back with the draft.

### Media in Magic Fill

The model picks media by reference; what reaches the record is a medium of the app's library, and only the operator puts one there (R167, R185). The browser does the whole of it, in two halves.

- **`useMapoAiFill()`** (`options.media`) knows which values name media (`mediaOf()`: the outcome's `media` flag, the placeholders of rich text, the fields of a list's items) and never writes one with the AI's references. The flag is the sanitizer's, which sets it from the field's kind (a media field, or rich text with placeholders, `namesMedia`): the browser never scans a value for a placeholder, so one the model writes into plain text stays text, and a value that names media and has no medium to resolve, as when the form no longer shows its field as a media field, is never written: `write()` refuses it, and `apply()` asks the handler to `resolve()` each reference into a medium of the library. While one is missing it calls `request()`, which uploads and then applies again with the same options. The marks name the media by their names (`label()`), add the handler's buttons (`actions()`: Download, Apply without images), and follow the handler's state through a watcher, since a medium fetched or refused after the answer changes what its mark offers. A value that names media is never one without proof: no quote is asked for a medium, so its mark says that the AI picked it among the source's media.
- **`createMagicFillMedia()`** (`magicFillMedia.ts`) is the handler, in Magic Fill's state: the media of each answer by its round, kept from the start of the call so the marks the answer writes as it joins can name them; the library looked up, the fetches three at a time, the ticks, the uploads, the cleaning, and what the draft keeps.

The sources join in `joinMapoAiSources()` (`shared/mediaFill.ts`): each source's references are renumbered after the earlier sources' in one pass, their marks rewritten with them, and a medium two sources give, by its address, keeps its first reference. The pasted text goes through `read` as `text.txt` (R186), once per text, so its addresses count as a file's do; the operator's media files are checked by `media/check` as they are attached (R203) and become candidates of their own (`local`), with no address and no ticket.

The reuse is a search, never a record of Mapo's (R189, R201): `findMedia()` with the file's name, which every library searches, and a medium counts only when its description holds the exact line `Source: <address>` (`holdsMapoAiMediumSource()`), the line Magic Fill writes, fixed and in English (R202). Camomilla searches the title, the alternative text and the file, never the description, so a search by address would find nothing: the file's name finds the candidates, the line decides. A medium uploaded by hand, or one whose file the backend renamed, is not found and goes up again; Upload anyway does it on purpose.

Within a session a medium goes up once: the uploads are kept by address and by the SHA-256 of their bytes, and each says whether a saved record holds it (`saved`). Two Applies at once go one after the other (`applyFields()` waits for the earlier), so the second finds the first's uploads. A value reused by its bytes goes in with the medium the library gave for the upload, kept in the session; after a reload it is read again from the library by id, with `library.get()`, and goes up again when the library answers that it no longer has it (R260), or that the id names another file: the draft's id never reaches the record then.

The cleaning (R190) offers only the session's uploads that no value of the record holds and no save made the record's; a medium the library held before is never the session's. The draft names the uploads by id, and a draft is the browser's storage, so before it offers them the cleaning reads them again with `library.get()` (R206): a medium the library no longer has, or whose id names another file, leaves the session, and only one the library has, with the file uploaded and without a record in its `links`, is offered; one it could not read is not. Two addresses name the same file when their paths do (`isSameFile()`): a backend may write the file whole in the upload's answer and relative in the detail, or sign it with other parameters at each reading, and a comparison of the whole address would never offer it. Each offer takes a turn (`cleanupTurn`), and one that the library answers after a newer offer began, or after Magic Fill went away, offers nothing; `reset()` takes no turn, since Undo all ends the session while its own offer waits. A library without `get()`, as an app's uikit older than `getMedia()`, offers them as the session knows them.

A medium that failed or expired keeps its ticket in its state. When the source is read again, the same address comes with a new ticket in a later round, and the medium is fetched again with it (R259): `retriedWith()` looks for the address in every round, newest first, since an answer that repeats the same references does not move the field to the new round. A refused medium is not fetched again; one whose upload failed is `failed` with the ticket it had, so its error stays in the banner until a new ticket comes.

A call that ends without joining its answer (cancelled, refused, failed) leaves no round: `beginCall()` writes the call's media or deletes the round, and only the latest call's `endCall()` acts.

Rich text keeps a placeholder only Mapo writes, `<img data-mapo-ai-media="M3" alt="…">`, until it is applied: `resolveMapoAiMediaHtml()` puts in its place an `<img>` with the library's address and the source's alternative text, a link to the file for a video, a sound or a document, or nothing for a medium left out; `undefined` means a medium still to upload, and the value waits.

A list's items name media too (R205): the entity takes a media field in a list's items, one level down, as at the root, and each item's media are resolved as the items are written. The sanitizer verifies an item by its other fields: a medium proves nothing, so an item of media alone is never verified.

### Strengths and weaknesses

- **One rule for every page**: Magic Fill writes through `useMapoAiFill()`, so what goes in by itself is decided in one place.
- **What is sent is shown as sent**: the preview is composed by the gateway, with the app's and the admins' rules and the hooks', not guessed by the browser.
- **So every rule reaches every user of the AI**: whoever the AI is open to reads the app's, the hooks' and the admins' rules in the preview, on any record, since the permission on the model is no boundary. A rule holds nothing those users should not read; the docs say so where the rules are written, and so does the settings page.
- **The panel cannot lose a call**: the state outlives the slideover, and the banner follows the call.
- **Headless**: every part is a registered component an app replaces, over a composable an app can use alone.
- **The plugin is generated, so it is typed only in the app**: the package's typecheck does not see it; `module.test.ts` checks its text.
- **The session follows the page's draft**: with drafts on, a reload and Restore bring back the marks, the summary with the model that answered, and Undo all; without them, a reload forgets the session, as it forgets the values. The quotes are pieces of the source, kept in clear in the browser's storage, under the user, for the draft's 24 hours.
- **A session per record**: a second extraction keeps the first one's marks, and Undo all reaches every extraction, newest first; the summary counts the session, and says when the last extraction found nothing new.
- **A hidden field waits**: the preview never ticks it; a field the answer's own writes reveal takes its verified value by itself (R116).
- **A value of the record changes only where the operator sees both**: the preview shows a replacement before and after, never ticked from the start, and so does its mark; a value the record already holds is no replacement at all.
- **The preview grows with the answer**: on a large record, many values that wait make a long banner above the form.
- **A list's items, one by one**: the preview lists them under the list, each with its tick, ticked from the start only when verified, so a list of blocks waits whole for the operator (R132). After the write, one mark stands for the whole list: it counts the items the AI added and the verified ones, but does not name those to check.
- **An override of a part must say so**: one that does not pass `part` is unknown to the others, so the banner shows its own button beside an override of the button.
- **No medium goes in by itself**: a medium always waits for the operator, and uploading asks once, naming the media and the folder. The gateway never writes to the backend: the uploads and the deletions are the browser's, with the operator's session.
- **The reuse rests on the backend's search**: a library that does not search file names, or a file the backend renamed, never finds the medium, which goes up again. The line of the source sits in the description, where an editor can delete it.
- **The thumbnails cost a fetch**: every medium a value names is looked up and fetched when the answer arrives, before the operator decides, and again after a reload.
- **Rich text can outgrow its field**: its limits are measured without the placeholders, and the images' addresses are not counted after they are resolved; the backend refuses a value too long when the record is saved.
- **A list's media go with its items**: the preview shows each item's thumbnails, without a tick of their own.

## Testing

The whole core, the storage and the gateway run without network or UI, with Vitest, in `packages/@mapomodule/ai/src/__tests__/`; the storage tests use unstorage's memory and file-system drivers, and the routes run on a bare h3 app, with the mock as the provider:

| File                | What it proves                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entity.test.ts`    | Which fields the AI may fill, the merge rules, and that no keep-out flag is lost wherever a schema writes it                                       |
| `contract.test.ts`  | The schema stays portable (`expectPortable()`), the budget, the links of an extraction                                                             |
| `sanitize.test.ts`  | Each kind read and discarded, limits, lists, relations, links, quotes, the verification rules, the patterns the server cannot afford               |
| `patterns.test.ts`  | The bound on a pattern's work: what has none, what it grows with, the lengths it allows                                                            |
| `citations.test.ts` | Finding quotes, numbers read one way, points of a map, dates, times, time zones and links                                                          |
| `relations.test.ts` | The form's relations, their records listed and searched, found, renamed, several or none, and the value a field takes                              |
| `markdown.test.ts`  | The closed list of tags: everything else is text                                                                                                   |
| `nested.test.ts`    | Nested values from the form to the outcome: lists, templates, objects, points, depth, every declaration                                            |
| `keys.test.ts`      | The chain of keys, the assignments, the bodies of the routes; `keys-routes.test.ts` runs the routes: who, keys, tokens, audit                      |
| `settings.test.ts`  | The users and groups of the backend, the check of a connection, the preference in the policy, the admins' settings                                 |
| `usage.test.ts`     | The period, the days of a key, the cost of a call, the sums, the app's prices; the routes in `keys-routes.test.ts`                                 |
| `sealed.test.ts`    | Values read back as sealed, nothing in clear in memory or on disk, records bound to their place, the sweep                                         |
| `secret.test.ts`    | The secret read from the runtime config, the temporary one, and what the log says                                                                  |
| `storage.test.ts`   | Where the default mount goes, and that the app's own mounts stay                                                                                   |
| `plugin.test.ts`    | The plugin on a mocked Nitro: after the app's plugins, hourly, the log, the close, a runtime without timers                                        |
| `nitro.test.ts`     | The wiring: closed with a 503 without a secret or a mount, the secret read through the event, the warnings                                         |
| `user.test.ts`      | The user read from a payload, the rules of `admin` and `users`, a model's permission, the hook's types                                             |
| `session.test.ts`   | What each answer of the backend means, the 30 seconds of memory, the calls shared, the oldest forgotten                                            |
| `status.test.ts`    | The route on a bare h3 app with a mocked Nitro: 401, 403, 502, admins, the hook, the cross-site check, a model's permission, the providers offered |
| `run.test.ts`       | `run` on a bare h3 app: who calls it, the body, the policy, the limit, the mock's answers and failures, the audit, the prompt, an app's provider   |
| `policy.test.ts`    | Which provider and model a request gets, the defaults, the providers that cannot be used                                                           |
| `limiter.test.ts`   | The calls of the last sixty seconds, refused calls not counted, the users kept                                                                     |
| `audit.test.ts`     | The record's key, its validator, its write in the user's space with its expiry                                                                     |
| `prompts.test.ts`   | The base rules, the order of the layers, the marks around the source                                                                               |
| `mock.test.ts`      | The mock's rules, its failures on command and its fixtures                                                                                         |
| `registry.test.ts`  | The providers an app registers, the ids Mapo keeps, Mapo's providers built with their server                                                       |
| `providers.test.ts` | The providers the log names at start, as they will not be called, and the models a server does not list; the providers' settings and key           |
| `module.test.ts`    | The module on a mocked kit: the secret private and empty, the warning, the default mount, the registrations, the options and what each warns about |
| `readers.test.ts`   | Mapo's readers on files written in the test: encodings, Markdown, JSON, HTML's cases, CSV's delimiters and quotes, workbooks and their bound       |
| `media.test.ts`     | The checks of media on files written in the test: each cleaning, the type from the bytes, PDF, Office, RTF, files built to hold the server         |
| `read.test.ts`      | `read` on a bare h3 app: who calls it, the form and its bounds, every answer, the app's readers and hooks, the operation, the registry             |
| `tickets.test.ts`   | The tickets of a source's media: valid for their user until they expire, invalid for anyone or anything else                                       |
| `fetch.test.ts`     | `media` and `media/check`: the memory, the operations, the rules by origin, the routes' answers, the browser's half                                |

The browser's half, also run in Node:

| File                    | What it proves                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `fill.test.ts`          | The request from the two descriptions, the answer read as outside data, each action of the plan, the model's paths          |
| `useMapoAiFill.test.ts` | The composable with a mocked `useNuxtApp()`: what it writes and marks, apply, restore, undo, cancel, the errors             |
| `fillSession.test.ts`   | What a kept session reads back: its format, the fields and answers it leaves out, writes only on the way to their paths     |
| `fill-gateway.test.ts`  | The browser's request through the real `run` route, the mock and the sanitizer, its answer read and planned as a page would |
| `useMapoAiRead.test.ts` | The answer of `read` read as outside data, the file sent as a form, the composable through `$mapoFetch`                     |

Magic Fill's: `magicFill.test.ts` proves its pure half (`status` read as outside data, the models to pick, the source and its check, the preview read, the summary), and `useMapoAiMagicFill.test.ts` the composable (one state per detail, the panel's host, the models, the problems, Extract and Cancel, the files, the preview).

The providers that call a server: the local ones on the answers Ollama 0.40.13 sent on its two APIs, kept in `recorded/`, and the cloud ones on the answers of OpenAI and Anthropic as their API references describe them, written by hand in `documented/`; `servers.ts` serves both through a fake `fetch` that keeps every call. Record them again when a server's API changes, and record the cloud ones once a real call can:

| File                       | What it proves                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `ollama.test.ts`           | The body, the key, the version, the context asked again, the cut prompt and answer, failures                        |
| `openaiCompatible.test.ts` | The body, the cap, vLLM's refusals, the checks of the context, refusals, events, redirects                          |
| `http.test.ts`             | The calls and their failures, an error's text, `Retry-After`, a stream read line by line, in chunks, within a bound |
| `local.test.ts`            | A server's address, the tokens, the context asked, the models' details kept ten minutes                             |
| `openai.test.ts`           | The body, the key, the effort, the cache's breakpoint, the end of a response, refusals, parameters left out         |
| `anthropic.test.ts`        | The body and headers, the effort, the cache's mark and counts, refusals, fallbacks, parameters left out, enum case  |
| `cloud.test.ts`            | The cap with the reasoning's room, the key a call needs, the counts, refused parameters, stream errors, enum case   |

- `expectPortable()`, in `portable.ts`, walks a schema and fails on anything outside the portable subset; every contract test runs it.
- `jpegFile()`, `pngFile()`, `gifFile()`, `webpFile()`, `heifFile()` and `pdfFile()`, in `mediaFiles.ts`, write media files byte by byte with the metadata a test asks for: a file built without its metadata is what the cleaning of the same file with them must give, so a test compares whole files.
- `workbook()`, in `workbooks.ts`, writes an XLSX from its sheets, a ZIP stored without compression, so a test shows what a workbook holds instead of carrying a binary file; `zip()` can declare other sizes than the entries have, as a ZIP that unzips into more than it weighs.
- A bug fix leaves a regression test that fails on the previous version.
- Answers recorded from real models are reduced to minimal cases and kept as tests, so the rules are checked against what models actually write, not only against answers written by hand.

```bash
pnpm --filter "@mapomodule/ai..." build   # the tests run the form's built reader
pnpm --filter @mapomodule/ai test
```

## The evaluation set

`packages/@mapomodule/ai/eval/` measures how well a model fills a form (R151–R153) and writes its texts. It is outside `src/`, so it is not published. Fifteen cases of fill and extract, each a source, a form and what each field should end with, and six of Write:

- **The forms** are the reference app's: the article of the Magic Fill pages and a part of the AI lab's page of blocks (`forms.ts`); the relations look their records up in a copy of its mock API (`backend.ts`): five categories, sixty authors searched by name, six reviewers by email that the article keeps from the AI with `ai: { list: false }`.
- **The sources** are pasted texts in English and Italian, web pages and CSV sheets, read by Mapo's readers as `read` reads them. They hold the mistakes models make: values the source does not give, numbers of something else (a cooking time for a reading time), a start date for a date of publication, a name three authors have, a record under another name, an item almost the same as one the record holds (B60). PDFs have no case yet; images have no reader.
- **Each case runs the chain a page uses** (`run.ts`): `runMapoAiFill()` with the gateway's `run` route served in the same process (`nitro.ts` stands for Nitro: the runtime config, the storage in memory, a superuser), the prompt, the provider, the sanitizer and the verification, the relations found, the plan for the record as it was.
- **The scoring** (`score.ts`, R152) compares each field by its kind: exactly for a choice, a number, a date, a yes or no and a related record's id; letter case and spaces aside for a short text; by the phrases it must hold for a long text and for a list of items, which also counts the items a write would add. A field is `right`, `wrong`, `invented` (a value the source does not give), `missing` or `discarded` (by the gateway), with whether a quote proves it and where it goes: in by itself, waiting, by hand, already held. The report sums the cases, with the tokens, the time and the cost, and lists the fields whose status changed since an earlier report.

- **Write has six cases of its own** (`writeCases.ts`): a new article from the request alone, an article from a press release, the lines to share a published one from the record, a profile from what the model knows, a text rewritten in Italian, and a profile with the web search, which searches only with a provider that does (`openai`, `anthropic`). Each runs `runMapoAiWrite()` through the same route (`runEvalWriteCase()`). A request asks for a text, never for one value, so the scoring (`writeScore.ts`) measures what a reader notices first: a text left empty, shorter or longer than the case asks in words, a body without section headings, a fact of the request, the record or the material the text leaves out (`phrases`), and what the gateway's checks flag (a number no source gives, a placeholder, a passage copied, a length past the field's). A text with none of these is `right`; the report also says whether the banner ticks it from the start, and how many of its facts a source verifies.

With the mock it runs in `pnpm test` (`eval.test.ts`): the mock answers each case with an answer written in the case, some of them wrong on purpose, and a snapshot keeps the score of every field and every text. It proves the chain and the scoring, never a model: a change to the sanitizer, the verification, the checks or the plan shows there first.

With a model, on request, and after the estimate:

```bash
# prints what it would cost, and sends nothing
MAPO_AI_EVAL_PROVIDER=anthropic MAPO_AI_EVAL_MODEL=claude-haiku-5-5 \
MAPO_AI_EVAL_PRICE='{"input":0.1,"output":0.5}' \
pnpm --filter @mapomodule/ai eval

# runs it, with the key in NUXT_MAPO_AI_PROVIDERS_ANTHROPIC_API_KEY, and compares
MAPO_AI_EVAL_RUN=yes MAPO_AI_EVAL_COMPARE=eval/reports/<earlier>.json … pnpm --filter @mapomodule/ai eval
```

`MAPO_AI_EVAL_PROVIDER` is `openai`, `anthropic`, `ollama` or `openai-compatible`, with `MAPO_AI_EVAL_BASE_URL` for the last two, which cost nothing; the key is the provider's, as an app reads it, and never reaches the output or the report. The estimate counts a token every four characters of Mapo's rules, the form's fields (twice: in the prompt and in the schema of the answer) and the source, and an answer as long as the mock's: a model that reasons writes more than it answers, and costs more than the estimate says. The estimate counts the cases of Write the same way, without the pages a search adds. The reports go to `eval/reports/`, ignored by git, as JSON and as a page, Write's beside the fill's (`…-write.md`).

Every change to the prompt, the contract or the verification compares with the last report of the models the apps use. A case is added for each mistake a model makes in use that the set does not hold yet.

## How to extend the core

### Add a value kind

1. Add it to `AiValueKind` in `entity.ts`, with the field types that give it.
2. Describe it to the model in `KIND_RULES` of `contract.ts`, and add it to `PROSE_KINDS` when it is translated text.
3. Read it in `convert()` of `sanitize.ts`, with what its quote must hold.
4. Add it to the tables of `entity.test.ts`, `contract.test.ts` and `sanitize.test.ts`.

### Add a verification rule

1. Add it to `AiVerificationRules` in `sanitize.ts`, with a JSDoc that says what it changes.
2. Give it its prudent value in `DEFAULT_VERIFICATION_RULES`, and read it in `verificationRulesOf()`, so a malformed value falls back to the default.
3. Apply it in `holdsProbe()`, or in the reading it changes in `citations.ts`.
4. Test it on, off and malformed. A rule may change what a found quote must hold; it never verifies a value without one.

### Add a word that names a secret

Add it to `SECRET_ENDINGS`, to `SECRET_WORDS` for a whole word, or to `SECRET_PAIRS` for two words, in `entity.ts`, and to `MAPO_SECRET_NAMES`, which the settings page shows. The app and the admins add their own without code (`secretWords`). A key is checked with the keys around it, so a pair also counts across an object, a list or a template (`api.key`). Test it from a form alone and from a backend schema alone, with a key that holds the word inside another word and must stay fillable.

### Add a storage purpose

1. Add it to `STORAGE_PURPOSES` in `sealed.ts`, with a JSDoc that says what it keeps. Its records get a key of their own.
2. Write its records through `useMapoAiStorage(event).store(purpose)`, never with `useStorage()` directly, and give them an expiry unless they must last.
3. Read them with a validator: what comes back is outside data, and may have been written by an older version.
4. Never rename a purpose that has records: the key is derived from its name, and its records would no longer open.

### Add a gateway route

1. Add the handler to `src/runtime/server/routes/`, one file per route, and register it in `module.ts`.
2. Start it with `requireMapoAiSession(event)`, or `requireMapoAiAdmin(event)`, before anything else, and set `Cache-Control: no-store` when the answer is the user's own. Only a route that tells the user what they may do, as `status` does, uses `readMapoAiCaller(event)` and answers a refused user.
3. Read the body with zod: it is outside data.
4. Describe the answer in `runtime/shared/gateway.ts`, raise `MAPO_AI_CONTRACT_VERSION` when an older client cannot read it, and add it to the routes of [AI-assisted entry](/modules/ai#the-gateway).
5. Test it on a bare h3 app, as `status.test.ts` does: without a session, refused, as an admin.

### Add a provider of Mapo

1. Write it in `src/runtime/server/providers/`, implementing `MapoAiProvider`, built from its settings (`MapoAiServerSettings`) with the `fetch` passed in, so its tests serve recorded answers through `servers.ts`: success, refusal, truncation, invalid JSON, 429, 5xx.
2. Call its server through `http.ts`: `callServer()` and `serverJson()` tell the failures apart, `readJsonLines()` and `readEvents()` read a stream within a bound.
3. Add it to `MAPO_PROVIDERS` in `registry.ts`; its id is in `MAPO_AI_RESERVED_PROVIDER_IDS` already, or goes there in the same change.
4. Read its options in `run/options.ts`, which warns about the keys it does not know: for one that calls a server, add it to `SERVER_PROVIDERS`, which gives it `baseURL` and, with `isCloud`, `effort` and `promptCache`; document them. Every provider but the mock has a place for its project's key. A cloud's provider builds on `cloud.ts`.
5. Declare `key`, `"required"` or `"optional"`, when it calls with a key: the chain of keys applies to it, and it is built again at each request with the user's key ([Keys](#keys)).
6. Throw a `MapoAiProviderError` for each failure the gateway tells apart, and read what the provider's API returns as outside data.

### Add a reader of Mapo

1. Write it in `src/runtime/server/readers/`, as a `MapoAiReader`: it reads the bytes as outside data, throws for a file it cannot read, and returns text parts named after the file (`textParts()`).
2. Add it to `MAPO_READERS` in `registry.ts`: its id becomes one of Mapo's, which an app's reader can take the place of, and which `mapo.ai.readers` and the environment can turn off.
3. Import a dependency inside `read()`, so a server that reads no such file never loads it; bound what it holds in memory by what it really unpacks, as `checkWorkbook()` does for a workbook, never by what the file declares.
4. Test it in `readers.test.ts` on files written in the test, and add it to the formats of [Read a file](/modules/ai#read-a-file), to `READERS` in `status.test.ts` and to `READERS_ON` in `module.test.ts`.

### Change the guard of links

The ranges are `SPECIAL_IPV4` and `SPECIAL_IPV6` in `links/node.ts`, the rules before any connection `refusalOf()` in `links/rules.ts`. A change to either gets cases in `links.test.ts`, for an address written in the link, for a name the lookup resolves and for a redirect. Never let the HTTP client follow redirects, nor share a connection with an agent: each hop goes through the rules, and the lookup is the connection's own. A new reason to refuse or to fail is a value of `MapoAiLinkBlock` or `MapoAiLinkFailure` in `shared/gateway.ts`, read in `shared/read.ts` and `links/link.ts`, with a label under `mapo.ai.magicFill.linkReasons` in both catalogs.

### Add a media format

1. Add it to `MEDIA_FORMATS` and to `ACCEPTED` in `media/check/sniff.ts`, by the extension `file-type` gives it; a format `file-type` does not know is read in `sniffMedia()`, before it.
2. An image gets a cleaner in `media/check/`, which returns a `CleanedImage` and never re-encodes, and its place in `CLEANERS` in `check.ts`; a document that can carry code gets its check in `checkMediaFile()`.
3. Test it in `media.test.ts` on a file written in the test (`mediaFiles.ts`): with and without its metadata, and with the blocks that point past its end.

### Change a base rule

Change it in `prompts/base.ts` and raise `MAPO_AI_PROMPT_VERSION`, so every answer and audit record says which rules it was asked with. Keep the rules that protect: the source is data, nothing is invented. Once there is an evaluation set, measure the change with it before it ships.

### Change what goes into the form by itself

The rule is `actionOf()` in `fill.ts`, with `isEmptyFormValue()` for what counts as empty and the form's `holds()` for a value it already has. Change it there, with a row in the tests of `planMapoAiFill()`, the table of [Fill a detail form](/modules/ai#fill-a-detail-form), and a message under `mapo.ai.fill` in both catalogs of `@mapomodule/i18n` when a mark changes. The rule decides what reaches a form without the operator: a value that goes in by itself must stay one a quote verifies.

### Add a tag of rich text

Add it to `markdown.ts` and to the closed list in its tests, and make sure `MapoWygEditor` accepts it: the editor must keep every tag the AI's HTML has.

## Documentation plan

The module's documentation is written with the code, on this plan. [AI-assisted entry](/modules/ai) is for app developers and says only what works, because the MCP server serves it to assistants as fact. These sections exist now, and the work that filled each:

| Section                                          | Filled by                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| What works today, Enable the module, The gateway | The gateway's first route                                        |
| Who may use the gateway                          | The gateway's authentication                                     |
| Ask the AI                                       | The `run` route                                                  |
| Fill a detail form                               | `useMapoAiFill()`                                                |
| Fill a detail form: Guide a field                | The `ai` options of the descriptors, `list: false` (B63)         |
| Magic Fill                                       | A summary; the how-to page tells the rest                        |
| Read a file                                      | The readers of files, `useMapoAiRead()`                          |
| Read a web page                                  | Reading links: `read/link`, the guard, `registerMapoAiFetcher()` |
| Providers                                        | The mock, an app's own, local models, the cloud                  |
| Keys                                             | The three levels, the routes of the keys and of the tokens       |
| AI settings                                      | The settings page: preferences, keys, how the AI works, usage    |
| The prompt, Verification, Limits, The audit      | The `run` route                                                  |
| The secret and the storage                       | The encrypted storage                                            |
| Options                                          | Every option, in the change that makes it work (written to date) |

Still to write, each with the work that fills it:

| Section                | Filled by    |
| ---------------------- | ------------ |
| Import several records | Import AI    |
| Guarantees and limits  | Every change |

Magic Fill is complete, and has a page of its own, [How-to: fill records with Magic Fill](/howto/magic-fill), for the developer who turns it on: what the operator does step by step, how to prepare the fields, the page keys, what each error means, the limits, the accessibility and how to replace the parts. It holds what the review and the preview of Magic Fill were before (R150), and the section of AI-assisted entry sums it up.

This page, for people who work on Mapo, follows every change to the source. At the end of each milestone both pages are read again and rewritten as one text; the last reread closed Magic Fill.

## Next and nice to have

### Planned

In this order:

1. **Import of several records** (Import AI), with a check for duplicates between new items and existing records.

### Nice to have

Ideas with no place in the plan yet:

- Read month names and dates in words in the source's language, with `Intl`.
- Links: a switch for the AI's admins, which can only turn them off; ranges of addresses in `allow` (`10.20.0.0/16`); a hook that refuses a link before it is fetched, by user; the page's title in the panel's list; Mapo's fetcher through the server's proxy (`HTTP_PROXY`).
- Web search for local models: Ollama has a web search of its own, with the key of an ollama.com account; an OpenAI-compatible server has none.
- Web search through a search API the app chooses (Brave, SearXNG), as an alternative to the providers' own, for every provider.
- Transcribe scans and images: a model that reads images writes their text, which `run` then reads as any other; today a scan's pages are counted and left out, and an app registers a reader of its own (R209).
- Keep a relation's records for the page's life, instead of asking at each Extract; and an option for how many records a relation lists for the AI.
- Pick a record among the candidates in the preview, not only on the field's mark; and search a name again with words the operator writes.
- Resolve a named time zone (`CET`, `Europe/Rome`) to its offset on the value's date, so that such quotes can verify.
- Let the form's number input take `multipleOf` as its `step`.
- Limits on dates (a minimum and a maximum day), which the core does not model.
- The limits of every declaration of a nested value, not only those of the one it is read from.
- A point of a map from a place name, through a geocoder outside the model, verified against the place the source names.
- Rotate the storage's secret: read with the previous one too, and seal again with the new one at the next write.
- Tell the gateway an entity's model from the server, through the catalog, instead of taking it from the request; with the catalog, also its descriptions.
- A limit per user shared by the processes of a server, and caps by day or by cost, read from the audit.
- Stream the answer to the browser, for slow local models.
- Export the providers' factories, so an app can register a second server of a kind under an id of its own, such as a GPU machine beside a laptop's Ollama.
- The context of each model of an OpenAI-compatible server, not one for the whole server; and a count of the prompt's tokens before the call, where a server offers one (vLLM's and llama.cpp's `/tokenize`).
- Turn reasoning off on an OpenAI-compatible server, with the parameter each kind of server takes.
- An option to turn Anthropic's fallbacks off, and the price of each attempt of a fallback in the audit.
- Pick the sheets of a workbook, or a range of rows, before `run`: today a workbook goes whole.
- A limit of calls on `read`, and reading a large workbook without holding it all in memory.
- Microdata (`itemprop`) and RDFa read as structured data, as JSON-LD is; and a page's main content guessed where it marks none, by the density of its text.
- Count a prompt's tokens before an Anthropic call (`count_tokens`, free), to warn before a long source.
- The batch APIs of OpenAI and Anthropic, at half the price, for Import AI.
- Claude and OpenAI's models through Amazon Bedrock, Google Vertex AI or Azure, for a region in Europe.
- Tell in `status` the context of each model and whether it reads images, so a page can warn before it sends a long source.
- Check `Origin` too, for browsers that send no `Sec-Fetch-Site`, once the host the server sees behind a proxy can be trusted.
- Read group objects (`{ name }`) as names, in the auth store and the gateway together.
- Expire a batch and its drafts through one record, instead of one expiry each.
- Keep the drafts in the browser (IndexedDB), for installations that cannot have a server storage.
- Versions on records, for two tabs that write the same one.
- Media: fields of type `file` and `format: binary` among those the AI fills (B69); a record of the media each session uploaded, so that the reuse needs no backend search; the search in the description where the backend does it; the length of rich text checked again once its images are in.
- Expose Magic Fill and Import AI as tools of a conversational agent. The module is designed for it: every action of its interface is an operation that can also run without the interface.
