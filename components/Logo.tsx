export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="logo" aria-label="veto">
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="3" y="16" width="4.2" height="12" rx="2.1" fill="#EDEBE6" />
        <rect x="8.6" y="11" width="4.2" height="17" rx="2.1" fill="#EDEBE6" />
        <rect x="14.2" y="5" width="4.2" height="23" rx="2.1" fill="#EDEBE6" />
        <rect x="19.8" y="10" width="4.2" height="18" rx="2.1" fill="#E5484D" />
        <rect x="25.2" y="15" width="4.2" height="13" rx="2.1" fill="#EDEBE6" />
      </svg>
      <span className="word">veto</span>
    </span>
  );
}
