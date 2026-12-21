package ua.mil.platoon687

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject
import kotlinx.coroutines.launch
import ua.mil.platoon687.core.security.SecuritySessionManager
import ua.mil.platoon687.ui.PlatoonAppRoot
import ua.mil.platoon687.ui.theme.PlatoonTheme

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    @Inject
    lateinit var securitySessionManager: SecuritySessionManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        // Enforce native FLAG_SECURE reactively from SecuritySessionManager
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                securitySessionManager.blockScreenshots.collect { blocked ->
                    if (blocked) {
                        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                    } else {
                        window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                    }
                }
            }
        }

        setContent {
            PlatoonTheme(darkTheme = true) {
                PlatoonAppRoot()
            }
        }
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        securitySessionManager.registerUserActivity()
    }

    override fun onResume() {
        super.onResume()
        securitySessionManager.checkAutoWipeNow()
    }
}
