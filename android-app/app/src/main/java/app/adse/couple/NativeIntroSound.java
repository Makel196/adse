package app.adse.couple;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Handler;
import android.os.Looper;

/** Owns one short media track and always releases it on completion or interruption. */
public final class NativeIntroSound {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable release = this::stop;
    private AudioTrack track;

    public void play(String theme, int volume) {
        stop();
        try {
            short[] pcm = IntroSoundPcm.render(theme, volume);
            track = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(IntroSoundPcm.SAMPLE_RATE)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.length * 2).build();
            // Static tracks enter STATE_INITIALIZED only after their first write.
            if (track.write(pcm, 0, pcm.length, AudioTrack.WRITE_BLOCKING) != pcm.length ||
                track.getState() != AudioTrack.STATE_INITIALIZED) {
                stop();
                return;
            }
            track.play();
            handler.postDelayed(release, (long) (IntroSoundPcm.DURATION_SECONDS * 1000) + 100);
        } catch (RuntimeException ignored) {
            // Missing audio hardware or a route interruption must not block opening ADSE.
            stop();
        }
    }

    public void stop() {
        handler.removeCallbacks(release);
        AudioTrack previous = track;
        track = null;
        if (previous == null) return;
        try { previous.pause(); previous.stop(); } catch (RuntimeException ignored) { /* Already interrupted. */ }
        try { previous.release(); } catch (RuntimeException ignored) { /* Already released. */ }
    }
}
