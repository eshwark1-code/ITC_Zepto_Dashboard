import { IconCircleCheck } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

interface CategoryWorkspaceProps {
  categories: string[];
  selectedCategory: string[] | null;
  loading: boolean;
  error: string | null;
  onCategoryChange: (value: string[] | null) => void;
}

function categorySelectionSummary(selected: string[] | null) {
  if (selected === null) return "All categories";
  if (selected.length === 0) return "No categories selected";
  return selected.length === 1 ? selected[0] : `${selected.length} selected`;
}

export default function CategoryWorkspace({
  categories,
  selectedCategory,
  loading,
  error,
  onCategoryChange,
}: CategoryWorkspaceProps) {
  const toggleCategory = (category: string) => {
    const next = selectedCategory === null
      ? [category]
      : selectedCategory.includes(category)
        ? selectedCategory.filter((item) => item !== category)
        : [...selectedCategory, category];
    onCategoryChange(next.length === categories.length ? null : next);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header>
        <p className="eyebrow">Category workspace</p>
        <h2 className="mt-3 max-w-sm text-[22px] font-bold leading-tight tracking-[-0.03em]">
          Focus by Category.
        </h2>
        <p className="mt-3 max-w-md text-sm leading-6 text-[var(--text-secondary)]">
          Categories follow your selected brands and campaign filters.
        </p>
      </header>

      <div className="brand-selector-grid my-auto grid max-h-[270px] min-h-[140px] grid-cols-2 content-start gap-2.5 overflow-y-auto py-5">
        {loading ? (
          <p role="status" className="col-span-2 rounded-xl bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
            Loading categories…
          </p>
        ) : error ? (
          <p role="alert" className="col-span-2 rounded-xl border border-[var(--accent-error)]/40 bg-[var(--surface-raised)] p-4 text-sm text-[var(--accent-error)]">
            {error}
          </p>
        ) : categories.length === 0 ? (
          <p className="col-span-2 rounded-xl bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
            No categories for the selected brands and filters.
          </p>
        ) : (
          <>
            <button
              type="button"
              aria-pressed={selectedCategory === null}
              onClick={() => onCategoryChange(null)}
              className={cn(
                "brand-selector-button flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--surface-raised)] px-2 text-sm font-semibold text-[var(--text-primary)] transition duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]",
                selectedCategory === null && "border-[var(--accent-primary)] bg-[var(--surface-selected)]",
              )}
            >
              {selectedCategory === null && <IconCircleCheck size={16} aria-hidden="true" />}
              All categories
            </button>
            {categories.map((category) => {
              const selected = selectedCategory?.includes(category) ?? false;
              return (
                <button
                  type="button"
                  key={category}
                  aria-pressed={selected}
                  onClick={() => toggleCategory(category)}
                  title={`Filter by ${category}`}
                  className={cn(
                    "brand-selector-button flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--surface-raised)] px-2 text-sm font-semibold text-[var(--text-primary)] transition duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]",
                    selected && "border-[var(--accent-primary)] bg-[var(--surface-selected)]",
                  )}
                >
                  {selected && <IconCircleCheck size={16} aria-hidden="true" />}
                  <span className="max-w-full truncate">{category}</span>
                </button>
              );
            })}
          </>
        )}
      </div>

      <footer className="flex items-center justify-between border-t border-[var(--border-color)] pt-4">
        <div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            {categorySelectionSummary(selectedCategory)}
          </p>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            {categories.length} available categories
          </p>
        </div>
        <span className="grid size-8 place-items-center rounded-full bg-[var(--surface-selected)] text-[var(--accent-highlight)]">
          <IconCircleCheck size={17} aria-hidden="true" />
        </span>
      </footer>
    </div>
  );
}
