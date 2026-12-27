import { useState } from "react";
import type { LoveNoteItem } from "@shared/types";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { getPartners } from "@/utils/partners";
import { openReport } from "@/utils/safety";
import { REACTION_IDS, REACTIONS } from "@/utils/reactions";

/** One reaction per person on a note or poem. */
export function NoteReactions({ note }: { note: LoveNoteItem }) {
  const { state, activePartner, reactToLoveNote } = useAppStore();
  const [open, setOpen] = useState(false);
  const me = activePartner ?? "adil";
  const partners = getPartners(state);
  const mine = note.reactions?.[me]?.id;
  const given = (["adil", "sevgi"] as const).flatMap(seat => {
    const id = note.reactions?.[seat]?.id;
    return id ? [{ seat, id }] : [];
  });
  return <div className="note-reactions">
    <div className="note-reactions__row">
      {given.map(({ seat, id }) => <Squircle key={seat} as="span" radius={radii.button} background={colors.surfaceRaised}
        className="note-reactions__given">
        <span role="img" aria-label={REACTIONS[id].label}>{REACTIONS[id].emoji}</span>
        <span className="note-reactions__name">{seat === me ? "Sen" : partners[seat].name}</span>
      </Squircle>)}
      <Squircle as="button" type="button" radius={radii.button} background={colors.surfaceRaised}
        className="note-reactions__toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <Icon name="smile" size={18} />
        {mine ? "Değiştir" : "İfade bırak"}
      </Squircle>
    </div>
    {open && <div className="note-reactions__choices" role="group" aria-label="İfadeni seç">
      {REACTION_IDS.map(id => <Squircle key={id} as="button" type="button" radius={radii.button}
        background={mine === id ? colors.primarySoft : colors.surfaceRaised} aria-pressed={mine === id}
        aria-label={REACTIONS[id].label} title={REACTIONS[id].label}
        onClick={() => { reactToLoveNote(note.id, id); setOpen(false); }}>{REACTIONS[id].emoji}</Squircle>)}
      {note.author !== me && <button type="button" className="note-reactions__report" onClick={() => { setOpen(false); openReport(note.id); }}>Şikâyet et</button>}
    </div>}
  </div>;
}
