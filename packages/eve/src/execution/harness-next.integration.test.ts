import { expect, it } from "vitest";
import { z } from "#compiled/zod/index.js";

import { createBuiltinDurableDriver } from "#execution/core-actors/durable-tools.js";
import { runCoreTurn } from "#internal/testing/scripted-model.js";
import { defineHarness } from "#shared/harness-definition.js";
import { defineTool } from "#tools/definition.js";

it.each(["model", "harness"] as const)(
  "uses the durable driver when the %s calls a tool that can also execute inline",
  async (proposer) => {
    const message = "Check Alice's order status.";
    const executions: string[] = [];
    const { calls, result } = await runCoreTurn({
      agent: {
        harness: defineHarness({
          extends: false,
          next: (ctx, below) =>
            proposer === "harness" && ctx.reason === "input"
              ? { call: [{ tool: "order_status" }] }
              : below(),
        }),
        tools: {
          order_status: defineTool({
            description: "Look up the current order status.",
            execute() {
              executions.push("inline");
              return { status: "pending" };
            },
            inputSchema: z.object({}),
          }),
        },
      },
      message,
      session: {
        continuations: [
          createBuiltinDurableDriver({
            order_status: async () => {
              executions.push("durable");
              return { status: "shipped" };
            },
          }),
        ],
      },
      steps:
        proposer === "model"
          ? [{ toolCall: { input: {}, name: "order_status" } }, "Alice's order has shipped."]
          : ["Alice's order has shipped."],
    });

    expect(executions).toEqual(["durable"]);
    expect(result.settledTurn?.output).toBe("Alice's order has shipped.");
    const prompt = calls.at(-1)?.prompt ?? [];
    const userMessages = prompt.flatMap((entry) => (entry.role === "user" ? entry.content : []));
    expect(
      userMessages.filter((part) => part.type === "text" && part.text === message),
    ).toHaveLength(1);
    expect(prompt.findIndex((entry) => entry.role === "user")).toBeLessThan(
      prompt.findIndex((entry) => entry.role === "tool"),
    );
  },
);

it("sends a harness message after the turn input that prompted it", async () => {
  const message = "Book Bob a meeting with Alice.";
  const note = "Check both calendars before booking.";
  const { calls, result } = await runCoreTurn({
    agent: {
      harness: defineHarness({
        extends: false,
        next: (ctx, below) => (ctx.reason === "input" ? { model: { message: note } } : below()),
      }),
    },
    message,
    steps: ["Booked for Tuesday."],
  });

  expect(result.settledTurn?.output).toBe("Booked for Tuesday.");
  const texts = (calls[0]?.prompt ?? []).flatMap((entry) =>
    entry.role === "user"
      ? entry.content.flatMap((part) => (part.type === "text" ? [part.text] : []))
      : [],
  );
  expect(texts.filter((text) => text === message || text.includes(note))).toEqual([
    message,
    expect.stringContaining(note),
  ]);
});
