import { describe, it, expect } from "vitest";
import { cardContent, classicCard } from "./scorecard";
import { illustration } from "./storyArt";
import { events } from "../table/events";

describe("Share receipts", () => {
  it("keeps all fifteen clue counts without sharing the solution", () => {
    const marks = [1, 1, 2, 3, 3, 3, 4, 5, 5, 6, 6, 6, 6, 6, 6];
    expect(cardContent(classicCard(marks, 19, true)).copy).toBe(
      "Chrondle Classic #19\n15 guesses · 6 clues\nClues per guess\n" +
        marks.join(" ") +
        "\nhttps://www.chrondle.app/archive/puzzle/19",
    );
  });
  it("makes a lossless compact key for long games", () => {
    const counts = [1, 1, 2, 2, 2, ...Array(200).fill(6)];
    expect(classicCard(counts).detail).toBe("Clues × guesses\n1×2  2×3  6×200");
  });
  it("keeps the room link on invitations only", () => {
    const table = { mode: "Table" as const, summary: "Together", detail: "2 players" };
    expect(cardContent({ ...table, invite: "TEST" }).url).toBe(
      "https://www.chrondle.app/table?room=TEST",
    );
    expect(cardContent(table).url).toBe("https://www.chrondle.app/table");
  });
  it("links directly back to past Order editions", () => {
    expect(
      cardContent({ mode: "Order", number: 12, archive: true, summary: "3 of 5", detail: "" }).url,
    ).toBe("https://www.chrondle.app/archive/order/12");
  });
});
describe("Event illustrations", () => {
  it("gives every Table event its own print", () => {
    const plates = events.map(({ story }) => illustration(story));
    expect(plates.every((p) => !p.includes("data:image"))).toBe(true);
    expect(new Set(plates).size).toBe(events.length);
  });
  it("gives two unknown stories on the same subject distinct stable compositions", () => {
    const a = "A team climbs a mountain.";
    const b = "A second team climbs a mountain.";
    expect(illustration(a)).toBe(illustration(" " + a));
    expect(illustration(a)).not.toBe(illustration(b));
    expect(illustration(a)).not.toContain(a);
  });
});
