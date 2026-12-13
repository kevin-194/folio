import { randomUUID } from "node:crypto";
import { admin, signedInAs } from "./helpers";

const PASSWORD = `Pw-${randomUUID()}`;

function must<T>(
  result: { data: T; error: { message: string } | null },
  what: string
): NonNullable<T> {
  if (result.error || result.data == null) {
    throw new Error(`${what}: ${result.error?.message ?? "no data"}`);
  }
  return result.data as NonNullable<T>;
}

async function makeUser(label: string, run: string) {
  const email = `rls-${run}-${label}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  return { id: data.user.id, email };
}

export async function createWorld() {
  const run = randomUUID().slice(0, 8);

  // Four people: staff at two unrelated agencies, and two clients of agency A
  const a = await makeUser("staff-a", run);
  const b = await makeUser("staff-b", run);
  const c1 = await makeUser("client-1", run);
  const c2 = await makeUser("client-2", run);

  // Two agencies, each with an owner
  const orgA = must(
    await admin.from("organizations").insert({ name: `RLS Test A ${run}`, slug: `rls-a-${run}`, created_by: a.id }).select("id").single(),
    "orgA"
  );
  const orgB = must(
    await admin.from("organizations").insert({ name: `RLS Test B ${run}`, slug: `rls-b-${run}`, created_by: b.id }).select("id").single(),
    "orgB"
  );
  const memberships = await admin.from("memberships").insert([
    { org_id: orgA.id, user_id: a.id, role: "owner" },
    { org_id: orgB.id, user_id: b.id, role: "owner" },
  ]);
  if (memberships.error) throw new Error(`memberships: ${memberships.error.message}`);

  // Agency A has two clients, agency B has one
  const clientA1 = must(await admin.from("clients").insert({ org_id: orgA.id, name: "Client A1" }).select("id").single(), "clientA1");
  const clientA2 = must(await admin.from("clients").insert({ org_id: orgA.id, name: "Client A2" }).select("id").single(), "clientA2");
  const clientB1 = must(await admin.from("clients").insert({ org_id: orgB.id, name: "Client B1" }).select("id").single(), "clientB1");

  // Each client person gets a login link to their own client only
  const links = await admin.from("client_users").insert([
    { client_id: clientA1.id, org_id: orgA.id, user_id: c1.id },
    { client_id: clientA2.id, org_id: orgA.id, user_id: c2.id },
  ]);
  if (links.error) throw new Error(`client_users: ${links.error.message}`);

  // One project per client
  const pA1 = must(await admin.from("projects").insert({ org_id: orgA.id, client_id: clientA1.id, name: "Project A1" }).select("id").single(), "pA1");
  const pA2 = must(await admin.from("projects").insert({ org_id: orgA.id, client_id: clientA2.id, name: "Project A2" }).select("id").single(), "pA2");
  const pB1 = must(await admin.from("projects").insert({ org_id: orgB.id, client_id: clientB1.id, name: "Project B1" }).select("id").single(), "pB1");

  // A milestone in A1's project
  const mA1 = must(
    await admin.from("milestones").insert({ org_id: orgA.id, project_id: pA1.id, title: "Milestone A1" }).select("id").single(),
    "mA1"
  );

  const people = {
    staffA: { ...a, db: await signedInAs(a.email, PASSWORD) },
    staffB: { ...b, db: await signedInAs(b.email, PASSWORD) },
    client1: { ...c1, db: await signedInAs(c1.email, PASSWORD) },
    client2: { ...c2, db: await signedInAs(c2.email, PASSWORD) },
  };

  return { run, orgA, orgB, clientA1, clientA2, clientB1, pA1, pA2, pB1, mA1, ...people };
}

export type World = Awaited<ReturnType<typeof createWorld>>;

export async function destroyWorld(w: World) {
  // Organizations first: deleting them removes clients, projects and everything under them
  await admin.from("organizations").delete().in("id", [w.orgA.id, w.orgB.id]);
  for (const person of [w.staffA, w.staffB, w.client1, w.client2]) {
    await admin.auth.admin.deleteUser(person.id);
  }
}