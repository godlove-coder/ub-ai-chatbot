// Shown instantly while the next page loads, so a click on the top bar visibly does something.
export default function Loading() {
  return <div className="page-loading"><span className="spinner" /> Loading…</div>;
}
