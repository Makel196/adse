/** Soft, borderless vector scene extending the app's original icon language. */
export function CoupleArt({ size = 180 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size * 0.8}
      viewBox="0 0 250 200"
      fill="none"
      aria-hidden="true"
      style={{ display: "block", maxWidth: "100%" }}
    >
      <circle cx="128" cy="102" r="81" fill="#FFFAF4" opacity=".6" />
      <ellipse cx="124" cy="174" rx="88" ry="12" fill="#EBCDD7" opacity=".7" />
      <g transform="rotate(-12 96 123)">
        <rect x="49" y="65" width="91" height="111" rx="45.5" fill="#AE9CE0" />
        <ellipse cx="78" cy="116" rx="3" ry="4.5" fill="#594565" />
        <ellipse cx="100" cy="116" rx="3" ry="4.5" fill="#594565" />
        <ellipse cx="65" cy="129" rx="8" ry="5" fill="#D1BCF2" />
      </g>
      <g transform="rotate(12 154 123)">
        <rect x="109" y="65" width="91" height="111" rx="45.5" fill="#F493A0" />
        <ellipse cx="144" cy="116" rx="3" ry="4.5" fill="#774A57" />
        <ellipse cx="166" cy="116" rx="3" ry="4.5" fill="#774A57" />
        <ellipse cx="179" cy="129" rx="8" ry="5" fill="#FFC0C5" />
      </g>
      <path
        d="M76 143C95 158 117 157 136 148C148 142 155 157 143 165C119 181 87 177 69 160C60 151 69 138 76 143Z"
        fill="#C6B2ED"
      />
      <path
        d="M173 143C154 158 132 157 113 148C101 142 94 157 106 165C130 181 162 177 180 160C189 151 180 138 173 143Z"
        fill="#F8B0B8"
      />
      <path
        d="M125 74C113 65 101 57 101 47C101 34 117 30 125 41C133 30 149 34 149 47C149 57 137 65 125 74Z"
        fill="#D65B79"
      />
      <path
        d="M43 54C37 48 29 47 29 39C29 32 39 29 43 35C49 29 57 32 57 39C57 47 49 50 43 54Z"
        fill="#F1A4B4"
      />
      <path
        d="M205 75C207 87 209 89 221 91C209 93 207 96 205 108C203 96 200 93 188 91C200 89 203 87 205 75Z"
        fill="#E4BC6A"
      />
      <circle cx="193" cy="40" r="5" fill="#B7D9C8" />
      <circle cx="29" cy="138" r="4" fill="#D0BDEB" />
    </svg>
  );
}
