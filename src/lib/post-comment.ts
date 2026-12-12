"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The messages our database function can raise. Only these are shown to people.
const SAFE_MESSAGES = new Set([
  "Please write a comment",
  "Comment must be 2000 characters or fewer",
  "Project not found",
]);

// We build the return address ourselves from checked pieces. We never accept a
// full address from the form, which would allow an open redirect.
function pageUrlFor(view: string, orgSlug: string, projectId: string) {
  if (view === "client") return `/portal/projects/${projectId}`;
  if (SLUG.test(orgSlug)) return `/${orgSlug}/projects/${projectId}`;
  return "/";
}

function commentFail(pageUrl: string, message: string): never {
  redirect(`${pageUrl}?commentError=${encodeURIComponent(message)}`);
}

export async function postComment(formData: FormData) {
  const view = String(formData.get("view") ?? "");
  const orgSlug = String(formData.get("orgSlug") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const body = String(formData.get("body") ?? "");
  
  if (!z.string().uuid().safeParse(projectId).success) redirect("/");

  const pageUrl = pageUrlFor(view, orgSlug, projectId);

  if (body.length > 2000) {
    commentFail(pageUrl, "Comment must be 2000 characters or fewer");
  }

  const supabase = await createServerSupabaseClient();

  // The kitchen. It checks everything and decides the side itself.
  const { error } = await supabase.rpc("post_comment", {
    target_project: projectId,
    comment_body: body,
  });

  if (error) {
    console.error("Posting comment failed:", error);
    commentFail(
      pageUrl,
      SAFE_MESSAGES.has(error.message)
        ? error.message
        : "Something went wrong. Please try again."
    );
  }

  revalidatePath(pageUrl);
  redirect(pageUrl);
}