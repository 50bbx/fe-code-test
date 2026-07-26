"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { unpublishedEditsLabel } from "@/lib/diff";

/** "Publish these changes?" — the change list is the whole point of the dialog. */
export function UpdateDialog({
  open,
  onOpenChange,
  changes,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  changes: string[];
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Publish these changes?</DialogTitle>
          <DialogDescription>
            Respondents see the new version from the moment you update. Answers already collected
            are kept.
          </DialogDescription>
        </DialogHeader>

        <ul className="flex max-h-60 flex-col gap-2 overflow-auto">
          {changes.map((change) => (
            <li
              key={change}
              className="flex items-baseline gap-3 rounded-sm bg-foreground/5 px-3 py-2 text-[13px]"
            >
              <span className="h-1 w-1 shrink-0 -translate-y-0.5 rounded-full bg-primary" />
              <span>{change}</span>
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep editing
          </Button>
          <Button onClick={onConfirm}>Update live version</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Discard is a draft mutation, so ⌘Z brings it back — the design prototype's
 * "this can't be undone" would have been a lie.
 */
export function DiscardDialog({
  open,
  onOpenChange,
  publishedAgo,
  changeCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  publishedAgo: string;
  changeCount: number;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Discard your draft changes?</DialogTitle>
          <DialogDescription>
            Your draft goes back to the live version published {publishedAgo}.{" "}
            {unpublishedEditsLabel(changeCount)} will be lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep editing
          </Button>
          <Button onClick={onConfirm}>Discard changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
