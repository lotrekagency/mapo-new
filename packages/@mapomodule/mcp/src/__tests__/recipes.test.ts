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
    ["put a hint below one form field with a slot", "form-slots"],
    ["edit a repeater item fullscreen", "focus-mode"],
    ["let editors choose a content block from a block picker", "block-editor"],
    ["add my page to the sidebar with an icon", "sidebar-navigation"],
    ["how to reorder sidebar/menu entries", "sidebar-navigation"],
    ["change the branding of the login page", "login-page"],
    ["TS2307 cannot find module mapomodule/types", "imports"],
    ["connect claude code or copilot through mcp", "ai-assistant"],
    ["set up the camomilla session cookie", "camomilla"],
    ["limit the content languages to italian", "content-languages"],
    ["turn off dark mode and the theme toggle", "theming"],
    ["hide the language tabs on a single language site", "content-languages"],
    ["the calendar of the date field stays in english", "i18n"],
    ["pass the locale to UApp", "i18n"],
    [
      "let editors see and edit the html source of the editor",
      "rich-text-editor",
    ],
    ["add an insert table button to the wysiwyg toolbar", "rich-text-editor"],
    ["add a color picker field", "field-types"],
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

  it("stays silent when the query is unrelated", () => {
    expect(matchRecipes("what is the weather today")).toEqual([]);
  });

  it("caps the number of matches", () => {
    expect(matchRecipes("form field list page", 1)).toHaveLength(1);
  });
});
