import { describe, expect, it } from "vitest";
import { planMigration, type OldData } from "./plan";

function oldData(overrides: Partial<OldData> = {}): OldData {
  return { users: [], items: [], interests: [], ...overrides };
}

describe("planMigration: Categories and Locations", () => {
  it("makes one entry per distinct trimmed value, merging values that differ only by case or spacing", () => {
    const plan = planMigration(
      oldData({
        items: [
          { id: "a", title: "A", category: "Kitchen", location: "Living Room" },
          { id: "b", title: "B", category: " kitchen ", location: "living  room" },
          { id: "c", title: "C", category: "Kitchen", location: "LivingRoom" },
          { id: "d", title: "D", category: "Art", location: "" },
          { id: "e", title: "E" },
        ],
      }),
    );
    expect(plan.categories).toEqual([
      { id: "art", name: "Art" },
      { id: "kitchen", name: "Kitchen" },
    ]);
    expect(plan.locations).toEqual([{ id: "livingroom", name: "Living Room" }]);
  });

  it("points each Item at its entries by ID, or null when it had no value", () => {
    const plan = planMigration(
      oldData({
        items: [
          { id: "a", title: "A", category: "Bedroom Furniture", location: "Garage" },
          { id: "b", title: "B", category: "bedroom furniture" },
        ],
      }),
    );
    const byId = Object.fromEntries(plan.items.map((i) => [i.id, i]));
    expect(byId.a.categoryId).toBe("bedroomfurniture");
    expect(byId.b.categoryId).toBe("bedroomfurniture");
    expect(byId.a.locationId).toBe("garage");
    expect(byId.b.locationId).toBeNull();
  });
});

describe("planMigration: Items", () => {
  it("numbers Items in Title A-Z order and sets the counter to the highest number", () => {
    const plan = planMigration(
      oldData({
        items: [
          { id: "rec1", title: "lamp" },
          { id: "rec2", title: "Armchair" },
          { id: "rec3", title: "Clock" },
        ],
      }),
    );
    const numbers = Object.fromEntries(plan.items.map((i) => [i.id, i.number]));
    expect(numbers).toEqual({ rec2: 1, rec3: 2, rec1: 3 });
    expect(plan.itemCounter).toBe(3);
  });

  it("keeps photos in order, telling Storage objects apart from Airtable fallback URLs", () => {
    const plan = planMigration(
      oldData({
        items: [
          {
            id: "rec1",
            title: "Lamp",
            imageUrl: "https://storage.googleapis.com/moms-mementos.firebasestorage.app/items/rec1/att1_lamp.jpg",
            imageUrls: [
              "https://storage.googleapis.com/moms-mementos.firebasestorage.app/items/rec1/att1_lamp.jpg",
              "https://v5.airtableusercontent.com/v3/u/abc/def/lamp2.jpg",
              "https://storage.googleapis.com/moms-mementos.firebasestorage.app/items/rec1/att3_lamp%20side.jpg",
            ],
          },
        ],
      }),
    );
    const [first, second, third] = plan.items[0].photos;
    expect(first).toEqual({ kind: "storage", oldPath: "items/rec1/att1_lamp.jpg", fileId: "att1_lamp.jpg" });
    expect(second.kind).toBe("download");
    expect(second).toMatchObject({ url: "https://v5.airtableusercontent.com/v3/u/abc/def/lamp2.jpg" });
    expect(second.fileId).toMatch(/^airtable-[a-z0-9]+$/);
    expect(third).toEqual({ kind: "storage", oldPath: "items/rec1/att3_lamp side.jpg", fileId: "att3_lamp side.jpg" });
  });

  it("falls back to imageUrl when there is no imageUrls list, and to no photos at all", () => {
    const plan = planMigration(
      oldData({
        items: [
          { id: "a", title: "A", imageUrl: "https://dl.airtable.com/x.jpg" },
          { id: "b", title: "B", imageUrl: "" },
        ],
      }),
    );
    expect(plan.items[0].photos).toHaveLength(1);
    expect(plan.items[1].photos).toEqual([]);
  });
});

describe("planMigration: Interests", () => {
  const users = [
    { uid: "u1", email: "ann@example.com", displayName: "Ann" },
    { uid: "u2", email: "bob@example.com", displayName: "Bob" },
    { uid: "stranger", email: "x@example.com", displayName: "X" },
  ];
  const items = [{ id: "rec1", title: "Lamp" }, { id: "rec2", title: "Clock" }];

  it("copies Interests to {uid}_{itemId}, keeping createdAt, email and name", () => {
    const createdAt = { seconds: 100 };
    const plan = planMigration(
      oldData({
        users,
        items,
        interests: [
          { id: "old1", userId: "u1", itemId: "rec1", userEmail: "ann@example.com", userName: "Ann", createdAt },
        ],
      }),
    );
    expect(plan.interests).toEqual([
      { id: "u1_rec1", uid: "u1", itemId: "rec1", email: "ann@example.com", displayName: "Ann", createdAt },
    ]);
    expect(plan.orphans).toEqual([]);
  });

  it("leaves out and reports Interests whose Item is gone or whose person was excluded", () => {
    const plan = planMigration(
      oldData({
        users,
        items,
        interests: [
          { id: "old1", userId: "u1", itemId: "deleted", userEmail: "ann@example.com", userName: "Ann" },
          { id: "old2", userId: "stranger", itemId: "rec1", userEmail: "x@example.com", userName: "X" },
          { id: "old3", userId: "u2", itemId: "rec2", userEmail: "bob@example.com", userName: "Bob" },
        ],
      }),
      { exclude: ["stranger"] },
    );
    expect(plan.interests.map((i) => i.id)).toEqual(["u2_rec2"]);
    expect(plan.orphans).toEqual([
      { oldId: "old1", uid: "u1", itemId: "deleted", reason: "deletedItem" },
      { oldId: "old2", uid: "stranger", itemId: "rec1", reason: "excludedPerson" },
    ]);
  });

  it("collapses duplicate Interests to the earliest one and reports the rest", () => {
    const early = { toMillis: () => 1 };
    const late = { toMillis: () => 2 };
    const plan = planMigration(
      oldData({
        users,
        items,
        interests: [
          { id: "dupLate", userId: "u1", itemId: "rec1", createdAt: late },
          { id: "dupEarly", userId: "u1", itemId: "rec1", createdAt: early },
        ],
      }),
    );
    expect(plan.interests).toHaveLength(1);
    expect(plan.interests[0].createdAt).toBe(early);
    expect(plan.orphans).toEqual([{ oldId: "dupLate", uid: "u1", itemId: "rec1", reason: "duplicate" }]);
  });

  it("reports Interests from someone with no users doc instead of inventing a Member", () => {
    const plan = planMigration(
      oldData({ users, items, interests: [{ id: "old1", userId: "ghost", itemId: "rec1" }] }),
    );
    expect(plan.interests).toEqual([]);
    expect(plan.orphans).toEqual([{ oldId: "old1", uid: "ghost", itemId: "rec1", reason: "notAMember" }]);
  });
});

describe("planMigration: Members", () => {
  it("turns every user into a Member, isAdmin becoming estateAdmin, with email and name copied", () => {
    const plan = planMigration(
      oldData({
        users: [
          { uid: "u1", email: "ann@example.com", displayName: "Ann", isAdmin: true },
          { uid: "u2", email: "bob@example.com", displayName: "Bob" },
        ],
      }),
    );
    expect(plan.members).toEqual([
      { uid: "u1", role: "estateAdmin", email: "ann@example.com", displayName: "Ann" },
      { uid: "u2", role: "member", email: "bob@example.com", displayName: "Bob" },
    ]);
  });

  it("leaves out excluded uids and reports them", () => {
    const plan = planMigration(
      oldData({
        users: [
          { uid: "u1", email: "ann@example.com", displayName: "Ann" },
          { uid: "stranger", email: "x@example.com", displayName: "X" },
        ],
      }),
      { exclude: ["stranger"] },
    );
    expect(plan.members.map((m) => m.uid)).toEqual(["u1"]);
    expect(plan.excludedUsers.map((u) => u.uid)).toEqual(["stranger"]);
  });
});
