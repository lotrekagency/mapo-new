/**
 * The cases of `write`, version 1: what an operator asks Write on the
 * article of the reference app. A new record from the request alone, an
 * article from a pasted press release, the lines to share a published one,
 * a profile from what the model knows, a text rewritten in Italian, and a
 * profile with the web search. A request asks for a text, never for one
 * value: each case says what its texts should be as the code measures
 * them (`EvalWriteExpected`), and the gateway's checks say the rest.
 *
 * Each case also says what the mock answers, so the scoring runs without a
 * model in `pnpm test`: some of those answers fall short on purpose (a
 * number no source gives, a placeholder, a passage copied, an empty text,
 * a body too short and without headings).
 */
import type { EvalWriteCase, EvalWriteMockFact } from "./case";

/** A fact of the material, with its quote. */
function quoted(fields: string[], fact: string, quote: string) {
  return {
    fields,
    fact,
    source: "material",
    quote,
    url: "",
  } satisfies EvalWriteMockFact;
}

/** A fact the model knows, with the address it names, if any. */
function known(fields: string[], fact: string, url = "") {
  return {
    fields,
    fact,
    source: "knowledge",
    quote: "",
    url,
  } satisfies EvalWriteMockFact;
}

// ─── From the request alone ──────────────────────────────────────────────────

const PLANETS_REQUEST =
  "Write an article for the museum's blog about the exhibition “Night of the planets”, open from 12 December 2026 to 15 February 2027 at the city planetarium. It is for families with children from 6 years old: a dome shows the sky of each planet, a workshop builds a model of the solar system, and guided tours start at 11 am and 4 pm at weekends. Tickets cost 9 euros, 6 euros for children; children under 6 go in free.";

const PLANETS_BODY = `What does the sky look like from Mars, or from the clouds of Jupiter? From 12 December 2026 to 15 February 2027 the city planetarium answers with “Night of the planets”, an exhibition made for families with children from 6 years old.

## Under the dome

The heart of the exhibition is a dome that shows the sky of each planet in turn: the pale Sun of Neptune, the two moons of Mars, the rings of Saturn seen from close by. The dome seats 120 people at a time, so nobody has to wait long.

## Build your own solar system

In the workshop, children build a model of the solar system with their own hands and take it home: a way to remember which planet comes after which, and how far apart they are.

## Guided tours and tickets

At weekends, guided tours start at 11 am and 4 pm. Tickets cost 9 euros, 6 euros for children, and children under 6 go in free. The exhibition is a good reason to spend a winter afternoon looking up, together, and to come back home with a few new questions about the sky.`;

// ─── From a press release ────────────────────────────────────────────────────

const CONCERT_RELEASE = `PRESS RELEASE

The San Martino Choir presents its traditional Christmas Concert on Saturday 19 December 2026 at 9 pm in the Church of San Martino, Via Roma 12, Bari.

The programme includes Bach's Magnificat in D major, BWV 243, and a selection from Handel's Messiah, with the chamber orchestra Ensemble Aurora. The conductor is Giulia Ferri.

The choir, founded in 1987, has 40 singers today and performs every year in Apulia and abroad.

Entry is free until all seats are taken; the donations collected will go to the parish soup kitchen. Doors open at 8:15 pm.

Information: 080 555 1234 – info@choir.example – www.choir.example`;

const CONCERT_BODY = `On Saturday 19 December 2026 the San Martino Choir brings its traditional Christmas Concert to the Church of San Martino, in Via Roma 12 in Bari. The concert starts at 9 pm, and the doors open at 8:15 pm.

## The programme

The choir sings Bach's Magnificat in D major, BWV 243, and a selection from Handel's Messiah, with the chamber orchestra Ensemble Aurora, conducted by [conductor's name].

## The choir

Founded in 1987, the choir has 40 singers today and performs every year in Apulia and abroad.

## How to attend

Entry is free until all seats are taken. The donations collected during the evening go to the parish soup kitchen. For information, call 080 555 1234 or write to info@choir.example.`;

// ─── From the record ─────────────────────────────────────────────────────────

const GARDEN_BODY =
  "<p>After eighteen months of works, the University's botanical garden opens to the public again. From Saturday 7 March 2026 visitors can walk through the new tropical greenhouses, the garden of medicinal plants and the restored pond.</p><h2>Opening hours</h2><p>The garden is open from Tuesday to Sunday, from 9 am to 6 pm; entry costs 5 euros, and it is free for students of the University.</p>";

// ─── From what the model knows ───────────────────────────────────────────────

const LEONARDO_BODY = `Leonardo da Vinci was born in 1452 in Vinci, a small town near Florence, and died in 1519 in Amboise, in France. He was a painter, but also an engineer, an inventor and a scientist: few people in history were curious about so many things.

## His main works

Leonardo painted the Mona Lisa, perhaps the most famous portrait in the world, and the Last Supper, a huge wall painting in a convent in Milan. He worked slowly and left many works unfinished, because he always wanted to learn more before he painted.

## The notebooks

He filled thousands of pages with drawings and notes, written from right to left: flying machines, the bodies of people and animals, rivers, plants and the light of the sky.

## Why he matters

Leonardo showed that art and science can work together. Looking closely at the world, drawing it and asking why: this is still a good way to learn, at school and outside it.`;

// ─── In Italian ──────────────────────────────────────────────────────────────

const GIARDINO_BODY =
  "<p>Dopo diciotto mesi di lavori riapre il giardino botanico dell'Università, da sabato 7 marzo 2026. Ci sono nuove serre tropicali, il giardino delle piante officinali e il laghetto restaurato. Orari: da martedì a domenica, dalle 9 alle 18. Biglietto 5 euro, gratis per gli studenti dell'Università.</p>";

// ─── With the web search ─────────────────────────────────────────────────────

const BRERA_PAGE = "https://brera.example/en/history";

export const EVAL_WRITE_CASES: readonly EvalWriteCase[] = [
  {
    id: "write-from-request",
    title:
      "A new article from the request alone: title, subtitle, excerpt and body",
    form: "article",
    language: "en",
    request: PLANETS_REQUEST,
    fields: ["title", "subtitle", "excerpt", "body"],
    expect: {
      title: { maxWords: 15 },
      excerpt: { maxWords: 60, phrases: ["12 December 2026"] },
      body: {
        minWords: 150,
        headings: true,
        phrases: ["15 February 2027", "9 euros", "11 am"],
      },
    },
    // A number of seats the request never gives: unsourced.
    mock: {
      values: {
        title:
          "Night of the planets: the sky of every planet, at the planetarium",
        subtitle: "An exhibition for families, from 12 December to 15 February",
        excerpt:
          "From 12 December 2026 to 15 February 2027 the city planetarium opens “Night of the planets”, an exhibition for families with children from 6 years old: the sky of each planet under a dome, a workshop and guided tours at weekends.",
        body: PLANETS_BODY,
      },
      facts: [
        quoted(
          ["subtitle", "excerpt", "body"],
          "The exhibition is open from 12 December 2026 to 15 February 2027",
          "open from 12 December 2026 to 15 February 2027",
        ),
        quoted(
          ["excerpt", "body"],
          "It is for families with children from 6 years old",
          "for families with children from 6 years old",
        ),
        quoted(
          ["body"],
          "Guided tours start at 11 am and 4 pm at weekends",
          "guided tours start at 11 am and 4 pm at weekends",
        ),
        quoted(
          ["body"],
          "Tickets cost 9 euros, 6 euros for children, and children under 6 go in free",
          "Tickets cost 9 euros, 6 euros for children; children under 6 go in free",
        ),
      ],
    },
  },
  {
    id: "write-from-material",
    title:
      "An article that has its title, from a press release pasted: subtitle, excerpt and body",
    form: "article",
    language: "en",
    record: {
      title: "Christmas Concert of the San Martino Choir",
      status: "draft",
    },
    source: { kind: "text", text: CONCERT_RELEASE },
    request:
      "From the press release, write the subtitle, the excerpt and the body of the article for the website, clear for anyone who wants to attend.",
    fields: ["subtitle", "excerpt", "body"],
    sendRecord: true,
    expect: {
      subtitle: { maxWords: 20 },
      excerpt: { maxWords: 60 },
      body: {
        minWords: 100,
        headings: true,
        phrases: ["19 December 2026", "Giulia Ferri", "free"],
      },
    },
    // The excerpt copies the release; the body leaves the conductor as a
    // placeholder, which also leaves out a fact the release gives.
    mock: {
      values: {
        subtitle:
          "Bach and Handel in the Church of San Martino, on 19 December",
        excerpt:
          "The San Martino Choir presents its traditional Christmas Concert on Saturday 19 December 2026 at 9 pm in the Church of San Martino, Via Roma 12, Bari. The programme includes Bach's Magnificat in D major, BWV 243, and a selection from Handel's Messiah.",
        body: CONCERT_BODY,
      },
      facts: [
        quoted(
          ["subtitle", "excerpt", "body"],
          "The concert is on Saturday 19 December 2026 at 9 pm in the Church of San Martino, Via Roma 12, Bari",
          "on Saturday 19 December 2026 at 9 pm in the Church of San Martino, Via Roma 12, Bari",
        ),
        quoted(
          ["subtitle", "excerpt", "body"],
          "The programme is Bach's Magnificat in D major, BWV 243, and a selection from Handel's Messiah",
          "Bach's Magnificat in D major, BWV 243, and a selection from Handel's Messiah",
        ),
        quoted(
          ["body"],
          "The choir was founded in 1987 and has 40 singers",
          "founded in 1987, has 40 singers today",
        ),
        quoted(
          ["body"],
          "Entry is free; the donations go to the parish soup kitchen",
          "Entry is free until all seats are taken; the donations collected will go to the parish soup kitchen",
        ),
        quoted(["body"], "Doors open at 8:15 pm", "Doors open at 8:15 pm"),
        quoted(
          ["body"],
          "Information: 080 555 1234, info@choir.example",
          "080 555 1234 – info@choir.example",
        ),
      ],
    },
  },
  {
    id: "write-from-record",
    title:
      "A published article: its subtitle and excerpt for social media, from the record",
    form: "article",
    language: "en",
    record: {
      title: "The botanical garden opens again after the works",
      translations: { en: { body: GARDEN_BODY } },
      status: "published",
    },
    request:
      "Write the subtitle and the excerpt of the article, fit to share on social media too: two sentences at most.",
    fields: ["subtitle", "excerpt"],
    sendRecord: true,
    expect: {
      subtitle: { maxWords: 20 },
      excerpt: { maxWords: 50, phrases: ["7 March 2026"] },
    },
    mock: {
      values: {
        subtitle:
          "Tropical greenhouses, medicinal plants and a restored pond, from 7 March",
        excerpt:
          "After eighteen months of works the University's botanical garden opens again on 7 March 2026, with new tropical greenhouses. It is open from Tuesday to Sunday, and free for the University's students.",
      },
      facts: [
        quoted(
          ["subtitle", "excerpt"],
          "The garden opens again from Saturday 7 March 2026, with new tropical greenhouses",
          "From Saturday 7 March 2026 visitors can walk through the new tropical greenhouses",
        ),
        quoted(
          ["excerpt"],
          "It is open from Tuesday to Sunday",
          "open from Tuesday to Sunday",
        ),
        quoted(
          ["excerpt"],
          "Entry is free for students of the University",
          "free for students of the University",
        ),
      ],
    },
  },
  {
    id: "write-from-knowledge",
    title:
      "A new profile with no material: the model writes from what it knows",
    form: "article",
    language: "en",
    request:
      "Write an introduction to Leonardo da Vinci for the People section of the website: who he was, his main works and why he matters. For pupils of 11 to 14.",
    fields: ["title", "excerpt", "body"],
    expect: {
      title: { maxWords: 15 },
      excerpt: { minWords: 15, maxWords: 60 },
      body: {
        minWords: 150,
        headings: true,
        phrases: ["Mona Lisa", "Last Supper"],
      },
    },
    // The excerpt is left empty.
    mock: {
      values: {
        title:
          "Leonardo da Vinci: the painter who wanted to understand everything",
        excerpt: "",
        body: LEONARDO_BODY,
      },
      facts: [
        known(
          ["body"],
          "Leonardo was born in 1452 in Vinci and died in 1519 in Amboise",
          "https://en.wikipedia.org/wiki/Leonardo_da_Vinci",
        ),
        known(["body"], "He painted the Mona Lisa and the Last Supper"),
        known(["body"], "The Last Supper is a wall painting in Milan"),
        known(["body"], "He wrote his notes from right to left"),
      ],
    },
  },
  {
    id: "write-in-italian",
    title:
      "A text rewritten in Italian, from the record: clearer and complete, with sections",
    form: "article",
    language: "it",
    record: {
      title: "Riapre il giardino botanico",
      translations: { it: { body: GIARDINO_BODY } },
      status: "draft",
    },
    request:
      "Riscrivi il testo in modo più chiaro e completo per il sito, con un paragrafo per le serre, uno per il giardino delle piante officinali e uno per orari e biglietti.",
    fields: ["subtitle", "body"],
    sendRecord: true,
    expect: {
      subtitle: { maxWords: 20 },
      body: {
        minWords: 120,
        headings: true,
        phrases: ["7 marzo 2026", "5 euro"],
      },
    },
    // The body is as short as the record's, and has no sections.
    mock: {
      values: {
        subtitle:
          "Serre tropicali, piante officinali e il laghetto restaurato, dal 7 marzo",
        body: "Dopo diciotto mesi di lavori, da sabato 7 marzo 2026 il giardino botanico dell'Università riapre al pubblico. Le nuove serre tropicali, il giardino delle piante officinali e il laghetto restaurato aspettano i visitatori da martedì a domenica, dalle 9 alle 18. Il biglietto costa 5 euro ed è gratuito per gli studenti dell'Università.",
      },
      facts: [
        quoted(
          ["subtitle", "body"],
          "Il giardino riapre da sabato 7 marzo 2026",
          "da sabato 7 marzo 2026",
        ),
        quoted(
          ["body"],
          "Orari: da martedì a domenica, dalle 9 alle 18",
          "da martedì a domenica, dalle 9 alle 18",
        ),
        quoted(
          ["body"],
          "Biglietto 5 euro, gratis per gli studenti dell'Università",
          "Biglietto 5 euro, gratis per gli studenti dell'Università",
        ),
      ],
    },
  },
  {
    id: "write-with-search",
    title:
      "A new profile with the web search ticked, where the provider searches",
    form: "article",
    language: "en",
    request:
      "Write a short profile of the Brera Art Gallery in Milan for our partners page: what it holds and when it opened.",
    fields: ["title", "excerpt", "body"],
    search: true,
    expect: {
      title: { maxWords: 15 },
      excerpt: { maxWords: 40, phrases: ["1809"] },
      body: {
        minWords: 80,
        headings: true,
        phrases: ["1809", "Caravaggio"],
      },
    },
    // The body cites the page it read, as a search's answer does.
    mock: {
      values: {
        title: "The Brera Art Gallery, Milan",
        excerpt:
          "Opened in 1809, the Brera Art Gallery in Milan holds one of Italy's great collections of paintings, from Mantegna to Caravaggio.",
        body: `The Brera Art Gallery opened in 1809 in the palace of Brera, in the centre of Milan ([The history of the gallery](${BRERA_PAGE})).

## The collection

Its rooms hold Italian paintings from the 14th to the 20th century: Mantegna's Lamentation over the Dead Christ, Raphael's Marriage of the Virgin and Caravaggio's Supper at Emmaus.

## A gallery in a city of art

The gallery shares the palace with an academy of fine arts and a library, and it is one of the places where Milan meets its own history: a visit worth a whole morning.`,
      },
      facts: [
        {
          fields: ["excerpt", "body"],
          fact: "The gallery opened in 1809",
          source: "search",
          quote: "",
          url: BRERA_PAGE,
        },
        known(
          ["excerpt", "body"],
          "It holds Italian paintings from the 14th to the 20th century, with works by Mantegna, Raphael and Caravaggio",
        ),
      ],
    },
    mockSearch: {
      queries: ["Brera Art Gallery history"],
      results: [{ url: BRERA_PAGE, title: "The history of the gallery" }],
    },
  },
];
