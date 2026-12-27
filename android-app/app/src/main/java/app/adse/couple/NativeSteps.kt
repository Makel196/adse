package app.adse.couple

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

/** A foreground-only Health Connect adapter. No raw records or scores are stored here. */
internal class NativeSteps(private val activity: Activity, private val listener: Listener) {
    interface Listener {
        fun current(generation: Int, nonce: String): Boolean
        fun canPrompt(): Boolean
        fun result(detail: JSONObject, generation: Int)
    }

    companion object {
        const val PERMISSION_REQUEST = 73
        private const val PROVIDER = "com.google.android.apps.healthdata"
        private const val INTERVAL = "interval"
        private val permission = HealthPermission.getReadPermission(StepsRecord::class)
    }

    private class Call(val request: StepBridgePolicy.Request, val generation: Int, val nonce: String) {
        var job: Job? = null
        var permissionRequested = false
        var permissionReturned = false
        var interrupted = false
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val prefs = activity.getSharedPreferences("adse_steps", Context.MODE_PRIVATE)
    private var pending: Call? = null
    private var resumed = false

    fun promptOpen() = pending?.let { it.permissionRequested && !it.permissionReturned } == true

    fun handle(request: StepBridgePolicy.Request, generation: Int, nonce: String) {
        val call = Call(request, generation, nonce)
        if (!current(call)) return
        if (request.action == "disconnect") {
            pending?.takeIf { it.request.interval() == request.interval() }?.let {
                contextLost()
                send(it, "cancelled")
            }
            if (request.approved(grant())) prefs.edit().remove(INTERVAL).apply()
            return send(call, "disconnected")
        }
        if (pending != null) return send(call, "busy")
        if (!request.mayStart(grant())) return send(call, "permission")
        pending = call
        start(call)
    }

    private fun grant() = prefs.getString(INTERVAL, null)

    private fun current(call: Call) = resumed && listener.current(call.generation, call.nonce)

    private fun start(call: Call) {
        call.job = scope.launch {
            try {
                withTimeout(15_000) { execute(call) }
            } catch (_: TimeoutCancellationException) {
                finish(call, "error")
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: SecurityException) {
                finish(call, "permission")
            } catch (_: UnsupportedOperationException) {
                finish(call, "unsupported")
            } catch (_: Exception) {
                // A provider update or binder failure can interrupt an otherwise valid read.
                finish(call, "error")
            }
        }
    }

    private suspend fun execute(call: Call) {
        val request = call.request
        val sdk = HealthConnectClient.getSdkStatus(activity)
        if (sdk == HealthConnectClient.SDK_UNAVAILABLE) return finish(call, "unsupported")
        if (request.action == "settings") {
            openSettings(sdk)
            return finish(call, "settings")
        }
        if (sdk != HealthConnectClient.SDK_AVAILABLE) return finish(call, "unavailable")
        val client = HealthConnectClient.getOrCreate(activity.applicationContext)
        val granted = withContext(Dispatchers.IO) {
            permission in client.permissionController.getGrantedPermissions()
        }
        if (pending !== call || !current(call)) return
        val measuredAt = System.currentTimeMillis()
        val until = request.readUntil(measuredAt)
        if (until == 0L) return finish(call, "error")
        if (!granted) {
            if (request.action != "compare" && request.approved(grant())) prefs.edit().remove(INTERVAL).apply()
            val canRequest = request.action == "connect" || request.action == "days"
            if (!canRequest || call.permissionRequested) return finish(call, "permission")
            if (!listener.canPrompt()) return finish(call, "busy")
            call.permissionRequested = true
            requestPermission()
            return
        }
        val previous = grant()
        if (!request.mayStart(previous)) return finish(call, "permission")
        fun range(from: Long, to: Long) =
            TimeRangeFilter.between(Instant.ofEpochMilli(from), Instant.ofEpochMilli(to))
        fun stillAuthorized() = pending === call && current(call) && grant() == previous &&
            request.readUntil(System.currentTimeMillis()) != 0L
        if (request.action == "days") {
            // A preview is local only. Never mix yesterday's records into today's count
            // or truncate a Samsung daily record at the current time.
            val dayStart = request.previewDayStart
            val today = singleSource(client, range(dayStart, until))
            if (!stillAuthorized()) return finish(call, "cancelled")
            val yesterday = singleSource(client, range(request.start, dayStart))
            if (!stillAuthorized()) return finish(call, "cancelled")
            return finish(call, "days", JSONObject()
                .put("todayTotal", today?.total ?: JSONObject.NULL)
                .put("yesterdayTotal", yesterday?.total ?: JSONObject.NULL)
                .put("dayStart", dayStart)
                .put("measuredAt", measuredAt))
        }
        val window = range(request.start, until)
        if (request.action == "compare") {
            // Kept for web versions cached before 2.19. Neither value adds sources together.
            val samsung = total(client, window, StepBridgePolicy.SAMSUNG)
            if (!stillAuthorized()) return finish(call, "cancelled")
            val chosen = singleSource(client, window)
            if (!stillAuthorized()) return finish(call, "cancelled")
            return finish(call, "comparison", JSONObject()
                .put("samsungTotal", samsung ?: JSONObject.NULL)
                .put("combinedTotal", chosen?.total ?: JSONObject.NULL)
                .put("measuredAt", measuredAt))
        }
        val reading = singleSource(client, window)
        val total = reading?.total
        if (!stillAuthorized()) return finish(call, "cancelled")
        request.newGrant(previous, total)?.let { prefs.edit().putString(INTERVAL, it).apply() }
        if (reading == null) return finish(call, "no-data")
        finish(call, "ok", JSONObject().put("total", reading.total)
            .put("source", StepBridgePolicy.sourceKind(reading.source)).put("measuredAt", measuredAt))
    }

    /**
     * The phone's own counter and a health app record the same walk with different time ranges, so
     * Health Connect's all-source total can count it twice. Read each source alone and keep one.
     */
    private suspend fun singleSource(client: HealthConnectClient, window: TimeRangeFilter): StepBridgePolicy.Reading? {
        total(client, window, StepBridgePolicy.SAMSUNG)?.let {
            return StepBridgePolicy.Reading(StepBridgePolicy.SAMSUNG, it)
        }
        val origins = aggregate(client, window, emptySet()).dataOrigins.map { it.packageName }
        return StepBridgePolicy.choose(origins.filter { it != StepBridgePolicy.SAMSUNG }.mapNotNull { source ->
            total(client, window, source)?.let { StepBridgePolicy.Reading(source, it) }
        })
    }

    private suspend fun total(client: HealthConnectClient, window: TimeRangeFilter, source: String): Long? {
        val origin = DataOrigin(source)
        val result = aggregate(client, window, setOf(origin))
        check(result.dataOrigins.all { it == origin })
        return result[StepsRecord.COUNT_TOTAL]?.also { check(StepBridgePolicy.validTotal(it)) }
    }

    private suspend fun aggregate(client: HealthConnectClient, window: TimeRangeFilter, origins: Set<DataOrigin>) =
        withContext(Dispatchers.IO) {
            client.aggregate(AggregateRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL),
                timeRangeFilter = window,
                dataOriginFilter = origins
            ))
        }

    // The platform contract delegates to RequestMultiplePermissions on Android 14+.
    // Older devices use Health Connect's own activity. Both paths re-check the provider grant.
    @Suppress("DEPRECATION")
    private fun requestPermission() {
        if (Build.VERSION.SDK_INT >= 34) {
            activity.requestPermissions(arrayOf(permission), PERMISSION_REQUEST)
        } else {
            val contract = PermissionController.createRequestPermissionResultContract()
            activity.startActivityForResult(contract.createIntent(activity, setOf(permission)), PERMISSION_REQUEST)
        }
    }

    private fun openSettings(sdk: Int) {
        if (sdk == HealthConnectClient.SDK_AVAILABLE) {
            val intent = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
            if (Build.VERSION.SDK_INT < 34) intent.setPackage(PROVIDER)
            activity.startActivity(intent)
        } else {
            try {
                activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$PROVIDER"))
                    .setPackage("com.android.vending"))
            } catch (_: ActivityNotFoundException) {
                activity.startActivity(Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=$PROVIDER")))
            }
        }
    }

    fun permissionReturned() {
        val call = pending ?: return
        if (!promptOpen()) return
        call.permissionReturned = true
        if (current(call)) start(call)
    }

    fun onResume() {
        resumed = true
        val call = pending ?: return
        if (!current(call)) return contextLost()
        if (call.interrupted) return finish(call, "cancelled")
        if (call.permissionReturned && call.job?.isActive != true) start(call)
    }

    fun onPause() {
        resumed = false
        if (promptOpen()) return
        pending?.let {
            it.interrupted = true
            it.job?.cancel()
        }
    }

    fun contextLost() {
        pending?.job?.cancel()
        pending = null
    }

    fun destroy() {
        contextLost()
        scope.cancel()
    }

    private fun finish(call: Call, status: String, detail: JSONObject = JSONObject()) {
        if (pending !== call) return
        pending = null
        send(call, status, detail)
    }

    private fun send(call: Call, status: String, detail: JSONObject = JSONObject()) {
        if (!current(call)) return
        detail.put("request", call.request.request).put("status", status)
        listener.result(detail, call.generation)
    }
}
