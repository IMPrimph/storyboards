import { describe, it, expect } from "vitest";
import { z } from "zod";
import { extractJson, generateObject } from "./structured";
import type { AiProvider, GenerateTextInput } from "./types";

function providerReturning(replies: string[]): AiProvider {
  let i = 0;
  return {
    name: "stub",
    async generateText(_input: GenerateTextInput) {
      return replies[Math.min(i++, replies.length - 1)];
    },
    async generateImage() {
      return { url: "stub://image" };
    },
  };
}

describe("extractJson", () => {
  it("strips ```json fences", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });
  it("recovers a JSON object embedded in prose", () => {
    expect(extractJson('Sure! Here it is: {"a":1} hope that helps')).toBe(
      '{"a":1}',
    );
  });
});

describe("generateObject", () => {
  const schema = z.object({ title: z.string(), count: z.number() });

  it("parses and validates a good reply", async () => {
    const provider = providerReturning(['{"title":"x","count":2}']);
    const result = await generateObject(provider, {
      schema,
      prompt: "make one",
    });
    expect(result).toEqual({ title: "x", count: 2 });
  });

  it("retries once on a bad reply, then succeeds", async () => {
    const provider = providerReturning([
      "not json at all",
      '{"title":"y","count":5}',
    ]);
    const result = await generateObject(provider, {
      schema,
      prompt: "make one",
    });
    expect(result).toEqual({ title: "y", count: 5 });
  });

  it("throws after the retry also fails", async () => {
    const provider = providerReturning(["nope", "still nope"]);
    await expect(
      generateObject(provider, { schema, prompt: "make one" }),
    ).rejects.toThrow(/generateObject failed/);
  });
});
