import { postComment } from "@/lib/post-comment";
import { Button } from "@/components/ui/button";

type Comment = {
  id: string;
  side: "staff" | "client";
  body: string;
  created_at: string;
};

// Option A: client comments show the client's name, staff comments "Agency team".
// `viewer` is who is looking at the page. Their own messages sit on the right.
export function CommentThread({
  comments,
  clientName,
  viewer,
}: {
  comments: Comment[];
  clientName: string;
  viewer: "staff" | "client";
}) {
  return (
    // Fixed height. flex-col-reverse makes the panel open scrolled to the
    // newest message, with no JavaScript needed.
    <div className="mt-3 flex h-56 flex-col-reverse overflow-y-auto overscroll-contain rounded-2xl bg-[#efeae2] p-4">
      <div className="flex flex-col gap-2">
        {comments.length === 0 && (
          <p className="text-center text-sm text-neutral-600">
            No comments yet. Start the conversation below.
          </p>
        )}

        {comments.map((c) => {
          const isStaff = c.side === "staff";
          const mine = c.side === viewer;

          return (
            <div
              key={c.id}
              className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                mine ? "self-end rounded-br-sm" : "self-start rounded-bl-sm"
              } ${
                isStaff
                  ? "bg-indigo-600 text-white"
                  : "bg-[#d9fdd3] text-neutral-900"
              }`}
            >
              <div
                className={`mb-0.5 text-xs font-semibold ${
                  isStaff ? "text-indigo-200" : "text-emerald-800"
                }`}
              >
                {isStaff ? "Agency team" : clientName}
              </div>
              <p className="whitespace-pre-wrap break-words">{c.body}</p>
              <div
                className={`mt-1 text-right text-[11px] ${
                  isStaff ? "text-indigo-200" : "text-neutral-600"
                }`}
              >
                {c.created_at.slice(0, 10)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CommentForm({
  view,
  orgSlug,
  projectId,
  error,
}: {
  view: "staff" | "client";
  orgSlug?: string;
  projectId: string;
  error?: string;
}) {
  return (
    <form action={postComment} className="mt-3 flex flex-col gap-2">
      <input type="hidden" name="view" value={view} />
      <input type="hidden" name="orgSlug" value={orgSlug ?? ""} />
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex items-end gap-2">
        <textarea
          name="body"
          rows={1}
          maxLength={2000}
          required
          placeholder="Type a message"
          className="max-h-28 flex-1 resize-none overflow-y-auto rounded-2xl border bg-white px-4 py-2 text-sm"
        />
        <Button type="submit" className="rounded-full">
          Send
        </Button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}