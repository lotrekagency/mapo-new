// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  modules: ["@nuxt/ui", "mapomodule"],
  // componentInspector is disabled: its vite-plugin-vue-tracer injects a
  // relative import of `client/record.mjs` into Nuxt's `virtual:nuxt:` modules
  // (e.g. the generated layout wrapper), and that path does not resolve under
  // pnpm's isolated node_modules layout, breaking the dev server.
  devtools: { enabled: true, componentInspector: false },

  mapo: {
    authLoginUrl: "/api/auth/login",
    userInfoApi: "/api/profiles/me/",
    logoutUrl: "/api/auth/logout",

    // MCP server for AI assistants. It turns itself on in development anyway;
    // what is configured here is the backend schema the tools read.
    // `api-schema.json` is this app's own mock API described the way
    // drf-spectacular would, so `mapo_backend_schema` has something real to map.
    mcp: {
      backend: {
        schemaUrl: "api-schema.json",
        // Only the *name* of the env var: the value never reaches the build
        // output or a tool response. The mock API needs no token.
        tokenEnv: "MAPO_BACKEND_TOKEN",
      },
    },

    uikit: {
      // Content languages editors may switch between, in order. Empty: every
      // page keeps the languages it declares (it and en here). For a backoffice
      // in one language, start the dev server with
      // NUXT_PUBLIC_MAPO_UIKIT_CONTENT_LANGUAGES='["it"]': the language tabs of
      // the articles, the menus and the media editor go away (see /i18n).
      contentLanguages: [],
      // The mock library holds a dozen media, fewer than the default page
      // (20): smaller sizes let /media/gallery and the pickers page through
      // it. Default: pageSize 20, pageSizeOptions [20, 50, 100].
      media: {
        pageSize: 4,
        pageSizeOptions: [4, 8, 20],
      },
    },

    i18n: {
      defaultLocale: "en",
      // `file` points at i18n/locales/<file>: those messages are deep-merged on
      // top of Mapo's own catalogs, which is how the /i18n page overrides
      // `mapo.listTable.noItems` without touching anything else.
      locales: [
        { code: "en", language: "en-US", name: "English", file: "en.json" },
        { code: "it", language: "it-IT", name: "Italiano", file: "it.json" },
      ],
    },
  },
});
