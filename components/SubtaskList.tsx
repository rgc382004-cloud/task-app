import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useSubtasks } from "@/hooks/useSubtasks";
import { useToast } from "@/components/hooks/use-toast";

interface SubtaskListProps {
  taskId: string;
}

// The checklist of subtasks shown on a task's page.
const SubtaskList = ({ taskId }: SubtaskListProps) => {
  const {
    subtasks,
    isLoading,
    error,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    generateSubtasksWithAI,
  } = useSubtasks(taskId);
  const { toast } = useToast();
  const [newTitle, setNewTitle] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = async () => {
    try {
      setIsGenerating(true);
      const added = await generateSubtasksWithAI();
      toast({
        title: "✨ Subtasks Added",
        description: `The AI added ${added?.length ?? 0} subtasks`,
      });
    } catch (error) {
      showError("AI could not create subtasks", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const showError = (title: string, error: any) =>
    toast({
      title: `❌ ${title}`,
      description: error?.message || "Something went wrong",
      variant: "destructive",
    });

  const handleAdd = async () => {
    try {
      await addSubtask(newTitle);
      setNewTitle("");
    } catch (error) {
      showError("Could not add subtask", error);
    }
  };

  const doneCount = subtasks.filter((s) => s.done).length;

  return (
    <section aria-label="Subtasks" className="grid w-full gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label>
          Subtasks
          {subtasks.length > 0 && ` (${doneCount}/${subtasks.length} done)`}
        </Label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleGenerate}
          disabled={isGenerating}
        >
          {isGenerating ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-1 h-4 w-4" />
          )}
          {isGenerating ? "Thinking..." : "Break into subtasks with AI"}
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading subtasks...</p>
      ) : error ? (
        <p className="text-sm text-gray-700">{error}</p>
      ) : subtasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No subtasks yet.</p>
      ) : (
        <ul className="space-y-1">
          {subtasks.map((subtask) => (
            <li key={subtask.id} className="flex items-center gap-2">
              <Checkbox
                id={`subtask-${subtask.id}`}
                checked={subtask.done}
                onCheckedChange={(checked) =>
                  toggleSubtask(subtask.id, checked as boolean).catch((e) =>
                    showError("Could not update subtask", e)
                  )
                }
              />
              <label
                htmlFor={`subtask-${subtask.id}`}
                className={`flex-1 text-sm ${
                  subtask.done ? "line-through text-muted-foreground" : ""
                }`}
              >
                {subtask.title}
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() =>
                  deleteSubtask(subtask.id).catch((e) =>
                    showError("Could not delete subtask", e)
                  )
                }
              >
                <Trash2 className="h-4 w-4" />
                <span className="sr-only">Delete subtask</span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <Input
          placeholder="Add a subtask"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the subtask instead of submitting the task form.
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={handleAdd}>
          <Plus className="mr-1 h-4 w-4" />
          Add
        </Button>
      </div>
    </section>
  );
};

export default SubtaskList;
