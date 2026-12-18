"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRemember } from "@/components/kit/store";

/** The one setting that makes ByteKit store anything you type. Off by default. */
export function RememberToggle() {
  const [remember, setRemember] = useRemember();
  const id = useId();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex shrink-0 items-center gap-2 rounded-lg border bg-card px-3 py-2">
          <Switch id={id} checked={remember} onCheckedChange={setRemember} aria-describedby={`${id}-hint`} />
          <Label htmlFor={id} className="text-sm font-normal">
            Remember input
          </Label>
          <span id={`${id}-hint`} className="sr-only">
            When on, what you type into the tools is saved in this browser so it is still there next time. Secrets and keys are never saved. Switching it off deletes everything that was saved.
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        {remember
          ? "On: inputs are saved in this browser only. Keys and secrets are never saved. Switch off to delete what was saved."
          : "Off: nothing you type is stored. Switch on to keep inputs in this browser between visits."}
      </TooltipContent>
    </Tooltip>
  );
}
