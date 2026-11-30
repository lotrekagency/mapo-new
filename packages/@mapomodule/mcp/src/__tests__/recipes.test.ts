import { describe, expect, it } from "vitest";
import { matchRecipes, RECIPES } from "../runtime/core/recipes.js";

describe("recipe table", () => {
  it("has unique ids and non-empty metadata", () => {
    const ids = RECIPES.map((recipe) => recipe.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const recipe of RECIPES) {
      expect(recipe.doc.endsWith(".md")).toBe(true);
      expect(recipe.keywords.length).toBeGreaterThan(2);
      expect(recipe.summary.length).toBeGreaterThan(20);
    }
  });
});

describe("matchRecipes", () => {
  it.each([
    ["register a custom form field component", "custom-field"],
    ["how do I paginate a list of articles with filters", "crud-list"],
    ["let editors reorder the navigation entries", "menu-manager"],
    ["port a v1 project to v2", "migration"],
    ["protect the dashboard route with permissions", "auth-permissions"],
    ["how do the packages fit together", "concepts"],
    ["show a field only when another field is checked", "conditional-fields"],
    ["a hidden field leaves an empty gap in the form", "conditional-fields"],
    ["autosave a draft while the user edits", "form-draft"],
    ["generate the fields from a json schema", "schema-to-form"],
    ["describe my form as a json schema", "form-to-schema"],
    ["read the DRF OPTIONS metadata into form fields", "schema-sources"],
    ["add a button to every detail page", "detail-extensions"],
    [
      "read the current record from a component inside the detail",
      "detail-context",
    ],
    [
      "add a typed property of my own to every field descriptor",
      "descriptor-extensions",
    ],
    ["put a hint below one form field with a slot", "form-slots"],
    ["edit a repeater item fullscreen", "focus-mode"],
    ["mark a field as suggested by AI", "field-annotations"],
    ["show which fields were filled by the assistant", "field-annotations"],
    ["read the annotation of a field in my custom field", "field-annotations"],
    ["let editors choose a content block from a block picker", "block-editor"],
    ["add my page to the sidebar with an icon", "sidebar-navigation"],
    ["how to reorder sidebar/menu entries", "sidebar-navigation"],
    ["change the branding of the login page", "login-page"],
    ["TS2307 cannot find module mapomodule/types", "imports"],
    ["connect claude code or copilot through mcp", "ai-assistant"],
    ["set up the camomilla session cookie", "camomilla"],
    ["guide me through setting up the AI in my backoffice", "ai-setup"],
    ["what can the AI module do for my project", "ai-setup"],
    ["ask the AI to fill a form from a pasted text", "ai-fill"],
    ["fill the detail form with values the AI verified", "ai-fill"],
    ["use magic fill on a detail page", "ai-magic-fill"],
    ["disable magic fill on one page", "ai-magic-fill"],
    ["show the operator what Magic Fill sends to the AI", "ai-magic-fill"],
    ["list the proposals without proof the AI gave", "ai-magic-fill"],
    ["apply selected values of Magic Fill before and after", "ai-magic-fill"],
    ["choose the items of a list Magic Fill proposes", "ai-magic-fill"],
    ["bring back Magic Fill's marks after a reload", "ai-magic-fill"],
    ["go to the next field Magic Fill left to check", "ai-magic-fill"],
    ["what does a Magic Fill error mean and what to do", "ai-magic-fill"],
    ["give the AI a hint about one field of the form", "ai-field-options"],
    [
      "which function writes the ai hints of my fields for the run route",
      "ai-field-options",
    ],
    [
      "keep the names of a relation's records away from the AI provider",
      "ai-field-options",
    ],
    ["keep my detail extension's state in the draft", "detail-context"],
    ["leave a password field out of the saved draft", "form-draft"],
    ["apply the values the AI proposed to the form", "ai-fill"],
    ["call the AI gateway's run route to extract records", "ai-run"],
    ["read the outcome of each field from the run route", "ai-run"],
    ["register my own LLM provider for the AI gateway", "ai-providers"],
    ["use a local model with ollama for the AI", "ai-local-models"],
    ["connect the AI gateway to LM Studio or vLLM", "ai-local-models"],
    ["use claude models from anthropic for the AI", "ai-cloud-models"],
    ["set the openai api key for the AI gateway", "ai-cloud-models"],
    ["turn on the prompt cache of the AI provider", "ai-cloud-models"],
    ["raise the reasoning effort of the AI provider", "ai-cloud-models"],
    ["set the api key of the ollama server", "ai-local-models"],
    ["let the operator upload an excel file for the AI", "ai-read-files"],
    ["give the AI a csv spreadsheet instead of pasted text", "ai-read-files"],
    ["replace the reader of html files in the AI gateway", "ai-readers"],
    ["turn off xlsx files for the AI", "ai-readers"],
    ["let the operator attach a pdf for the AI to read", "ai-read-files"],
    ["why is a scanned pdf empty for the AI gateway", "ai-read-files"],
    ["read scans with an ocr library in the AI gateway", "ai-readers"],
    [
      "keep personal data such as an email out of the pasted text the AI provider gets",
      "ai-source-hook",
    ],
    [
      "redact a tax code before the AI provider sees the source",
      "ai-source-hook",
    ],
    ["let the operator give the AI the link of a web page", "ai-read-links"],
    [
      "read a url server side without ssrf to private networks",
      "ai-read-links",
    ],
    [
      "let magic fill search the web for the pages of the record",
      "ai-web-search",
    ],
    ["find a record online when the operator has no source", "ai-web-search"],
    ["turn on the web search of the AI provider", "ai-web-search"],
    [
      "search for a word on the web and preview the pages in magic fill",
      "ai-web-search",
    ],
    [
      "let the AI write the description of a record from what the operator asks",
      "ai-write",
    ],
    ["generate seo texts for a page with the ai", "ai-write"],
    [
      "write a product description with the ai, citing the facts' sources",
      "ai-write",
    ],
    ["get the images a web page shows for the media library", "ai-media"],
    ["remove the exif and gps metadata of a photo", "ai-media"],
    ["scan the media the AI gateway fetches with an antivirus", "ai-media"],
    [
      "upload the images the AI picks into a folder of the media library",
      "ai-media",
    ],
    ["assign a different openai key to the editors group", "ai-keys"],
    ["let an operator use their own personal token for the AI", "ai-keys"],
    ["add a settings page for the AI to my backoffice", "ai-settings"],
    ["let users pick their AI model and check the connection", "ai-settings"],
    [
      "keep a vault field away from the AI with secretWords",
      "ai-admin-settings",
    ],
    [
      "let the admins add an OpenAI model without a deploy",
      "ai-admin-settings",
    ],
    ["how much does the AI cost per user this month", "ai-usage"],
    ["show the tokens used by each model", "ai-usage"],
    ["limit the content languages to italian", "content-languages"],
    ["hide the language tabs on a single language site", "content-languages"],
    [
      "let editors see and edit the html source of the editor",
      "rich-text-editor",
    ],
    ["add an insert table button to the wysiwyg toolbar", "rich-text-editor"],
  ])("maps %j to the %j recipe", (query, expectedId) => {
    expect(matchRecipes(query)[0]?.id).toBe(expectedId);
  });

  it("surfaces both plausible recipes for an ambiguous request", () => {
    // "upload an image" points at media, "in a form" at field types: show both.
    const ids = matchRecipes("upload an image and pick it in a form").map(
      (recipe) => recipe.id,
    );
    expect(ids).toContain("media-manager");
    expect(ids.length).toBeGreaterThan(1);
  });

  it("keeps a question about linking records away from reading a web page", () => {
    for (const query of [
      "link an author to the article",
      "link a record to another record",
      "a field for a link",
    ]) {
      const ids = matchRecipes(query).map((recipe) => recipe.id);
      expect(ids, query).not.toContain("ai-read-links");
    }
  });

  it("stays silent when the query is unrelated", () => {
    expect(matchRecipes("what is the weather today")).toEqual([]);
  });

  it("caps the number of matches", () => {
    expect(matchRecipes("form field list page", 1)).toHaveLength(1);
  });
});
