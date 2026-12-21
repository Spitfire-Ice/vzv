package ua.mil.platoon687.core.security

import android.content.Context
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import ua.mil.platoon687.core.crypto.CryptoManager
import ua.mil.platoon687.core.database.PlatoonDatabase
import ua.mil.platoon687.core.model.WipeReason

/**
 * Enforces the 12-minute background / inactivity auto-wipe policy on Android.
 * Persists backgroundedAt in SharedPreferences so wiping also executes after process death.
 */
@Singleton
class SecuritySessionManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val cryptoManager: CryptoManager,
) : DefaultLifecycleObserver {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val prefs by lazy {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    private val _remainingSeconds = MutableStateFlow(DEFAULT_WIPE_MINUTES * 60L)
    val remainingSeconds: StateFlow<Long> = _remainingSeconds.asStateFlow()

    private val _wipedReason = MutableStateFlow<WipeReason?>(null)
    val wipedReason: StateFlow<WipeReason?> = _wipedReason.asStateFlow()

    private val _blockScreenshots = MutableStateFlow(true)
    val blockScreenshots: StateFlow<Boolean> = _blockScreenshots.asStateFlow()

    private val _timeoutMinutes = MutableStateFlow(DEFAULT_WIPE_MINUTES)
    val timeoutMinutes: StateFlow<Long> = _timeoutMinutes.asStateFlow()

    private var tickerJob: Job? = null

    fun attachToProcessLifecycle() {
        ProcessLifecycleOwner.get().lifecycle.addObserver(this)
        startTicker()
    }

    fun registerUserActivity() {
        if (_wipedReason.value != null) return
        val now = System.currentTimeMillis()
        prefs.edit()
            .putLong(KEY_LAST_ACTIVE_AT, now)
            .remove(KEY_BACKGROUNDED_AT)
            .apply()
        _remainingSeconds.value = _timeoutMinutes.value * 60L
    }

    fun setBlockScreenshots(enabled: Boolean) {
        _blockScreenshots.value = enabled
    }

    fun setTimeoutMinutes(minutes: Long) {
        val safe = minutes.coerceIn(1L, 60L)
        _timeoutMinutes.value = safe
        registerUserActivity()
    }

    override fun onStop(owner: LifecycleOwner) {
        if (_wipedReason.value != null) return
        prefs.edit().putLong(KEY_BACKGROUNDED_AT, System.currentTimeMillis()).apply()
    }

    override fun onStart(owner: LifecycleOwner) {
        checkAutoWipeNow()
        if (_wipedReason.value == null) {
            registerUserActivity()
        }
    }

    fun checkAutoWipeNow() {
        if (_wipedReason.value != null) return
        val now = System.currentTimeMillis()
        val timeoutMs = _timeoutMinutes.value * 60_000L
        val backgroundedAt = prefs.getLong(KEY_BACKGROUNDED_AT, -1L)
        val lastActiveAt = prefs.getLong(KEY_LAST_ACTIVE_AT, now)

        if (backgroundedAt > 0L && now - backgroundedAt >= timeoutMs) {
            wipeAllAndDisconnect(WipeReason.BACKGROUND_TIMEOUT)
            return
        }
        if (now - lastActiveAt >= timeoutMs) {
            wipeAllAndDisconnect(WipeReason.IDLE_TIMEOUT)
            return
        }
        val refTime = if (backgroundedAt > 0L) backgroundedAt else lastActiveAt
        val leftMs = (timeoutMs - (now - refTime)).coerceAtLeast(0L)
        _remainingSeconds.value = (leftMs + 999L) / 1000L
    }

    fun wipeAllAndDisconnect(reason: WipeReason) {
        cryptoManager.panicWipeDatabaseAndKeys(PlatoonDatabase.DB_NAME)
        prefs.edit().clear().commit()
        _remainingSeconds.value = 0L
        _wipedReason.value = reason
    }

    fun clearWipeState() {
        _wipedReason.value = null
        registerUserActivity()
    }

    private fun startTicker() {
        tickerJob?.cancel()
        tickerJob = scope.launch {
            while (true) {
                delay(1_000L)
                checkAutoWipeNow()
            }
        }
    }

    companion object {
        const val DEFAULT_WIPE_MINUTES = 12L
        private const val PREFS_NAME = "platoon687_session_security"
        private const val KEY_BACKGROUNDED_AT = "backgrounded_at_ms"
        private const val KEY_LAST_ACTIVE_AT = "last_active_at_ms"
    }
}
