// Skeleton while an admin page loads.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-5">
      <div className="skeleton h-10 w-64" />
      <div className="skeleton h-40" />
      <div className="skeleton h-64" />
    </div>
  );
}
