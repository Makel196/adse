package app.adse.couple;

import android.content.Context;
import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.framework.CastOptions;
import com.google.android.gms.cast.framework.OptionsProvider;
import com.google.android.gms.cast.framework.SessionProvider;
import java.util.List;

/** ADSE owns foreground sessions explicitly; no saved-world auto-resume or background controls. */
public final class AdseCastOptions implements OptionsProvider {
    @Override public CastOptions getCastOptions(Context context) {
        return new CastOptions.Builder().setReceiverApplicationId(CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID)
            .setResumeSavedSession(false).setEnableReconnectionService(false).setCastMediaOptions(null).build();
    }
    @Override public List<SessionProvider> getAdditionalSessionProviders(Context context) { return null; }
}
