import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createWorld, destroyWorld, type World } from "./world";

let w: World;

beforeAll(async () => {
  w = await createWorld();
}, 120_000);

afterAll(async () => {
  if (w) await destroyWorld(w);
}, 120_000);

describe("agency isolation", () => {
  it("staff can read their own agency's clients", async () => {
    const { data, error } = await w.staffA.db
      .from("clients")
      .select("id")
      .eq("org_id", w.orgA.id);

    expect(error).toBeNull();
    expect(data).toHaveLength(2);
  });

  it("staff of another agency see none of them", async () => {
    const { data } = await w.staffB.db
      .from("clients")
      .select("id")
      .eq("org_id", w.orgA.id);

    expect(data).toEqual([]);
  });

  it("a client sees only their own client record", async () => {
    const { data } = await w.client1.db.from("clients").select("id");

    expect(data?.map((c) => c.id)).toEqual([w.clientA1.id]);
  });
});