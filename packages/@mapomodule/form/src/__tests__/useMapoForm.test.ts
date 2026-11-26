import { describe, it, expect, vi, beforeEach } from "vitest";
import { nextTick, ref } from "vue";
import { useMapoForm } from "../runtime/composables/useMapoForm.js";
import { defaultRegistry } from "../runtime/registry/defaults.js";
import type { FieldDescriptor } from "../runtime/types/descriptor.js";

const snackShow = vi.hoisted(() => vi.fn());
vi.mock("@mapomodule/store/runtime/stores/auth", () => ({
  useAuthStore: () => ({ info: { id: 1, username: "testuser" } }),
}));
vi.mock("@mapomodule/store/runtime/stores/snack", () => ({
  useSnackStore: () => ({ show: snackShow }),
}));
// Pulls in `nuxt/app`, which cannot resolve outside a Nuxt build. Assertions
// below match on message keys, so echoing the key back is the useful stub.
vi.mock("@mapomodule/i18n/runtime/composables/useMapoT", () => ({
  useMapoT: () => (key: string) => key,
}));

// provide/inject called outside setup() emits a warning; silence it in tests.
beforeEach(() => {
  snackShow.mockClear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

interface Article {
  title: string;
  slug: string;
  is_draft: boolean;
  count: number;
  translations: Record<string, Partial<Article>>;
}

function makeForm(overrides: Partial<Article> = {}) {
  const model = ref<Article>({
    title: "",
    slug: "",
    is_draft: false,
    count: 0,
    translations: {},
    ...overrides,
  });

  const fields = ref<FieldDescriptor<Article>[]>([
    { key: "title", type: "text" as const },
    { key: "slug", type: "text" as const },
    { key: "is_draft", type: "switch" as const },
    { key: "count", type: "number" as const },
  ]);

  const form = useMapoForm({
    model,
    fields,
    registry: defaultRegistry,
    immediate: true,
  });

  return { model, form };
}

// ─── isDirty ─────────────────────────────────────────────────────────────────

describe("isDirty", () => {
  it("is false on init", () => {
    const { form } = makeForm();
    expect(form.isDirty.value).toBe(false);
  });

  it("is true after setFieldValue", () => {
    const { form } = makeForm();
    form.setFieldValue("title", "Hello");
    expect(form.isDirty.value).toBe(true);
  });

  it("resets to false after resetDirty", () => {
    const { form } = makeForm();
    form.setFieldValue("title", "Hello");
    form.resetDirty();
    expect(form.isDirty.value).toBe(false);
  });
});

// ─── setFieldValue / getFieldValue ───────────────────────────────────────────

describe("setFieldValue", () => {
  it("writes the value to model", () => {
    const { model, form } = makeForm();
    form.setFieldValue("title", "Mapo");
    expect(model.value.title).toBe("Mapo");
  });

  it("writes nested path (dotted key)", () => {
    const { model } = makeForm();
    // meta.slug is intentionally not a key of Article — tests runtime dotted-path writes on arbitrary paths
    const extendedFields = ref<FieldDescriptor<any>[]>([
      { key: "meta.slug", type: "text" as const },
    ]);
    const extForm = useMapoForm({
      model,
      fields: extendedFields,
      registry: defaultRegistry,
      immediate: true,
    });
    extForm.setFieldValue("meta.slug", "hello");
    expect((model.value as any).meta.slug).toBe("hello");
  });
});

describe("getFieldValue", () => {
  it("reads the current value", () => {
    const { form } = makeForm({ title: "Existing" });
    expect(form.getFieldValue({ key: "title", type: "text" })).toBe("Existing");
  });

  describe("server error notifications", () => {
    it("uses the field label and falls back to the field key", async () => {
      const model = ref<Article>({
        title: "",
        slug: "",
        is_draft: false,
        count: 0,
        translations: {},
      });
      const fields = ref<FieldDescriptor<Article>[]>([
        { key: "title", type: "text", label: "Article title" },
      ]);
      const errors = ref<Record<string, string[]>>({});
      useMapoForm({
        model,
        fields,
        errors,
        registry: defaultRegistry,
      });

      errors.value = {
        title: ["This field is required."],
        unknown: ["Invalid value."],
      };
      await nextTick();

      expect(snackShow).toHaveBeenCalledWith(
        "Article title: This field is required.\nunknown: Invalid value.",
        "error",
      );
    });

    it("suppresses duplicate server error notifications when disabled", async () => {
      const model = ref<Article>({
        title: "",
        slug: "",
        is_draft: false,
        count: 0,
        translations: {},
      });
      const errors = ref<Record<string, string[]>>({});
      useMapoForm({
        model,
        fields: ref<FieldDescriptor<Article>[]>([
          { key: "title", type: "text", label: "Article title" },
        ]),
        errors,
        notifyErrors: false,
        registry: defaultRegistry,
      });

      errors.value = { title: ["This field is required."] };
      await nextTick();

      expect(snackShow).not.toHaveBeenCalled();
    });
  });
});

// ─── getPatch ────────────────────────────────────────────────────────────────

describe("getPatch", () => {
  it("returns empty on no changes", () => {
    const { form } = makeForm();
    expect(form.getPatch()).toEqual({});
  });

  it("returns only changed fields", () => {
    const { form } = makeForm({ title: "Old", slug: "old-slug" });
    form.setFieldValue("title", "New");
    const patch = form.getPatch();
    expect(patch).toHaveProperty("title", "New");
    expect(patch).not.toHaveProperty("slug");
  });

  // An emptied number input emits "": sent as is, DRF rejects it on a nullable field.
  it("sends an emptied number field as null", () => {
    const { model, form } = makeForm({ count: 1998 });
    form.setFieldValue("count", "");
    expect(model.value.count).toBeNull();
    expect(form.getPatch()).toEqual({ count: null });
  });
});

// ─── validateClient ───────────────────────────────────────────────────────────

describe("validateClient", () => {
  it("returns valid=true when no validate callbacks", () => {
    const { form } = makeForm();
    const { valid } = form.validateClient();
    expect(valid).toBe(true);
  });

  it("returns valid=false when a validate callback returns error", () => {
    const model = ref<Article>({
      title: "",
      slug: "",
      is_draft: false,
      count: 0,
      translations: {},
    });
    const fields = ref<FieldDescriptor<Article>[]>([
      {
        key: "title",
        type: "text" as const,
        validate: (val: unknown) => (val ? null : "Required"),
      },
    ]);
    const form = useMapoForm({
      model,
      fields,
      registry: defaultRegistry,
      immediate: true,
    });
    const { valid, errors } = form.validateClient();
    expect(valid).toBe(false);
    expect(errors.title).toBe("Required");
  });

  it("returns valid=true when validate callback returns null", () => {
    const model = ref<Article>({
      title: "Hello",
      slug: "",
      is_draft: false,
      count: 0,
      translations: {},
    });
    const fields = ref<FieldDescriptor<Article>[]>([
      {
        key: "title",
        type: "text" as const,
        validate: (val: unknown) => (val ? null : "Required"),
      },
    ]);
    const form = useMapoForm({
      model,
      fields,
      registry: defaultRegistry,
      immediate: true,
    });
    expect(form.validateClient().valid).toBe(true);
  });
});

// ─── i18n: translatable + initLang ───────────────────────────────────────────

describe("translatable fields", () => {
  it("writes to translations.<lang>.<key>", () => {
    const model = ref<Article>({
      title: "",
      slug: "",
      is_draft: false,
      count: 0,
      translations: {},
    });
    const fields = ref<FieldDescriptor<Article>[]>([
      { key: "title", type: "text" as const, translatable: true },
    ]);
    const currentLang = ref("it");
    const form = useMapoForm({
      model,
      fields,
      registry: defaultRegistry,
      immediate: true,
      currentLang,
    });
    form.setFieldValue("title", "Ciao");
    expect(model.value.translations?.it?.title).toBe("Ciao");
  });

  it("auto-initializes translations[lang] = {} (initLang)", () => {
    const model = ref<Article>({
      title: "",
      slug: "",
      is_draft: false,
      count: 0,
      translations: {},
    });
    const fields = ref<FieldDescriptor<Article>[]>([
      { key: "title", type: "text" as const, translatable: true },
    ]);
    const currentLang = ref("de");
    const form = useMapoForm({
      model,
      fields,
      registry: defaultRegistry,
      immediate: true,
      currentLang,
    });
    form.setFieldValue("title", "Hallo");
    expect(model.value.translations).toHaveProperty("de");
  });

  it("propagates synci18n to all languages", () => {
    const model = ref<Article>({
      title: "",
      slug: "",
      is_draft: false,
      count: 0,
      translations: {},
    });
    const fields = ref<FieldDescriptor<Article>[]>([
      {
        key: "title",
        type: "text" as const,
        translatable: true,
        synci18n: true,
      },
    ]);
    const currentLang = ref("it");
    const form = useMapoForm({
      model,
      fields,
      registry: defaultRegistry,
      immediate: true,
      currentLang,
      languages: ["en", "it"],
    });
    form.setFieldValue("title", "Synced");
    expect(model.value.translations?.en?.title).toBe("Synced");
    expect(model.value.translations?.it?.title).toBe("Synced");
  });
});

// ─── submit ───────────────────────────────────────────────────────────────────

describe("submit", () => {
  it("calls handler and resets dirty on success", async () => {
    const { form } = makeForm();
    form.setFieldValue("title", "X");
    const handler = vi.fn().mockResolvedValue(undefined);
    await form.submit(handler);
    expect(handler).toHaveBeenCalled();
    expect(form.isDirty.value).toBe(false);
  });

  it("does not call handler when validateClient fails", async () => {
    const model = ref<Article>({
      title: "",
      slug: "",
      is_draft: false,
      count: 0,
      translations: {},
    });
    const fields = ref<FieldDescriptor<Article>[]>([
      {
        key: "title",
        type: "text" as const,
        validate: (v: unknown) => (v ? null : "err"),
      },
    ]);
    const form = useMapoForm({
      model,
      fields,
      registry: defaultRegistry,
      immediate: true,
    });
    const handler = vi.fn();
    await form.submit(handler);
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes full model when isNew=true, patch when isNew=false", async () => {
    const { form } = makeForm({ title: "Old" });
    form.setFieldValue("title", "New");
    const calls: unknown[] = [];
    await form.submit(async (data) => {
      calls.push(data);
    }, false);
    expect(calls[0]).toEqual({ title: "New" }); // diff only

    form.setFieldValue("slug", "new-slug");
    await form.submit(async (data) => {
      calls.push(data);
    }, true);
    expect(calls[1]).toHaveProperty("slug", "new-slug"); // full model
  });
});

// ─── draft ────────────────────────────────────────────────────────────────────

describe("draft", () => {
  it("keeps a noDraft field out of the draft in every language and under a dotted key", async () => {
    vi.useFakeTimers();
    const stored = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    });
    try {
      const model = ref<Record<string, unknown>>({ translations: {} });
      const fields = ref<FieldDescriptor[]>([
        { key: "title", type: "text" as const, translatable: true },
        {
          key: "token",
          type: "text" as const,
          translatable: true,
          noDraft: true,
        },
        { key: "api.key", type: "text" as const, noDraft: true },
      ]);
      const form = useMapoForm({
        model,
        fields,
        registry: defaultRegistry,
        currentLang: ref("en"),
        languages: ["en", "it"],
        draftKey: "article:new",
      });
      form.setFieldValue("title", "Hello");
      form.setFieldValue("token", "t-en");
      form.setFieldValue("api.key", "k-123");
      await nextTick();
      vi.advanceTimersByTime(2000);
      const saved = JSON.parse(stored.get("mapo:draft:1:article:new") ?? "{}");
      expect(saved.model).toEqual({
        translations: { en: { title: "Hello" } },
        api: {},
      });
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

// ─── revealField ─────────────────────────────────────────────────────────────

describe("revealField", () => {
  interface Page {
    title: string;
    subtitle: string;
    blocks: { title: string }[];
    translations: Record<string, Partial<Page>>;
  }

  function makePage(lang = "") {
    const model = ref<Page>({
      title: "",
      subtitle: "",
      blocks: [{ title: "" }],
      translations: {},
    });
    const fields = ref<FieldDescriptor<Page>[]>([
      { key: "title", type: "text" as const, translatable: true },
      {
        key: "subtitle",
        type: "text" as const,
        show: ({ model: page }) => page.title !== "",
      },
      { key: "blocks", type: "repeater" as const },
    ]);
    const form = useMapoForm({
      model,
      fields,
      registry: defaultRegistry,
      currentLang: ref(lang),
    });
    return { model, form };
  }

  it("asks the form's parts for a field, by its key and the rest of the path", () => {
    const { form } = makePage();

    void form.revealField("blocks.0.title");

    expect(form.ctx.reveal?.value).toMatchObject({
      path: "blocks.0.title",
      key: "blocks",
      rest: "0.title",
    });
  });

  it("names a translatable field by the path of its value or its bare key", () => {
    const { form } = makePage("it");

    void form.revealField("translations.it.title");
    expect(form.ctx.reveal?.value).toMatchObject({ key: "title", rest: "" });

    void form.revealField("title");
    expect(form.ctx.reveal?.value).toMatchObject({ key: "title", rest: "" });
  });

  it("answers true once a field took the focus, and ends the request", async () => {
    const { form } = makePage();

    const revealed = form.revealField("title");
    form.ctx.reveal?.value?.settle(true);

    await expect(revealed).resolves.toBe(true);
    expect(form.ctx.reveal?.value).toBeUndefined();
  });

  it("answers false at once for a field it does not have or does not show", async () => {
    const { form } = makePage();

    await expect(form.revealField("summary")).resolves.toBe(false);
    await expect(form.revealField("subtitle")).resolves.toBe(false);
    expect(form.ctx.reveal?.value).toBeUndefined();
  });

  it("ends a request under way with false when another one starts", async () => {
    const { form } = makePage();

    const first = form.revealField("title");
    const second = form.revealField("blocks.0.title");

    await expect(first).resolves.toBe(false);
    expect(form.ctx.reveal?.value).toMatchObject({ key: "blocks" });
    form.ctx.reveal?.value?.settle(true);
    await expect(second).resolves.toBe(true);
  });

  it("gives up with false when no field focuses its control in time", async () => {
    vi.useFakeTimers();
    try {
      const { form } = makePage();

      const revealed = form.revealField("title");
      await vi.advanceTimersByTimeAsync(3000);

      await expect(revealed).resolves.toBe(false);
      expect(form.ctx.reveal?.value).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("useMapoForm — onUpdate", () => {
  it("is called with the model once a field has written into it", () => {
    const model = ref({ title: "", translations: {} });
    const onUpdate = vi.fn();
    const form = useMapoForm({
      model,
      fields: [{ key: "title", type: "text" }],
      registry: defaultRegistry,
      onUpdate,
    });

    form.setFieldValue("title", "Hello");

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(model.value);
    expect(model.value.title).toBe("Hello");
  });
});
