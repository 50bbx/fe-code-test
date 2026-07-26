"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { generateShareableLink } from "@/lib/survey";

/**
 * The honest share dialog: the link is real and origin-based, and the copy says
 * plainly that it only opens in this browser. Nothing here claims cross-device.
 */
export function ShareDialog({
  surveyId,
  open,
  onOpenChange,
}: {
  surveyId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState("");

  // window.location is client-only, so the link is read once the dialog opens.
  useEffect(() => {
    if (open) {
      setLink(generateShareableLink(surveyId));
      setCopied(false);
    }
  }, [open, surveyId]);

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success("Link copied to clipboard");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this survey</DialogTitle>
          <DialogDescription>
            Anyone using this browser can respond, and answers land in your Results tab. Surveys are
            stored locally, so the link won&apos;t open on other devices.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <Input readOnly value={link} aria-label="Share link" className="flex-1 text-xs" />
          <Button onClick={copy} className="whitespace-nowrap">
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>

        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" className="text-primary" asChild>
            <Link href={`/survey/${surveyId}?peek=1`}>Open respondent view</Link>
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
