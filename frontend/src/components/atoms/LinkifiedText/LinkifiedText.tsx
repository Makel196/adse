import { splitNoteLinks } from "@/utils/noteLinks";
import { colors } from "@/constants/theme";

export function LinkifiedText({ text }: { text: string }) {
  // The Android host opens same-frame user gestures in the system browser.
  const nativeAndroid = typeof navigator !== "undefined" && /ADSEAndroid\//i.test(navigator.userAgent);
  return <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
    {splitNoteLinks(text).map((part, index) => part.href ? (
      <a
        key={index}
        href={part.href}
        target={nativeAndroid ? "_self" : "_blank"}
        rel="noopener noreferrer"
        referrerPolicy="no-referrer"
        style={{ color: colors.primary, textDecoration: "underline", textUnderlineOffset: 3, overflowWrap: "anywhere" }}
      >{part.text}</a>
    ) : part.text)}
  </span>;
}
