import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { admin, anonymous, type Db } from "./helpers";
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

describe("clients see only their own work", () => {
  it("a client sees only their own project", async () => {
    const { data } = await w.client1.db.from("projects").select("id");

    expect(data?.map((p) => p.id)).toEqual([w.pA1.id]);
  });

  it("a client of another client cannot see the milestone", async () => {
    const { data } = await w.client2.db.from("milestones").select("id");

    expect(data).toEqual([]);
  });
});

describe("write attacks on tables", () => {
  // Read the milestone back as the admin, so we see the truth
  async function milestoneIsDone() {
    const { data } = await admin
      .from("milestones")
      .select("is_done")
      .eq("id", w.mA1.id)
      .single();
    return data?.is_done;
  }

  it("a client cannot edit a milestone, even in their own project", async () => {
    await w.client1.db.from("milestones").update({ is_done: true }).eq("id", w.mA1.id);

    expect(await milestoneIsDone()).toBe(false);
  });

  it("staff of another agency cannot edit it", async () => {
    await w.staffB.db.from("milestones").update({ is_done: true }).eq("id", w.mA1.id);

    expect(await milestoneIsDone()).toBe(false);
  });

  it("nobody can insert a comment directly into the table", async () => {
    for (const person of [w.staffA, w.client1]) {
      const { error } = await person.db.from("comments").insert({
        org_id: w.orgA.id,
        project_id: w.pA1.id,
        author_id: person.id,
        side: "staff",
        body: "direct insert",
      });
      expect(error).not.toBeNull();
    }

    const { data } = await admin.from("comments").select("id").eq("body", "direct insert");
    expect(data).toEqual([]);
  });

  it("control: staff of the right agency CAN edit it (proves the setup works)", async () => {
    const { error } = await w.staffA.db
      .from("milestones")
      .update({ is_done: true })
      .eq("id", w.mA1.id);

    expect(error).toBeNull();
    expect(await milestoneIsDone()).toBe(true);

    // put it back
    await admin.from("milestones").update({ is_done: false }).eq("id", w.mA1.id);
  });
});

describe("posting comments", () => {
  async function savedComments(body: string) {
    const { data } = await admin
      .from("comments")
      .select("side, author_id, body")
      .eq("project_id", w.pA1.id)
      .eq("body", body);
    return data ?? [];
  }

  it("a staff post is saved as staff, with the real author", async () => {
    const { error } = await w.staffA.db.rpc("post_comment", {
      target_project: w.pA1.id,
      comment_body: "  Hello from staff  ",
    });

    expect(error).toBeNull();
    expect(await savedComments("Hello from staff")).toEqual([
      { side: "staff", author_id: w.staffA.id, body: "Hello from staff" },
    ]);
  });

  it("a client post is saved as client, with the real author", async () => {
    const { error } = await w.client1.db.rpc("post_comment", {
      target_project: w.pA1.id,
      comment_body: "Hello from the client",
    });

    expect(error).toBeNull();
    expect(await savedComments("Hello from the client")).toEqual([
      { side: "client", author_id: w.client1.id, body: "Hello from the client" },
    ]);
  });

  it("staff of another agency cannot post on the project", async () => {
    const { error } = await w.staffB.db.rpc("post_comment", {
      target_project: w.pA1.id,
      comment_body: "intruder staff",
    });

    expect(error?.message).toBe("Project not found");
    expect(await savedComments("intruder staff")).toEqual([]);
  });

  it("a client of a different client cannot post", async () => {
    const { error } = await w.client2.db.rpc("post_comment", {
      target_project: w.pA1.id,
      comment_body: "intruder client",
    });

    expect(error?.message).toBe("Project not found");
    expect(await savedComments("intruder client")).toEqual([]);
  });

  it("an empty comment is refused", async () => {
    const { error } = await w.staffA.db.rpc("post_comment", {
      target_project: w.pA1.id,
      comment_body: "   ",
    });

    expect(error?.message).toBe("Please write a comment");
  });

  it("only the right people can read the thread", async () => {
    const read = async (db: Db) =>
      (await db.from("comments").select("id").eq("project_id", w.pA1.id)).data ?? [];

    expect((await read(w.staffA.db)).length).toBeGreaterThanOrEqual(2);
    expect((await read(w.client1.db)).length).toBeGreaterThanOrEqual(2);
    expect(await read(w.client2.db)).toEqual([]);
    expect(await read(w.staffB.db)).toEqual([]);
  });
});

describe("file reviews", () => {
  let fileId: string;

  beforeAll(async () => {
    const { data, error } = await admin
      .from("deliverables")
      .insert({
        org_id: w.orgA.id,
        project_id: w.pA1.id,
        title: "Test file",
        file_name: "test.pdf",
        storage_path: `${w.orgA.id}/${w.pA1.id}/test.pdf`,
        mime_type: "application/pdf",
        size_bytes: 1000,
        uploaded_by: w.staffA.id,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`deliverable: ${error?.message}`);
    fileId = data.id;
  });

  async function fileStatus() {
    const { data } = await admin
      .from("deliverables")
      .select("status")
      .eq("id", fileId)
      .single();
    return data?.status;
  }

  it("a client of a different client cannot review the file", async () => {
    const { error } = await w.client2.db.rpc("review_deliverable", {
      target_deliverable: fileId,
      new_decision: "approved",
    });

    expect(error?.message).toBe("File not found");
    expect(await fileStatus()).toBe("pending");
  });

  it("staff cannot review their own file", async () => {
    const { error } = await w.staffA.db.rpc("review_deliverable", {
      target_deliverable: fileId,
      new_decision: "approved",
    });

    expect(error?.message).toBe("File not found");
    expect(await fileStatus()).toBe("pending");
  });

  it("asking for changes needs a reason", async () => {
    const { error } = await w.client1.db.rpc("review_deliverable", {
      target_deliverable: fileId,
      new_decision: "changes_requested",
      review_comment: "",
    });

    expect(error?.message).toBe("Please say what needs to change");
    expect(await fileStatus()).toBe("pending");
  });

  it("control: the right client CAN approve", async () => {
    const { error } = await w.client1.db.rpc("review_deliverable", {
      target_deliverable: fileId,
      new_decision: "approved",
    });

    expect(error).toBeNull();
    expect(await fileStatus()).toBe("approved");
  });

  it("a file cannot be reviewed twice", async () => {
    const { error } = await w.client1.db.rpc("review_deliverable", {
      target_deliverable: fileId,
      new_decision: "changes_requested",
      review_comment: "changed my mind",
    });

    expect(error?.message).toBe("This file has already been reviewed");
    expect(await fileStatus()).toBe("approved");
  });
});

describe("a visitor who is not signed in", () => {
  it("sees no agency data", async () => {
    const anon = anonymous();
    const results = await Promise.all([
      anon.from("clients").select("id"),
      anon.from("projects").select("id"),
      anon.from("milestones").select("id"),
      anon.from("comments").select("id"),
    ]);

    for (const result of results) {
      expect(result.data ?? []).toEqual([]);
    }
  });

  it("cannot post a comment", async () => {
    const { error } = await anonymous().rpc("post_comment", {
      target_project: w.pA1.id,
      comment_body: "from a stranger",
    });

    expect(error).not.toBeNull();
  });
});