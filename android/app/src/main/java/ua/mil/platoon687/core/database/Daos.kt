package ua.mil.platoon687.core.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
interface PlatoonDao {

    @Query("SELECT * FROM platoon_meta LIMIT 1")
    fun observePlatoonMeta(): Flow<PlatoonMetaEntity?>

    @Query("SELECT * FROM unit_groups WHERE is_archived = 0 ORDER BY sort_order ASC")
    fun observeActiveGroups(): Flow<List<UnitGroupEntity>>

    @Query("SELECT * FROM unit_slots WHERE is_archived = 0 ORDER BY sort_order ASC")
    fun observeActiveSlots(): Flow<List<UnitSlotEntity>>

    @Query("SELECT * FROM persons ORDER BY last_name COLLATE NOCASE ASC, first_name COLLATE NOCASE ASC")
    fun observeAllPersons(): Flow<List<PersonEntity>>

    @Query(
        """
        SELECT * FROM persons
        WHERE (:q = ''
            OR UPPER(last_name || ' ' || first_name || ' ' || COALESCE(patronymic, '')) LIKE '%' || UPPER(:q) || '%'
            OR COALESCE(callsign, '') LIKE '%' || :q || '%'
            OR COALESCE(id_value_last4, '') LIKE '%' || :q || '%'
            OR COALESCE(birth_date, '') LIKE '%' || :q || '%')
        ORDER BY last_name COLLATE NOCASE ASC, first_name COLLATE NOCASE ASC
        """,
    )
    fun searchPersons(q: String): Flow<List<PersonEntity>>

    @Query("SELECT * FROM persons WHERE person_key = :personKey LIMIT 1")
    fun observePerson(personKey: String): Flow<PersonEntity?>

    @Query("SELECT * FROM person_leaves WHERE leave_year = :year ORDER BY start_date ASC")
    fun observeLeavesForYear(year: Int): Flow<List<PersonLeaveEntity>>

    @Query("SELECT * FROM person_leaves WHERE person_key = :personKey ORDER BY start_date DESC")
    fun observeLeavesForPerson(personKey: String): Flow<List<PersonLeaveEntity>>

    @Query("SELECT COUNT(*) FROM sync_outbox WHERE status = 'PENDING'")
    fun observePendingSyncCount(): Flow<Int>

    @Query("SELECT * FROM sync_outbox WHERE status = 'PENDING' ORDER BY event_id ASC")
    suspend fun getPendingOutboxItems(): List<SyncOutboxEntity>

    @Query("SELECT COUNT(*) FROM persons")
    suspend fun countPersons(): Int

    @Query("SELECT * FROM event_log WHERE event_id IN (:eventIds) ORDER BY seq_no ASC")
    suspend fun getEventLogsByIds(eventIds: List<String>): List<EventLogEntity>

    @Query("UPDATE persons SET current_status_code = :statusCode, on_rations = :onRations, updated_at = :updatedAt, row_version = row_version + 1 WHERE person_key = :personKey")
    suspend fun updatePersonStatus(
        personKey: String,
        statusCode: String,
        onRations: Boolean,
        updatedAt: String,
    )

    @Query("UPDATE persons SET current_location_code = :locationCode, updated_at = :updatedAt, row_version = row_version + 1 WHERE person_key = :personKey")
    suspend fun updatePersonLocation(
        personKey: String,
        locationCode: String?,
        updatedAt: String,
    )

    @Query(
        """
        UPDATE persons
        SET last_name = :lastName,
            first_name = :firstName,
            patronymic = :patronymic,
            callsign = :callsign,
            birth_date = :birthDate,
            current_rank_title = :rankTitle,
            blood_type = :bloodType,
            rh_factor = :rhFactor,
            dog_tag_issued = :dogTagIssued,
            on_rations = :onRations,
            updated_at = :updatedAt,
            row_version = row_version + 1
        WHERE person_key = :personKey
        """,
    )
    suspend fun updatePersonProfile(
        personKey: String,
        lastName: String,
        firstName: String,
        patronymic: String?,
        callsign: String?,
        birthDate: String?,
        rankTitle: String?,
        bloodType: String?,
        rhFactor: String?,
        dogTagIssued: Boolean,
        onRations: Boolean,
        updatedAt: String,
    )

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMeta(meta: PlatoonMetaEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGroup(group: UnitGroupEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSlot(slot: UnitSlotEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPerson(person: PersonEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLeave(leave: PersonLeaveEntity)

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun appendEventLog(event: EventLogEntity)

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun enqueueOutbox(item: SyncOutboxEntity)

    @Query("UPDATE sync_outbox SET status = 'SYNCED', server_ack_at = :ackAt WHERE event_id = :eventId")
    suspend fun markOutboxSynced(eventId: String, ackAt: String)

    @Transaction
    suspend fun recordEventWithOutbox(event: EventLogEntity) {
        appendEventLog(event)
        enqueueOutbox(SyncOutboxEntity(eventId = event.eventId, status = "PENDING"))
    }
}
