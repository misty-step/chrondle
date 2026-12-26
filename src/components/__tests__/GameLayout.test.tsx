import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { GameLayout, type GameLayoutProps } from "../GameLayout";
import { analytics } from "@/lib/analytics";

const commits = vi.hoisted(() => ({ latest: Promise.resolve<boolean | void>(false) }));
const report = vi.hoisted(() => vi.fn());
vi.mock("@/observability/reporter", () => ({ captureClientException: report }));

vi.mock("@/lib/analytics", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/analytics")>();
  return { ...original, analytics: { track: vi.fn() } };
});

vi.mock("@/components/GameInstructions", () => ({
  GameInstructions: () => <div data-testid="game-instructions">Game Instructions</div>,
}));

vi.mock("@/components/game/RangeInput", () => ({
  RangeInput: ({
    disabled,
    onCommit,
    value,
    onChange,
  }: {
    disabled: boolean;
    onCommit: (payload: { start: number; end: number; hintsUsed: number }) => Promise<boolean>;
    value?: [number, number];
    onChange?: (range: [number, number]) => void;
    minYear?: number;
    maxYear?: number;
    className?: string;
    hintsUsed?: number;
    isOneGuessMode?: boolean;
  }) => (
    <div data-testid="range-input-container">
      <input
        aria-label="Start year"
        disabled={disabled}
        value={value?.[0] ?? 0}
        onChange={(e) => {
          const newValue = parseInt(e.target.value);
          if (onChange && value) {
            onChange([newValue, value[1]]);
          }
        }}
      />
      <input
        aria-label="End year"
        disabled={disabled}
        value={value?.[1] ?? 0}
        onChange={(e) => {
          const newValue = parseInt(e.target.value);
          if (onChange && value) {
            onChange([value[0], newValue]);
          }
        }}
      />
      <button
        data-testid="range-input"
        data-disabled={String(disabled)}
        onClick={() => {
          commits.latest = onCommit({ start: 1900, end: 1950, hintsUsed: 0 });
        }}
      >
        Range Input
      </button>
    </div>
  ),
}));

vi.mock("@/components/game/HintIndicator", () => ({
  HintIndicator: () => <div data-testid="hint-indicator">Hint Indicator</div>,
}));

vi.mock("@/components/modals/GameComplete", () => ({
  GameComplete: () => <div data-testid="game-complete">Game Complete</div>,
}));

vi.mock("@/components/magicui/confetti", () => ({
  Confetti: () => <div data-testid="confetti">Confetti</div>,
  ConfettiRef: {},
}));

vi.mock("@/lib/propValidation", () => ({
  validateGameLayoutProps: vi.fn(),
}));

// KeepPlaying pulls live today-state (Convex/Clerk providers); GameLayout's
// contract is only that it mounts on completion.
vi.mock("@/components/KeepPlaying", () => ({
  KeepPlaying: () => <div data-testid="keep-playing">Keep Playing</div>,
}));

vi.mock("@/hooks/useStreak", () => ({
  useStreak: () => ({ streakData: { currentStreak: 0 } }),
}));

describe("GameLayout", () => {
  const mockOnRangeCommit = vi.fn();

  const createDefaultProps = (): GameLayoutProps => ({
    draftId: "test-legacy",
    gameState: {
      puzzle: {
        year: 1969,
        events: ["Event 1", "Event 2", "Event 3", "Event 4", "Event 5", "Event 6"],
      },
      guesses: [],
      ranges: [],
      isGameOver: false,
      totalScore: 0,
    },
    isGameComplete: false,
    hasWon: false,
    isLoading: false,
    error: null,
    onRangeCommit: mockOnRangeCommit,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("test-legacy", JSON.stringify({ key: "test-legacy" }));
  });

  describe("required props", () => {
    it("renders primary sections", async () => {
      const props = createDefaultProps();
      render(<GameLayout {...props} />);
      fireEvent.click(screen.getByText("Resume saved range"));

      expect(screen.getByTestId("game-instructions")).toBeTruthy();
      // RangeInput loads through a next/dynamic boundary (shared chunk), so it
      // resolves asynchronously in the test environment.
      expect(await screen.findByTestId("range-input")).toBeTruthy();
      expect(screen.getByTestId("hint-indicator")).toBeTruthy();
    });

    it("renders when puzzle missing", () => {
      const props = createDefaultProps();
      props.gameState.puzzle = null;

      render(<GameLayout {...props} />);
      expect(screen.queryByLabelText(/start year/i)).toBeNull();
      expect(screen.queryByLabelText("Year")).toBeNull();
    });
  });

  describe("range input behavior", () => {
    it.each([true, false])(
      "emits successful story events only for accepted=%s",
      async (accepted) => {
        mockOnRangeCommit.mockResolvedValueOnce(accepted);
        render(<GameLayout {...createDefaultProps()} />);
        fireEvent.click(screen.getByText("Resume saved range"));
        fireEvent.click(await screen.findByTestId("range-input"));
        await waitFor(() => expect(mockOnRangeCommit).toHaveBeenCalled());
        if (accepted) {
          await waitFor(() =>
            expect(analytics.track).toHaveBeenCalledWith("guess_submitted", { mode: "classic" }),
          );
          expect(analytics.track).toHaveBeenCalledWith("game_completed", {
            mode: "classic",
            guessCount: 1,
            won: false,
          });
        } else {
          expect(analytics.track).not.toHaveBeenCalled();
        }
      },
    );

    it.each(["guess_submitted", "game_completed"])(
      "preserves accepted outcome when %s analytics throws",
      async (eventToFail) => {
        mockOnRangeCommit.mockResolvedValueOnce(true);
        vi.mocked(analytics.track).mockImplementation((event) => {
          if (event === eventToFail) throw new Error("private analytics payload");
        });
        report.mockImplementationOnce(() => {
          throw new Error("reporting unavailable");
        });
        render(<GameLayout {...createDefaultProps()} />);
        fireEvent.click(screen.getByText("Resume saved range"));
        fireEvent.click(await screen.findByTestId("range-input"));
        await expect(commits.latest).resolves.toBe(true);
        expect(mockOnRangeCommit).toHaveBeenCalledTimes(1);
        expect(report).toHaveBeenCalledWith(expect.any(Error), {
          tags: { source: "classic_submission", action: "submitRange", stage: "analytics" },
        });
        vi.mocked(analytics.track).mockReset();
      },
    );

    it("does not emit completion analytics when a completed game is restored", () => {
      const props = createDefaultProps();
      props.isGameComplete = true;
      const view = render(<GameLayout {...props} />);
      view.rerender(<GameLayout {...props} />);
      view.unmount();
      render(<GameLayout {...props} />);
      expect(
        vi.mocked(analytics.track).mock.calls.filter(([event]) => event === "game_completed"),
      ).toEqual([]);
    });

    it("hides range input when game complete", () => {
      const props = createDefaultProps();
      props.isGameComplete = true;

      render(<GameLayout {...props} />);

      // RangeInput should not be rendered when game is complete
      expect(screen.queryByLabelText(/start year/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/end year/i)).not.toBeInTheDocument();
    });

    it("disables inputs while loading", () => {
      const props = createDefaultProps();
      props.isLoading = true;

      render(<GameLayout {...props} />);

      expect(screen.queryByLabelText(/start year/i)).toBeNull();
      expect(screen.queryByLabelText("Year")).toBeNull();
    });

    it("invokes commit callback", () => {
      const props = createDefaultProps();
      render(<GameLayout {...props} />);
      fireEvent.click(screen.getByText("Resume saved range"));

      fireEvent.click(screen.getByTestId("range-input"));
      expect(mockOnRangeCommit).toHaveBeenCalledWith({ start: 1900, end: 1950, hintsUsed: 0 });
    });

    it("passes total guessCount from Closer to onRangeCommit on multi-guess and first-guess wins", async () => {
      mockOnRangeCommit.mockResolvedValue(true);
      const props = createDefaultProps();
      props.draftId = "test-closer-two-guess";
      localStorage.removeItem("test-closer-two-guess.closer");

      const { unmount } = render(<GameLayout {...props} />);
      const yearInput = screen.getByLabelText("Year");
      fireEvent.change(yearInput, { target: { value: "1900" } });
      fireEvent.click(screen.getByRole("button", { name: "Guess" }));
      fireEvent.change(yearInput, { target: { value: "1969" } });
      fireEvent.click(screen.getByRole("button", { name: "Guess" }));

      await waitFor(() =>
        expect(mockOnRangeCommit).toHaveBeenCalledWith({
          start: 1969,
          end: 1969,
          hintsUsed: 0,
          guessCount: 2,
        }),
      );
      unmount();
      localStorage.removeItem("test-closer-two-guess.closer");

      mockOnRangeCommit.mockClear();
      const firstGuessProps = createDefaultProps();
      firstGuessProps.draftId = "test-closer-one-guess";
      localStorage.removeItem("test-closer-one-guess.closer");
      render(<GameLayout {...firstGuessProps} />);
      fireEvent.change(screen.getByLabelText("Year"), { target: { value: "1969" } });
      fireEvent.click(screen.getByRole("button", { name: "Guess" }));

      await waitFor(() =>
        expect(mockOnRangeCommit).toHaveBeenCalledWith({
          start: 1969,
          end: 1969,
          hintsUsed: 0,
          guessCount: 1,
        }),
      );
      localStorage.removeItem("test-closer-one-guess.closer");
    });

    it("moves focus to the results summary once the game transitions to complete", async () => {
      const props = createDefaultProps();
      const { rerender } = render(<GameLayout {...props} />);

      // Not focused while still active.
      expect(screen.queryByTestId("results-focus-anchor")).not.toBeInTheDocument();

      rerender(<GameLayout {...props} isGameComplete />);

      await waitFor(() => {
        expect(screen.getByTestId("results-focus-anchor")).toHaveFocus();
      });
    });

    it("does not steal focus on initial mount when already complete", () => {
      const props = createDefaultProps();
      props.isGameComplete = true;

      render(<GameLayout {...props} />);

      expect(screen.getByTestId("results-focus-anchor")).not.toHaveFocus();
    });
  });

  describe("optional props", () => {
    it("renders header/footer", () => {
      const props = createDefaultProps();
      props.headerContent = <div data-testid="header">Header</div>;
      props.footerContent = <div data-testid="footer">Footer</div>;

      render(<GameLayout {...props} />);
      expect(screen.getByTestId("header")).toBeTruthy();
      expect(screen.getByTestId("footer")).toBeTruthy();
    });

    it("renders confetti when ref provided", () => {
      const props = createDefaultProps();
      props.confettiRef = { current: null };

      render(<GameLayout {...props} />);
      expect(screen.getByTestId("confetti")).toBeTruthy();
    });
  });

  describe("game complete state", () => {
    it("opens a saved API win in Classic without submitting again or replacing a draft", () => {
      const props = createDefaultProps();
      props.draftId = "api-win";
      const draft = JSON.stringify({ version: 1, misses: [{ year: 1800, clue: 0 }] });
      localStorage.setItem("api-win.closer", draft);
      props.gameState.guessCount = 2;
      props.gameState.ranges = [
        { start: -44, end: -44, hintsUsed: 1, score: 0, timestamp: 1 },
        { start: 1969, end: 1969, hintsUsed: 2, score: 70, timestamp: 2 },
      ];
      const view = render(<GameLayout {...props} />);
      view.rerender(<GameLayout {...props} isGameComplete hasWon />);
      expect(screen.getByText("2 guesses")).toBeInTheDocument();
      const rows = screen.getByRole("list", { name: "Your guesses" }).children;
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveTextContent(/3 clues.*1969 AD.*Correct/);
      expect(rows[1]).toHaveTextContent(/2 clues.*44 BC.*Later/);
      expect(screen.queryByTestId("game-complete")).toBeNull();
      expect(mockOnRangeCommit).not.toHaveBeenCalled();
      expect(localStorage.getItem("api-win.closer")).toBe(draft);
      localStorage.removeItem("api-win.closer");
    });

    it.each([undefined, 2])(
      "does not invent a first-guess win from one range with count %s",
      (guessCount) => {
        const props = createDefaultProps();
        props.gameState.guessCount = guessCount;
        props.gameState.ranges = [
          { start: 1969, end: 1969, hintsUsed: 0, score: 100, timestamp: 1 },
        ];
        render(<GameLayout {...props} isGameComplete hasWon />);
        expect(screen.getByTestId("game-complete")).toBeInTheDocument();
        expect(screen.queryByText("1 guess")).toBeNull();
      },
    );

    it("renders summary panel and hides current hint", () => {
      const props = createDefaultProps();
      props.isGameComplete = true;

      render(<GameLayout {...props} />);
      expect(screen.getByTestId("game-complete")).toBeTruthy();
      expect(screen.queryByTestId("current-hint")).toBeNull();
    });
  });

  describe("type safety", () => {
    it("accepts full props object", () => {
      const props: GameLayoutProps = {
        gameState: {
          puzzle: { year: 1969, events: ["E1", "E2", "E3", "E4", "E5", "E6"] },
          guesses: [1970, 1968],
          ranges: [
            { start: 1960, end: 1970, hintsUsed: 0, score: 30, timestamp: 1 },
            { start: 1940, end: 1950, hintsUsed: 1, score: 15, timestamp: 2 },
          ],
          isGameOver: false,
          totalScore: 45,
        },
        isGameComplete: false,
        hasWon: false,
        isLoading: false,
        error: null,
        onRangeCommit: () => {},
        headerContent: <div>Header</div>,
        footerContent: <div>Footer</div>,
        confettiRef: { current: null },
      };

      render(<GameLayout {...props} />);
      expect(screen.getByTestId("game-instructions")).toBeTruthy();
    });
  });
});
