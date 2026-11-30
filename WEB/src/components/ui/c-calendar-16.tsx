"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import {
  endOfMonth,
  endOfYear,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
  subYears,
} from "date-fns";
import type { DateRange, Matcher } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/c-calendar-16-utils/calendar";
import { Card, CardContent } from "@/components/ui/card";

export interface PatternProps {
  value?: DateRange;
  onChange?: (range: DateRange | undefined) => void;
  disabled?: Matcher | Matcher[];
  minDate?: Date;
  maxDate?: Date;
}

export function Pattern({ value, onChange, disabled, minDate, maxDate }: PatternProps) {
  const today = new Date();
  const effectiveToday = maxDate && maxDate < today ? maxDate : today;
  const prefersReducedMotion = useReducedMotion();
  const yesterday = {
    from: subDays(effectiveToday, 1),
    to: subDays(effectiveToday, 1),
  };
  const last7Days = {
    from: subDays(effectiveToday, 6),
    to: effectiveToday,
  };
  const last30Days = {
    from: subDays(effectiveToday, 29),
    to: effectiveToday,
  };
  const monthToDate = {
    from: startOfMonth(effectiveToday),
    to: effectiveToday,
  };
  const previousMonth = subMonths(effectiveToday, 1);
  const lastMonth = {
    from: startOfMonth(previousMonth),
    to: endOfMonth(previousMonth),
  };
  const yearToDate = {
    from: startOfYear(effectiveToday),
    to: effectiveToday,
  };
  const previousYear = subYears(effectiveToday, 1);
  const lastYear = {
    from: startOfYear(previousYear),
    to: endOfYear(previousYear),
  };
  const [month, setMonth] = useState(value?.to ?? value?.from ?? today);
  const [monthDirection, setMonthDirection] = useState<1 | -1>(1);
  const [date, setDate] = useState<DateRange | undefined>(value ?? last7Days);
  const selectedDate = value ?? date;

  const updateMonth = (nextMonth: Date) => {
    if (nextMonth.getTime() !== month.getTime()) {
      setMonthDirection(nextMonth > month ? 1 : -1);
    }
    setMonth(nextMonth);
  };

  useEffect(() => {
    const selectedMonth = value?.to ?? value?.from;
    if (selectedMonth) updateMonth(selectedMonth);
  }, [value?.from?.getTime(), value?.to?.getTime()]);

  const clampRange = (range: DateRange): DateRange | undefined => {
    if (!range.from || !range.to) return range;
    const latestAllowed = effectiveToday;
    const from = minDate && range.from < minDate ? minDate : range.from;
    const to = range.to > latestAllowed ? latestAllowed : range.to;
    if (from > to) return undefined;
    return { from, to };
  };

  const selectRange = (range: DateRange | undefined) => {
    if (value === undefined) setDate(range);
    onChange?.(range);
  };

  const selectPreset = (range: DateRange) => {
    const boundedRange = clampRange(range);
    if (!boundedRange?.from || !boundedRange.to) return;
    selectRange(boundedRange);
    updateMonth(boundedRange.to);
  };

  const disabledDays: Matcher[] = [
    { after: effectiveToday },
    ...(minDate ? [{ before: minDate }] : []),
    ...(maxDate ? [{ after: maxDate }] : []),
    ...(disabled ? (Array.isArray(disabled) ? disabled : [disabled]) : []),
  ];

  return (
    <Card className="p-0">
      <CardContent className="p-0">
        <div className="flex justify-end px-3 pt-2">
          <Button
            aria-label="Clear date range"
            className="h-7 w-7 rounded-full p-0 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setDate(undefined);
              onChange?.(undefined);
              updateMonth(effectiveToday);
            }}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="flex max-sm:flex-col">
          <div className="relative py-4 max-sm:order-1 max-sm:border-t sm:w-32">
            <div className="h-full sm:border-e">
              <div className="flex flex-col px-2">
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset({ from: effectiveToday, to: effectiveToday })}
                  size="sm"
                  variant="ghost"
                >
                  Today
                </Button>
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset(yesterday)}
                  size="sm"
                  variant="ghost"
                >
                  Yesterday
                </Button>
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset(last7Days)}
                  size="sm"
                  variant="ghost"
                >
                  Last 7 days
                </Button>
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset(last30Days)}
                  size="sm"
                  variant="ghost"
                >
                  Last 30 days
                </Button>
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset(monthToDate)}
                  size="sm"
                  variant="ghost"
                >
                  Month to date
                </Button>
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset(lastMonth)}
                  size="sm"
                  variant="ghost"
                >
                  Last month
                </Button>
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset(yearToDate)}
                  size="sm"
                  variant="ghost"
                >
                  Year to date
                </Button>
                <Button
                  className="w-full justify-start"
                  onClick={() => selectPreset(lastYear)}
                  size="sm"
                  variant="ghost"
                >
                  Last year
                </Button>
              </div>
            </div>
          </div>
          <div className="relative min-w-0 flex-1">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={`${month.getFullYear()}-${month.getMonth()}`}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: monthDirection * 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: monthDirection * -12, pointerEvents: "none" }}
                transition={prefersReducedMotion
                  ? { duration: 0.12 }
                  : { type: "spring", duration: 0.28, bounce: 0 }}
                className="w-full"
              >
                <Calendar
                  className="min-w-0 w-full"
                  disabled={disabledDays}
                  mode="range"
                  month={month}
                  onMonthChange={updateMonth}
                  onSelect={(newDate) => {
                    selectRange(newDate ? clampRange(newDate) : undefined);
                  }}
                  selected={selectedDate}
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default Pattern;
