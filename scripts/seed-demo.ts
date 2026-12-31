import { createClient } from "@supabase/supabase-js";
import { date, mime } from "zod";
import { randomUUID } from "node:crypto";
// 1. Read the keys from the env files
const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const rawAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const rawService = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!rawUrl || !rawAnon || !rawService) {
  throw new Error("Missing keys. Run this with: npm run seed");
}

// 2. After the check above, these are plain text
const url: string = rawUrl;
const anonKey: string = rawAnon;
const serviceKey: string = rawService;

// 3. The master connection. It ignores every rule, so use it only to build
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, serviceKey, options);
// Everything this script owns is recognised by these fixed names.
// The reset deletes only things that match them.
const AGENCY_SLUG = "northlight-studio";
const AGENCY_NAME= "Northlight Studio";
const AGENCY_EMAIL = "demo-agency@example.com";
const CLIENT_EMAIL = "demo-client@example.com";
const PASSWORD = "FolioDemo2026!";

// Stops the script, saying which step failed
function check(result: { error: { message: string } | null }, what: string) {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
}
// Like check, but also hands back the row that was created
function ok<T>(
  result: { data: T; error: { message: string } | null },
  what: string
): NonNullable<T> {
  if (result.error || result.data == null) {
    throw new Error(`${what}: ${result.error?.message ?? "no data"}`);
  }
  return result.data as NonNullable<T>;
}
function day(offset:number):string{
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0,10);
  
}

async function reset() {
  // 1. Find the demo agency, if it exists
  const { data: org } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", AGENCY_SLUG)
    .maybeSingle();

  if (org) {
    // 2. Delete its files from storage first
    const { data: files } = await admin
      .from("deliverables")
      .select("storage_path")
      .eq("org_id", org.id);
    const paths = (files ?? []).map((f: { storage_path: string }) => f.storage_path);
    if (paths.length > 0) {
      check(await admin.storage.from("deliverables").remove(paths), "remove demo files");
    }

    // 3. Then delete the agency (this removes its clients, projects and more)
    check(await admin.from("organizations").delete().eq("id", org.id), "delete demo agency");
    console.log("Removed the old demo agency.");
  } else {
    console.log("No old demo agency to remove.");
  }

  // 4. Delete the two demo logins, found by email
  const { data: list, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw new Error(`list users: ${error.message}`);

  for (const user of list.users) {
    if (user.email === AGENCY_EMAIL || user.email === CLIENT_EMAIL) {
      check(await admin.auth.admin.deleteUser(user.id), `delete ${user.email}`);
      console.log(`Removed login ${user.email}.`);
    }
  }
}
async function createUser(email:string): Promise<string> {
  const{data,error} = await admin.auth.admin.createUser({
    email,
    password:PASSWORD,
    email_confirm:true
  });
  if (error || !data.user) throw new Error(`create ${email}: ${error?.message}`);
  return data.user.id;
}
async function main() {
  console.log("Step 1: reset");
  await reset();
  console.log("Reset finished.");

  console.log("Step 2: create the two logins");
  const agencyUserId= await createUser(AGENCY_EMAIL);
  console.log(`Created ${AGENCY_EMAIL}`);
  const clientUserId= await createUser(CLIENT_EMAIL);
  console.log(`Created ${CLIENT_EMAIL}`)
  console.log("Step 3: create the agency, its clients and the client link");

  const org = ok(
    await admin
      .from("organizations")
      .insert({ name: AGENCY_NAME, slug: AGENCY_SLUG, created_by: agencyUserId, contact_email: AGENCY_EMAIL })
      .select("id")
      .single(),
    "create agency"
  );
  console.log(`Created agency ${AGENCY_NAME}`);

  check(
    await admin.from("memberships").insert({ org_id: org.id, user_id: agencyUserId, role: "owner" }),
    "add owner"
  );

  const bakery = ok(
    await admin
      .from("clients")
      .insert({ org_id: org.id, name: "Blue Bakery", email: CLIENT_EMAIL })
      .select("id")
      .single(),
    "create Blue Bakery"
  );
  const gym = ok(
    await admin.from("clients").insert({ org_id: org.id, name: "Harbor Gym" }).select("id").single(),
    "create Harbor Gym"
  );
  console.log("Created clients Blue Bakery and Harbor Gym");

  check(
    await admin
      .from("client_users")
      .insert({ client_id: bakery.id, org_id: org.id, user_id: clientUserId }),
    "link the client login to Blue Bakery"
  );
    console.log("Linked the demo client login to Blue Bakery");
      console.log("Step 4: create projects and milestones");

  const projects = ok(
    await admin
      .from("projects")
      .insert([
        { org_id: org.id, client_id: bakery.id, name: "Website redesign", status: "active" },
        { org_id: org.id, client_id: bakery.id, name: "Brand identity refresh", status: "completed" },
        { org_id: org.id, client_id: gym.id, name: "Class schedule app", status: "draft" },
      ])
      .select("id, name"),
    "create projects"
  );
  console.log("Created 3 projects");

  // Keep each project's id by its name
  const projectId: Record<string, string> = {};
  for (const p of projects as Array<{ id: string; name: string }>) {
    projectId[p.name] = p.id;
  }
  const web = projectId["Website redesign"];
  const brand = projectId["Brand identity refresh"];
  const app = projectId["Class schedule app"];

  check(
    await admin.from("milestones").insert([
      { org_id: org.id, project_id: web, title: "Discovery call", due_date: day(-29), is_done: true },
      { org_id: org.id, project_id: web, title: "Wireframes approved", due_date: day(-21), is_done: true },
      { org_id: org.id, project_id: web, title: "Homepage design", due_date: day(14), is_done: false },
      { org_id: org.id, project_id: web, title: "Launch", due_date: day(28), is_done: false },
      { org_id: org.id, project_id: brand, title: "Logo and colours", due_date: day(-40), is_done: true },
      { org_id: org.id, project_id: brand, title: "Brand guidelines", due_date: day(-32), is_done: true },
      { org_id: org.id, project_id: app, title: "Kickoff", due_date: day(10), is_done: false },
    ]),
    "create milestones"
  );
  console.log("Created 7 milestones");
   console.log("Step 5: upload the demo files");

  async function addFile(
    projectIdValue: string,
    title: string,
    fileName: string,
    text: string
  ): Promise<string> {
    // The path follows the app's pattern: agency / project / random name
    const path = `${org.id}/${projectIdValue}/${randomUUID()}.txt`;
    const contents = Buffer.from(text);

    // 1. Put the file into the private bucket
    check(
      await admin.storage.from("deliverables").upload(path, contents, {
        contentType: "text/plain",
        upsert: false,
      }),
      `upload ${fileName}`
    );

    // 2. Then write the note about it in the table
    const row = ok(
      await admin
        .from("deliverables")
        .insert({
          org_id: org.id,
          project_id: projectIdValue,
          title,
          file_name: fileName,
          storage_path: path,
          mime_type: "text/plain",
          size_bytes: contents.length,
          uploaded_by: agencyUserId,
        })
        .select("id")
        .single(),
      `record ${fileName}`
    );

    return row.id as string;
  }
 const homepageV1 = await addFile(
    web,
    "Homepage design v1",
    "homepage-v1.txt",
    "Homepage design, first draft.\nThis is a demo placeholder file.\n"
  );
  await addFile(
    web,
    "Homepage design v2",
    "homepage-v2.txt",
    "Homepage design, second draft.\nThis is a demo placeholder file.\n"
  );
  const colours = await addFile(
    brand,
    "Brand colours",
    "brand-colours.txt",
    "Primary #4F46E5\nAccent #F26B4F\nNeutral #F4F3EF\n"
  );
  console.log("Uploaded 3 files");
    console.log("Step 6: record the client's answers and the comments");

  const clientDb = createClient(url, anonKey, options);
  check(
    await clientDb.auth.signInWithPassword({ email: CLIENT_EMAIL, password: PASSWORD }),
    "sign in as the demo client"
  );

  const agencyDb = createClient(url, anonKey, options);
  check(
    await agencyDb.auth.signInWithPassword({ email: AGENCY_EMAIL, password: PASSWORD }),
    "sign in as the demo agency owner"
  );
    check(
    await clientDb.rpc("review_deliverable", {
      target_deliverable: homepageV1,
      new_decision: "changes_requested",
      review_comment: "Could the logo be a little bigger?",
    }),
    "request changes on homepage v1"
  );
  check(
    await clientDb.rpc("review_deliverable", {
      target_deliverable: colours,
      new_decision: "approved",
    }),
    "approve brand colours"
  );
  console.log("Recorded 2 client reviews");
  const thread:Array<([typeof clientDb,string])>=[
    [clientDb, "Thanks for the first homepage draft!"],
    [agencyDb, "Glad you like it. Tell us what you would change."],
    [clientDb, "I left a note on the file about the logo."],
    [agencyDb, "Got it. Version 2 is up for your review."],
  ];
  for (const [db, body] of thread) {
    check(
      await db.rpc("post_comment", { target_project: web, comment_body: body }),
      "post a comment"
    );
  }
  console.log("Posted 4 comments");

  console.log("\nDemo ready.");
  console.log(`  Agency login: ${AGENCY_EMAIL}`);
  console.log(`  Client login: ${CLIENT_EMAIL}`);
  console.log(`  Password:     ${PASSWORD}`);
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});