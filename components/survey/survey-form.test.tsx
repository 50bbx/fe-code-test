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

describe("one question at a time", () => {
  const stepped = () =>
    content({
      displayMode: "one-per-page",
      questions: [
        { id: "q1", type: "text", text: "How are things?", required: true },
        { id: "q2", type: "text", text: "Anything else?", required: false },
      ],
    });

  it("shows one question and a position readout", () => {
    render(<SurveyForm content={stepped()} onSubmit={vi.fn()} />);

    expect(screen.getByText("Question 1 of 2")).toBeInTheDocument();
    expect(screen.getByText("How are things?")).toBeInTheDocument();
    expect(screen.queryByText("Anything else?")).not.toBeInTheDocument();
  });

  it("blocks Next on an unanswered required question", async () => {
    const user = userEvent.setup();
    render(<SurveyForm content={stepped()} onSubmit={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /Next question/ }));

    expect(screen.getByText("This question is required.")).toBeInTheDocument();
    expect(screen.getByText("Question 1 of 2")).toBeInTheDocument();
  });

  it("advances once the required question is answered", async () => {
    const user = userEvent.setup();
    render(<SurveyForm content={stepped()} onSubmit={vi.fn()} />);

    await user.type(screen.getByRole("textbox"), "Good");
    await user.click(screen.getByRole("button", { name: /Next question/ }));

    expect(screen.getByText("Question 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit response" })).toBeInTheDocument();
  });

  it("keeps answers when stepping back", async () => {
    const user = userEvent.setup();
    render(<SurveyForm content={stepped()} onSubmit={vi.fn()} />);
    await user.type(screen.getByRole("textbox"), "Good");
    await user.click(screen.getByRole("button", { name: /Next question/ }));

    await user.click(screen.getByRole("button", { name: /Back/ }));

    expect(screen.getByRole("textbox")).toHaveValue("Good");
  });

  it("clears the error state when navigating", async () => {
    const user = userEvent.setup();
    render(<SurveyForm content={stepped()} onSubmit={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: /Next question/ }));
    await user.type(screen.getByRole("textbox"), "Good");
    await user.click(screen.getByRole("button", { name: /Next question/ }));

    await user.click(screen.getByRole("button", { name: /Back/ }));

    expect(screen.queryByText("This question is required.")).not.toBeInTheDocument();
  });

  it("disables Back on the first step", () => {
    render(<SurveyForm content={stepped()} onSubmit={vi.fn()} />);

    expect(screen.getByRole("button", { name: /Back/ })).toBeDisabled();
  });

  it("submits from the last step", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<SurveyForm content={stepped()} onSubmit={onSubmit} />);
    await user.type(screen.getByRole("textbox"), "Good");
    await user.click(screen.getByRole("button", { name: /Next question/ }));

    await user.click(screen.getByRole("button", { name: "Submit response" }));

    expect(onSubmit).toHaveBeenCalledWith({ q1: "Good" });
  });
});

describe("author peek", () => {
  it("only shows the banner when the author opened the live link", () => {
    const { rerender } = render(<SurveyForm content={content()} onSubmit={vi.fn()} />);
    expect(screen.queryByText(/viewing the live respondent link/)).not.toBeInTheDocument();

    rerender(
      <SurveyForm
        content={content()}
        onSubmit={vi.fn()}
        authorPeek={{ exitHref: "/survey/s1/responses" }}
      />,
    );

    expect(screen.getByText(/viewing the live respondent link/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Exit respondent view" })).toHaveAttribute(
      "href",
      "/survey/s1/responses",
    );
  });
});
