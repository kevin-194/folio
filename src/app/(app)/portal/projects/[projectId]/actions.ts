"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { reviewEmail } from "@/lib/emails/review";

const schema = z.object({
  projectId: z.string().uuid(),
  deliverableId: z.string().uuid(),
  decision: z.enum(["approved", "changes_requested"]),
  comment: z.string().max(1000, "Comment must be 1000 characters or fewer"),
});

// The messages our database function can raise. Only these are shown to people.
const SAFE_MESSAGES = new Set([
  "Please say what needs to change",
  "This file has already been reviewed",
  "File not found",
  "Comment must be 1000 characters or fewer",
]);

function reviewFail(pageUrl: string, fileId: string, message: string): never {
  redirect(
    `${pageUrl}?reviewFile=${encodeURIComponent(fileId)}&reviewError=${encodeURIComponent(message)}`
  );
}

export async function reviewDeliverable(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const deliverableId = String(formData.get("deliverableId") ?? "");
  const pageUrl = `/portal/projects/${encodeURIComponent(projectId)}`;

  const parsed = schema.safeParse({
    projectId,
    deliverableId,
    decision: String(formData.get("decision") ?? ""),
    comment: String(formData.get("comment") ?? ""),
  });

  if (!parsed.success) {
    reviewFail(pageUrl, deliverableId, parsed.error.issues[0].message);
  }

  const supabase = await createServerSupabaseClient();

  // The kitchen. It makes every real decision.
  const { error } = await supabase.rpc("review_deliverable", {
    target_deliverable: parsed.data.deliverableId,
    new_decision: parsed.data.decision,
    review_comment: parsed.data.comment,
  });

  if (error) {
    console.error("Review failed:", error);
    reviewFail(
      pageUrl,
      parsed.data.deliverableId,
      SAFE_MESSAGES.has(error.message)
        ? error.message
        : "Something went wrong. Please try again."
    );
  }

  // The answer is saved. Now try to tell the agency.
  // A failed email must never undo the answer or show the client an error.
  try {
    const { data: notice } = await supabase.rpc("review_notice_details", {
      target_deliverable: parsed.data.deliverableId,
    });
    const details = notice?.[0];

    if (
      details &&
      details.contact_email &&
      (details.decision === "approved" ||
        details.decision === "changes_requested")
    ) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
      const mail = reviewEmail({
        clientName: details.client_name,
        fileTitle: details.file_title,
        projectName: details.project_name,
        decision: details.decision,
        comment: details.comment,
        link: `${siteUrl}/${encodeURIComponent(details.org_slug)}/projects/${details.project_id}`,
      });
      await sendEmail({ to: details.contact_email, ...mail });
    }
  } catch (emailError) {
    console.error("Review email step failed:", emailError);
  }

  revalidatePath(pageUrl);
  redirect(pageUrl);
}