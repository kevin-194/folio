import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatSize } from "@/lib/format-size";

type Params = Promise<{ projectId: string }>;

async function ClientProject({ params }: { params: Params }) {
  const { projectId } = await params;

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
     .select("id, title, file_name, size_bytes, created_at")
     .eq("project_id", project.id)
     .order("created_at", { ascending: false });

  const total = milestones?.length ?? 0;
  const doneCount = (milestones ?? []).filter((m) => m.is_done).length;

  return (
    <>
      <Link
        href="/portal"
        className="text-sm text-muted-foreground underline"
      >
        ← Your projects
      </Link>

      <div className="mt-3 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            {client?.name ?? ""}
          </p>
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
    {deliverables.map((d) => (
      <li key={d.id}>
        <Card>
          <CardContent className="flex items-center justify-between py-3">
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
          </CardContent>
        </Card>
      </li>
    ))}
  </ul>
)}
    </>
  );
}

export default function ClientProjectPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <Suspense fallback={<div className="h-24" />}>
        <ClientProject params={params} />
      </Suspense>
    </main>
  );
}