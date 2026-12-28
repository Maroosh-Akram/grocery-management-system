export default function Loading() {
  return (
    <div className="grid animate-pulse gap-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 rounded-lg bg-border/60" />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="surface h-24" />
        <div className="surface h-24" />
        <div className="surface h-24" />
      </div>
      <div className="surface h-64" />
    </div>
  );
}
