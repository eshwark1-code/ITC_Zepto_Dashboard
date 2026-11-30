"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("comparison-range-daypicker w-fit rounded-xl border bg-card p-3 shadow-sm", className)}
      classNames={{
        months: "relative flex flex-col gap-6 sm:flex-row",
        month: "w-full space-y-4",
        caption: "flex justify-center pt-1 relative items-center",
        caption_label: "text-sm font-medium",
        nav: "absolute top-1 z-10 flex w-full justify-between px-2",
        nav_button: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "h-8 w-8 rounded-full bg-transparent p-0 text-muted-foreground opacity-80 hover:bg-accent hover:text-foreground hover:opacity-100",
        ),
        nav_button_previous: "absolute left-1",
        nav_button_next: "absolute right-1",
        table: "w-full border-collapse space-y-1",
        head_row: "flex",
        head_cell: "w-9 rounded-md text-center text-[0.8rem] font-normal text-muted-foreground",
        row: "mt-2 flex w-full",
        cell: "rdp-cell relative h-9 w-9 p-0 text-center text-sm focus-within:relative focus-within:z-20",
        day: cn(buttonVariants({ variant: "ghost" }), "h-9 w-9 rounded-full p-0 font-normal transition-all hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/70 aria-selected:opacity-100"),
        day_range_start: "rdp-day_range_start rounded-l-full bg-primary text-primary-foreground shadow-md",
        day_range_end: "rdp-day_range_end rounded-r-full bg-primary text-primary-foreground shadow-md",
        day_range_middle: "rdp-day_range_middle rounded-none bg-[color-mix(in_srgb,var(--surface-selected)_70%,transparent)] text-[var(--text-primary)] transition-colors",
        day_selected: "rdp-day_selected bg-primary text-primary-foreground shadow-md hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
        day_today: "bg-accent text-accent-foreground",
        day_outside:
          "day-outside text-muted-foreground aria-selected:bg-accent/50 aria-selected:text-muted-foreground",
        day_disabled: "cursor-not-allowed text-muted-foreground opacity-40",
        day_hidden: "invisible",
        ...classNames,
      }}
      components={{
        IconLeft: ({ className: iconClassName, ...iconProps }) => (
          <ChevronLeft className={cn("h-4 w-4", iconClassName)} {...iconProps} />
        ),
        IconRight: ({ className: iconClassName, ...iconProps }) => (
          <ChevronRight className={cn("h-4 w-4", iconClassName)} {...iconProps} />
        ),
      }}
      {...props}
    />
  );
}

Calendar.displayName = "Calendar";

export { Calendar };
