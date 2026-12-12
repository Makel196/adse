package app.adse.couple;

public final class IntroSoundChecks {
    private static int checks;
    private static void check(boolean value) {
        checks++;
        if (!value) throw new AssertionError("Intro sound check " + checks + " failed");
    }
    private static void rejectsPcm(String theme, int volume) {
        try { IntroSoundPcm.render(theme, volume); check(false); }
        catch (IllegalArgumentException expected) { check(true); }
    }
    private static double rms(short[] pcm, int length) {
        double total = 0;
        for (int index = 0; index < length; index++) total += (double) pcm[index] * pcm[index];
        return Math.sqrt(total / length);
    }
    private static int crossings(short[] pcm, int length) {
        int count = 0;
        for (int index = 1; index < length; index++) if (pcm[index - 1] < 0 && pcm[index] >= 0) count++;
        return count;
    }
    public static void main(String[] args) {
        String token = "0123456789abcdef0123456789abcdef";
        String play = "adse://intro?action=play&theme=petal&volume=35&token=" + token;
        String stop = "adse://intro?action=stop&token=" + token;
        for (String theme : new String[] { "petal", "moonlight" }) {
            for (int volume : new int[] { 1, 35, 100 }) {
                TrustedNavigation.IntroRequest request = TrustedNavigation.introSoundSettings(
                    "adse://intro?action=play&theme=" + theme + "&volume=" + volume + "&token=" + token,
                    TrustedNavigation.HOME, true, token);
                check(request != null && request.play && request.theme.equals(theme) && request.volume == volume);
            }
        }
        TrustedNavigation.IntroRequest stopping = TrustedNavigation.introSoundSettings(stop, TrustedNavigation.HOME, true, token);
        check(stopping != null && !stopping.play && stopping.volume == 0);
        check(TrustedNavigation.introSoundSettings("adse://intro?token=" + token + "&volume=35&theme=petal&action=play", TrustedNavigation.HOME, true, token) != null);
        check(TrustedNavigation.invitationTarget(play) == null);
        for (String invalid : new String[] {
            play + "&extra=1", play + "&action=stop", play + "&token=" + token,
            play + "&theme=moonlight", play + "&volume=35", stop + "&theme=petal",
            stop + "&volume=35", stop + "&token=" + token, play + "&", play + "#fragment", play + "#",
            play.replace("intro?", "intro/?"), play.replace("intro?", "intro/path?"),
            play.replace("intro?", "intro:443?"), play.replace("intro?", "user@intro?"),
            play.replace("adse://intro", "https://intro"), play.replace("adse://intro", "adse://other"),
            play.replace("action=play", "action=load"), play.replace("action=play", "%61ction=play"),
            play.replace("theme=petal", "theme=unknown"), play.replace("theme=petal", "theme=%70etal"),
            play.replace("volume=35", "volume=0"), play.replace("volume=35", "volume=101"),
            play.replace("volume=35", "volume=-1"), play.replace("volume=35", "volume=035"),
            play.replace("volume=35", "volume=1.0"), play.replace("volume=35", "volume=+1"),
            play.replace("volume=35", "volume="), play.replace("&theme=petal", ""),
            play.replace(token, token.toUpperCase(java.util.Locale.ROOT)), play.replace(token, "short"),
            "adse://intro?action=stop", "adse://intro", "adse://intro?", null
        }) check(TrustedNavigation.introSoundSettings(invalid, TrustedNavigation.HOME, true, token) == null);
        for (String current : new String[] { "https://evil.example/", "https://makel196.github.io/Kestrim/", "http://makel196.github.io/adse/", null })
            check(TrustedNavigation.introSoundSettings(play, current, true, token) == null);
        check(TrustedNavigation.introSoundSettings(play, TrustedNavigation.HOME, false, token) == null);
        check(TrustedNavigation.introSoundSettings(stop, TrustedNavigation.HOME, false, token) == null);
        for (String expected : new String[] { null, "", "0".repeat(32), token.toUpperCase(java.util.Locale.ROOT) })
            check(TrustedNavigation.introSoundSettings(play, TrustedNavigation.HOME, true, expected) == null);

        IntroSoundSession session = new IntroSoundSession();
        check(session.currentToken(1) == null && !session.consumePlay(1, true));
        session.newPage(1);
        check(!session.consumePlay(1, true));
        String first = session.committedToken(1);
        check(first != null && first.matches("[a-f0-9]{32}"));
        check(first.equals(session.committedToken(1)));
        check(!session.consumePlay(1, false));
        check(!session.consumePlay(2, true));
        check(session.consumePlay(1, true));
        check(!session.consumePlay(1, true));
        check(first.equals(session.currentToken(1)));
        session.newPage(2);
        check(session.currentToken(2) == null && session.currentToken(1) == null);
        String second = session.committedToken(2);
        check(second != null && !second.equals(first));
        check(TrustedNavigation.introSoundSettings(play.replace(token, first), TrustedNavigation.HOME, true, second) == null);
        check(session.committedToken(1) == null);
        check(session.consumePlay(2, true));
        session.invalidate();
        check(session.currentToken(2) == null && session.committedToken(2) == null && !session.consumePlay(2, true));

        short[] petal = IntroSoundPcm.render("petal", 100);
        short[] moon = IntroSoundPcm.render("moonlight", 100);
        short[] half = IntroSoundPcm.render("petal", 50);
        check(petal.length == 39690 && petal.length == moon.length && half.length == petal.length);
        check(petal[0] == 0 && petal[petal.length - 1] == 0 && moon[0] == 0 && moon[moon.length - 1] == 0);
        int peak = 0;
        int jump = 0;
        boolean scaling = true;
        boolean silentTail = true;
        for (int index = 0; index < petal.length; index++) {
            peak = Math.max(peak, Math.abs((int) petal[index]));
            if (index > 0) jump = Math.max(jump, Math.abs(petal[index] - petal[index - 1]));
            if (Math.abs(half[index] * 2 - petal[index]) > 1) scaling = false;
            if (index > IntroSoundPcm.SAMPLE_RATE * 0.71 && (petal[index] != 0 || moon[index] != 0)) silentTail = false;
        }
        check(peak > 1000 && peak < Short.MAX_VALUE * 0.18);
        check(jump < Short.MAX_VALUE * 0.02);
        check(scaling && silentTail);
        int initial = (int) (IntroSoundPcm.SAMPLE_RATE * 0.10);
        check(rms(moon, initial) > 0 && rms(moon, initial) < rms(petal, initial));
        check(Math.abs(crossings(petal, initial) - crossings(moon, initial) * 2) <= 2);
        rejectsPcm("unknown", 35);
        rejectsPcm(null, 35);
        rejectsPcm("petal", 0);
        rejectsPcm("petal", 101);
        System.out.println("Native intro policy and PCM checks passed: " + checks);
    }
}
