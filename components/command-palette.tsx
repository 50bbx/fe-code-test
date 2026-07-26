"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { TYPE_OPTIONS } from "@/components/builder/question-card";
import { Shortcut } from "@/components/shortcut";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { getBuilderActions, subscribeToBuilderActions } from "@/lib/builder-actions";
import { SHORTCUTS } from "@/lib/shortcuts";
import { createDraftSurvey, getSurveys } from "@/lib/survey";
import type { Survey } from "@/types/survey";

/**
 * ⌘K from anywhere. Builder-only actions come from the registry the builder populates while it is
 * mounted, so they simply do not exist on other routes.
 */
export function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [surveys, setSurveys] = useState<Survey[]>([]);

  const builder = useSyncExternalStore(subscribeToBuilderActions, getBuilderActions, () => null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) {
        return;
      }
      event.preventDefault();
      setOpen((current) => !current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Storage is only read when the palette opens, so the list is never stale.
  useEffect(() => {
    if (open) {
      setSurveys(getSurveys());
    }
  }, [open, pathname]);

  const run = useCallback((action: () => void) => {
    setOpen(false);
    action();
  }, []);

  const builderState = builder?.state();

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Command palette">
      <CommandInput placeholder="Search surveys and actions…" />
      <CommandList>
        <CommandEmpty>Nothing matches that.</CommandEmpty>

        <CommandGroup heading="Create">
          <CommandItem onSelect={() => run(() => router.push(`/edit/${createDraftSurvey().id}`))}>
            New survey
          </CommandItem>
        </CommandGroup>

        {builder && builderState && (
          <>
            <CommandSeparator />
            <CommandGroup heading="This survey">
              <CommandItem onSelect={() => run(builder.publish)}>
                {builderState.primaryLabel}
                <CommandShortcut>
                  <Shortcut keys={SHORTCUTS.publish} />
                </CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => run(builder.togglePreview)}>
                Toggle Edit / Preview
                <CommandShortcut>
                  <Shortcut keys={SHORTCUTS.togglePreview} />
                </CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={() => run(builder.openResults)}>Open Results</CommandItem>
              {builderState.canShare && (
                <CommandItem onSelect={() => run(builder.copyShareLink)}>
                  Copy share link
                </CommandItem>
              )}
              {builderState.canDiscard && (
                <CommandItem onSelect={() => run(builder.discard)}>
                  Discard draft changes
                </CommandItem>
              )}
            </CommandGroup>

            <CommandSeparator />
            <CommandGroup heading="Add a question">
              {TYPE_OPTIONS.map((option) => (
                <CommandItem
                  key={option.value}
                  onSelect={() => run(() => builder.addQuestion(option.value))}
                >
                  Add question — {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading="Go to">
          <CommandItem onSelect={() => run(() => router.push("/"))}>Dashboard</CommandItem>
          {surveys.map((survey) => (
            <CommandItem
              key={survey.id}
              value={`${survey.draft.title || "Untitled survey"} ${survey.id}`}
              onSelect={() => run(() => router.push(`/edit/${survey.id}`))}
            >
              {survey.draft.title || "Untitled survey"}
              <CommandShortcut>{survey.status === "published" ? "Live" : "Draft"}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
