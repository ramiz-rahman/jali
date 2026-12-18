import type { AnyJali, JaliActions, StandardSchemaV1, ActionResult, ObjectRef } from "jali-layout";

const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const sessions = ["Search", "Billing", "Tests"];
type Params = { session: string };
// Standard Schema validates incoming params. The JSON Schema companion describes the same choices.
const definition = {
  "~standard": {
    version: 1 as const,
    vendor: "jali-example",
    validate(input: unknown): StandardSchemaV1.Result<Params> {
      if (
        input &&
        typeof input === "object" &&
        "session" in input &&
        typeof input.session === "string" &&
        sessions.includes(input.session) &&
        Object.keys(input).length === 1
      )
        return { value: { session: input.session } };
      return { issues: [{ message: "Choose a known session" }] };
    },
    jsonSchema: {
      input: (_options: { target: "draft-07" }) =>
        object({ session: { type: "string", enum: sessions } }),
    },
  },
};
export const sessionParams: typeof definition & StandardSchemaV1<Params, Params> = definition;
type ToolKind = { kind: string; params: typeof sessionParams; ref: (p: Params) => ObjectRef };
type Allowed = Extract<keyof JaliActions, "openBeside" | "move">;
const directions = ["left", "right", "top", "bottom"] as const satisfies readonly Parameters<
  JaliActions["move"]
>[1][];
const invalid = { ok: false, reason: "invalid" } as const;
interface Tool {
  name: string;
  inputSchema: ReturnType<typeof object>;
  execute: (args: Record<string, unknown>) => ActionResult;
}

/** Only expose capabilities the host grants. All mutations and refusals go through Jali. */
export function workspaceTools(
  jali: AnyJali,
  kinds: readonly ToolKind[],
  allowed: readonly Allowed[],
) {
  const tools: Tool[] = [];
  const pane = { type: "string" };
  if (allowed.includes("openBeside"))
    for (const kind of kinds) {
      const schema = kind.params["~standard"];
      tools.push({
        name: "open_" + kind.kind,
        inputSchema: object({ pane, params: schema.jsonSchema.input({ target: "draft-07" }) }),
        execute(args) {
          const result = schema.validate(args.params);
          if (result.issues || typeof args.pane !== "string") return invalid;
          return jali.actions.openBeside(args.pane, kind.ref(result.value));
        },
      });
    }
  if (allowed.includes("move"))
    tools.push({
      name: "move",
      inputSchema: object({ pane, direction: { type: "string", enum: directions } }),
      execute(args) {
        const edge = directions.find((d) => d === args.direction);
        return edge && typeof args.pane === "string" ? jali.actions.move(args.pane, edge) : invalid;
      },
    });
  return tools;
}
