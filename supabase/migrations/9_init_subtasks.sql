-- Subtasks: smaller steps that belong to one task (a checklist inside a task).
--
-- This migration only ADDS a new table. It does not change any existing table.

create table public.subtasks (
  id uuid default gen_random_uuid() primary key,
  -- The task this subtask belongs to. Deleting the task deletes its subtasks.
  task_id uuid not null references public.tasks (task_id) on delete cascade,
  -- The owner. Defaults to the logged-in user, so the app doesn't have to send it.
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  created_at timestamp with time zone not null default now()
);

-- Row Level Security: each user sees and changes only their own subtasks.
alter table public.subtasks enable row level security;

create policy "Users can read own subtasks"
on public.subtasks for select
using (auth.uid() = user_id);

-- A user may add a subtask only to a task they own.
create policy "Users can add subtasks to own tasks"
on public.subtasks for insert
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.tasks t
    where t.task_id = subtasks.task_id and t.user_id = auth.uid()
  )
);

create policy "Users can update own subtasks"
on public.subtasks for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own subtasks"
on public.subtasks for delete
using (auth.uid() = user_id);

-- List a task's subtasks quickly, oldest first.
create index idx_subtasks_task_created on public.subtasks (task_id, created_at);
