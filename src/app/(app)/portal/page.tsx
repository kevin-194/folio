import { Suspense } from "react";
import Link from "next/link";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";

async function PortalBody() {
  const supabase = await createServerSupabaseClient();

  // Which clients does this login represent? (RLS: only my own rows)
  const{data:links} = await supabase
   .from ("client_users")
   .select("client_id");

  const clientIds = (links ?? []).map((l) => l.client_id);

  if (clientIds.length === 0) {
    return (
      <p className="text-muted-foreground">
        Nothing has been shared with you yet.
      </p>
    );
  }

  const { data: clients } = await supabase
    .from("clients")
    .select("id, name")
    .in("id", clientIds)
    .order("name");

  const { data: projects } = await supabase
    .from("projects")
    .select("id, name, status, client_id")
    .in("client_id", clientIds)
    .order("created_at", { ascending: false });

  return (
    <div className="flex flex-col gap-8">
      {(clients ?? []).map((client) => {
        const clientProjects = (projects ?? []).filter(
          (p) => p.client_id === client.id
        );

        return (
          <section key={client.id}>
            <h2 className="text-lg font-semibold">{client.name}</h2>

            {clientProjects.length === 0 ? (
              <p className="mt-2 text-muted-foreground">No projects yet.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {clientProjects.map((project) => (
                  <li key={project.id}>
                    <Card>
                      <CardContent className="flex items-center justify-between py-4">
                        <Link
                          className="font-medium underline"
                          href={`/portal/projects/${project.id}`}
                        >
                          {project.name}
                        </Link>
                        <StatusBadge status={project.status} />
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default function PortalPage() {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold">Your projects</h1>
      <p className="text-sm text-muted-foreground">
        Everything your agency has shared with you.
      </p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-24" />}>
          <PortalBody />
        </Suspense>
      </div>
    </main>
  );
}