# Save a project's threads

Siddh asked for the threads worked on in every Claude project, finished or still open, to show on Stack's Today page, and approved saving their titles and times on this private branch. Each project can only read its own threads, so each one saves its own.

Change only the `threads-data` branch, and only the folder `threads/<your project id>/`. Never touch main, another branch or a pull request. Titles and times only: never save message text. Leave out threads about private personal matters, and don't mention in the file or commit that you left any out. If a title has a student's or child's name, write "student" in its place. That one change overrides "copy titles exactly" below.

Times are America/Toronto. A day runs from 4 AM to 4 AM. TO is the date of (now minus 4 hours). FROM is TO minus 2 days.

1. Clone the branch: `rm -rf /tmp/td && git clone -q --single-branch -b threads-data https://github.com/LimitlessSiddh/stack.git /tmp/td`
2. Call `list_threads` (limit 100, follow `next_cursor`). Keep threads with `resolved` true whose `resolved_at` is between FROM 4 AM and the day after TO 4 AM. Also keep every thread that is not resolved and whose `last_activity_at` is after FROM 4 AM: those may still be open. Leave out any thread titled "Save finished threads".
3. Skip a finished thread when a file here already has the same id with the same `resolvedAt`.
4. For each one left, call `read_thread` (limit 100, follow the cursor while `has_more` is true). Collect `created_at` of every message Siddh wrote, and of every Claude message that is plain text or a JSON body with `"kind":"status"`. Leave out anything after `resolved_at`. Drop a thread that isn't resolved when Siddh wrote nothing in it from FROM 4 AM on: automatic check-ins aren't work.
5. Write `threads/<your project id>/<TO>.json`:

   ```json
   {
     "v": 1,
     "project": "<short project name>",
     "projectId": "<chan_... id>",
     "from": "<FROM>",
     "to": "<TO>",
     "readAt": "<now, ISO UTC>",
     "threads": [
       { "id": "cmsg_...", "title": "...", "startedAt": "<created_at>", "resolvedAt": "<resolved_at>", "times": ["<ISO>"] }
     ]
   }
   ```

   A thread that isn't resolved gets `"resolvedAt": null` and `"open": true`. Leave `open` out of finished ones.

   If the file exists, keep its threads, replace one with the same id, and keep the earlier `from`. Write it even when there are none, with an empty list. Copy ids, titles and times exactly. Never guess a time: use null.

6. Check every id, title and time against `list_threads` again, and that the file parses.
7. Commit as `Siddh Patel <165231660+LimitlessSiddh@users.noreply.github.com>` with the one-line message `Threads up to <TO>` and push to `threads-data`. No co-author line, session link or other credit. If the push is rejected, `git pull --rebase` and push again.

Run nightly at 12:45 AM Toronto in a new thread named "Save finished threads", and resolve that thread when it worked. Running it twice adds nothing.
