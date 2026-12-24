# Dayflow — Daily Planner & Routine Tracker

A calm, tactile daily planner and routine tracker built with pure HTML, CSS, and JavaScript. No frameworks, no build step, no account required — everything stays in your browser's `localStorage`.

## Features

- **Time-of-day blocks:** Organize routines cleanly into **Morning**, **Afternoon**, and **Evening** sections with collapsible headers and completion counts.
- **Daily & recurring cadences:** Schedule habits for **Daily**, **Weekdays**, **Weekends**, or **One-off** tasks tied to a specific date.
- **7-day rhythm strip & progress ring:** Browse any day of the week, track completion rings, remaining minutes, and consecutive day streaks.
- **Weekly habit matrix:** Toggle between **Today** and **Week** views to check off recurring routines across the whole week and review consistency rates.
- **Built-in focus timer:** Click the play icon on any routine to open a slim, wall-clock-accurate countdown bar with Pause/Resume, `+5m`, and one-click completion.
- **Drag-and-drop reordering:** Reorder routines within a block or drag them across Morning, Afternoon, and Evening.
- **Filters & light/dark theme:** Filter by category (`Health`, `Focus`, `Mindfulness`, `Home`, `Personal`), hide completed items, and switch between warm paper light mode and deep charcoal dark mode.
- **Data portability:** Export and import your routines and history as JSON anytime, plus Undo toast when deleting items.

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `N` | Focus quick-add bar |
| `T` | Jump to today |
| `1` / `2` | Switch between **Today** and **Week** views |
| `Esc` | Close open modal or menu |

## Running Locally

Open `index.html` directly in your browser, or serve it with any static server:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
