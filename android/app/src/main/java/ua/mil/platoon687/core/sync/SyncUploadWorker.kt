package ua.mil.platoon687.core.sync

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import ua.mil.platoon687.core.database.PlatoonDao

/**
 * Offline-first background sync worker (Stage 4 connects this to AWS Sync API with mTLS + OIDC).
 */
@HiltWorker
class SyncUploadWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val dao: PlatoonDao,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val pending = dao.getPendingOutboxItems()
        if (pending.isEmpty()) return Result.success()

        // Stage 4: POST signed append-only event batch to AWS ECS Sync API over TLS 1.3 + mTLS.
        // In Stage 3 MVP we keep events queued safely until backend credentials are configured.
        return Result.success()
    }
}
