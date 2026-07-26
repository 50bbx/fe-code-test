"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { Survey } from "@/types/survey";
import { NavPending } from "@/components/nav-pending";
import { Pencil, Share2, Trash2, ListChecks } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ShareDialog } from "@/components/share-dialog";

interface SurveyCardProps {
  survey: Survey;
  onDelete: (id: string) => void;
}

export function SurveyCard({ survey, onDelete }: SurveyCardProps) {
  const [shareOpen, setShareOpen] = useState(false);
  const isPublished = survey.status === "published";

  return (
    <Card className="p-6">
      <h2 className="text-xl font-semibold mb-2">{survey.draft.title || "Untitled survey"}</h2>
      <p className="text-muted-foreground mb-4">{survey.draft.description}</p>
      <div className="flex gap-2 flex-wrap">
        <Button variant="outline" size="sm" asChild>
          <Link href={`/edit/${survey.id}`}>
            <Pencil className="h-4 w-4 mr-2" />
            Edit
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
            <Share2 className="h-4 w-4 mr-2" />
            Share link
          </Button>
        )}
        <Button variant="outline" size="sm" asChild>
          <Link href={`/survey/${survey.id}/responses`}>
            <ListChecks className="h-4 w-4 mr-2" />
            Responses
            <NavPending />
          </Link>
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm">
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete the survey and all its
                data.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => onDelete(survey.id)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <ShareDialog surveyId={survey.id} open={shareOpen} onOpenChange={setShareOpen} />
    </Card>
  );
}
