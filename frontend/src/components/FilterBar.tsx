import type { FormEvent } from 'react';
import { Button } from './Button';
import { TextField } from './TextField';

/** Raw values of the filter form, exactly as typed. */
export interface FilterValues {
  name: string;
  venue: string;
  category: string;
  dateFrom: string;
  dateTo: string;
  minPrice: string;
  maxPrice: string;
}

export const EMPTY_FILTERS: FilterValues = {
  name: '',
  venue: '',
  category: '',
  dateFrom: '',
  dateTo: '',
  minPrice: '',
  maxPrice: '',
};

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];

interface FilterBarProps {
  values: FilterValues;
  /** Messages from the backend, keyed by filter name. */
  errors: Record<string, string>;
  busy: boolean;
  onChange: (field: keyof FilterValues, value: string) => void;
  onSearch: () => void;
  onClear: () => void;
}

/** Search form for the events list. Values live in the page so "Clear filters" elsewhere can reset them. */
export function FilterBar({ values, errors, busy, onChange, onSearch, onClear }: FilterBarProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSearch();
  }

  const bind = (field: keyof FilterValues) => ({
    value: values[field],
    error: errors[field],
    onChange: (e: { target: { value: string } }) => onChange(field, e.target.value),
  });

  return (
    <form
      aria-label="Filter events"
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl bg-white p-4 shadow-[0_10px_30px_-20px_rgb(27_27_58/0.35)] sm:p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField label="Name" {...bind('name')} />
        <TextField label="Venue" {...bind('venue')} />

        <div>
          <label htmlFor="filter-category" className="mb-1.5 block text-sm font-medium">
            Category
          </label>
          <select
            id="filter-category"
            value={values.category}
            onChange={(e) => onChange('category', e.target.value)}
            className="block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base hover:border-ink-muted"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <TextField label="From" type="date" {...bind('dateFrom')} />
        <TextField label="To" type="date" {...bind('dateTo')} />
        <TextField label="Min price" type="number" min={0} step="0.01" inputMode="decimal" {...bind('minPrice')} />
        <TextField label="Max price" type="number" min={0} step="0.01" inputMode="decimal" {...bind('maxPrice')} />

        <div className="flex items-end gap-2">
          <Button type="submit" disabled={busy} className="flex-1">
            Search
          </Button>
          <Button variant="ghost" onClick={onClear}>
            Clear
          </Button>
        </div>
      </div>
    </form>
  );
}
