package ua.mil.platoon687.core.sync

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import java.time.Instant
import ua.mil.platoon687.core.database.PlatoonDao

/**
 * Offline-first background sync worker connected to the Stage 4 AWS Sync API over HTTPS/TLS.
 * When credentials/endpoint are not yet configured, events remain safely queued in SQLCipher.
 */
@HiltWorker
class SyncUploadWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val dao: PlatoonDao,
    private val apiClient: SyncApiClient,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val pending = dao.getPendingOutboxItems()
        if (pending.isEmpty()) return Result.success()
        if (!apiClient.isConfigured()) {
            // Keep events safely queued offline until user signs in via "Логін до БД".
            return Result.success()
        }

        val ids = pending.take(MAX_BATCH_SIZE).map { it.eventId }
        val events = dao.getEventLogsByIds(ids)
        if (events.isEmpty()) return Result.success()

        val body = apiClient.buildBatchBody(events)
        val response = apiClient.uploadEvents(body)

        return response.fold(
            onSuccess = { batch ->
                val now = Instant.now().toString()
                batch.results.forEach { res ->
                    if (res.status == "ACCEPTED" || res.status == "DUPLICATE" || res.status == "CONFLICT") {
                        dao.markOutboxSynced(res.event_id, now)
                    }
                }
                Result.success()
            },
            onFailure = {
                Result.retry()
            },
        )
    }

    companion object {
        private const val MAX_BATCH_SIZE = 100
    }
}
