import React from "react";
import type { IconName } from "./Icon.types";

/**
 * Tüm 40 ikon soft, kontursuz (stroke="none"), yuvarlak ve renk dolu olup
 * her anlamlı parçası ayrı <g className="ip ..."> katmanına bölünmüştür.
 */
export function renderSoftIcon(name: IconName, tint?: string): React.ReactNode {
  const c = (fallback: string) => tint ?? fallback;

  switch (name) {
    case "bell":
      return <>
        <g className="ip ip-bell-body"><path d="M6 9a6 6 0 0 1 12 0v3.6c0 .9.3 1.7.9 2.4l.8 1c.7.9.1 2.2-1 2.2H5.3c-1.1 0-1.7-1.3-1-2.2l.8-1c.6-.7.9-1.5.9-2.4Z" fill={c("#F3C46E")} /><path d="M8 8a4 4 0 0 1 4-4 1 1 0 0 1 0 2 2 2 0 0 0-2 2 1 1 0 0 1-2 0Z" fill="#FFF1D2" /><rect x="10" y="1" width="4" height="4" rx="2" fill={c("#E9AD55")} /></g>
        <g className="ip ip-bell-clapper"><path d="M9 19h6a3 3 0 0 1-6 0Z" fill={c("#D59052")} /></g>
        <g className="ip ip-bell-dot"><circle cx="19" cy="5" r="3" fill="#F3A5BE" /></g>
      </>;
    case "mic":
      return <>
        <g className="ip ip-mic-body"><rect x="8" y="2" width="8" height="13" rx="4" fill={c("#AD9AE3")} /><rect x="10" y="4" width="4" height="3" rx="1.5" fill="#EAE3FF" /></g>
        <g className="ip ip-mic-base"><path d="M5 10a1 1 0 0 1 2 0v1a5 5 0 0 0 10 0v-1a1 1 0 0 1 2 0v1a7 7 0 0 1-6 6.93V20h2a1 1 0 0 1 0 2H9a1 1 0 0 1 0-2h2v-2.07A7 7 0 0 1 5 11Z" fill={c("#8B76CD")} /></g>
      </>;
    case "phone":
      return <g className="ip ip-phone-receiver"><path d="M6.1 2.6c.7-.3 1.5.1 1.8.8l1.6 3.8c.3.7.1 1.4-.5 1.8l-1.5 1.1a14.2 14.2 0 0 0 6.6 6.6l1.1-1.5c.4-.6 1.1-.8 1.8-.5l3.8 1.6c.7.3 1.1 1.1.8 1.8l-.9 2.4c-.3.8-1.1 1.4-2 1.4C10 21.9 2.1 14 2.1 4.3c0-.9.6-1.7 1.4-2Z" fill={c("#81C5AC")} /><circle cx="18.5" cy="5.5" r="2.5" fill="#F6C3D2" /></g>;
    case "play-video":
      return <g className="ip ip-play-core"><rect x="2" y="2" width="20" height="20" rx="7" fill={c("#AD9AE3")} /><path d="M9 7.5c0-.8.9-1.3 1.6-.9l6 4.5c.6.4.6 1.4 0 1.8l-6 4.5c-.7.4-1.6-.1-1.6-.9Z" fill="#FFFFFF" /></g>;
    case "pause-video":
      return <g className="ip ip-pause-bars"><rect x="3" y="2" width="18" height="20" rx="7" fill={c("#AD9AE3")} /><rect x="8" y="7" width="3" height="10" rx="1.5" fill="#FFFFFF" /><rect x="13" y="7" width="3" height="10" rx="1.5" fill="#FFFFFF" /></g>;
    case "home":
      return (
        <>
          <g className="ip ip-home-walls">
            <path
              d="M4 11.4C4 10.3 4.5 9.3 5.4 8.6L10.4 4.6C11.3 3.9 12.7 3.9 13.6 4.6L18.6 8.6C19.5 9.3 20 10.3 20 11.4V17.6C20 19.5 18.5 21 16.6 21H7.4C5.5 21 4 19.5 4 17.6V11.4Z"
              fill={c("#9AB6FF")}
            />
          </g>
          <g className="ip ip-home-door">
            <rect x="9.3" y="13" width="5.4" height="8" rx="2.7" fill={tint ? "#FFFFFF" : "#FFE7D9"} />
          </g>
          <g className="ip ip-home-roof">
            <path
              d="M2.8 10.6C2.3 10 2.4 9.1 3 8.6L10.2 2.9C11.3 2 12.7 2 13.8 2.9L21 8.6C21.6 9.1 21.7 10 21.2 10.6C20.7 11.2 19.8 11.3 19.2 10.8L12 5.1L4.8 10.8C4.2 11.3 3.3 11.2 2.8 10.6Z"
              fill={c("#315EF5")}
            />
          </g>
        </>
      );

    case "film":
      return (
        <>
          <g className="ip ip-film-frame">
            <rect x="2.5" y="4.5" width="19" height="15" rx="4.5" fill={c("#B9C9FF")} />
            <rect x="5" y="6.8" width="14" height="10.4" rx="2.8" fill={c("#315EF5")} />
          </g>
          <g className="ip ip-film-holes">
            <circle cx="4.5" cy="8.2" r="1" fill={tint ? "#FFFFFF" : "#FFFEFA"} />
            <circle cx="4.5" cy="12" r="1" fill={tint ? "#FFFFFF" : "#FFFEFA"} />
            <circle cx="4.5" cy="15.8" r="1" fill={tint ? "#FFFFFF" : "#FFFEFA"} />
            <circle cx="19.5" cy="8.2" r="1" fill={tint ? "#FFFFFF" : "#FFFEFA"} />
            <circle cx="19.5" cy="12" r="1" fill={tint ? "#FFFFFF" : "#FFFEFA"} />
            <circle cx="19.5" cy="15.8" r="1" fill={tint ? "#FFFFFF" : "#FFFEFA"} />
          </g>
          <g className="ip ip-film-play">
            <path
              d="M10.4 9.7C10.4 9.1 11.1 8.7 11.6 9.1L14.9 11.4C15.4 11.7 15.4 12.3 14.9 12.6L11.6 14.9C11.1 15.3 10.4 14.9 10.4 14.3V9.7Z"
              fill={tint ? "#FFFFFF" : "#C7EFDF"}
            />
          </g>
        </>
      );

    case "piggy":
      return (
        <>
          <g className="ip ip-piggy-coin">
            <circle cx="11.8" cy="4.2" r="2.3" fill={tint ? "#FFFFFF" : "#DBA346"} />
            <circle cx="11.8" cy="4.2" r="1" fill={tint ? "#172727" : "#FFF3CE"} />
          </g>
          <g className="ip ip-piggy-body">
            <ellipse cx="12.2" cy="13.2" rx="7.8" ry="6.2" fill={c("#FFC6B8")} />
            <path
              d="M14.5 5.2C14.5 4.4 15.4 4 16 4.5C16.7 5.1 17 6.2 16.7 7.4L14.5 7.4V5.2Z"
              fill={c("#FF765C")}
            />
            <rect x="19" y="11.2" width="2.8" height="3.8" rx="1.4" fill={c("#FF765C")} />
            <rect x="7.5" y="17.8" width="2.6" height="3.2" rx="1.3" fill={c("#FF765C")} />
            <rect x="14.2" y="17.8" width="2.6" height="3.2" rx="1.3" fill={c("#FF765C")} />
            <rect x="9.2" y="9.2" width="5.2" height="1.8" rx="0.9" fill={tint ? "#FFFFFF" : "#172727"} opacity="0.7" />
            <circle cx="15.8" cy="11.6" r="1.1" fill={tint ? "#FFFFFF" : "#172727"} />
          </g>
        </>
      );

    case "steps":
      return <>
        <g className="ip ip-step-left">
          <path d="M4.1 16.7c-.7-1.4-2.1-3.7-1.5-6.3.6-2.7 3.6-4.3 5.7-2.7 2.8 2 1.1 5.4.8 8.1-.1.7-.5 1-1.2 1.1l-2.6.5c-.5.1-1-.1-1.2-.7Z" fill={c("#F58AA4")} />
          <path d="m5.3 18.9 3.1-.6c.8-.1 1.2.4 1.3 1 .4 3.5-4.2 4.1-5 1.1-.2-.9 0-1.3.6-1.5Z" fill={c("#DB638C")} />
        </g>
        <g className="ip ip-step-right">
          <path d="M20 11c.8-1.6 2-3.8 1.2-6.2-.9-2.9-3.6-4.2-5.8-2.5-2.6 2.1-1 5.3-.6 8 .1.6.4.9 1.1 1l2.7.5c.6.1 1.1-.2 1.4-.8Z" fill={c("#A694EA")} />
          <path d="m15.5 12.8 3.1.6c.8.2 1.1.6.9 1.4-.8 3.2-5.6 2.3-5.1-1 0-.7.4-1.2 1.1-1Z" fill={c("#8267CB")} />
        </g>
      </>;
    case "trophy":
      return (
        <>
          <g className="ip ip-trophy-handles">
            <path
              d="M6.2 6.5H4.8C3.6 6.5 2.8 7.5 3 8.7C3.4 11 5.1 12.6 7.3 12.8L7.8 9.2L6.2 6.5Z"
              fill={c("#F8D994")}
            />
            <path
              d="M17.8 6.5H19.2C20.4 6.5 21.2 7.5 21 8.7C20.6 11 18.9 12.6 16.7 12.8L16.2 9.2L17.8 6.5Z"
              fill={c("#F8D994")}
            />
          </g>
          <g className="ip ip-trophy-cup">
            <path
              d="M6.5 4.5C6.5 3.7 7.2 3 8 3H16C16.8 3 17.5 3.7 17.5 4.5V10C17.5 13 15 15.5 12 15.5C9 15.5 6.5 13 6.5 10V4.5Z"
              fill={c("#DBA346")}
            />
            <rect x="10.4" y="14.8" width="3.2" height="3.6" rx="1" fill={c("#F8D994")} />
            <rect x="7.4" y="18" width="9.2" height="3" rx="1.5" fill={c("#DBA346")} />
          </g>
          <g className="ip ip-trophy-gem">
            <circle cx="12" cy="8.5" r="2.2" fill={tint ? "#FFFFFF" : "#FFF6DA"} />
          </g>
        </>
      );

    case "compass":
      return (
        <>
          <g className="ip ip-compass-ring">
            <circle cx="12" cy="12" r="9.5" fill={c("#BCEAD7")} />
            <circle cx="12" cy="12" r="7" fill={c("#286B51")} opacity="0.16" />
          </g>
          <g className="ip ip-compass-needle">
            <path d="M15.8 8.2L13.5 13.5L8.2 15.8L10.5 10.5L15.8 8.2Z" fill={c("#FF765C")} />
            <path d="M15.8 8.2L13.5 13.5L10.5 10.5L15.8 8.2Z" fill={c("#315EF5")} />
            <circle cx="12" cy="12" r="1.5" fill={tint ? "#FFFFFF" : "#FFFEFA"} />
          </g>
        </>
      );

    case "map-pin":
      return (
        <g className="ip ip-pin-drop">
          <path
            d="M12 2.5C7.8 2.5 4.5 5.8 4.5 10C4.5 15.4 10.2 20.4 11.4 21.3C11.8 21.6 12.2 21.6 12.6 21.3C13.8 20.4 19.5 15.4 19.5 10C19.5 5.8 16.2 2.5 12 2.5Z"
            fill={c("#FF765C")}
          />
          <g className="ip ip-pin-core">
            <circle cx="12" cy="10" r="3.6" fill={tint ? "#FFFFFF" : "#FFE7DF"} />
          </g>
        </g>
      );

    case "utensils":
      return (
        <>
          <circle cx="12" cy="12" r="9" fill={c("#FCEBE2")} />
          <g className="ip ip-utensils-l">
            <rect x="7" y="5.5" width="2.4" height="13" rx="1.2" fill={c("#FF765C")} />
            <rect x="5.8" y="5.5" width="4.8" height="4.4" rx="2" fill={c("#FF765C")} />
          </g>
          <g className="ip ip-utensils-r">
            <rect x="14.2" y="5.5" width="2.6" height="13" rx="1.3" fill={c("#DBA346")} />
            <path d="M13.5 5.5C15.5 5.5 17 7.2 17 9.6C17 11.2 16 12.4 14.5 12.4V5.5Z" fill={c("#DBA346")} />
          </g>
        </>
      );

    case "heart":
      return (
        <g className="ip ip-heart-main">
          <path
            d="M12 20.5C11.6 20.5 11.2 20.3 10.9 20.1C6.2 16.4 3 13.1 3 8.9C3 5.8 5.4 3.5 8.4 3.5C10.1 3.5 11.4 4.3 12 5.4C12.6 4.3 13.9 3.5 15.6 3.5C18.6 3.5 21 5.8 21 8.9C21 13.1 17.8 16.4 13.1 20.1C12.8 20.3 12.4 20.5 12 20.5Z"
            fill={c("#F46B8A")}
          />
          <g className="ip ip-heart-glow">
            <circle cx="8.2" cy="8.2" r="1.9" fill={tint ? "#FFFFFF" : "#FFD5DF"} opacity="0.9" />
          </g>
        </g>
      );

    case "dice":
      return (
        <g className="ip ip-dice-body">
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" fill={c("#C9BCFF")} />
          <rect x="5" y="5" width="14" height="14" rx="4" fill={c("#8E72FF")} />
          <g className="ip ip-dice-dots">
            <circle cx="9" cy="9" r="1.4" fill="#FFFFFF" />
            <circle cx="15" cy="9" r="1.4" fill="#FFFFFF" />
            <circle cx="12" cy="12" r="1.4" fill="#FFFFFF" />
            <circle cx="9" cy="15" r="1.4" fill="#FFFFFF" />
            <circle cx="15" cy="15" r="1.4" fill="#FFFFFF" />
          </g>
        </g>
      );

    case "calendar":
      return (
        <>
          <rect x="3.5" y="4.8" width="17" height="15.7" rx="4.5" fill={c("#DCE5FF")} />
          <path
            d="M3.5 9.3C3.5 6.8 5.5 4.8 8 4.8H16C18.5 4.8 20.5 6.8 20.5 9.3V10.5H3.5V9.3Z"
            fill={c("#315EF5")}
          />
          <g className="ip ip-cal-ring-l">
            <rect x="7" y="2.8" width="2.4" height="4" rx="1.2" fill={c("#FF765C")} />
          </g>
          <g className="ip ip-cal-ring-r">
            <rect x="14.6" y="2.8" width="2.4" height="4" rx="1.2" fill={c("#FF765C")} />
          </g>
          <g className="ip ip-cal-dots">
            <circle cx="8.5" cy="14" r="1.4" fill={c("#315EF5")} />
            <circle cx="12" cy="14" r="1.4" fill={c("#FF765C")} />
            <circle cx="15.5" cy="14" r="1.4" fill={c("#286B51")} />
          </g>
        </>
      );

    case "music":
      return (
        <>
          <circle cx="12" cy="12" r="9.2" fill={c("#EEEAFF")} />
          <g className="ip ip-music-n1">
            <path
              d="M10 15.8V7.6C10 6.8 10.6 6.2 11.4 6L16.6 4.8C17.4 4.6 18.2 5.2 18.2 6V14.4H16.2V8.2L12 9.2V15.8H10Z"
              fill={c("#8E72FF")}
            />
            <circle cx="8.6" cy="16.2" r="2.6" fill={c("#8E72FF")} />
          </g>
          <g className="ip ip-music-n2">
            <circle cx="15.8" cy="14.8" r="2.6" fill={c("#F46B8A")} />
          </g>
        </>
      );

    case "note":
      return (
        <>
          <rect x="4" y="3.5" width="16" height="17" rx="4.5" fill={c("#FFE9DC")} />
          <g className="ip ip-note-l1">
            <rect x="7.2" y="8" width="9.6" height="2.2" rx="1.1" fill={c("#FF765C")} />
          </g>
          <g className="ip ip-note-l2">
            <rect x="7.2" y="12" width="7.2" height="2.2" rx="1.1" fill={c("#F46B8A")} />
          </g>
          <g className="ip ip-note-dot">
            <circle cx="16.5" cy="16.5" r="2.5" fill={c("#C7EFDF")} />
          </g>
        </>
      );

    case "gift":
      return (
        <>
          <g className="ip ip-gift-box">
            <rect x="4" y="9.5" width="16" height="11" rx="3.5" fill={c("#FFC5D4")} />
            <rect x="10.6" y="9.5" width="2.8" height="11" rx="1" fill={c("#DBA346")} />
          </g>
          <g className="ip ip-gift-lid">
            <rect x="3" y="6.8" width="18" height="4.4" rx="2.2" fill={c("#F46B8A")} />
            <rect x="10.6" y="6.8" width="2.8" height="4.4" rx="1" fill={c("#DBA346")} />
            <circle cx="9.6" cy="5.2" r="2.2" fill={c("#DBA346")} />
            <circle cx="14.4" cy="5.2" r="2.2" fill={c("#DBA346")} />
          </g>
        </>
      );

    case "camera":
      return (
        <>
          <rect x="8" y="4" width="8" height="3.5" rx="1.6" fill={c("#9BB4FF")} />
          <rect x="3" y="6" width="18" height="13.5" rx="4.5" fill={c("#315EF5")} />
          <g className="ip ip-cam-lens">
            <circle cx="12" cy="12.8" r="4.2" fill={tint ? "#FFFFFF" : "#C7EFDF"} />
            <circle cx="12" cy="12.8" r="2.1" fill={c("#172727")} />
          </g>
          <g className="ip ip-cam-flash">
            <circle cx="17.5" cy="9.2" r="1.2" fill={tint ? "#FFFFFF" : "#FF765C"} />
          </g>
        </>
      );

    case "star":
      return (
        <g className="ip ip-star-body">
          <path
            d="M12 2.8C12.6 2.8 13.1 3.1 13.4 3.7L15.4 7.7L19.8 8.4C20.9 8.6 21.4 10 20.6 10.8L17.4 13.9L18.1 18.3C18.3 19.4 17.1 20.3 16.1 19.7L12 17.6L7.9 19.7C6.9 20.3 5.7 19.4 5.9 18.3L6.6 13.9L3.4 10.8C2.6 10 3.1 8.6 4.2 8.4L8.6 7.7L10.6 3.7C10.9 3.1 11.4 2.8 12 2.8Z"
            fill={c("#DBA346")}
          />
          <g className="ip ip-star-shine">
            <circle cx="10.5" cy="9.5" r="1.5" fill={tint ? "#FFFFFF" : "#FFF3CE"} opacity="0.88" />
          </g>
        </g>
      );

    case "check":
      return (
        <>
          <g className="ip ip-check-ring">
            <circle cx="12" cy="12" r="9.5" fill="#C7EFDF" />
          </g>
          <g className="ip ip-check-mark">
            <path
              d="M8.2 12.2C7.7 11.7 7.7 10.9 8.2 10.4C8.7 9.9 9.5 9.9 10 10.4L11.2 11.6L14.5 8.3C15 7.8 15.8 7.8 16.3 8.3C16.8 8.8 16.8 9.6 16.3 10.1L12.1 14.3C11.6 14.8 10.8 14.8 10.3 14.3L8.2 12.2Z"
              fill={c("#286B51")}
            />
          </g>
        </>
      );

    case "plus":
      return (
        <>
          <circle cx="12" cy="12" r="9.2" fill="#E9EDFF" />
          <g className="ip ip-plus-arms">
            <rect x="10.8" y="6.8" width="2.4" height="10.4" rx="1.2" fill={c("#315EF5")} />
            <rect x="6.8" y="10.8" width="10.4" height="2.4" rx="1.2" fill={c("#315EF5")} />
          </g>
        </>
      );

    case "trash":
      return (
        <>
          <g className="ip ip-trash-lid">
            <rect x="5" y="6" width="14" height="2.6" rx="1.3" fill={c("#F2A6A0")} />
            <rect x="9.2" y="3.6" width="5.6" height="2.4" rx="1.2" fill={c("#BA4652")} />
          </g>
          <path
            d="M6.5 9.2H17.5L16.7 18.2C16.6 19.6 15.4 20.6 14 20.6H10C8.6 20.6 7.4 19.6 7.3 18.2L6.5 9.2Z"
            fill={c("#BA4652")}
          />
          <rect x="9.6" y="11.5" width="1.8" height="6" rx="0.9" fill="#FFFFFF" opacity="0.7" />
          <rect x="12.6" y="11.5" width="1.8" height="6" rx="0.9" fill="#FFFFFF" opacity="0.7" />
        </>
      );

    case "edit":
      return (
        <>
          <rect x="4" y="17.5" width="16" height="2.8" rx="1.4" fill={c("#DCE5FF")} />
          <g className="ip ip-edit-pen">
            <path
              d="M14.4 4.8C15.2 4 16.5 4 17.3 4.8L19.2 6.7C20 7.5 20 8.8 19.2 9.6L10.3 18.5L5.2 18.8L5.5 13.7L14.4 4.8Z"
              fill={c("#315EF5")}
            />
            <path
              d="M12.6 6.6L17.4 11.4L19.2 9.6C20 8.8 20 7.5 19.2 6.7L17.3 4.8C16.5 4 15.2 4 14.4 4.8L12.6 6.6Z"
              fill={c("#FF765C")}
            />
          </g>
        </>
      );

    case "cloud":
      return (
        <g className="ip ip-cloud-body">
          <path
            d="M7.5 18.5H16.8C19.2 18.5 21 16.7 21 14.4C21 12.3 19.4 10.6 17.4 10.4C16.8 7.5 14.3 5.5 11.3 5.5C7.9 5.5 5.2 8.2 5.2 11.6C3.9 12.1 3 13.4 3 14.9C3 16.9 4.6 18.5 7.5 18.5Z"
            fill={c("#A8C0FF")}
          />
          <g className="ip ip-cloud-glow">
            <circle cx="15" cy="14" r="3" fill={c("#315EF5")} opacity="0.45" />
          </g>
        </g>
      );

    case "sync":
      return (
        <>
          <circle cx="12" cy="12" r="9.2" fill={c("#C7EFDF")} />
          <g className="ip ip-sync-arrows">
            <path
              d="M16.4 9.5C15.5 7.9 13.9 7 12 7C9.5 7 7.4 8.8 7.1 11.2H9.3C9.6 9.9 10.7 9 12 9C13.1 9 14.1 9.6 14.6 10.6L13.1 11.5L17.2 12.6L18.1 8.5L16.4 9.5Z"
              fill={c("#286B51")}
            />
            <path
              d="M7.6 14.5C8.5 16.1 10.1 17 12 17C14.5 17 16.6 15.2 16.9 12.8H14.7C14.4 14.1 13.3 15 12 15C10.9 15 9.9 14.4 9.4 13.4L10.9 12.5L6.8 11.4L5.9 15.5L7.6 14.5Z"
              fill={c("#315EF5")}
            />
          </g>
        </>
      );

    case "user":
      return (
        <>
          <path
            d="M5 18.8C5 15.4 8.1 13.5 12 13.5C15.9 13.5 19 15.4 19 18.8C19 19.7 18.2 20.5 17.2 20.5H6.8C5.8 20.5 5 19.7 5 18.8Z"
            fill={c("#9AB6FF")}
          />
          <g className="ip ip-user-head">
            <circle cx="12" cy="8.2" r="4.2" fill={c("#315EF5")} />
          </g>
        </>
      );

    case "flame":
      return (
        <>
          <g className="ip ip-flame-outer">
            <path
              d="M12.5 2.5C12.5 2.5 18.5 6.8 18.5 13.2C18.5 17.2 15.6 20.5 12 20.5C8.4 20.5 5.5 17.2 5.5 13.2C5.5 10.2 7.2 7.8 8.8 6.4C8.9 8.2 10 9.4 10 9.4C10 9.4 9.8 5.2 12.5 2.5Z"
              fill={c("#FF765C")}
            />
          </g>
          <g className="ip ip-flame-inner">
            <path
              d="M12 11.5C12 11.5 14.8 13.5 14.8 16C14.8 17.7 13.5 19 12 19C10.5 19 9.2 17.7 9.2 16C9.2 14.2 10.5 12.6 12 11.5Z"
              fill={tint ? "#FFFFFF" : "#FFE0A3"}
            />
          </g>
        </>
      );

    case "crown":
      return (
        <g className="ip ip-crown-body">
          <path
            d="M3.8 8.6C3.5 7.8 4.4 7.1 5.1 7.6L8.8 10.4L11.1 5.5C11.5 4.7 12.5 4.7 12.9 5.5L15.2 10.4L18.9 7.6C19.6 7.1 20.5 7.8 20.2 8.6L18.5 16.8C18.3 17.8 17.4 18.5 16.4 18.5H7.6C6.6 18.5 5.7 17.8 5.5 16.8L3.8 8.6Z"
            fill={c("#DBA346")}
          />
          <g className="ip ip-crown-gem">
            <circle cx="12" cy="14" r="1.7" fill={tint ? "#FFFFFF" : "#FFF6DA"} />
          </g>
        </g>
      );

    case "moon":
      return (
        <>
          <g className="ip ip-moon-body">
            <path
              d="M14.5 3.5C10 3.9 6.5 7.7 6.5 12.3C6.5 17.2 10.5 21 15.4 21C17.2 21 18.9 20.4 20.3 19.4C16.2 19.2 13 15.8 13 11.7C13 8.5 14.9 5.7 17.7 4.4C16.7 3.8 15.6 3.5 14.5 3.5Z"
              fill={c("#8E72FF")}
            />
          </g>
          <g className="ip ip-moon-stars">
            <circle cx="7" cy="6.5" r="1.4" fill={c("#FFD88A")} />
            <circle cx="18.5" cy="9.5" r="1.1" fill={c("#FFD88A")} />
          </g>
        </>
      );

    case "sun":
      return (
        <>
          <g className="ip ip-sun-rays">
            <circle cx="12" cy="4.2" r="1.5" fill={c("#FFE0A3")} />
            <circle cx="12" cy="19.8" r="1.5" fill={c("#FFE0A3")} />
            <circle cx="4.2" cy="12" r="1.5" fill={c("#FFE0A3")} />
            <circle cx="19.8" cy="12" r="1.5" fill={c("#FFE0A3")} />
            <circle cx="6.5" cy="6.5" r="1.4" fill={c("#FFE0A3")} />
            <circle cx="17.5" cy="6.5" r="1.4" fill={c("#FFE0A3")} />
            <circle cx="6.5" cy="17.5" r="1.4" fill={c("#FFE0A3")} />
            <circle cx="17.5" cy="17.5" r="1.4" fill={c("#FFE0A3")} />
          </g>
          <g className="ip ip-sun-core">
            <circle cx="12" cy="12" r="5.5" fill={c("#DBA346")} />
          </g>
        </>
      );

    case "coffee":
      return (
        <>
          <g className="ip ip-coffee-s1">
            <circle cx="9.2" cy="4.8" r="1.3" fill={c("#F5D9C6")} />
          </g>
          <g className="ip ip-coffee-s2">
            <circle cx="13" cy="4.2" r="1.5" fill={c("#F5D9C6")} />
          </g>
          <g className="ip ip-coffee-cup">
            <path
              d="M17.5 10H19C20.4 10 21.5 11.1 21.5 12.5C21.5 13.9 20.4 15 19 15H17.5V10Z"
              fill={c("#D4C2B0")}
            />
            <path
              d="M4.5 9.5C4.5 8.7 5.2 8 6 8H16C16.8 8 17.5 8.7 17.5 9.5V14.2C17.5 17.5 14.8 20 11 20C7.2 20 4.5 17.5 4.5 14.2V9.5Z"
              fill={c("#8C5E4A")}
            />
          </g>
        </>
      );

    case "ticket":
      return (
        <g className="ip ip-ticket-body">
          <path
            d="M3.5 8C3.5 6.9 4.4 6 5.5 6H18.5C19.6 6 20.5 6.9 20.5 8V10.2C19.4 10.2 18.5 11 18.5 12C18.5 13 19.4 13.8 20.5 13.8V16C20.5 17.1 19.6 18 18.5 18H5.5C4.4 18 3.5 17.1 3.5 16V13.8C4.6 13.8 5.5 13 5.5 12C5.5 11 4.6 10.2 3.5 10.2V8Z"
            fill={c("#FF765C")}
          />
          <circle cx="12" cy="12" r="2.2" fill={tint ? "#FFFFFF" : "#FFF3EE"} />
        </g>
      );

    case "clock":
      return (
        <>
          <circle cx="12" cy="12" r="9.2" fill={c("#FCEBE2")} />
          <circle cx="12" cy="12" r="6.8" fill={c("#FF765C")} opacity="0.2" />
          <g className="ip ip-clock-min">
            <rect x="11" y="7" width="2.2" height="5.8" rx="1.1" fill={c("#172727")} />
          </g>
          <g className="ip ip-clock-hour">
            <rect x="11" y="11" width="5" height="2.2" rx="1.1" fill={c("#FF765C")} />
          </g>
        </>
      );

    case "chevron-right":
      return (
        <g className="ip ip-chevron-nudge">
          <path
            d="M9.4 6.6C9.9 6.1 10.7 6.1 11.2 6.6L15.8 11.2C16.3 11.7 16.3 12.5 15.8 13L11.2 17.6C10.7 18.1 9.9 18.1 9.4 17.6C8.9 17.1 8.9 16.3 9.4 15.8L13.1 12.1L9.4 8.4C8.9 7.9 8.9 7.1 9.4 6.6Z"
            fill={c("#65716C")}
          />
        </g>
      );

    case "chevron-left":
      return (
        <g className="ip ip-chevron-nudge">
          <path
            d="M14.6 6.6C14.1 6.1 13.3 6.1 12.8 6.6L8.2 11.2C7.7 11.7 7.7 12.5 8.2 13L12.8 17.6C13.3 18.1 14.1 18.1 14.6 17.6C15.1 17.1 15.1 16.3 14.6 15.8L10.9 12.1L14.6 8.4C15.1 7.9 15.1 7.1 14.6 6.6Z"
            fill={c("#65716C")}
          />
        </g>
      );

    case "close":
      return (
        <g className="ip ip-close-x" fill={c("#493340")}>
          <rect x="3" y="10.8" width="18" height="2.4" rx="1.2" transform="rotate(45 12 12)" />
          <rect x="3" y="10.8" width="18" height="2.4" rx="1.2" transform="rotate(-45 12 12)" />
        </g>
      );

    case "shuffle":
      return (
        <>
          <rect x="3" y="4" width="18" height="16" rx="5" fill={c("#E9EDFF")} />
          <g className="ip ip-shuffle-a">
            <path
              d="M7 9H10.2C11.1 9 11.9 9.5 12.4 10.3L14.2 13.2C14.6 13.7 15.1 14 15.8 14H17.5V15.8H15.8C14.5 15.8 13.3 15.1 12.6 14L10.8 11.2C10.5 10.8 10.1 10.8 9.8 10.8H7V9Z"
              fill={c("#315EF5")}
            />
          </g>
          <g className="ip ip-shuffle-b">
            <path
              d="M7 14H9.8C10.2 14 10.5 13.9 10.8 13.5L12.6 10.7C13.3 9.6 14.5 9 15.8 9H17.5V10.8H15.8C15.1 10.8 14.6 11.1 14.2 11.6L12.4 14.5C11.9 15.3 11.1 15.8 10.2 15.8H7V14Z"
              fill={c("#F46B8A")}
            />
          </g>
        </>
      );

    case "share":
      return (
        <g className="ip ip-share-nodes">
          <rect x="9" y="8" width="6.5" height="2" rx="1" transform="rotate(-28 9 8)" fill={c("#9AB6FF")} />
          <rect x="9.5" y="13" width="6.5" height="2" rx="1" transform="rotate(28 9.5 13)" fill={c("#C7EFDF")} />
          <circle cx="17" cy="6.5" r="3" fill={c("#315EF5")} />
          <circle cx="7" cy="12" r="3" fill={c("#FF765C")} />
          <circle cx="17" cy="17.5" r="3" fill={c("#286B51")} />
        </g>
      );

    case "copy":
      return (
        <>
          <rect x="7" y="7" width="12.5" height="13.5" rx="3.5" fill={c("#9AB6FF")} />
          <g className="ip ip-copy-top">
            <rect x="4.5" y="3.5" width="12.5" height="13.5" rx="3.5" fill={c("#315EF5")} />
            <rect x="7.5" y="7.5" width="6.5" height="2" rx="1" fill="#FFFFFF" opacity="0.85" />
            <rect x="7.5" y="11" width="5" height="2" rx="1" fill="#FFFFFF" opacity="0.85" />
          </g>
        </>
      );

    case "settings":
      return (
        <g className="ip ip-settings-gear">
          {[0, 45, 90, 135].map((angle) => (
            <rect key={angle} x="10" y="2.5" width="4" height="19" rx="2" transform={`rotate(${angle} 12 12)`} fill={c("#9AB6FF")} />
          ))}
          <circle cx="12" cy="12" r="7.4" fill={c("#DCE5FF")} />
          <circle cx="12" cy="12" r="5" fill={c("#315EF5")} />
          <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" />
        </g>
      );

    case "spark":
      return (
        <>
          <g className="ip ip-spark-main">
            <path
              d="M12 2.5C12.7 7.1 16.9 11.3 21.5 12C16.9 12.7 12.7 16.9 12 21.5C11.3 16.9 7.1 12.7 2.5 12C7.1 11.3 11.3 7.1 12 2.5Z"
              fill={c("#FF765C")}
            />
          </g>
          <g className="ip ip-spark-sub">
            <circle cx="18.2" cy="5.8" r="1.8" fill={c("#DBA346")} />
            <circle cx="6" cy="18" r="1.4" fill={c("#C7EFDF")} />
          </g>
        </>
      );

    case "target":
      return (
        <>
          <circle cx="12" cy="12" r="9.2" fill={c("#FCEBE2")} />
          <g className="ip ip-target-mid">
            <circle cx="12" cy="12" r="6" fill={c("#FF765C")} />
          </g>
          <g className="ip ip-target-core">
            <circle cx="12" cy="12" r="2.8" fill="#FFFFFF" />
          </g>
        </>
      );

    case "smile":
      return (
        <>
          <circle cx="12" cy="12" r="9.2" fill={c("#C7EFDF")} />
          <g className="ip ip-smile-eyes">
            <circle cx="9" cy="10.2" r="1.3" fill={c("#172727")} />
            <circle cx="15" cy="10.2" r="1.3" fill={c("#172727")} />
          </g>
          <g className="ip ip-smile-mouth">
            <path
              d="M8.5 13.8C9.2 15.4 10.5 16.2 12 16.2C13.5 16.2 14.8 15.4 15.5 13.8H8.5Z"
              fill={c("#286B51")}
            />
          </g>
        </>
      );

    case "bolt":
      return (
        <g className="ip ip-bolt-zap">
          <path
            d="M13.6 2.8C14 2.8 14.3 3.2 14.2 3.6L12.9 10H17.5C18.3 10 18.8 10.9 18.3 11.6L11.2 20.8C10.7 21.4 9.7 20.9 9.9 20.1L11.1 14H6.5C5.7 14 5.2 13.1 5.7 12.4L12.8 3.2C13 2.9 13.3 2.8 13.6 2.8Z"
            fill={c("#DBA346")}
          />
        </g>
      );
  }
}
