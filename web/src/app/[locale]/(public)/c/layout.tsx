/**
 * Customer public shell — no auth, no sidebar, minimal chrome. Used for
 * magic-link card lookups, complaint submission and WhatsApp deep links.
 */
export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background" data-surface="public">
      <div className="mx-auto max-w-xl px-4 py-8">{children}</div>
    </div>
  );
}
