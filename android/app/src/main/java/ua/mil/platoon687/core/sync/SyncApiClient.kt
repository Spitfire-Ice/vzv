package ua.mil.platoon687.core.sync

import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import ua.mil.platoon687.core.database.EventLogEntity

@Serializable
data class SyncEventResultDto(
    val event_id: String,
    val status: String,
    val server_seq: Long? = null,
    val conflict_id: String? = null,
    val error: String? = null,
)

@Serializable
data class SyncBatchResponseDto(
    val results: List<SyncEventResultDto> = emptyList(),
)

/**
 * TLS-only HTTP client for Stage 4 AWS Sync API (`POST /v1/sync/events`).
 * Endpoint URL and bearer token are injected at runtime after OIDC / device-bind login.
 */
@Singleton
class SyncApiClient @Inject constructor() {

    private val json = Json { ignoreUnknownKeys = true }

    @Volatile
    var baseUrl: String? = null

    @Volatile
    var accessToken: String? = null

    fun isConfigured(): Boolean {
        val url = baseUrl?.trim().orEmpty()
        val token = accessToken?.trim().orEmpty()
        return url.startsWith("https://") && token.isNotEmpty()
    }

    fun uploadEvents(payloadJson: String): Result<SyncBatchResponseDto> {
        val urlBase = baseUrl?.trim()?.trimEnd('/')
        val token = accessToken?.trim()
        if (urlBase.isNullOrEmpty() || !urlBase.startsWith("https://") || token.isNullOrEmpty()) {
            return Result.failure(IllegalStateException("Sync endpoint or token not configured (HTTPS required)"))
        }

        val connection = (URL("$urlBase/v1/sync/events").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10_000
            readTimeout = 15_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Authorization", "Bearer $token")
        }

        return try {
            OutputStreamWriter(connection.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payloadJson)
            }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code in 200..299) {
                Result.success(json.decodeFromString<SyncBatchResponseDto>(body))
            } else {
                Result.failure(IllegalStateException("HTTP $code: $body"))
            }
        } catch (ex: Exception) {
            Result.failure(ex)
        } finally {
            connection.disconnect()
        }
    }

    fun buildBatchBody(events: List<EventLogEntity>): String {
        val items = events.map { ev ->
            mapOf(
                "event_id" to ev.eventId,
                "device_id" to ev.deviceId,
                "device_seq" to ev.seqNo.toString(),
                "actor_key" to (ev.actorKey ?: ""),
                "person_key" to (ev.personKey ?: ""),
                "entity_type" to ev.entityType,
                "entity_id" to ev.entityId,
                "event_type" to ev.eventType,
                "payload_enc" to ev.payloadEnc,
                "timestamp_client" to ev.timestampClient,
                "prev_hash" to ev.prevHash,
                "event_hash" to ev.eventHash,
                "signature_ed25519" to ev.signatureEd25519,
            )
        }
        return json.encodeToString(mapOf("events" to items))
    }
}
