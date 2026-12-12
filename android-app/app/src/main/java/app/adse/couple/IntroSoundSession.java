package app.adse.couple;

import java.security.SecureRandom;

/** A fresh capability is minted only after a trusted page commits. */
public final class IntroSoundSession {
    private final SecureRandom random = new SecureRandom();
    private int generation = -1;
    private String token;
    private boolean played;

    public void newPage(int nextGeneration) {
        generation = nextGeneration;
        token = null;
        played = false;
    }

    public void invalidate() { newPage(-1); }

    public String committedToken(int currentGeneration) {
        if (currentGeneration < 0 || currentGeneration != generation) return null;
        if (token == null) {
            byte[] bytes = new byte[16];
            random.nextBytes(bytes);
            StringBuilder value = new StringBuilder(32);
            for (byte item : bytes) value.append(String.format(java.util.Locale.ROOT, "%02x", item & 255));
            token = value.toString();
        }
        return token;
    }

    public String currentToken(int currentGeneration) {
        return currentGeneration == generation ? token : null;
    }

    public boolean consumePlay(int currentGeneration, boolean foreground) {
        if (!foreground || currentGeneration != generation || token == null || played) return false;
        played = true;
        return true;
    }
}
