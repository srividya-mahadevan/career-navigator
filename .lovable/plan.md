## Goal

Add a "Clear Feed" button to the Job Feed page that deletes all rows from the `jobs` table, with a confirmation step to prevent accidental wipes.

## Changes

### `src/pages/JobFeed.tsx`

1. **Add a "Clear Feed" button** in the header next to the existing "Scan for Jobs" button.
   - Style: `variant="outline"` with a `Trash2` icon (lucide-react), so it's visually secondary to the primary scan action.
   - Disabled while clearing or when there are no jobs.

2. **Wrap it in an AlertDialog** (shadcn) for confirmation:
   - Title: "Clear all jobs?"
   - Description: "This permanently deletes all N jobs from your feed. This cannot be undone."
   - Cancel + destructive Confirm buttons.

3. **Handler logic**:
   - Call `supabase.from("jobs").delete().neq("id", "00000000-0000-0000-0000-000000000000")` (Supabase requires a filter on delete; this matches all rows).
   - On success: toast "Feed cleared", then `load()` to refresh local state.
   - On error: toast the error message.
   - Use a `clearing` state to disable the button and show a spinner.

### No backend / schema changes

- The existing public RLS policy on `jobs` already permits delete.
- No edge function needed — this is a direct client query.

## Verification

1. Open Job Feed, confirm button appears next to "Scan for Jobs".
2. Click it → confirmation dialog appears with the current job count.
3. Confirm → feed empties, "0 new" badge disappears, empty state renders.
4. Cancel path leaves data intact.