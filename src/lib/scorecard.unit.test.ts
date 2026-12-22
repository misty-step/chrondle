import { describe, it, expect } from "vitest";
import { cardContent, classicCard } from "./scorecard";
import { editionKey, illustration } from "./storyArt";

describe("Share receipts", () => {
  it("keeps all fifteen clue counts without sharing the solution", () => {
    const marks = [1, 1, 2, 3, 3, 3, 4, 5, 5, 6, 6, 6, 6, 6, 6];
    expect(cardContent(classicCard(marks, 19)).copy).toBe(
      "Chrondle Classic #19\n15 guesses · 6 clues\nClues per guess\n" +
        marks.join(" ") +
        "\nPlay this same puzzle:\nhttps://www.chrondle.app/archive/puzzle/19",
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
    expect(cardContent({ ...table, invite: "TEST" }, "https://staging.example").copy).toContain(
      "https://staging.example/table?room=TEST",
    );
  });
  it("always links to the numbered puzzle, which today’s address would lose at midnight", () => {
    expect(cardContent({ mode: "Order", number: 12, summary: "3 of 5", detail: "" }).url).toBe(
      "https://www.chrondle.app/archive/order/12",
    );
  });
});
describe("Event illustrations", () => {
  it("reuses only an exact, registered print and never draws a fallback", () => {
    const story = "The expedition leaves port.";
    const id = "e046684ba29825293da5";
    const index: Record<string, string> = { [editionKey(1910, story)]: id };
    expect(index[editionKey(1910, " " + story)]).toBe(id);
    expect(illustration(id)).toBe('url("/api/prints/e046684ba29825293da5")');
    expect(illustration(index[editionKey(1911, story)])).toBeUndefined();
    expect(
      illustration(index[editionKey(1910, "A second expedition leaves port.")]),
    ).toBeUndefined();
    expect(illustration("data:image/svg+xml")).toBeUndefined();
  });
});
