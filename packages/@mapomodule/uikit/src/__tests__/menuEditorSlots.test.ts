// The editor slots of MapoMenuManager pass on MapoMenuNodeEditor's bindings.
// Typed `Record<string, unknown>`, they gave an app `model` and `readonly` as
// `unknown`. These assertions are types: `vue-tsc` checks them (the package's
// typecheck includes this folder), and at run time they pass.
import { describe, expectTypeOf, it } from "vitest";
import type MapoMenuManager from "../runtime/components/MapoMenuManager.vue";
import type MapoMenuNodeEditor from "../runtime/components/MapoMenuNodeEditor.vue";
import type { MenuNodeEditorSlotProps } from "../runtime/types/menu";

type SlotProps<Slots, Name extends keyof Slots> =
  NonNullable<Slots[Name]> extends (props: infer Props) => unknown
    ? Props
    : never;

type ManagerSlots = InstanceType<typeof MapoMenuManager>["$slots"];
type EditorSlots = InstanceType<typeof MapoMenuNodeEditor>["$slots"];

describe("MapoMenuManager editor slots", () => {
  it("receive the node editor's bindings with their types", () => {
    expectTypeOf<
      SlotProps<ManagerSlots, "editor-form-top">
    >().toEqualTypeOf<MenuNodeEditorSlotProps>();
    expectTypeOf<
      SlotProps<ManagerSlots, "editor-form">
    >().toEqualTypeOf<MenuNodeEditorSlotProps>();
    expectTypeOf<
      SlotProps<ManagerSlots, "editor-form-bottom">
    >().toEqualTypeOf<MenuNodeEditorSlotProps>();
  });

  it("are the bindings of the node editor's own slots", () => {
    expectTypeOf<
      SlotProps<EditorSlots, "form">
    >().toEqualTypeOf<MenuNodeEditorSlotProps>();
  });
});
