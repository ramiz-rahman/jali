/** Jali's mark, small: an arch of bars, as the brand in the top bar shows it (and the page while it opens). */
export function JaliMark() {
  return (
    <svg viewBox="12 2 76 96" width="14" height="18" aria-hidden className="brand-mark">
      <defs>
        <clipPath id="markets-mark">
          <path d="M14 92.3V40A36 36 0 0 1 86 40V92.3Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#markets-mark)" fill="currentColor">
        <rect x="13.7" y="0" width="9" height="92.3" />
        <rect x="27.3" y="0" width="9" height="92.3" />
        <rect x="40.9" y="0" width="9" height="92.3" />
        <rect x="63.7" y="0" width="9" height="42.3" />
        <rect x="77.3" y="0" width="9" height="42.3" />
        <rect x="63.7" y="56.1" width="100" height="9" />
        <rect x="63.7" y="69.7" width="100" height="9" />
        <rect x="63.7" y="83.3" width="100" height="9" />
      </g>
    </svg>
  );
}
