import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd) {
  if (!ymd) return null;
  const parts = String(ymd).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatDisplay(ymd) {
  const d = parseYmd(ymd);
  if (!d) return '';
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  disableSundays = false,
  placeholder = 'Select a date',
  className,
  invalid = false,
  ariaDescribedBy,
}) {
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => parseYmd(value), [value]);
  const minDate = useMemo(() => parseYmd(min), [min]);
  const maxDate = useMemo(() => parseYmd(max), [max]);

  const initialMonth = useMemo(() => {
    const base = selectedDate || minDate || new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  }, [selectedDate, minDate]);

  const [viewMonth, setViewMonth] = useState(initialMonth);

  const handleOpenChange = (next) => {
    if (next) {
      const base = selectedDate || minDate || new Date();
      setViewMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    }
    setOpen(next);
  };

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();

  const canPrev = useMemo(() => {
    if (!minDate) return true;
    const prevLastDay = new Date(year, month, 0);
    return prevLastDay >= minDate;
  }, [year, month, minDate]);

  const canNext = useMemo(() => {
    if (!maxDate) return true;
    const nextFirstDay = new Date(year, month + 1, 1);
    return nextFirstDay <= maxDate;
  }, [year, month, maxDate]);

  const days = useMemo(() => {
    const firstWeekday = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let day = 1; day <= totalDays; day += 1) {
      cells.push(new Date(year, month, day));
    }
    return cells;
  }, [year, month]);

  const todayYmd = toYmd(new Date());

  const isDisabled = (date) => {
    if (minDate && date < minDate) return true;
    if (maxDate && date > maxDate) return true;
    if (disableSundays && date.getDay() === 0) return true;
    return false;
  };

  const handleSelect = (date) => {
    if (isDisabled(date)) return;
    onChange?.(toYmd(date));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          aria-invalid={invalid}
          aria-describedby={ariaDescribedBy}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            'glass-input flex h-10 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors',
            !value && 'text-[#8A7B70]',
            invalid && 'border-destructive focus-visible:ring-destructive',
            className
          )}
        >
          <span className="flex items-center gap-2.5 truncate">
            <CalendarIcon className="h-4 w-4 shrink-0 text-[#E5A95C]/80" aria-hidden="true" />
            <span className="truncate font-medium">
              {value ? formatDisplay(value) : placeholder}
            </span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} className="w-[304px] p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => setViewMonth(new Date(year, month - 1, 1))}
            aria-label="Previous month"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[rgba(255,228,196,0.12)] text-[#C8B9AD] transition-colors hover:bg-[rgba(255,228,196,0.06)] hover:text-[#FAF5F0] disabled:pointer-events-none disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="text-sm font-semibold text-[#FAF5F0]">
            {MONTHS[month]} {year}
          </span>
          <button
            type="button"
            disabled={!canNext}
            onClick={() => setViewMonth(new Date(year, month + 1, 1))}
            aria-label="Next month"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[rgba(255,228,196,0.12)] text-[#C8B9AD] transition-colors hover:bg-[rgba(255,228,196,0.06)] hover:text-[#FAF5F0] disabled:pointer-events-none disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((day, idx) => (
            <span
              key={day}
              className={cn(
                'text-[11px] font-medium',
                disableSundays && idx === 0 ? 'text-[#8A7B70]/70' : 'text-[#C8B9AD]'
              )}
            >
              {day}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`${MONTHS[month]} ${year}`}>
          {days.map((date, idx) => {
            if (!date) {
              return <span key={`empty-${idx}`} className="h-9 w-9" aria-hidden="true" />;
            }
            const ymd = toYmd(date);
            const disabled = isDisabled(date);
            const isSelected = value === ymd;
            const isToday = todayYmd === ymd;
            const isSunday = date.getDay() === 0;

            return (
              <button
                key={ymd}
                type="button"
                disabled={disabled}
                onClick={() => handleSelect(date)}
                aria-label={`${date.toDateString()}${disableSundays && isSunday ? ' (closed)' : ''}`}
                aria-pressed={isSelected}
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors',
                  disabled
                    ? 'cursor-not-allowed text-[#8A7B70]/40 line-through decoration-[#8A7B70]/30'
                    : isSelected
                    ? 'border border-[rgba(229,169,92,0.45)] bg-[rgba(229,169,92,0.22)] font-semibold text-[#FAF5F0]'
                    : isToday
                    ? 'border border-[rgba(255,228,196,0.22)] text-[#F2C078] hover:bg-[rgba(229,169,92,0.12)]'
                    : 'text-[#FAF5F0]/90 hover:bg-[rgba(255,228,196,0.08)]'
                )}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>

        {disableSundays && (
          <p className="mt-3 border-t border-[rgba(229,169,92,0.12)] pt-2.5 text-center text-[11px] text-[#C8B9AD]">
            Sundays are closed · Select Mon–Sat
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

export default DatePicker;
