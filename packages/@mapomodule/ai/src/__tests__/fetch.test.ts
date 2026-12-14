import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, createError, createRouter, toWebHandler } from "h3";
import { linkRulesOf } from "../runtime/server/links/rules";
import type {
  MapoAiFetchRequest,
  MapoAiFetchResult,
} from "../runtime/server/links/types";
import { createMediaBudget } from "../runtime/server/media/budget";
import { checkMediaFile } from "../runtime/server/media/check/check";
import { MEDIA_FORMATS } from "../runtime/server/media/check/sniff";
import {
  MEDIA_ACCEPT,
  type MediaFetchDependencies,
  admitOperatorMedium,
  checkOperatorMedium,
  fetchSourceMedium,
  namedAs,
} from "../runtime/server/media/fetch";
import {
  OPERATOR_ORIGIN,
  issueMediaTicket,
  mediaTicketKey,
} from "../runtime/server/media/ticket";
import { MAPO_AI_GATEWAY_PATH } from "../runtime/shared/gateway";
import {
  MapoAiMediaAnswerError,
  checkMapoAiMediaFile,
  fetchMapoAiMedium,
} from "../runtime/shared/media";
import { bytesOf, jpegFile, pdfFile, pngFile } from "./mediaFiles";

const SECRET = "m".repeat(32);

/** What the mocked `nitropack/runtime` serves: the config, the hooks, the backend. */
const runtime = vi.hoisted(() => {
  const state: {
    config: Record<string, unknown>;
    hooks: Map<string, ((...args: unknown[]) => unknown)[]>;
  } = { config: {}, hooks: new Map() };
  return state;
});

vi.mock("nitropack/runtime", () => ({
  useRuntimeConfig: () => runtime.config,
  useStorage: () => {
    throw new Error("media keeps nothing");
  },
  useNitroApp: () => ({
    localFetch: (_url: string, init?: RequestInit) => {
      const cookie = new Headers(init?.headers).get("cookie") ?? "";
      const session = /sessionid=(\w+)/.exec(cookie)?.[1];
      const users: Record<string, unknown> = {
        editor: { id: 2, username: "editor", is_superuser: false, groups: [] },
        viewer: { id: 3, username: "viewer", is_superuser: false, groups: [] },
      };
      const user = session ? users[session] : undefined;
      return user
        ? Response.json(user)
        : Response.json({ detail: "Not signed in" }, { status: 403 });
    },
    hooks: {
      callHook: async (name: string, ...args: unknown[]) => {
        for (const hook of runtime.hooks.get(name) ?? []) await hook(...args);
      },
    },
  }),
}));

let warnings: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetModules();
  runtime.config = {
    app: { baseURL: "/" },
    public: { mapoCore: { userInfoApi: "/api/profiles/me/" } },
    mapoAi: { admin: {}, secret: SECRET },
  };
  runtime.hooks = new Map();
  warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function ticketFor(
  url: string,
  options: {
    user?: string;
    origin?: string;
    kind?: "image" | "document";
    expires?: number;
  } = {},
): Promise<string> {
  const key = await mediaTicketKey(SECRET);
  return issueMediaTicket(
    {
      user: options.user ?? "2",
      url,
      kind: options.kind ?? "image",
      origin: options.origin ?? OPERATOR_ORIGIN,
      expires: options.expires ?? Math.floor(Date.now() / 1000) + 3600,
    },
    key,
  );
}

describe("the memory of the media of a process", () => {
  const timers = () => {
    const pending = new Map<number, () => void>();
    let next = 0;
    return {
      pending,
      setTimeout(run: () => void) {
        next += 1;
        pending.set(next, run);
        return next;
      },
      clearTimeout(timer: unknown) {
        pending.delete(timer as number);
      },
      fire() {
        for (const [id, run] of [...pending]) {
          pending.delete(id);
          run();
        }
      },
    };
  };

  it("lets in what fits, then the waiters in order as the memory frees", async () => {
    const clock = timers();
    const budget = createMediaBudget(clock);
    const first = await budget.acquire(60, 100, 1000);
    const second = budget.acquire(60, 100, 1000);
    const third = budget.acquire(30, 100, 1000);

    expect(budget.inUse).toBe(60);
    first?.();
    const [two, three] = await Promise.all([second, third]);
    expect(two).toBeTypeOf("function");
    expect(three).toBeTypeOf("function");
    expect(budget.inUse).toBe(90);
    two?.();
    two?.();
    three?.();
    expect(budget.inUse).toBe(0);
  });

  it("tells a waiter to come back when its time is up, or its page went away, and lets in who waited behind", async () => {
    const clock = timers();
    const budget = createMediaBudget(clock);
    const held = await budget.acquire(100, 100, 1000);
    const late = budget.acquire(50, 100, 1000);
    const controller = new AbortController();
    const gone = budget.acquire(50, 100, 1000, controller.signal);

    controller.abort();
    expect(await gone).toBeUndefined();
    clock.fire();
    expect(await late).toBeUndefined();
    held?.();
    expect(budget.inUse).toBe(0);
  });

  it("lets one medium alone through, even past the memory", async () => {
    const budget = createMediaBudget(timers());
    const release = await budget.acquire(500, 100, 1000);

    expect(release).toBeTypeOf("function");
    expect(budget.inUse).toBe(100);
  });

  it("changes nothing when a waiter's time runs out as it is let in", async () => {
    // A clock that cannot take a timer back: it fires after the waiter got in.
    const clock = timers();
    const budget = createMediaBudget({
      setTimeout: clock.setTimeout,
      clearTimeout: () => undefined,
    });
    const held = await budget.acquire(100, 100, 1000);
    const waiting = budget.acquire(60, 100, 1000);
    held?.();
    const release = await waiting;
    clock.fire();

    expect(release).toBeTypeOf("function");
    expect(budget.inUse).toBe(60);
    release?.();
    expect(budget.inUse).toBe(0);
  });
});

describe("namedAs", () => {
  it("names a file with the extension its bytes make, one line, no path", () => {
    expect(namedAs("duomo.jpg", MEDIA_FORMATS.webp)).toBe("duomo.webp");
    expect(namedAs("foto.JPEG", MEDIA_FORMATS.jpeg)).toBe("foto.jpeg");
    expect(namedAs('a"b\\c/d\nnome.png', MEDIA_FORMATS.png)).toBe(
      "abcdnome.png",
    );
    expect(namedAs("", MEDIA_FORMATS.pdf)).toBe("medium.pdf");
    expect(namedAs("programma", MEDIA_FORMATS.pdf)).toBe("programma.pdf");
    expect(namedAs(`${"x".repeat(300)}.mp4`, MEDIA_FORMATS.mp4)).toBe(
      `${"x".repeat(100)}.mp4`,
    );
  });
});

describe("fetchSourceMedium, the operation", () => {
  const ON_PAGE = "https://museo.example/img/cupola.jpg";

  async function depsWith(
    overrides: Partial<MediaFetchDependencies> = {},
    page: unknown = {
      url: ON_PAGE,
      type: "image/jpeg",
      bytes: jpegFile({ exif: { gps: true } }),
    },
  ): Promise<{
    deps: MediaFetchDependencies;
    requests: MapoAiFetchRequest[];
    rulesSeen: unknown[];
  }> {
    const requests: MapoAiFetchRequest[] = [];
    const rulesSeen: unknown[] = [];
    const deps: MediaFetchDependencies = {
      isOn: true,
      user: "2",
      key: await mediaTicketKey(SECRET),
      rules: linkRulesOf({
        allow: ["localhost:3000"],
        deny: [],
      }),
      fetcherFor: (rules) => {
        rulesSeen.push(rules);
        return {
          fetch: (request) => {
            requests.push(request);
            return typeof page === "function" ? page(request) : page;
          },
        };
      },
      timeout: 120,
      maxBytes: (kind) => (kind === "image" ? 1000 : 5000),
      budget: createMediaBudget(),
      memory: 10_000,
      waitMs: 100,
      count: () => undefined,
      check: (bytes, facts) =>
        checkMediaFile(bytes, facts.kind ? { kind: facts.kind } : {}),
      busy: () => new Error("busy"),
      now: () => Math.floor(Date.now() / 1000),
      ...overrides,
    };
    return { deps, requests, rulesSeen };
  }

  it("fetches the medium of a valid ticket, asks for media, and gives it cleaned with its name", async () => {
    const { deps, requests } = await depsWith();

    const result = await fetchSourceMedium(await ticketFor(ON_PAGE), deps);

    expect(result).toEqual({
      status: "ok",
      bytes: jpegFile(),
      type: "image/jpeg",
      name: "cupola.jpg",
      kind: "image",
      cleaned: ["exif", "gps"],
    });
    expect(requests[0]).toMatchObject({
      url: ON_PAGE,
      maxBytes: 1000,
      accept: MEDIA_ACCEPT,
    });
    expect(deps.budget.inUse).toBe(0);
  });

  it("is off without the switch or a secret, and says when a ticket is no ticket or is expired", async () => {
    const off = await depsWith({ isOn: false });
    expect(await fetchSourceMedium(await ticketFor(ON_PAGE), off.deps)).toEqual(
      { status: "off" },
    );
    const { key: _, ...withoutKey } = (await depsWith()).deps;
    expect(
      await fetchSourceMedium(await ticketFor(ON_PAGE), withoutKey),
    ).toEqual({ status: "off" });

    const { deps, requests } = await depsWith();
    expect(await fetchSourceMedium("forged.ticket", deps)).toEqual({
      status: "invalid",
    });
    expect(
      await fetchSourceMedium(await ticketFor(ON_PAGE, { user: "3" }), deps),
    ).toEqual({ status: "invalid" });
    expect(
      await fetchSourceMedium(
        await ticketFor(ON_PAGE, {
          expires: Math.floor(Date.now() / 1000) - 1,
        }),
        deps,
      ),
    ).toEqual({ status: "expired" });
    expect(requests).toEqual([]);
  });

  it("applies the rules of links of now, and opens a host of allow only for the operator's files and that host's pages", async () => {
    const internal = "http://localhost:3000/media/a.jpg";
    const { deps, rulesSeen } = await depsWith(
      {},
      { url: internal, type: "image/jpeg", bytes: jpegFile() },
    );

    expect(
      await fetchSourceMedium(
        await ticketFor(internal, { origin: OPERATOR_ORIGIN }),
        deps,
      ),
    ).toMatchObject({ status: "ok" });
    // A page whose host is named `operator` is a page like any other.
    expect(
      await fetchSourceMedium(
        await ticketFor(internal, { origin: "operator" }),
        deps,
      ),
    ).toEqual({ status: "blocked", reason: "port" });
    expect(
      await fetchSourceMedium(
        await ticketFor(internal, { origin: "localhost" }),
        deps,
      ),
    ).toMatchObject({ status: "ok" });
    // Found in a page of another host: localhost's port is no longer open.
    expect(
      await fetchSourceMedium(
        await ticketFor(internal, { origin: "museo.example" }),
        deps,
      ),
    ).toEqual({ status: "blocked", reason: "port" });
    expect(
      rulesSeen.map((rules) => (rules as { allow: unknown[] }).allow.length),
    ).toEqual([1, 1]);

    const denied = await depsWith({
      rules: linkRulesOf({
        allow: [],
        deny: ["museo.example"],
      }),
    });
    expect(
      await fetchSourceMedium(await ticketFor(ON_PAGE), denied.deps),
    ).toEqual({ status: "blocked", reason: "denied" });
  });

  it("holds three times the medium's weight in memory while it fetches and checks it", async () => {
    const budget = createMediaBudget();
    let held = 0;
    const { deps } = await depsWith({ budget }, () => {
      held = budget.inUse;
      return { url: ON_PAGE, type: "image/jpeg", bytes: jpegFile() };
    });

    await fetchSourceMedium(await ticketFor(ON_PAGE), deps);
    expect(held).toBe(3 * 1000);
    expect(budget.inUse).toBe(0);
  });

  it("stops a fetch that takes longer than web.mediaTimeout", async () => {
    const { deps } = await depsWith(
      { timeout: 0.05 },
      (request: MapoAiFetchRequest) =>
        new Promise((_, reject) => {
          request.signal.addEventListener("abort", () =>
            reject(request.signal.reason),
          );
        }),
    );

    expect(await fetchSourceMedium(await ticketFor(ON_PAGE), deps)).toEqual({
      status: "unreachable",
      reason: "connection",
    });
    expect(deps.budget.inUse).toBe(0);
  });

  it("counts the user's limit, and waits for memory, coming back when there is none", async () => {
    const limited = await depsWith({
      count: () => {
        throw createError({ statusCode: 429 });
      },
    });
    await expect(
      fetchSourceMedium(await ticketFor(ON_PAGE), limited.deps),
    ).rejects.toMatchObject({ statusCode: 429 });

    const full = await depsWith({ memory: 100 });
    const held = await full.deps.budget.acquire(100, 100, 10);
    await expect(
      fetchSourceMedium(await ticketFor(ON_PAGE), full.deps),
    ).rejects.toThrow("busy");
    held?.();
  });

  it("says why there is no medium: its server, its size, its bytes; and frees the memory every time", async () => {
    const cases: [unknown, unknown][] = [
      [
        { status: "http-error", httpStatus: 404 },
        { status: "http-error", httpStatus: 404 },
      ],
      [{ status: "too-large" }, { status: "too-large", maxBytes: 1000 }],
      [
        { status: "blocked", reason: "address" },
        { status: "blocked", reason: "address" },
      ],
      [
        {
          url: ON_PAGE,
          type: "image/jpeg",
          bytes: bytesOf("<!doctype html><script>"),
        },
        { status: "refused", reason: "not-image" },
      ],
      [
        { url: ON_PAGE, type: "image/jpeg", bytes: new Uint8Array(2000) },
        { status: "too-large", maxBytes: 1000 },
      ],
      // The ticket says an image; its bytes make a PDF.
      [
        { url: ON_PAGE, type: "image/jpeg", bytes: pdfFile(["<< >>"]) },
        { status: "refused", reason: "not-image" },
      ],
      [
        () => {
          throw new Error("down");
        },
        { status: "unreachable", reason: "connection" },
      ],
    ];
    for (const [page, expected] of cases) {
      const { deps } = await depsWith({}, page);
      expect(await fetchSourceMedium(await ticketFor(ON_PAGE), deps)).toEqual(
        expected,
      );
      expect(deps.budget.inUse).toBe(0);
    }
  });
});

describe("checkOperatorMedium", () => {
  it("checks an operator's file by its name's kind, and is off when the app checks none", async () => {
    const deps = {
      isOn: true,
      kindOf: (name: string) =>
        name.endsWith(".jpg") ? ("image" as const) : undefined,
      maxBytes: () => 10_000,
      budget: createMediaBudget(),
      memory: 10_000,
      waitMs: 100,
      count: () => undefined,
      check: (
        bytes: Uint8Array,
        facts: { kind?: "image" | "video" | "audio" | "document" },
      ) => checkMediaFile(bytes, facts.kind ? { kind: facts.kind } : {}),
      busy: () => new Error("busy"),
    };

    expect(
      await checkOperatorMedium(
        {
          name: "foto.jpg",
          type: "image/jpeg",
          bytes: jpegFile({ comment: "x" }),
        },
        deps,
      ),
    ).toMatchObject({ status: "ok", name: "foto.jpg", cleaned: ["comment"] });
    expect(
      await checkOperatorMedium(
        { name: "foto.jpg", type: "image/jpeg", bytes: bytesOf("<html>") },
        deps,
      ),
    ).toEqual({ status: "refused", reason: "not-image" });
    expect(
      await checkOperatorMedium(
        { name: "foto.jpg", type: "", bytes: jpegFile() },
        { ...deps, isOn: false },
      ),
    ).toEqual({ status: "off" });
  });

  it("reserves three times the file's size before the request reads it", async () => {
    const budget = createMediaBudget();
    const release = await admitOperatorMedium(500, {
      maxBytes: () => 10_000,
      budget,
      memory: 10_000,
      waitMs: 100,
      count: () => undefined,
      check: (bytes) => checkMediaFile(bytes),
      busy: () => new Error("busy"),
    });

    expect(budget.inUse).toBe(1500);
    release();
    expect(budget.inUse).toBe(0);
  });
});

describe("POST /_mapo/ai/media and /media/check", () => {
  const mediaPath = `${MAPO_AI_GATEWAY_PATH}/media`;
  const checkPath = `${MAPO_AI_GATEWAY_PATH}/media/check`;

  async function gateway() {
    const media = (await import("../runtime/server/routes/media.post")).default;
    const check = (await import("../runtime/server/routes/media-check.post"))
      .default;
    const router = createRouter().post(mediaPath, media).post(checkPath, check);
    return toWebHandler(createApp().use(router));
  }

  async function withPage(page: unknown) {
    const { registerMapoAiFetcher } =
      await import("../runtime/server/links/registry");
    registerMapoAiFetcher({
      label: "test",
      fetch: () => page as MapoAiFetchResult,
    });
  }

  const post = (
    path: string,
    body: BodyInit,
    type?: string,
    session = "editor",
  ) =>
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: {
        cookie: `sessionid=${session}`,
        ...(type ? { "content-type": type } : {}),
      },
      body,
    });

  it("answers the medium's bytes, with its type, its name and what was taken away", async () => {
    const url = "https://museo.example/img/Duomo%20di%20Milano.jpg";
    await withPage({
      url,
      type: "image/jpeg",
      bytes: jpegFile({ exif: { gps: true }, comment: "x" }),
    });

    const response = await (
      await gateway()
    )(
      post(
        mediaPath,
        JSON.stringify({ ticket: await ticketFor(url) }),
        "application/json",
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="Duomo di Milano.jpg"; filename*=UTF-8''Duomo%20di%20Milano.jpg`,
    );
    expect(response.headers.get("x-mapo-ai-media-cleaned")).toBe(
      "exif,gps,comment",
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(jpegFile());
  });

  it("answers the outcome as JSON with a 200: another user's ticket, a medium the app's checks refuse", async () => {
    const url = "https://museo.example/img/a.jpg";
    await withPage({ url, type: "image/jpeg", bytes: jpegFile() });
    runtime.hooks.set("mapo-ai:media", [
      (context: unknown) =>
        (context as { reject(reason: string): void }).reject("EICAR found"),
    ]);
    const handle = await gateway();

    const viewers = await handle(
      post(
        mediaPath,
        JSON.stringify({ ticket: await ticketFor(url) }),
        "application/json",
        "viewer",
      ),
    );
    expect(viewers.status).toBe(200);
    expect(await viewers.json()).toEqual({ status: "invalid" });

    const refused = await handle(
      post(
        mediaPath,
        JSON.stringify({ ticket: await ticketFor(url) }),
        "application/json",
      ),
    );
    expect(await refused.json()).toEqual({ status: "refused", reason: "app" });
    expect(warnings).toHaveBeenCalledWith(
      "[mapo-ai] The app's checks refused a medium: EICAR found.",
    );
  });

  it("lets the app's hooks only refuse: a hook gets a copy of the bytes, one that throws refuses, the first refusal stays", async () => {
    const url = "https://museo.example/img/a.jpg";
    await withPage({ url, type: "image/jpeg", bytes: jpegFile() });
    const handle = await gateway();
    const ask = async () =>
      handle(
        post(
          mediaPath,
          JSON.stringify({ ticket: await ticketFor(url) }),
          "application/json",
        ),
      );
    type Context = { media: { bytes: Uint8Array }; reject(why: string): void };

    runtime.hooks.set("mapo-ai:media", [
      (context: unknown) => {
        (context as Context).media.bytes.fill(0);
      },
    ]);
    const changed = await ask();
    expect(new Uint8Array(await changed.arrayBuffer())).toEqual(jpegFile());

    runtime.hooks.set("mapo-ai:media", [
      () => {
        throw new Error("scanner down");
      },
    ]);
    expect(await (await ask()).json()).toEqual({
      status: "refused",
      reason: "app",
    });
    expect(warnings).toHaveBeenCalledWith(
      "[mapo-ai] The app's checks refused a medium: a hook failed: scanner down.",
    );

    runtime.hooks.set("mapo-ai:media", [
      (context: unknown) => (context as Context).reject("first"),
      (context: unknown) => (context as Context).reject("second"),
    ]);
    expect(await (await ask()).json()).toEqual({
      status: "refused",
      reason: "app",
    });
    expect(warnings).toHaveBeenCalledWith(
      "[mapo-ai] The app's checks refused a medium: first.",
    );
    expect(warnings).not.toHaveBeenCalledWith(
      "[mapo-ai] The app's checks refused a medium: second.",
    );
  });

  it("refuses past the user's limit with a 429 and Retry-After", async () => {
    runtime.config.mapoAi = {
      admin: {},
      secret: SECRET,
      limits: { mediaPerUserPerMinute: 1 },
    };
    const url = "https://museo.example/img/a.jpg";
    await withPage({ url, type: "image/jpeg", bytes: jpegFile() });
    const handle = await gateway();
    const ask = async () =>
      handle(
        post(
          mediaPath,
          JSON.stringify({ ticket: await ticketFor(url) }),
          "application/json",
        ),
      );

    expect((await ask()).status).toBe(200);
    const second = await ask();
    expect(second.status).toBe(429);
    expect(Number(second.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("checks an operator's file, links off too, and is off only with media", async () => {
    runtime.config.mapoAi = {
      admin: {},
      secret: SECRET,
      readers: { link: false },
    };
    const handle = await gateway();
    const form = (file: File) => {
      const data = new FormData();
      data.append("file", file);
      return data;
    };

    const png = await handle(
      post(
        checkPath,
        form(
          new File([pngFile({ text: true }).slice()], "logo.png", {
            type: "image/png",
          }),
        ),
      ),
    );
    expect(png.status).toBe(200);
    expect(png.headers.get("x-mapo-ai-media-cleaned")).toBe("text");
    expect(new Uint8Array(await png.arrayBuffer())).toEqual(pngFile());

    const disguised = await handle(
      post(
        checkPath,
        form(new File(["<html><script>"], "foto.jpg", { type: "image/jpeg" })),
      ),
    );
    expect(await disguised.json()).toEqual({
      status: "refused",
      reason: "not-image",
    });

    runtime.config.mapoAi = {
      admin: {},
      secret: SECRET,
      readers: { media: false },
    };
    vi.resetModules();
    const off = await (
      await gateway()
    )(post(checkPath, form(new File([pngFile().slice()], "logo.png"))));
    expect(await off.json()).toEqual({ status: "off" });
  });

  it("refuses a request that is not one: no ticket, no form", async () => {
    const handle = await gateway();

    expect(
      (await handle(post(mediaPath, JSON.stringify({}), "application/json")))
        .status,
    ).toBe(400);
    expect((await handle(post(checkPath, "file", "text/plain"))).status).toBe(
      415,
    );
    expect(
      (
        await handle(
          post(
            mediaPath,
            JSON.stringify({ ticket: "x" }),
            "application/json",
            "nobody",
          ),
        )
      ).status,
    ).toBe(401);
  });
});

describe("the browser's half of media", () => {
  const answer = (body: BlobPart, headers: Record<string, string>) => ({
    body: new Blob([body]),
    headers: new Headers(headers),
  });

  it("gives a file named as the gateway names it, with what was taken away", async () => {
    const calls: unknown[] = [];
    const result = await fetchMapoAiMedium(
      { ticket: "t" },
      {
        post: async (path, body) => {
          calls.push([path, body]);
          return answer(new Uint8Array([1, 2, 3]), {
            "content-type": "image/webp",
            "content-disposition": `attachment; filename="Citt_.webp"; filename*=UTF-8''Citt%C3%A0.webp`,
            "x-mapo-ai-media-cleaned": "exif,gps,nonsense",
          });
        },
      },
    );

    expect(calls).toEqual([["/_mapo/ai/media", { ticket: "t" }]]);
    if (result.status !== "ready") throw new Error(result.status);
    expect(result.file.name).toBe("Città.webp");
    expect(result.file.type).toBe("image/webp");
    expect(result.cleaned).toEqual(["exif", "gps"]);
    expect(new Uint8Array(await result.file.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it("reads an outcome as outside data, and an answer that is none as an error", async () => {
    const json = (value: unknown) => ({
      post: async () =>
        answer(JSON.stringify(value), { "content-type": "application/json" }),
    });

    expect(
      await fetchMapoAiMedium({ ticket: "t" }, json({ status: "expired" })),
    ).toEqual({ status: "expired" });
    expect(
      await fetchMapoAiMedium(
        { ticket: "t" },
        json({ status: "refused", reason: "macros" }),
      ),
    ).toEqual({
      status: "refused",
      reason: "macros",
    });
    await expect(
      fetchMapoAiMedium(
        { ticket: "t" },
        json({ status: "refused", reason: "virus" }),
      ),
    ).rejects.toBeInstanceOf(MapoAiMediaAnswerError);
  });

  it("sends an operator's file as a form", async () => {
    let sent: unknown;
    await checkMapoAiMediaFile(new File(["x"], "a.png"), {
      post: async (path, body) => {
        sent = [
          path,
          body instanceof FormData ? (body.get("file") as File).name : body,
        ];
        return answer(JSON.stringify({ status: "off" }), {
          "content-type": "application/json",
        });
      },
    });

    expect(sent).toEqual(["/_mapo/ai/media/check", "a.png"]);
  });
});
