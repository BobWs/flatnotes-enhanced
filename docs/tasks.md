# Tasks notes

A tasks note is a normal Markdown note that Flatnotes-Enhanced shows as a task list: a progress bar, priority and due-date chips, clickable checkboxes and an **Edit tasks** window. It stays plain Markdown, so any other app can read it.

## Create one

- **New Note > Tasks note** starts a note with the right header, or
- on a note that already has task lines, press **Tasks** in the note toolbar (press it again to make it a normal note), or
- add this to the top of any note:

```markdown
---
type: tasks
---
```

Tags or `#pin` lines above the header are fine. The header is hidden in the rendered note, in previews and on shared notes.

## Write tasks

```markdown
# Work
- [ ] Write report !high due:2027-01-15 #work
  - [x] Collect figures
  Text on the next line stays with its task
- [/] Review contract
- [-] Cancelled idea
- [>] Deferred to next quarter

## Personal
- [ ] Book flights !low
1. [ ] Ordered lists work too
```

| Part | Meaning |
|---|---|
| `# Heading` | A group. Groups can be collapsed and show `done/total`. |
| Indented task | A subtask (spaces or tabs, any width). |
| `[ ]` `[/]` `[x]` `[-]` `[>]` | Open, In progress, Done, Cancelled, Deferred. |
| `!high` `!med` `!low` | Priority. |
| `due:2027-01-15` | Due date (YYYY-MM-DD). Open tasks past their date show in red. In the rendered note it is shown in your Date Format setting. |
| `#tag` | Stays in the text, so the tag system finds it. |

Everything else (paragraphs, code blocks, blank lines) is kept exactly as written.

## In the rendered note

- Click a checkbox or status icon: open, in progress and deferred tasks become done; done and cancelled tasks become open. The change is saved at once. If the note was changed somewhere else in the meantime, the usual conflict dialog appears and nothing is overwritten.
- **Add a task** (field under the bar): type the task, press Enter. `!high` and `due:2027-01-15` work in the text. The selector in front of the field picks where it goes: the end of the note, or the end of a group (above that group's sub-groups). The choice is remembered per note.
- **Shift+click** a checkbox or status icon (on a touch screen: hold it for half a second) to move a task to its next status: open, in progress, done, cancelled, deferred.
- Each heading shows `done/total` for its group (sub-groups included) and a ▾ button that collapses the group. A heading indented under a task belongs to that task and is not a group; write sub-groups with the heading at the start of the line.
- **Notes** (the **i** button after a task's chips): opens a one-line field under the task. Enter adds the text as a note under the task, below its existing notes and above its subtasks; Escape or a second click on the button closes the field. One line per Enter. Text that would start a list, heading, quote, table, code block or rule gets a backslash in front, so a note never turns into a task. To change or remove a note, edit the note in the markdown editor.
- Lines under a task (its notes) are shown in a softer colour than the task line. The colour is the theme's text colour softened towards its background, with a contrast of at least 4.5:1 in every theme.
- **Filter** (row under the field): status, priority and due date (overdue, today, next 7 days, no date). A task stays visible while one of its subtasks matches. Remembered per note; **Clear filter** resets it.
- **Hide done** hides finished tasks (a finished task that still has an open subtask stays). The choice is remembered per note in this browser.
- The progress bar counts done tasks out of all tasks except cancelled ones.
- Shared notes and previews show the list read-only: no field, no note button, no status changes. Collapsing groups, Hide done and the filter still work there.

## Edit tasks

Add, delete, move (Alt+Up/Down, buttons or drag), indent (Tab / Shift+Tab), groups (add, ungroup, delete), status, priority, due date, **Sort group** (open first, then due date, then priority), Hide done, Undo / Redo. Paste a list to add many tasks at once. **Ctrl+Enter** saves, **Esc** asks before discarding changes.

The window only rewrites tasks you changed. If the note changed while the window was open, it refuses to save instead of overwriting.

## My tasks page

*Menu > My tasks* shows the tasks of all your tasks notes in one place. Archived and trashed notes are left out; move a note back and it returns.

- **By note**: a card per note with its name (a link), progress, groups, subtasks, notes under tasks and the priority and due-date chips.
- **By due date**: one list ordered by due date (no date last), then priority, then note. Each row names its note and group.
- **Filter** by status, priority and due date, as in a note. **Hide done** is on by default; *Show done* brings finished and cancelled tasks back. The layout and the filter are remembered in this browser.
- **Work on tasks**: click the status symbol to tick or untick; Shift+click (on a touch screen: hold it) for the next status; the **i** button adds a note under the task; the form on top adds a task to the note and group you choose.
- Every change is saved to the note the task comes from. If that note was changed elsewhere in the meantime, nothing is written over it: a message is shown and the list is reloaded.
- Task text is shown as plain text here (for example `**bold**` appears as typed). Open the note to see it formatted.

## Good to know

- Task lines inside code blocks and block quotes are not tasks.
- A task's text is one line; line breaks are turned into a space when you edit it in the window.
- Normal notes are unchanged: their checkboxes still toggle in edit mode only.
