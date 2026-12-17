import { describe, expect, it } from "vitest";
import {
  recordMissed,
  dueItems,
  applyReviewOutcome,
  addDays,
  cleanQueue,
  cleanServed,
  mergeQueues,
  servedToday,
  incrementServed,
  remainingToday,
  INTERVALS,
  MAX_QUEUE_SIZE,
  type ReviewEntry,
} from "./review";
import type { GameId } from "./lib";

const entry = (game: GameId, itemId: string, stage = 0, due = "2027-01-02", missedOn = "2027-01-01"): ReviewEntry => ({
  game, itemId, stage, due, missedOn,
});

describe("recordMissed", () => {
  it("adds a new miss at stage 0 due tomorrow", () => {
    const queue = recordMissed([], [{ game: "diagnosis", itemId: "d01" }], "2027-01-01");
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ game: "diagnosis", itemId: "d01", stage: 0, due: "2027-01-02", missedOn: "2027-01-01" });
  });

  it("resets an existing entry to stage 0 due tomorrow on re-miss", () => {
    const existing = [entry("diagnosis", "d01", 2, "2027-01-10", "2026-12-20")];
    const queue = recordMissed(existing, [{ game: "diagnosis", itemId: "d01" }], "2027-01-05");
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ stage: 0, due: "2027-01-06", missedOn: "2027-01-05" });
  });

  it("does not duplicate when recording the same item twice in one call", () => {
    const queue = recordMissed([], [
      { game: "trivia", itemId: "t01" },
      { game: "trivia", itemId: "t01" },
    ], "2027-01-01");
    expect(queue).toHaveLength(1);
  });
});

describe("dueItems", () => {
  it("returns entries due on or before today, ordered by due then missedOn", () => {
    const queue = [
      entry("trivia", "t02", 0, "2027-01-03", "2027-01-01"),
      entry("diagnosis", "d01", 0, "2027-01-02", "2027-01-02"),
      entry("trivia", "t01", 0, "2027-01-02", "2027-01-01"),
      entry("diagnosis", "d02", 0, "2027-01-05", "2027-01-04"),
    ];
    const due = dueItems(queue, "2027-01-03");
    expect(due.map((e) => e.itemId)).toEqual(["t01", "d01", "t02"]);
  });

  it("excludes items due in the future", () => {
    const queue = [entry("diagnosis", "d01", 0, "2027-01-05", "2027-01-01")];
    expect(dueItems(queue, "2027-01-04")).toHaveLength(0);
  });

  it("includes items due exactly today", () => {
    const queue = [entry("diagnosis", "d01", 0, "2027-01-03", "2027-01-01")];
    expect(dueItems(queue, "2027-01-03")).toHaveLength(1);
  });
});

describe("applyReviewOutcome", () => {
  it("advances stage on correct answer", () => {
    const e = entry("diagnosis", "d01", 0, "2027-01-02", "2027-01-01");
    const result = applyReviewOutcome([e], e, true, "2027-01-02");
    expect(result).toHaveLength(1);
    expect(result[0].stage).toBe(1);
    expect(result[0].due).toBe(addDays("2027-01-02", INTERVALS[1]));
  });

  it("walks through the entire interval table", () => {
    let queue = [entry("diagnosis", "d01", 0, "2027-01-02", "2027-01-01")];
    let today = "2027-01-02";
    // Stage 0 -> 1 (due +3)
    queue = applyReviewOutcome(queue, queue[0], true, today);
    expect(queue[0].stage).toBe(1);
    expect(queue[0].due).toBe(addDays(today, 3));
    today = queue[0].due;
    // Stage 1 -> 2 (due +7)
    queue = applyReviewOutcome(queue, queue[0], true, today);
    expect(queue[0].stage).toBe(2);
    expect(queue[0].due).toBe(addDays(today, 7));
    today = queue[0].due;
    // Stage 2 -> 3 (due +30)
    queue = applyReviewOutcome(queue, queue[0], true, today);
    expect(queue[0].stage).toBe(3);
    expect(queue[0].due).toBe(addDays(today, 30));
    today = queue[0].due;
    // Stage 3 correct -> cleared
    queue = applyReviewOutcome(queue, queue[0], true, today);
    expect(queue).toHaveLength(0);
  });

  it("resets to stage 0 due tomorrow on wrong answer", () => {
    const e = entry("diagnosis", "d01", 2, "2027-01-15", "2027-01-01");
    const result = applyReviewOutcome([e], e, false, "2027-01-15");
    expect(result).toHaveLength(1);
    expect(result[0].stage).toBe(0);
    expect(result[0].due).toBe("2027-01-16");
    expect(result[0].missedOn).toBe("2027-01-15");
  });
});

describe("daily allowance", () => {
  it("counts served today", () => {
    expect(servedToday({}, "2027-01-01")).toBe(0);
    const after = incrementServed({}, "2027-01-01");
    expect(servedToday(after, "2027-01-01")).toBe(1);
  });

  it("free limit is 5 per day", () => {
    expect(remainingToday({}, "2027-01-01", false)).toBe(5);
    const served = { "2027-01-01": 3 };
    expect(remainingToday(served, "2027-01-01", false)).toBe(2);
    expect(remainingToday({ "2027-01-01": 5 }, "2027-01-01", false)).toBe(0);
  });

  it("Pro gets unlimited", () => {
    expect(remainingToday({ "2027-01-01": 100 }, "2027-01-01", true)).toBe(Infinity);
  });
});

describe("(game, itemId) keying", () => {
  it("treats the same itemId in two games as two entries", () => {
    const queue = recordMissed([], [
      { game: "diagnosis", itemId: "d01" },
      { game: "trivia", itemId: "d01" },
    ], "2027-01-01");
    expect(queue).toHaveLength(2);
    expect(queue.find((e) => e.game === "diagnosis")).toBeDefined();
    expect(queue.find((e) => e.game === "trivia")).toBeDefined();
  });
});

describe("cleanQueue", () => {
  it("keeps good entries and drops bad shapes", () => {
    const good = { game: "diagnosis", itemId: "d01", stage: 0, due: "2027-01-02", missedOn: "2027-01-01" };
    const badGame = { game: "medle", itemId: "m01", stage: 0, due: "2027-01-02", missedOn: "2027-01-01" };
    const badDate = { game: "trivia", itemId: "t01", stage: 0, due: "not-a-date", missedOn: "2027-01-01" };
    const badStage = { game: "trivia", itemId: "t02", stage: 5, due: "2027-01-02", missedOn: "2027-01-01" };
    const noId = { game: "diagnosis", stage: 0, due: "2027-01-02", missedOn: "2027-01-01" };
    const result = cleanQueue([good, badGame, badDate, badStage, noId, null, 42, "string"]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject(good);
  });

  it("returns empty for non-array input", () => {
    expect(cleanQueue(undefined)).toEqual([]);
    expect(cleanQueue(null)).toEqual([]);
    expect(cleanQueue("hello")).toEqual([]);
  });

  it("caps at MAX_QUEUE_SIZE, dropping oldest missedOn first", () => {
    const big = Array.from({ length: MAX_QUEUE_SIZE + 10 }, (_, i) => ({
      game: "diagnosis",
      itemId: "d" + String(i).padStart(4, "0"),
      stage: 0,
      due: "2027-06-01",
      missedOn: addDays("2027-01-01", i),
    }));
    const result = cleanQueue(big);
    expect(result).toHaveLength(MAX_QUEUE_SIZE);
    // The first 10 (oldest missedOn) are dropped.
    expect(result[0].itemId).toBe("d0010");
  });
});

describe("cleanServed", () => {
  it("keeps today's count and drops stale keys", () => {
    const result = cleanServed({ "2027-01-01": 3, "2026-12-31": 5 }, "2027-01-01");
    expect(result).toEqual({ "2027-01-01": 3 });
  });

  it("returns empty for non-object input", () => {
    expect(cleanServed(undefined, "2027-01-01")).toEqual({});
    expect(cleanServed(null, "2027-01-01")).toEqual({});
    expect(cleanServed("hello", "2027-01-01")).toEqual({});
    expect(cleanServed([], "2027-01-01")).toEqual({});
  });

  it("drops non-integer or non-positive counts", () => {
    expect(cleanServed({ "2027-01-01": 0 }, "2027-01-01")).toEqual({});
    expect(cleanServed({ "2027-01-01": -2 }, "2027-01-01")).toEqual({});
    expect(cleanServed({ "2027-01-01": 1.5 }, "2027-01-01")).toEqual({});
    expect(cleanServed({ "2027-01-01": "three" }, "2027-01-01")).toEqual({});
  });

  it("returns empty when today has no entry", () => {
    expect(cleanServed({ "2026-12-31": 4 }, "2027-01-01")).toEqual({});
  });
});

describe("mergeQueues", () => {
  it("unions by (game, itemId), keeping the entry further along", () => {
    const local = [entry("diagnosis", "d01", 1, "2027-01-10", "2027-01-01")];
    const remote = [
      entry("diagnosis", "d01", 2, "2027-01-15", "2027-01-01"),
      entry("trivia", "t01", 0, "2027-01-03", "2027-01-02"),
    ];
    const merged = mergeQueues(local, remote);
    expect(merged).toHaveLength(2);
    const d01 = merged.find((e) => e.game === "diagnosis" && e.itemId === "d01")!;
    expect(d01.stage).toBe(2); // remote was further along
  });

  it("on same stage, keeps later due", () => {
    const local = [entry("diagnosis", "d01", 1, "2027-01-10", "2027-01-01")];
    const remote = [entry("diagnosis", "d01", 1, "2027-01-12", "2027-01-01")];
    expect(mergeQueues(local, remote)[0].due).toBe("2027-01-12");
  });

  it("on same stage and due, keeps later missedOn", () => {
    const local = [entry("diagnosis", "d01", 1, "2027-01-10", "2027-01-01")];
    const remote = [entry("diagnosis", "d01", 1, "2027-01-10", "2027-01-03")];
    expect(mergeQueues(local, remote)[0].missedOn).toBe("2027-01-03");
  });
});

describe("addDays", () => {
  it("adds days correctly across month boundaries", () => {
    expect(addDays("2027-01-30", 3)).toBe("2027-02-02");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
});

describe("session snapshot walkthrough (defect 2 regression)", () => {
  it("walking a snapshotted list of three items visits all three in order", () => {
    // Simulate the session: snapshot the due list, then answer each in order.
    // After each answer the queue mutates (item removed or rescheduled),
    // but the snapshot index simply increments 0 → 1 → 2 → done.
    const today = "2027-01-05";
    const a = entry("diagnosis", "dA", 0, "2027-01-05", "2027-01-01");
    const b = entry("trivia", "tB", 0, "2027-01-04", "2027-01-02");
    const c = entry("diagnosis", "dC", 0, "2027-01-03", "2027-01-03");
    const queue = [a, b, c];

    // Snapshot: due items at mount (sorted by due then missedOn).
    const sessionList = dueItems(queue, today);
    expect(sessionList.map((e) => e.itemId)).toEqual(["dC", "tB", "dA"]);

    // Walk index 0: serve dC, answer correct → dC advances out of due.
    let liveQueue = applyReviewOutcome(queue, sessionList[0], true, today);
    // The live due list shrank, but sessionList[1] is still tB.
    expect(sessionList[1].itemId).toBe("tB");

    // Walk index 1: serve tB, answer wrong → tB resets.
    liveQueue = applyReviewOutcome(liveQueue, sessionList[1], false, today);
    expect(sessionList[2].itemId).toBe("dA");

    // Walk index 2: serve dA, answer correct → dA advances.
    liveQueue = applyReviewOutcome(liveQueue, sessionList[2], true, today);

    // Index 3 is past the end: session complete, all three were served.
    expect(sessionList[3]).toBeUndefined();
    // All three items were visited exactly once.
    expect(sessionList).toHaveLength(3);
  });
});
