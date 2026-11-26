// Setup type definitions for built-in Supabase Runtime APIs
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import OpenAI from "npm:openai";
import { SUPABASE_PUBLISHABLE_KEY } from "../_shared/supabaseKeys.ts";

// Load environment variables (the same OPENAI_API_KEY secret that
// create-task-with-ai uses).
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

// The OpenAI model that suggests the subtasks.
const OPENAI_MODEL = "gpt-4o-mini";

// Limits on what the AI may save.
const MAX_SUBTASKS = 8;
const MAX_SUBTASK_LENGTH = 200;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Turn the AI's reply into a clean list of subtask titles.
function parseSubtasks(reply: string | null): string[] {
  let items: unknown = [];
  try {
    items = JSON.parse(reply ?? "{}").subtasks;
  } catch {
    return [];
  }
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, MAX_SUBTASK_LENGTH))
    .filter((item) => item.length > 0)
    .slice(0, MAX_SUBTASKS);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    const { task_id } = await req.json();
    if (!task_id) throw new Error("No task_id given");

    console.log("🔄 Breaking task into subtasks with AI...");
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      throw new Error("No authorization header");
    }

    // Supabase client that acts as the logged-in user, so Row Level
    // Security applies to everything below.
    const supabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    const {
      data: { user },
    } = await supabaseClient.auth.getUser();
    if (!user) throw new Error("No user found");

    // Read the task's title and description from the database (not from the
    // browser). Row Level Security only finds the user's own task.
    const { data: task, error: taskError } = await supabaseClient
      .from("tasks")
      .select("task_id, title, description")
      .eq("task_id", task_id)
      .single();
    if (taskError || !task) throw new Error("Task not found");

    // The subtasks the task already has, so the AI doesn't repeat them.
    const { data: existingRows } = await supabaseClient
      .from("subtasks")
      .select("title")
      .eq("task_id", task_id);
    const existing = (existingRows ?? []).map(
      (row: { title: string }) => row.title
    );

    const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

    const prompt = `You help break a task from a to-do list into small, concrete steps.

Task title: "${task.title}"
Task description: "${task.description ?? ""}"
${existing.length > 0 ? `Subtasks it already has: ${existing.join("; ")}\n` : ""}
Rules:
1. Suggest between 3 and ${MAX_SUBTASKS} subtasks that together complete the task.
2. Each subtask is one short action, at most 80 characters, starting with a verb.
3. Do not repeat a subtask the task already has.

Reply in JSON only, like this: {"subtasks": ["First step", "Second step"]}`;

    const completion = await openai.chat.completions.create({
      messages: [{ role: "user", content: prompt }],
      model: OPENAI_MODEL,
      temperature: 0.4,
      max_tokens: 400,
      response_format: { type: "json_object" },
    });

    const titles = parseSubtasks(completion.choices[0].message.content);
    console.log(`✨ AI suggested ${titles.length} subtasks`);
    if (titles.length === 0) throw new Error("The AI did not suggest any subtasks");

    // Save the suggestions into the subtasks table.
    const { data: saved, error: insertError } = await supabaseClient
      .from("subtasks")
      .insert(titles.map((title) => ({ task_id, title, user_id: user.id })))
      .select();
    if (insertError) throw insertError;

    return new Response(JSON.stringify(saved), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    // Errors from Supabase are not always Error objects, but have a message.
    const message = (error as { message?: string })?.message ?? String(error);
    console.error("Error in break-task-into-subtasks:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
