import { ISSUE_CATEGORIES } from '../../data/demoReports';

export default function CategoryBreakdown({ reports, selectedCategory, onSelectCategory }) {
  const total = reports.length || 1;

  const counts = ISSUE_CATEGORIES.map((category) => {
    const count = reports.filter((r) => r.category === category.label).length;
    const pct = Math.round((count / total) * 100);
    return { ...category, count, pct };
  });

  return (
    <aside className="rounded-2xl border border-slate-800 bg-navy-900/80 p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Issue Categories</h2>
          <p className="mt-0.5 text-xs text-slate-400">Click a category to filter reports</p>
        </div>
        {selectedCategory !== 'All' && (
          <button
            type="button"
            onClick={() => onSelectCategory('All')}
            className="text-xs font-medium text-teal-300 hover:text-teal-200"
          >
            Reset
          </button>
        )}
      </div>

      <div className="mt-5 space-y-3.5">
        {counts.map((item) => {
          const isSelected = selectedCategory === item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                onSelectCategory(isSelected ? 'All' : item.label)
              }
              className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                isSelected
                  ? 'border-teal-500/50 bg-teal-500/10'
                  : 'border-transparent hover:border-slate-800 hover:bg-navy-950/60'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">{item.label}</span>
                <span className="tabular-nums font-mono text-slate-400">
                  {item.count} ({item.pct}%)
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-400 transition-all"
                  style={{ width: `${item.pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
