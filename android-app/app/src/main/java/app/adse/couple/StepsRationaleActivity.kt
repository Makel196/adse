package app.adse.couple

import android.app.Activity
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.roundToInt

/** Shown directly by Health Connect, including when ADSE is offline or signed out. */
class StepsRationaleActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        val dark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK ==
            Configuration.UI_MODE_NIGHT_YES
        setTheme(if (dark) R.style.AppThemeDark else R.style.AppTheme)
        super.onCreate(state)
        val textColor = if (dark) Color.rgb(245, 234, 240) else Color.rgb(73, 51, 64)
        val accent = if (dark) Color.rgb(241, 152, 177) else Color.rgb(184, 63, 96)
        val medium = Typeface.createFromAsset(assets, "Manrope_600SemiBold.ttf")
        val strong = Typeface.createFromAsset(assets, "Manrope_800ExtraBold.ttf")
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(22), dp(22), dp(22))
        }
        fun paragraph(id: Int, size: Float = 15f) {
            content.addView(TextView(this).apply {
                setText(id)
                textSize = size
                typeface = if (size > 15) strong else medium
                setTextColor(if (size > 20) accent else textColor)
                setPadding(0, 0, 0, dp(14))
                setLineSpacing(0f, 1.2f)
            })
        }
        paragraph(R.string.steps_privacy_title, 23f)
        paragraph(R.string.steps_privacy_why)
        paragraph(R.string.steps_privacy_share, 17f)
        paragraph(R.string.steps_privacy_details)
        paragraph(R.string.steps_privacy_choice, 17f)
        paragraph(R.string.steps_privacy_stop)
        content.addView(TextView(this).apply {
            setText(R.string.steps_privacy_close)
            typeface = strong
            minimumHeight = dp(48)
            background = SiteWatchChrome.SoftDrawable(accent, dp(12).toFloat())
            setTextColor(if (dark) Color.rgb(48, 22, 32) else Color.WHITE)
            gravity = Gravity.CENTER
            isFocusable = true
            setOnClickListener { finish() }
        }, LinearLayout.LayoutParams(-1, -2))
        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            setBackgroundColor(if (dark) Color.rgb(27, 21, 30) else Color.rgb(255, 248, 245))
            addView(content)
        })
    }

    private fun dp(size: Int) = (size * resources.displayMetrics.density).roundToInt()
}
