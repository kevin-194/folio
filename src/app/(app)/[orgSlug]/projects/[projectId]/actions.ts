"use server";

import { set, z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { randomUUID } from "node:crypto";
const addSchema = z.object({
  orgSlug: z.string().min(1),
  projectId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(120, "Title must be 120 characters or fewer"),
  dueDate: z.union([
    z.literal(""),
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date"),
  ]),
});

export async function addMilestone(formData: FormData) {
  const orgSlug = String(formData.get("orgSlug") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const pageUrl = `/${encodeURIComponent(orgSlug)}/projects/${encodeURIComponent(projectId)}`;

  const parsed = addSchema.safeParse({
    orgSlug,
    projectId,
    title: formData.get("title"),
    dueDate: String(formData.get("dueDate") ?? ""),
  });

  if (!parsed.success) {
    redirect(
      `${pageUrl}?error=${encodeURIComponent(parsed.error.issues[0].message)}`
    );
  }

  const supabase = await createServerSupabaseClient();

  const { data: org } = await supabase
    .from("organizations")
    .select("id")
    .eq("slug", parsed.data.orgSlug)
    .maybeSingle();

  if (!org) redirect("/");

  const { error } = await supabase.from("milestones").insert({
    org_id: org.id,
    project_id: parsed.data.projectId,
    title: parsed.data.title,
    due_date: parsed.data.dueDate || null,
  });

  if (error) {
    const message =
      error.code === "23503"
        ? "That project doesn't belong to this organization"
        : error.message;
    redirect(`${pageUrl}?error=${encodeURIComponent(message)}`);
  }

  revalidatePath(pageUrl);
  redirect(pageUrl);
}

const toggleSchema = z.object({
  orgSlug: z.string().min(1),
  projectId: z.string().uuid(),
  milestoneId: z.string().uuid(),
  done: z.enum(["true", "false"]),
});

export async function toggleMilestone(formData: FormData) {
  const parsed = toggleSchema.safeParse({
    orgSlug: String(formData.get("orgSlug") ?? ""),
    projectId: String(formData.get("projectId") ?? ""),
    milestoneId: String(formData.get("milestoneId") ?? ""),
    done: String(formData.get("done") ?? ""),
  });

  if (!parsed.success) redirect("/");

  const pageUrl = `/${encodeURIComponent(parsed.data.orgSlug)}/projects/${parsed.data.projectId}`;
  const supabase = await createServerSupabaseClient();

  // RLS decides whether this user may update this milestone
  const { error } = await supabase
    .from("milestones")
    .update({ is_done: parsed.data.done === "true" })
    .eq("id", parsed.data.milestoneId);

  if (error) {
    redirect(`${pageUrl}?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath(pageUrl);
  redirect(pageUrl);
}
const MAX_BYTES=10 * 1024 * 1024;
const ALLOWED_TYPES=new Set([
"application/pdf",
"image/png",
  "image/jpeg",
  "image/webp",
  "application/zip",
  "text/plain",


]);

const uploadSchema = z.object({
  orgSlug: z.string().min(1),
  projectId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(120, "Title must be 120 characters or fewer"),
});

// Declared as returning `never`, so TypeScript knows nothing runs after it
function uploadFail(pageUrl: string, message: string): never {
  redirect(`${pageUrl}?uploadError=${encodeURIComponent(message)}`);
}

export async function uploadDeliverable(formData: FormData) {
  const orgSlug = String(formData.get("orgSlug") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const pageUrl = `/${encodeURIComponent(orgSlug)}/projects/${encodeURIComponent(projectId)}`;

  const parsed = uploadSchema.safeParse({
    orgSlug,
    projectId,
    title: formData.get("title"),
  });
  if (!parsed.success) uploadFail(pageUrl, parsed.error.issues[0].message);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    uploadFail(pageUrl, "Choose a file to upload");
  }
  if (file.size > MAX_BYTES) {
    uploadFail(pageUrl, "That file is larger than 10 MB");
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    uploadFail(pageUrl, "Use a PDF, PNG, JPG, WebP, ZIP or TXT file");
  }

  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: org } = await supabase
    .from("organizations")
    .select("id")
    .eq("slug", parsed.data.orgSlug)
    .maybeSingle();
  if (!org) redirect("/");

  // The project must belong to this organization
  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", parsed.data.projectId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!project) uploadFail(pageUrl, "Project not found");

  // Keep only a short, safe extension from the original name
  const dot = file.name.lastIndexOf(".");
  const extension =
    dot > 0
      ? file.name
          .slice(dot + 1)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
          .slice(0, 8)
      : "";

  const storagePath = `${org.id}/${project.id}/${randomUUID()}${
    extension ? `.${extension}` : ""
  }`;

  const { error: storageError } = await supabase.storage
    .from("deliverables")
    .upload(storagePath, file, { contentType: file.type, upsert: false });

  if (storageError) {
    console.error("Upload failed:", storageError);
    uploadFail(pageUrl, "Upload failed. Please try again.");
  }

  const { error: insertError } = await supabase.from("deliverables").insert({
    org_id: org.id,
    project_id: project.id,
    title: parsed.data.title,
    file_name: file.name.slice(0, 200),
    storage_path: storagePath,
    mime_type: file.type,
    size_bytes: file.size,
    uploaded_by: user.id,
  });

  if (insertError) {
    console.error("Saving deliverable failed:", insertError);
    // Don't leave a file behind that nothing points to
    await supabase.storage.from("deliverables").remove([storagePath]);
    uploadFail(pageUrl, "Could not save the file details. Please try again.");
  }

  revalidatePath(pageUrl);
  redirect(pageUrl);
}