"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { NavPending } from "@/components/nav-pending";
import { ShareDialog } from "@/components/share-dialog";
import { displayTitle, unpublishedEditCount } from "@/lib/dashboard";
import { pluralize, relativeTime } from "@/lib/format";
import type { Survey } from "@/types/survey";

export function SurveyCard({
  survey,
  responseCount,
  onDelete,
}: {
  survey: Survey;
  responseCount: number;
  onDelete: (id: string) => void;
}) {
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isPublished = survey.status === "published";
  const pending = unpublishedEditCount(survey);
  const title = displayTitle(survey);

  return (
    <div className="flex flex-col gap-4 rounded-lg bg-card p-6 shadow-xs transition-shadow hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isPublished ? (
            <span className="rounded-full bg-primary/20 px-3 py-1 text-xs text-primary">Live</span>
          ) : (
            <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">
              Draft
            </span>
          )}
          {pending > 0 && (
            <span className="flex items-center gap-1.5 text-[11px] text-primary">
              <span className="h-1 w-1 rounded-full bg-primary" />
              {pluralize(pending, "unpublished edit")}
            </span>
          )}
        </div>
        <span className="text-[11px] whitespace-nowrap text-muted-foreground">
          Edited {relativeTime(survey.updatedAt)}
        </span>
      </div>

      {/* The card body is the way into the builder. */}
      <Link href={`/edit/${survey.id}`} className="block outline-hidden focus-visible:underline">
        <h3 className="mb-2 text-[19px] font-medium text-pretty">{title}</h3>
        <p className="line-clamp-2 text-[13px] leading-normal text-muted-foreground">
          {survey.draft.description || "No description yet."}
        </p>
      </Link>

      <div className="flex items-baseline gap-6 pt-2">
        <Figure value={responseCount} label="Responses" />
        <Figure value={survey.draft.questions.length} label="Questions" />
      </div>

      {/* mt-auto pins the divider + actions to the card bottom so rows of
          cards line up regardless of title length. */}
      <div className="mt-auto h-px bg-linear-to-r from-transparent via-border to-transparent" />

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" asChild>
          <Link href={`/edit/${survey.id}`}>
            Edit
            <NavPending />
          </Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/survey/${survey.id}/responses`}>
            Results
            <NavPending />
          </Link>
        </Button>
        {/* A draft has no link worth sharing yet. */}
        {isPublished && (
          <Button
            variant="ghost"
            size="sm"
            className="text-primary"
            onClick={() => setShareOpen(true)}
          >
            Share link
          </Button>
        )}
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-muted-foreground hover:text-destructive"
          title="Delete survey"
          aria-label={`Delete ${title}`}
          onClick={() => setConfirmOpen(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      <ShareDialog surveyId={survey.id} open={shareOpen} onOpenChange={setShareOpen} />

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this survey?</AlertDialogTitle>
            {/* One expression, not interleaved text: SWC drops the leading
                space of a multi-line JSX text chunk after an expression. */}
            <AlertDialogDescription>
              {`“${title}” and ${pluralize(responseCount, "response")} will be removed. This can't be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => onDelete(survey.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete survey
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="font-heading text-[22px] leading-none">{value}</div>
      <div className="mt-[3px] text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
        {label}
      </div>
    </div>
  );
}
