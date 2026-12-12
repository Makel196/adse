import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { observePlayerCommand, playerCommand } from "./playerCommandGate";

describe("remote player command acknowledgements", () => {
  it("does not turn an asynchronous cued seek into a user resume", () => {
    let command = playerCommand(false, 17, 0);
    let result = observePlayerCommand(command, { playing: false, position: 17, at: 50, settled: true, sampled: false });
    assert.equal(result.suppress, true);
    assert.notEqual(result.command, null);
    result = observePlayerCommand(result.command, { playing: true, position: 18, at: 1900, settled: true, sampled: false });
    assert.equal(result.suppress, true);
    assert.equal(result.pauseAgain, true);
    command = result.command!;
    result = observePlayerCommand(command, { playing: false, position: 17.1, at: 2100, settled: true, sampled: true });
    assert.notEqual(result.command, null);
    result = observePlayerCommand(result.command, { playing: false, position: 17.1, at: 2600, settled: true, sampled: true });
    assert.equal(result.command, null);
    assert.equal(result.suppress, true);
  });

  it("allows a genuine iframe play after the paused seek is acknowledged", () => {
    let result = observePlayerCommand(playerCommand(false, 17, 0), { playing: false, position: 17, at: 500, settled: true, sampled: true });
    result = observePlayerCommand(result.command, { playing: false, position: 17, at: 1000, settled: true, sampled: true });
    assert.equal(result.command, null);
    result = observePlayerCommand(result.command, { playing: true, position: 17.2, at: 1100, settled: true, sampled: false });
    assert.equal(result.suppress, false);
    assert.equal(result.pauseAgain, false);
  });

  it("does not acknowledge buffering or the old seek position", () => {
    let result = observePlayerCommand(playerCommand(true, 45, 0), { playing: true, position: 45, at: 500, settled: false, sampled: true });
    assert.equal(result.command?.stableSince, null);
    result = observePlayerCommand(result.command, { playing: true, position: 4, at: 1000, settled: true, sampled: true });
    assert.equal(result.command?.stableSince, null);
    result = observePlayerCommand(result.command, { playing: true, position: 45.1, at: 1500, settled: true, sampled: true });
    result = observePlayerCommand(result.command, { playing: true, position: 45.6, at: 2000, settled: true, sampled: true });
    assert.equal(result.command, null);
  });

  it("bounds a stalled command without publishing its last transient playing event", () => {
    const result = observePlayerCommand(playerCommand(false, 17, 0), { playing: true, position: 19, at: 8000, settled: true, sampled: false });
    assert.equal(result.command, null);
    assert.equal(result.suppress, true);
    assert.equal(result.pauseAgain, true);
  });
});
