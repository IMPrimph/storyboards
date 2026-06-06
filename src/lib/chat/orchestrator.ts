import type { AiProvider } from "@/lib/ai/types";
import {
  type AdType,
  type Language,
  type Message,
  type Project,
} from "@/lib/domain/types";
import { runStage } from "@/lib/pipeline/engine";
import { newId } from "@/lib/util/id";
import { classifyIntent } from "./intent";
import { runPlanner } from "./planner";

/** An image-stage job for the API to enqueue (text stages run inline here). */
export interface ChatJob {
  action: string;
  instruction?: string;
  panelId?: string;
  conceptId?: string;
  beatIndex?: number;
  characterId?: string;
}
export interface ChatResult {
  project: Project;
  job: ChatJob | null;
}

function mk(
  role: Message["role"],
  text: string,
  kind: Message["kind"] = "text",
): Message {
  return { id: newId(), role, text, createdAt: new Date().toISOString(), kind };
}

/** Runs the cheap text stages inline: brief → concepts → script. */
async function runTextStages(p: Project, provider: AiProvider): Promise<Project> {
  let s = await runStage({ ...p, currentStage: "intake" }, provider);
  s = await runStage({ ...s, currentStage: "concept" }, provider);
  s = await runStage({ ...s, currentStage: "script" }, provider);
  return { ...s, currentStage: "script" };
}

const LANG: Record<string, Language[]> = {
  hindi: ["hi"],
  hi: ["hi"],
  english: ["en"],
  en: ["en"],
  hinglish: ["hi", "en"],
};

function applyBriefChange(p: Project, field?: string, value?: string): Project {
  if (!p.brief || !field) return p;
  const brief = { ...p.brief };
  const v = (value ?? "").toLowerCase();
  if (field === "adType") {
    const adType: AdType = v.includes("static") ? "static" : "video";
    return { ...p, adType, brief: { ...brief, adType } };
  }
  if (field === "language") {
    return { ...p, brief: { ...brief, languages: LANG[v] ?? brief.languages } };
  }
  if (field === "duration") {
    const n = parseInt(v, 10);
    if (!Number.isNaN(n)) return { ...p, brief: { ...brief, durationSeconds: n } };
  }
  return p;
}

/**
 * Drives one chat turn. Appends messages, runs cheap text stages inline, and
 * returns an image-stage `job` for the API to enqueue (or null).
 */
export async function handleChatMessage(
  project: Project,
  userText: string,
  provider: AiProvider,
): Promise<ChatResult> {
  let p: Project = {
    ...project,
    messages: [...project.messages, mk("user", userText)],
  };
  const say = (text: string, kind: Message["kind"] = "text") => {
    p = { ...p, messages: [...p.messages, mk("assistant", text, kind)] };
  };

  // Answering a pending intake question.
  if (p.intakePending) {
    p = {
      ...p,
      rawInput: `${p.rawInput}\n\nMore from the user: ${userText}`,
      intakePending: false,
    };
    say("Perfect — putting it together now…", "status");
    p = await runTextStages(p, provider);
    say(
      "Here's the concept and script (on the right). Draw the storyboard? (or tweak the script first.)",
    );
    return { project: p, job: null };
  }

  // First idea — plan, then ask or build.
  if (!p.brief) {
    p = { ...p, rawInput: userText };
    const plan = await runPlanner(provider, {
      rawInput: userText,
      hasProduct: p.products.length > 0,
      hasReference: p.referenceImages.length > 0,
    });
    if (plan.questions.length > 0) {
      say(`${plan.reflection}\n\n${plan.questions.join("\n")}`, "question");
      return { project: { ...p, intakePending: true }, job: null };
    }
    say(`${plan.reflection} Building it now…`, "status");
    p = await runTextStages(p, provider);
    say(
      "Here's the concept and script. Draw the storyboard? (or tweak the script first.)",
    );
    return { project: p, job: null };
  }

  // Building — route the message to an action.
  const intent = await classifyIntent(provider, p, userText);
  const hasFrames = (p.storyboard?.panels?.length ?? 0) > 0;

  switch (intent.action) {
    case "continue": {
      if (!hasFrames) {
        say(intent.reply || "Drawing your storyboard…", "status");
        return { project: p, job: { action: "draw-storyboard" } };
      }
      say(intent.reply || "It's all set — tell me any frame you'd like changed.");
      return { project: p, job: null };
    }
    case "select_concept": {
      const concept = p.concepts?.[(intent.conceptIndex ?? 1) - 1];
      if (!concept) {
        say("Which angle — 1, 2 or 3?");
        return { project: p, job: null };
      }
      p = await runStage(
        { ...p, selectedConceptId: concept.id, currentStage: "script" },
        provider,
      );
      p = { ...p, currentStage: "script" };
      say(intent.reply || `Going with "${concept.title}" — refreshed the script.`);
      return { project: p, job: null };
    }
    case "nudge_stage": {
      if (hasFrames || p.currentStage === "storyboard") {
        say(intent.reply || "Reworking the storyboard…", "status");
        return {
          project: p,
          job: { action: "regenerate", instruction: intent.instruction },
        };
      }
      p = await runStage(p, provider, intent.instruction);
      say(intent.reply || "Updated.");
      return { project: p, job: null };
    }
    case "regenerate_panel":
    case "edit_panel":
    case "lock_panel": {
      const panel = p.storyboard?.panels[(intent.panelIndex ?? 1) - 1];
      if (!panel) {
        say("Which frame? Give me a panel number.");
        return { project: p, job: null };
      }
      const map = {
        regenerate_panel: "regenerate-panel",
        edit_panel: "edit-panel",
        lock_panel: "lock-panel",
      } as const;
      say(intent.reply || "On it…", "status");
      return {
        project: p,
        job: {
          action: map[intent.action],
          panelId: panel.id,
          instruction: intent.instruction,
        },
      };
    }
    case "regenerate_concept": {
      const concept = p.concepts?.[(intent.conceptIndex ?? 1) - 1];
      if (!concept) {
        say("Which concept — 1, 2 or 3?");
        return { project: p, job: null };
      }
      say(intent.reply || "Reworking that concept…", "status");
      return {
        project: p,
        job: {
          action: "regenerate-concept",
          conceptId: concept.id,
          instruction: intent.instruction,
        },
      };
    }
    case "regenerate_beat": {
      const beat = p.script?.beats[(intent.beatIndex ?? 1) - 1];
      if (!beat) {
        say("Which beat? Give me a beat number.");
        return { project: p, job: null };
      }
      say(intent.reply || "Rewriting that beat…", "status");
      return {
        project: p,
        job: {
          action: "regenerate-beat",
          beatIndex: beat.index,
          instruction: intent.instruction,
        },
      };
    }
    case "regenerate_character": {
      const character =
        p.referenceSet?.characters[(intent.characterIndex ?? 1) - 1];
      if (!character) {
        say("Which character?");
        return { project: p, job: null };
      }
      say(intent.reply || "Recasting that character…", "status");
      return {
        project: p,
        job: {
          action: "regenerate-character",
          characterId: character.id,
          instruction: intent.instruction,
        },
      };
    }
    case "change_brief": {
      if (intent.needsConfirm && hasFrames) {
        say(
          intent.reply ||
            "That would redraw the existing frames — say 'yes, redraw' to go ahead.",
        );
        return { project: p, job: null };
      }
      p = applyBriefChange(p, intent.briefField, intent.briefValue);
      p = await runStage({ ...p, currentStage: "script" }, provider);
      p = { ...p, currentStage: "script" };
      say(intent.reply || "Updated.");
      return { project: p, job: null };
    }
    default: {
      say(intent.reply || "Got it.");
      return { project: p, job: null };
    }
  }
}
