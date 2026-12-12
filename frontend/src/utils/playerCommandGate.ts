export interface PlayerCommand {
  playing: boolean;
  position: number;
  issuedAt: number;
  deadline: number;
  stableSince: number | null;
}

export interface PlayerObservation {
  playing: boolean;
  position: number;
  at: number;
  settled: boolean;
  sampled: boolean;
}

export function playerCommand(playing: boolean, position: number, at: number): PlayerCommand {
  return { playing, position, issuedAt: at, deadline: at + 8000, stableSince: null };
}

/** A queued seek can briefly play a cued iframe. Never publish that as a user command. */
export function observePlayerCommand(command: PlayerCommand | null, observation: PlayerObservation): {
  command: PlayerCommand | null;
  suppress: boolean;
  pauseAgain: boolean;
} {
  if (!command) return { command: null, suppress: false, pauseAgain: false };
  const pauseAgain = !command.playing && observation.playing;
  // Expiring an unacknowledged command releases its gate, not its intermediate event.
  if (observation.at >= command.deadline) return { command: null, suppress: true, pauseAgain };
  const elapsed = command.playing ? Math.max(0, observation.at - command.issuedAt) / 1000 : 0;
  const nearPosition = observation.position >= command.position - 1.5 && observation.position <= command.position + elapsed + 1.75;
  const matches = observation.settled && observation.playing === command.playing && nearPosition;
  if (!matches) return { command: { ...command, stableSince: null }, suppress: true, pauseAgain };
  if (!observation.sampled) return { command, suppress: true, pauseAgain: false };
  const stableSince = command.stableSince ?? observation.at;
  // Two stable observations are needed; an early PAUSED callback alone is not a seek acknowledgement.
  return {
    command: observation.at - stableSince >= 350 ? null : { ...command, stableSince },
    suppress: true,
    pauseAgain: false,
  };
}
