// Wordmark logo (v11), Adnane's choice: his GitHub name set as a
// JSX-style tag, <MrAdnane />. JetBrains Mono, tight tracking,
// amber brackets and "Mr", bold theme-adaptive "Adnane" — the
// colours come from the design tokens, so it reads on the fixed
// navy header/footer and on light surfaces alike. The compact
// </> favicon mark lives in public/favicon.svg.
export default function Logo({ className = 'text-lg' }: { className?: string }) {
  return (
    <span
      data-logo="mradnane-wordmark"
      role="img"
      aria-label="MrAdnane"
      className={`inline-flex items-baseline whitespace-nowrap font-mono font-semibold leading-none tracking-[-0.045em] ${className}`}
    >
      <span aria-hidden="true" className="text-accent-text">
        &lt;
      </span>
      <span aria-hidden="true" className="text-accent-text">
        Mr
      </span>
      <span aria-hidden="true" className="font-bold text-text">
        Adnane
      </span>
      <span aria-hidden="true" className="ml-[0.22em] text-accent-text">
        /&gt;
      </span>
    </span>
  );
}
