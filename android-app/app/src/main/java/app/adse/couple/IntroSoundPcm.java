package app.adse.couple;

/** Original, bounded four-note PCM; no file, network or device settings required. */
public final class IntroSoundPcm {
    public static final int SAMPLE_RATE = 44100;
    public static final double DURATION_SECONDS = 0.9;
    private static final double MASTER_LEVEL = 0.18;
    private static final int[] MIDI = { 62, 69, 78, 81 };
    private static final double[] OFFSETS = { 0, 0.12, 0.24, 0.36 };
    private static final double[] DURATIONS = { 0.22, 0.24, 0.28, 0.34 };
    private static final double[] VELOCITIES = { 0.43, 0.38, 0.35, 0.33 };
    private IntroSoundPcm() {}

    public static short[] render(String theme, int volume) {
        if ((!"petal".equals(theme) && !"moonlight".equals(theme)) || volume < 1 || volume > 100)
            throw new IllegalArgumentException("Invalid intro sound settings");
        boolean night = "moonlight".equals(theme);
        double level = MASTER_LEVEL * volume / 100.0 * (night ? 0.88 : 1.0);
        double[] frequencies = new double[MIDI.length];
        for (int note = 0; note < MIDI.length; note++)
            frequencies[note] = 440.0 * Math.pow(2.0, (MIDI[note] - 69) / 12.0) * (night ? 0.5 : 1.0);
        short[] result = new short[(int) Math.round(SAMPLE_RATE * DURATION_SECONDS)];
        for (int sample = 0; sample < result.length; sample++) {
            double time = (double) sample / SAMPLE_RATE;
            double value = 0;
            for (int note = 0; note < MIDI.length; note++) {
                double local = time - OFFSETS[note];
                if (local < 0 || local >= DURATIONS[note]) continue;
                double frequency = frequencies[note];
                double attack = Math.min(1.0, local / 0.009);
                double release = Math.min(1.0, (DURATIONS[note] - local) / 0.020);
                double envelope = attack * release * Math.exp(-4.5 * local / DURATIONS[note]);
                double wave = Math.sin(2 * Math.PI * frequency * local) +
                    (night ? 0.08 : 0.16) * Math.sin(2 * Math.PI * frequency * 2.002 * local);
                value += VELOCITIES[note] * envelope * wave;
            }
            result[sample] = (short) Math.round(Math.max(-1.0, Math.min(1.0, value * level)) * Short.MAX_VALUE);
        }
        return result;
    }
}
