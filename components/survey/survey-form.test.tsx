import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SurveyForm } from "./survey-form";
import { emptyContent } from "@/lib/survey";
import type { SurveyContent } from "@/types/survey";

function content(overrides: Partial<SurveyContent> = {}): SurveyContent {
  return {
    ...emptyContent(),
    title: "Team pulse",
    questions: [
      { id: "q1", type: "text", text: "How are things?", required: true },
      { id: "q2", type: "text", text: "Anything else?", required: false },
    ],
    ...overrides,
  };
}

describe("error timing", () => {
  it("shows no error styling on a fresh load", () => {
    render(<SurveyForm content={content()} />);

    expect(screen.queryByText(/still needs? an answer/)).not.toBeInTheDocument();
    expect(screen.queryByText("This question is required.")).not.toBeInTheDocument();
  });

  it("marks required questions only after a submit attempt", async () => {
    const user = userEvent.setup();
    render(<SurveyForm content={content()} onSubmit={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Submit response" }));

    expect(screen.getByText("1 required question still needs an answer")).toBeInTheDocument();
    expect(screen.getAllByText("This question is required.")).toHaveLength(1);
  });

  it("clears the error once the question is answered", async () => {
    const user = userEvent.setup();
    render(<SurveyForm content={content()} onSubmit={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Submit response" }));

    await user.type(screen.getAllByRole("textbox")[0]!, "Good");

    expect(screen.queryByText("This question is required.")).not.toBeInTheDocument();
  });
});

describe("submitting", () => {
  it("blocks submission while a required question is unanswered", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SurveyForm content={content()} onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Submit response" }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("hands over the answers once every required question is filled", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SurveyForm content={content()} onSubmit={onSubmit} />);

    const [first] = screen.getAllByRole("textbox");
    await user.type(first!, "All good");
    await user.click(screen.getByRole("button", { name: "Submit response" }));

    expect(onSubmit).toHaveBeenCalledWith({ q1: "All good" });
  });

  it("never submits in preview, even with everything answered", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SurveyForm content={content()} preview onSubmit={onSubmit} />);

    const [first] = screen.getAllByRole("textbox");
    await user.type(first!, "All good");
    await user.click(screen.getByRole("button", { name: "Submit (disabled in preview)" }));

    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("empty content", () => {
  it("says there is nothing to preview", () => {
    render(<SurveyForm content={content({ questions: [] })} preview />);

    expect(screen.getByText("Nothing to preview yet")).toBeInTheDocument();
  });
});
