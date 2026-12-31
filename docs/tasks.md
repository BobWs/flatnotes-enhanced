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
| `# Heading` | A group. Groups can be collapsed in the Edit tasks window and show `done/total`. |
| Indented task | A subtask (spaces or tabs, any width). |
| `[ ]` `[/]` `[x]` `[-]` `[>]` | Open, In progress, Done, Cancelled, Deferred. |
| `!high` `!med` `!low` | Priority. |
| `due:2027-01-15` | Due date (YYYY-MM-DD). Open tasks past their date show in red. |
| `#tag` | Stays in the text, so the tag system finds it. |

Everything else (paragraphs, code blocks, blank lines) is kept exactly as written.

## In the rendered note

- Click a checkbox or status icon: open, in progress and deferred tasks become done; done and cancelled tasks become open. The change is saved at once. If the note was changed somewhere else in the meantime, the usual conflict dialog appears and nothing is overwritten.
- **Hide done** hides finished tasks (a finished task that still has an open subtask stays). The choice is remembered per note in this browser.
- The progress bar counts done tasks out of all tasks except cancelled ones.
- Shared notes and previews show the list read-only.

## Edit tasks

Add, delete, move (Alt+Up/Down, buttons or drag), indent (Tab / Shift+Tab), groups (add, ungroup, delete), status, priority, due date, **Sort group** (open first, then due date, then priority), Hide done, Undo / Redo. Paste a list to add many tasks at once. **Ctrl+Enter** saves, **Esc** asks before discarding changes.

The window only rewrites tasks you changed. If the note changed while the window was open, it refuses to save instead of overwriting.

## Good to know

- Task lines inside code blocks and block quotes are not tasks.
- A task's text is one line; line breaks are turned into a space when you edit it in the window.
- Normal notes are unchanged: their checkboxes still toggle in edit mode only.
