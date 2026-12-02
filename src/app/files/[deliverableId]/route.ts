import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ deliverableId: string }> }
) {
  const { deliverableId } = await params;

  if (!z.string().uuid().safeParse(deliverableId).success) {
    return new NextResponse("Not found", { status: 404 });
  }

  const supabase = await createServerSupabaseClient();

  // RLS decides: staff see their org's files, clients see their own projects'
  const { data: deliverable } = await supabase
    .from("deliverables")
    .select("storage_path, file_name")
    .eq("id", deliverableId)
    .maybeSingle();

  if (!deliverable) {
    return new NextResponse("Not found", { status: 404 });
  }

  // A link that works for 60 seconds, and saves the file under its original name
  const { data, error } = await supabase.storage
    .from("deliverables")
    .createSignedUrl(deliverable.storage_path, 60, {
      download: deliverable.file_name,
    });

  if (error || !data) {
    console.error("Could not sign URL:", error);
    return new NextResponse("Not found", { status: 404 });
  }

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "no-store");
  return response;
}