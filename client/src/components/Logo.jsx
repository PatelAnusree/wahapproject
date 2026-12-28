/** The mark is a route from a gate to a place, like the ones drawn on the venue maps. */
function Logo() {
  return (
    <>
      <svg className="logo-mark" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="6" fill="#ffb71b" />
        <path d="M8 9 V21 H23 V13" fill="none" stroke="#06363b" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx="23" cy="10" r="4" fill="#c81d64" />
      </svg>
      <span>WAHAP</span>
    </>
  );
}

export default Logo;
