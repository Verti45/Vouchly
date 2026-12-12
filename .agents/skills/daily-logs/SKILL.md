---
name: daily-logs
description: Write my daily log entry (title, Action Done, Status, Resources) in plain language. Use only when I ask for a daily log or run /daily-logs.
---
# Daily log format

Output the entry in chat. Do not save it to any file unless I ask.

Title: one recommended title, plus two shorter alternatives.

Action Done:

- one bullet per outcome

Status:

Completed, In Progress or Blocked

Resources: N/A, or a list of real links

## Rules

- 2 to 6 bullets. Each is one sentence (two at most), in past tense, in plain
  words a non-developer teammate understands. Say what changed for users or
  the team, not file names, function names or library names.

- Use only facts I gave you or that you can verify from this conversation,
  memory/log.md or the code. Do not invent times, names, counts or reasons.
  If something is missing, ask me or leave it out.

- Never include secrets, tokens, passwords, emails or server IP addresses.

- Status is Completed only when I say it is done or verified. Otherwise use
  In Progress.

- Resources is N/A unless I give you links or documents. Write links as plain
  URLs.

- Keep my wording style: short, direct, no marketing language.

## Example (my format)

Action Done:

- Added a clear "Saving..." indicator on task cards and in the header bar
  while changes are being saved so team members know their updates are being
  recorded.

- Updated the header search bar to search by team member name and show
  matching columns instantly without reloading all tasks on every keystroke.

Status:

Completed

Resources: N/A
