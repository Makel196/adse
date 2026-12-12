import { SOUND_CUES, type SoundCue } from "./soundTheme";

const CONTROL_SELECTOR = [
  "button", "input", "a[href]", "summary",
  "[role='button']", "[role='tab']", "[role='switch']", "[role='menuitem']",
  "[role='checkbox']", "[role='radio']",
].join(",");
const ACTIVATION_INPUT_TYPES = new Set(["button", "submit", "reset", "checkbox", "radio"]);
const CUES = new Set<string>(SOUND_CUES);

/** Classifies one activated control; gesture trust and playback belong to the caller. */
export function getInteractionSound(target: EventTarget | null): SoundCue | null {
  if (typeof Element === "undefined" || !(target instanceof Element)) return null;
  if (target.closest("[data-sound='off'],[aria-disabled='true'],[inert],[hidden]")) return null;

  const editable = target.closest("[contenteditable]");
  if (editable && editable.getAttribute("contenteditable")?.toLowerCase() !== "false") return null;

  const field = target.closest("input,textarea,select");
  if (field && (!field.matches("input") || !ACTIVATION_INPUT_TYPES.has(field.getAttribute("type")?.toLowerCase() ?? "text")))
    return null;

  const control = target.closest(CONTROL_SELECTOR);
  // :disabled also covers native controls disabled by a surrounding fieldset.
  if (!control || control.matches(":disabled")) return null;
  const cue = control.getAttribute("data-sound");
  return cue && CUES.has(cue) ? cue as SoundCue : "tap";
}
