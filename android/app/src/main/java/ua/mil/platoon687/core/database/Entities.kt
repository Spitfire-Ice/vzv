package ua.mil.platoon687.core.database

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "platoon_meta")
data class PlatoonMetaEntity(
    @PrimaryKey @ColumnInfo(name = "platoon_id") val platoonId: String,
    @ColumnInfo(name = "platoon_title") val platoonTitle: String,
    @ColumnInfo(name = "unit_code") val unitCode: String? = null,
    @ColumnInfo(name = "parent_unit_title") val parentUnitTitle: String? = null,
    @ColumnInfo(name = "access_grade") val accessGrade: String = "DSK",
    @ColumnInfo(name = "staff_schedule_no") val staffScheduleNo: String? = null,
    @ColumnInfo(name = "updated_at") val updatedAt: String,
)

@Entity(
    tableName = "persons",
    indices = [
        Index(value = ["last_name", "first_name", "patronymic"]),
        Index(value = ["birth_date"]),
        Index(value = ["id_value_last4"]),
        Index(value = ["is_active", "current_status_code"]),
    ],
)
data class PersonEntity(
    @PrimaryKey @ColumnInfo(name = "person_key") val personKey: String,
    @ColumnInfo(name = "id_type") val idType: String,
    @ColumnInfo(name = "id_value_enc") val idValueEnc: String,
    @ColumnInfo(name = "id_value_last4") val idValueLast4: String? = null,
    @ColumnInfo(name = "last_name") val lastName: String,
    @ColumnInfo(name = "first_name") val firstName: String,
    @ColumnInfo(name = "patronymic") val patronymic: String? = null,
    @ColumnInfo(name = "callsign") val callsign: String? = null,
    @ColumnInfo(name = "birth_date") val birthDate: String? = null,
    @ColumnInfo(name = "birth_place_enc") val birthPlaceEnc: String? = null,
    @ColumnInfo(name = "sex") val sex: String? = null,
    @ColumnInfo(name = "phone_enc") val phoneEnc: String? = null,
    @ColumnInfo(name = "home_address_enc") val homeAddressEnc: String? = null,
    @ColumnInfo(name = "category") val category: String? = null,
    @ColumnInfo(name = "service_type") val serviceType: String? = null,
    @ColumnInfo(name = "current_rank_title") val currentRankTitle: String? = null,
    @ColumnInfo(name = "current_status_code") val currentStatusCode: String = "+",
    @ColumnInfo(name = "current_location_code") val currentLocationCode: String? = null,
    @ColumnInfo(name = "on_rations") val onRations: Boolean = true,
    @ColumnInfo(name = "blood_type") val bloodType: String? = null,
    @ColumnInfo(name = "rh_factor") val rhFactor: String? = null,
    @ColumnInfo(name = "dog_tag_issued") val dogTagIssued: Boolean = false,
    @ColumnInfo(name = "weapon_info_enc") val weaponInfoEnc: String? = null,
    @ColumnInfo(name = "is_active") val isActive: Boolean = true,
    @ColumnInfo(name = "row_version") val rowVersion: Int = 1,
    @ColumnInfo(name = "created_at") val createdAt: String,
    @ColumnInfo(name = "updated_at") val updatedAt: String,
) {
    val fullName: String
        get() = listOfNotNull(lastName.uppercase(), firstName, patronymic)
            .filter { it.isNotBlank() }
            .joinToString(" ")
}

@Entity(
    tableName = "unit_groups",
    indices = [Index(value = ["platoon_id", "is_archived", "sort_order"])],
)
data class UnitGroupEntity(
    @PrimaryKey @ColumnInfo(name = "group_id") val groupId: String,
    @ColumnInfo(name = "platoon_id") val platoonId: String,
    @ColumnInfo(name = "title") val title: String,
    @ColumnInfo(name = "group_kind") val groupKind: String = "SQUAD",
    @ColumnInfo(name = "sort_order") val sortOrder: Int = 0,
    @ColumnInfo(name = "is_archived") val isArchived: Boolean = false,
    @ColumnInfo(name = "updated_at") val updatedAt: String,
)

@Entity(
    tableName = "unit_slots",
    foreignKeys = [
        ForeignKey(
            entity = UnitGroupEntity::class,
            parentColumns = ["group_id"],
            childColumns = ["group_id"],
        ),
        ForeignKey(
            entity = PersonEntity::class,
            parentColumns = ["person_key"],
            childColumns = ["assigned_person_key"],
        ),
    ],
    indices = [
        Index(value = ["group_id", "is_archived", "sort_order"]),
        Index(value = ["assigned_person_key"]),
    ],
)
data class UnitSlotEntity(
    @PrimaryKey @ColumnInfo(name = "slot_id") val slotId: String,
    @ColumnInfo(name = "group_id") val groupId: String,
    @ColumnInfo(name = "position_title") val positionTitle: String,
    @ColumnInfo(name = "position_index") val positionIndex: String? = null,
    @ColumnInfo(name = "shpk_rank_code") val shpkRankCode: String? = null,
    @ColumnInfo(name = "vos_code") val vosCode: String? = null,
    @ColumnInfo(name = "tariff_grade") val tariffGrade: Int? = null,
    @ColumnInfo(name = "assigned_person_key") val assignedPersonKey: String? = null,
    @ColumnInfo(name = "sort_order") val sortOrder: Int = 0,
    @ColumnInfo(name = "is_archived") val isArchived: Boolean = false,
    @ColumnInfo(name = "updated_at") val updatedAt: String,
)

@Entity(
    tableName = "person_leaves",
    foreignKeys = [
        ForeignKey(
            entity = PersonEntity::class,
            parentColumns = ["person_key"],
            childColumns = ["person_key"],
        ),
    ],
    indices = [
        Index(value = ["person_key", "leave_year"]),
        Index(value = ["leave_year", "start_date"]),
    ],
)
data class PersonLeaveEntity(
    @PrimaryKey @ColumnInfo(name = "leave_id") val leaveId: String,
    @ColumnInfo(name = "person_key") val personKey: String,
    @ColumnInfo(name = "leave_year") val leaveYear: Int,
    @ColumnInfo(name = "leave_type") val leaveType: String,
    @ColumnInfo(name = "status") val status: String,
    @ColumnInfo(name = "start_date") val startDate: String,
    @ColumnInfo(name = "leave_days") val leaveDays: Int,
    @ColumnInfo(name = "travel_days") val travelDays: Int = 0,
    @ColumnInfo(name = "destination_enc") val destinationEnc: String? = null,
    @ColumnInfo(name = "basis_doc_ref") val basisDocRef: String? = null,
    @ColumnInfo(name = "notes_enc") val notesEnc: String? = null,
    @ColumnInfo(name = "created_at") val createdAt: String,
    @ColumnInfo(name = "updated_at") val updatedAt: String,
)

@Entity(
    tableName = "event_log",
    indices = [Index(value = ["event_id"], unique = true), Index(value = ["person_key", "seq_no"])],
)
data class EventLogEntity(
    @PrimaryKey(autoGenerate = true) @ColumnInfo(name = "seq_no") val seqNo: Long = 0,
    @ColumnInfo(name = "event_id") val eventId: String,
    @ColumnInfo(name = "device_id") val deviceId: String,
    @ColumnInfo(name = "actor_key") val actorKey: String? = null,
    @ColumnInfo(name = "person_key") val personKey: String? = null,
    @ColumnInfo(name = "entity_type") val entityType: String,
    @ColumnInfo(name = "entity_id") val entityId: String,
    @ColumnInfo(name = "event_type") val eventType: String,
    @ColumnInfo(name = "payload_enc") val payloadEnc: String,
    @ColumnInfo(name = "timestamp_client") val timestampClient: String,
    @ColumnInfo(name = "prev_hash") val prevHash: String,
    @ColumnInfo(name = "event_hash") val eventHash: String,
    @ColumnInfo(name = "signature_ed25519") val signatureEd25519: String,
)

@Entity(
    tableName = "sync_outbox",
    indices = [Index(value = ["status", "next_retry_at"])],
)
data class SyncOutboxEntity(
    @PrimaryKey @ColumnInfo(name = "event_id") val eventId: String,
    @ColumnInfo(name = "status") val status: String = "PENDING",
    @ColumnInfo(name = "attempt_count") val attemptCount: Int = 0,
    @ColumnInfo(name = "next_retry_at") val nextRetryAt: String? = null,
    @ColumnInfo(name = "last_error") val lastError: String? = null,
    @ColumnInfo(name = "server_seq") val serverSeq: Long? = null,
    @ColumnInfo(name = "server_ack_at") val serverAckAt: String? = null,
)
