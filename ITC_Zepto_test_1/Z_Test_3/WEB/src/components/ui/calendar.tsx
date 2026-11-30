"use client";

// Legacy calendar implementation. New dashboard date-range controls should use
// c-calendar-16.tsx unless the user requests a different calendar version.

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { cn } from "../../lib/utils";

export type CalendarMode = "single" | "range" | "multiple";

export interface DateRange {
  from?: Date;
  to?: Date;
}

export interface CalendarEvent {
  date: Date;
  label?: string;
}

interface CalendarSharedProps {
  month?: Date;
  defaultMonth?: Date;
  onMonthChange?: (month: Date) => void;
  weekStartsOn?: 0 | 1;
  disabled?: (date: Date) => boolean;
  bookedDates?: Date[];
  events?: CalendarEvent[];
  quickNav?: boolean;
  className?: string;
}

interface CalendarSingleProps extends CalendarSharedProps {
  mode?: "single";
  selected?: Date;
  defaultSelected?: Date;
  onSelect?: (date: Date | undefined) => void;
}

interface CalendarMultipleProps extends CalendarSharedProps {
  mode: "multiple";
  selected?: Date[];
  defaultSelected?: Date[];
  onSelect?: (dates: Date[]) => void;
}

interface CalendarRangeProps extends CalendarSharedProps {
  mode: "range";
  selected?: DateRange;
  defaultSelected?: DateRange;
  onSelect?: (range: DateRange | undefined) => void;
}

export type CalendarProps =
  | CalendarSingleProps
  | CalendarMultipleProps
  | CalendarRangeProps;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const ease: [number, number, number, number] = [0.23, 1, 0.32, 1];

function sameDay(a?: Date, b?: Date) {
  return Boolean(
    a && b &&
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate(),
  );
}

function monthDays(month: Date, weekStartsOn: 0 | 1) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = weekStartsOn === 1 ? (first.getDay() + 6) % 7 : first.getDay();
  const start = new Date(first);
  start.setDate(start.getDate() - offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

export const Calendar = React.forwardRef<HTMLDivElement, CalendarProps>(
  (props, ref) => {
    const {
      mode = "single",
      month: controlledMonth,
      defaultMonth,
      onMonthChange,
      weekStartsOn = 0,
      disabled,
      bookedDates = [],
      events = [],
      quickNav = true,
      className,
      selected,
      defaultSelected,
      onSelect,
    } = props;
    const reducedMotion = useReducedMotion();
    const [internalMonth, setInternalMonth] = React.useState(
      () => defaultMonth ?? controlledMonth ?? new Date(),
    );
    const shownMonth = controlledMonth ?? internalMonth;
    const [monthPickerOpen, setMonthPickerOpen] = React.useState(false);
    const [internalSelection, setInternalSelection] = React.useState<
      Date | Date[] | DateRange | undefined
    >(defaultSelected);
    const selection = selected ?? internalSelection;
    const today = React.useMemo(() => new Date(), []);
    const days = React.useMemo(
      () => monthDays(shownMonth, weekStartsOn),
      [shownMonth, weekStartsOn],
    );
    const monthLabel = `${MONTHS[shownMonth.getMonth()]} ${shownMonth.getFullYear()}`;

    const changeMonth = (next: Date) => {
      if (controlledMonth === undefined) setInternalMonth(next);
      onMonthChange?.(next);
    };

    const selectDay = (date: Date) => {
      if (disabled?.(date) || bookedDates.some((booked) => sameDay(booked, date))) return;
      let next: Date | Date[] | DateRange | undefined;
      if (mode === "multiple") {
        const current = Array.isArray(selection) ? selection : [];
        next = current.some((item) => sameDay(item, date))
          ? current.filter((item) => !sameDay(item, date))
          : [...current, date];
      } else if (mode === "range") {
        const current = selection && !Array.isArray(selection) && !(selection instanceof Date)
          ? selection as DateRange
          : undefined;
        next = !current?.from || current.to
          ? { from: date }
          : date < current.from
            ? { from: date, to: current.from }
            : { from: current.from, to: date };
      } else {
        next = selection instanceof Date && sameDay(selection, date) ? undefined : date;
      }
      if (selected === undefined) setInternalSelection(next);
      (onSelect as ((value: typeof next) => void) | undefined)?.(next);
    };

    const isSelected = (date: Date) => {
      if (mode === "multiple") {
        return Array.isArray(selection) && selection.some((item) => sameDay(item, date));
      }
      if (mode === "range" && selection && !Array.isArray(selection) && !(selection instanceof Date)) {
        const range = selection as DateRange;
        return sameDay(range.from, date) || sameDay(range.to, date);
      }
      return selection instanceof Date && sameDay(selection, date);
    };

    const rangeContains = (date: Date) => {
      if (mode !== "range" || !selection || Array.isArray(selection) || selection instanceof Date) return false;
      const { from, to } = selection as DateRange;
      if (!from || !to) return false;
      const time = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
      return time > Math.min(from.getTime(), to.getTime()) && time < Math.max(from.getTime(), to.getTime());
    };

    return (
      <div
        ref={ref}
        data-slot="calendar"
        data-mode={mode}
        className={cn("w-full select-none rounded-2xl border border-[var(--border-color)] bg-[var(--surface)] p-3", className)}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => changeMonth(new Date(shownMonth.getFullYear(), shownMonth.getMonth() - 1, 1))}
            className="grid size-8 place-items-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]"
          >
            <IconChevronLeft size={17} />
          </button>
          <div className="relative">
            <button
              type="button"
              aria-expanded={monthPickerOpen}
              onClick={() => quickNav && setMonthPickerOpen((open) => !open)}
              className="rounded-lg px-2 py-1 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-selected)]"
            >
              {monthLabel}
            </button>
            <AnimatePresence>
              {quickNav && monthPickerOpen && (
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                  animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: reducedMotion ? 0 : 0.18, ease }}
                  className="absolute left-1/2 top-full z-30 mt-1 grid w-52 -translate-x-1/2 grid-cols-3 gap-1 rounded-xl border border-[var(--border-color)] bg-[var(--surface-raised)] p-2 shadow-xl"
                >
                  {MONTHS.map((name, index) => (
                    <button
                      type="button"
                      key={name}
                      onClick={() => {
                        changeMonth(new Date(shownMonth.getFullYear(), index, 1));
                        setMonthPickerOpen(false);
                      }}
                      className={cn(
                        "rounded-lg px-1 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-selected)]",
                        index === shownMonth.getMonth() && "bg-[var(--surface-selected)] font-semibold text-[var(--accent-primary)]",
                      )}
                    >
                      {name.slice(0, 3)}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => changeMonth(new Date(shownMonth.getFullYear(), shownMonth.getMonth() + 1, 1))}
            className="grid size-8 place-items-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-selected)] hover:text-[var(--text-primary)]"
          >
            <IconChevronRight size={17} />
          </button>
        </div>

        <div className="grid grid-cols-7">
          {WEEKDAYS.map((day) => (
            <span key={day} className="grid h-8 place-items-center text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              {day}
            </span>
          ))}
          {days.map((date) => {
            const outside = date.getMonth() !== shownMonth.getMonth();
            const booked = bookedDates.some((item) => sameDay(item, date));
            const isDisabled = booked || Boolean(disabled?.(date));
            const active = isSelected(date);
            const event = events.find((item) => sameDay(item.date, date));
            return (
              <button
                type="button"
                key={date.toISOString()}
                disabled={isDisabled}
                aria-label={`${date.toDateString()}${event?.label ? `, ${event.label}` : ""}`}
                aria-pressed={active}
                onClick={() => selectDay(date)}
                className={cn(
                  "relative mx-auto grid size-8 place-items-center rounded-full text-xs tabular-nums transition",
                  outside ? "text-[var(--border-strong)]" : "text-[var(--text-secondary)]",
                  rangeContains(date) && "rounded-none bg-[var(--surface-selected)]",
                  !active && !isDisabled && "hover:bg-[var(--surface-selected)]",
                  sameDay(date, today) && !active && "ring-1 ring-[var(--accent-highlight)] ring-inset",
                  active && "bg-[var(--accent-primary)] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-selected)]",
                  isDisabled && "cursor-not-allowed text-[var(--border-strong)] line-through",
                )}
              >
                {date.getDate()}
                {event && !active && <span className="absolute bottom-1 size-1 rounded-full bg-[var(--accent-primary)]" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  },
);

Calendar.displayName = "Calendar";
