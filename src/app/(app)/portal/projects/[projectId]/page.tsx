import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { StatusBadge } from "@/components/status-badge";
import { DeliverableStatus } from "@/components/deliverable-status";
import { CommentThread, CommentForm } from "@/components/comments";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatSize } from "@/lib/format-size";
import { reviewDeliverable } from "./actions";

type Params = Promise<{ projectId: string }>;
type SearchParams = Promise<{
  reviewFile?: string;
  reviewError?: string;
  commentError?: string;
}>;

async function ClientProject({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { projectId } = await params;
  const { reviewFile, reviewError, commentError } = await searchParams;

  // A malformed id can't match anything, so stop before asking the database
  if (!z.string().uuid().safeParse(projectId).success) notFound();

  const supabase = await createServerSupabaseClient();

  // RLS returns this project only if it belongs to a client I represent
  const { data: project } = await supabase
    .from("projects")
    .select("id, name, status, client_id")
    .eq("id", projectId)
    .maybeSingle();

  if (!project) notFound();

  const { data: client } = await supabase
    .from("clients")
    .select("name")
    .eq("id", project.client_id)
    .maybeSingle();

  const { data: milestones } = await supabase
    .from("milestones")
    .select("id, title, due_date, is_done")
    .eq("project_id", project.id)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });

  const { data: deliverables } = await supabase
    .from("deliverables")
    .select("id, title, file_name, size_bytes, created_at, status")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false });

  // Each file can be reviewed only once, so this holds at most one answer per file
  const { data: reviews } = await supabase
    .from("deliverable_reviews")
    .select("deliverable_id, comment, created_at")
    .eq("project_id", project.id);

  const reviewByFile = new Map(
    (reviews ?? []).map((r) => [r.deliverable_id, r])
  );

  // RLS lets a client read the comments of their own projects
  const { data: comments } = await supabase
    .from("comments")
    .select("id, side, body, created_at")
    .eq("project_id", project.id)
    .order("created_at", { ascending: true });

  const total = milestones?.length ?? 0;
  const doneCount = (milestones ?? []).filter((m) => m.is_done).length;

  return (
    <>
      <Link href="/portal" className="text-sm text-muted-foreground underline">
        ← Your projects
      </Link>

      <div className="mt-3 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{project.name}</h1>
          <p className="text-sm text-muted-foreground">{client?.name ?? ""}</p>
        </div>
        <StatusBadge status={project.status} />
      </div>

      <h2 className="mt-8 text-lg font-semibold">
        Milestones{" "}
        <span className="text-sm font-normal text-muted-foreground">
          {doneCount}/{total} done
        </span>
      </h2>

      {total === 0 ? (
        <p className="mt-3 text-muted-foreground">
          No milestones have been added yet.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {milestones!.map((m) => (
            <li key={m.id}>
              <Card>
                <CardContent className="flex items-center justify-between py-3">
                  <div className="flex flex-col">
                    <span
                      className={
                        m.is_done ? "line-through text-muted-foreground" : ""
                      }
                    >
                      {m.title}
                    </span>
                    {m.due_date && (
                      <span className="text-xs text-muted-foreground">
                        Due {m.due_date}
                      </span>
                    )}
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {m.is_done ? "Done" : "In progress"}
                  </span>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-10 text-lg font-semibold">Files</h2>

      {!deliverables || deliverables.length === 0 ? (
        <p className="mt-2 text-muted-foreground">
          No files have been shared yet.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {deliverables.map((d) => {
            const review = reviewByFile.get(d.id);
            const message = reviewFile === d.id ? reviewError : undefined;

            return (
              <li key={d.id}>
                <Card>
                  <CardContent className="flex flex-col gap-3 py-3">
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col">
                        <span className="font-medium">{d.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {d.file_name} · {formatSize(d.size_bytes)} ·{" "}
                          {d.created_at.slice(0, 10)}
                        </span>
                      </div>
                      <a className="text-sm underline" href={`/files/${d.id}`}>
                        Download
                      </a>
                    </div>

                    <DeliverableStatus
                      status={d.status}
                      viewer="client"
                      decidedOn={review?.created_at.slice(0, 10)}
                    />

                    {d.status === "pending" ? (
                      <form
                        action={reviewDeliverable}
                        className="flex flex-col gap-2"
                      >
                        <input
                          type="hidden"
                          name="projectId"
                          value={project.id}
                        />
                        <input type="hidden" name="deliverableId" value={d.id} />
                        <textarea
                          name="comment"
                          rows={2}
                          maxLength={1000}
                          placeholder="Comment (required if you request changes)"
                          className="rounded-md border bg-transparent px-3 py-2 text-sm"
                        />
                        {message && (
                          <p className="text-sm text-red-600">{message}</p>
                        )}
                        <div className="flex gap-2">
                          <Button
                            type="submit"
                            name="decision"
                            value="approved"
                            size="sm"
                          >
                            Approve
                          </Button>
                          <Button
                            type="submit"
                            name="decision"
                            value="changes_requested"
                            variant="outline"
                            size="sm"
                          >
                            Request changes
                          </Button>
                        </div>
                      </form>
                    ) : review?.comment ? (
                      <p className="text-sm text-muted-foreground">
                        Your comment: {review.comment}
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-10 text-lg font-semibold">Comments</h2>
      <CommentThread
  comments={comments ?? []}
  clientName={client?.name ?? "The client"}
  viewer="client"
/>
      <CommentForm view="client" projectId={project.id} error={commentError} />
    </>
  );
}

export default function ClientProjectPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <Suspense fallback={<div className="h-24" />}>
        <ClientProject params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}