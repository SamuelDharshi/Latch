export function Logo({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden>
      <path d="M9 13V9.5a7 7 0 0 1 14 0V13h-3.2V9.5a3.8 3.8 0 0 0-7.6 0V13z" />
      <path d="M5 15h22v3.6H5zM8 20.7h16v3.6H8zM11 26.4h10V30H11z" />
    </svg>
  );
}
