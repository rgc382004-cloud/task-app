import { useState, useEffect, useCallback, useMemo } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { Subtask } from "@/types/models";

const AI_FUNCTION_ENDPOINT = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/break-task-into-subtasks`;

// Loads and saves the subtasks of one task. Row Level Security on the
// subtasks table makes sure a user only ever sees their own rows.
export function useSubtasks(taskId?: string) {
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const supabase = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
      ),
    []
  );

  const refreshSubtasks = useCallback(async () => {
    if (!taskId) return;
    try {
      const { data, error } = await supabase
        .from("subtasks")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      setSubtasks(data ?? []);
      setError(null);
    } catch (error: any) {
      console.error("Error fetching subtasks:", error);
      setError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, [taskId, supabase]);

  useEffect(() => {
    refreshSubtasks();
  }, [refreshSubtasks]);

  const addSubtask = async (title: string) => {
    if (!taskId || !title.trim()) return;
    const { data, error } = await supabase
      .from("subtasks")
      .insert({ task_id: taskId, title: title.trim() })
      .select()
      .single();
    if (error) throw error;
    setSubtasks((current) => [...current, data]);
  };

  const toggleSubtask = async (id: string, done: boolean) => {
    // Update the screen right away, then save.
    setSubtasks((current) =>
      current.map((s) => (s.id === id ? { ...s, done } : s))
    );
    const { error } = await supabase
      .from("subtasks")
      .update({ done })
      .eq("id", id);
    if (error) {
      setSubtasks((current) =>
        current.map((s) => (s.id === id ? { ...s, done: !done } : s))
      );
      throw error;
    }
  };

  const deleteSubtask = async (id: string) => {
    const { error } = await supabase.from("subtasks").delete().eq("id", id);
    if (error) throw error;
    setSubtasks((current) => current.filter((s) => s.id !== id));
  };

  // Ask the break-task-into-subtasks Edge Function (which calls OpenAI) to
  // suggest subtasks. It saves them and returns the new rows.
  const generateSubtasksWithAI = async () => {
    if (!taskId) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new Error("Please log in again");

    const response = await fetch(AI_FUNCTION_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ task_id: taskId }),
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "Failed to create subtasks with AI");
    }
    setSubtasks((current) => [...current, ...(result as Subtask[])]);
    return result as Subtask[];
  };

  return {
    subtasks,
    generateSubtasksWithAI,
    isLoading,
    error,
    refreshSubtasks,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
  };
}
