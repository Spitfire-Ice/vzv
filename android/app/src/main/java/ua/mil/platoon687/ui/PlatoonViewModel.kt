package ua.mil.platoon687.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import ua.mil.platoon687.core.crypto.CryptoManager
import ua.mil.platoon687.core.database.EventLogEntity
import ua.mil.platoon687.core.database.PersonEntity
import ua.mil.platoon687.core.database.PersonLeaveEntity
import ua.mil.platoon687.core.database.PlatoonDao
import ua.mil.platoon687.core.database.PlatoonMetaEntity
import ua.mil.platoon687.core.database.UnitGroupEntity
import ua.mil.platoon687.core.database.UnitSlotEntity
import ua.mil.platoon687.core.model.LeaveCalculator
import ua.mil.platoon687.core.model.LeaveStatus
import ua.mil.platoon687.core.model.LeaveSummary
import ua.mil.platoon687.core.model.LeaveType
import ua.mil.platoon687.core.model.LocationCode
import ua.mil.platoon687.core.model.StatusCode
import ua.mil.platoon687.core.model.WipeReason
import ua.mil.platoon687.core.security.SecuritySessionManager

enum class AppScreen {
    PLATOON,
    PERSONNEL,
    LEAVES,
}

enum class LeavesTab {
    CONTROL,
    PLAN,
}

data class PlatoonUiState(
    val meta: PlatoonMetaEntity? = null,
    val groups: List<UnitGroupEntity> = emptyList(),
    val slots: List<UnitSlotEntity> = emptyList(),
    val persons: List<PersonEntity> = emptyList(),
    val leaves: List<PersonLeaveEntity> = emptyList(),
    val pendingSyncCount: Int = 0,
    val selectedYear: Int = LocalDate.now().year,
    val currentScreen: AppScreen = AppScreen.PLATOON,
    val leavesTab: LeavesTab = LeavesTab.CONTROL,
    val editStructureMode: Boolean = false,
    val searchQuery: String = "",
    val selectedPersonKey: String? = null,
    val remainingSeconds: Long = SecuritySessionManager.DEFAULT_WIPE_MINUTES * 60L,
    val timeoutMinutes: Long = SecuritySessionManager.DEFAULT_WIPE_MINUTES,
    val blockScreenshots: Boolean = true,
    val wipedReason: WipeReason? = null,
    val isDbConnected: Boolean = false,
    val statusBanner: String? = null,
) {
    val personsByKey: Map<String, PersonEntity>
        get() = persons.associateBy { it.personKey }

    val selectedPerson: PersonEntity?
        get() = selectedPersonKey?.let { personsByKey[it] }

    val filteredPersons: List<PersonEntity>
        get() {
            val q = searchQuery.trim().lowercase()
            if (q.isEmpty()) return persons
            return persons.filter { p ->
                p.fullName.lowercase().contains(q) ||
                    (p.callsign?.lowercase()?.contains(q) == true) ||
                    (p.idValueLast4?.contains(q) == true) ||
                    (p.birthDate?.contains(q) == true)
            }
        }

    fun leaveSummaryFor(personKey: String, year: Int = selectedYear): LeaveSummary {
        val entries = leaves
            .filter { it.personKey == personKey && it.leaveYear == year }
            .map {
                Triple(
                    runCatching { LeaveType.valueOf(it.leaveType) }.getOrDefault(LeaveType.ANNUAL),
                    runCatching { LeaveStatus.valueOf(it.status) }.getOrDefault(LeaveStatus.PLANNED),
                    it.leaveDays to it.travelDays,
                )
            }
        return LeaveCalculator.summarizeYear(entries)
    }

    val formattedTimer: String
        get() {
            val safe = remainingSeconds.coerceAtLeast(0L)
            val m = safe / 60L
            val s = safe % 60L
            return "%02d:%02d".format(m, s)
        }
}

private data class LocalNavState(
    val currentScreen: AppScreen = AppScreen.PLATOON,
    val leavesTab: LeavesTab = LeavesTab.CONTROL,
    val selectedYear: Int = LocalDate.now().year,
    val editStructureMode: Boolean = false,
    val searchQuery: String = "",
    val selectedPersonKey: String? = null,
    val isDbConnected: Boolean = false,
    val statusBanner: String? = null,
)

@HiltViewModel
class PlatoonViewModel @Inject constructor(
    private val dao: PlatoonDao,
    private val cryptoManager: CryptoManager,
    private val securitySessionManager: SecuritySessionManager,
) : ViewModel() {

    private val localNav = MutableStateFlow(LocalNavState())
    private val selectedYearFlow = MutableStateFlow(LocalDate.now().year)

    @OptIn(ExperimentalCoroutinesApi::class)
    val uiState: StateFlow<PlatoonUiState> = combine(
        combine(
            dao.observePlatoonMeta(),
            dao.observeActiveGroups(),
            dao.observeActiveSlots(),
            dao.observeAllPersons(),
            dao.observePendingSyncCount(),
        ) { meta, groups, slots, persons, pending ->
            DbSnapshot(meta, groups, slots, persons, pending)
        },
        selectedYearFlow.flatMapLatest { year ->
            dao.observeLeavesForYear(year).map { leaves -> year to leaves }
        },
        combine(
            securitySessionManager.remainingSeconds,
            securitySessionManager.timeoutMinutes,
            securitySessionManager.blockScreenshots,
            securitySessionManager.wipedReason,
        ) { sec, mins, block, wiped ->
            SecuritySnapshot(sec, mins, block, wiped)
        },
        localNav.asStateFlow(),
    ) { db, yearLeaves, sec, nav ->
        PlatoonUiState(
            meta = db.meta,
            groups = db.groups,
            slots = db.slots,
            persons = db.persons,
            leaves = yearLeaves.second.filter { it.leaveYear == yearLeaves.first },
            pendingSyncCount = db.pending,
            selectedYear = nav.selectedYear,
            currentScreen = nav.currentScreen,
            leavesTab = nav.leavesTab,
            editStructureMode = nav.editStructureMode,
            searchQuery = nav.searchQuery,
            selectedPersonKey = nav.selectedPersonKey,
            remainingSeconds = sec.remainingSeconds,
            timeoutMinutes = sec.timeoutMinutes,
            blockScreenshots = sec.blockScreenshots,
            wipedReason = sec.wipedReason,
            isDbConnected = nav.isDbConnected,
            statusBanner = nav.statusBanner,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = PlatoonUiState(),
    )

    init {
        viewModelScope.launch {
            ensureDemoDataIfEmpty()
        }
    }

    fun navigateTo(screen: AppScreen) {
        securitySessionManager.registerUserActivity()
        localNav.value = localNav.value.copy(currentScreen = screen)
    }

    fun setLeavesTab(tab: LeavesTab) {
        securitySessionManager.registerUserActivity()
        localNav.value = localNav.value.copy(leavesTab = tab)
    }

    fun setSelectedYear(year: Int) {
        securitySessionManager.registerUserActivity()
        selectedYearFlow.value = year
        localNav.value = localNav.value.copy(selectedYear = year)
    }

    fun toggleEditStructureMode() {
        securitySessionManager.registerUserActivity()
        localNav.value = localNav.value.copy(editStructureMode = !localNav.value.editStructureMode)
    }

    fun setSearchQuery(query: String) {
        securitySessionManager.registerUserActivity()
        localNav.value = localNav.value.copy(searchQuery = query)
    }

    fun openPersonCard(personKey: String?) {
        securitySessionManager.registerUserActivity()
        localNav.value = localNav.value.copy(selectedPersonKey = personKey)
    }

    fun clearBanner() {
        localNav.value = localNav.value.copy(statusBanner = null)
    }

    fun setBlockScreenshots(enabled: Boolean) {
        securitySessionManager.setBlockScreenshots(enabled)
        localNav.value = localNav.value.copy(
            statusBanner = if (enabled) "Заборона скріншотів увімкнена (FLAG_SECURE)" else "Заборону скріншотів вимкнено",
        )
    }

    fun setTimeoutMinutes(minutes: Long) {
        securitySessionManager.setTimeoutMinutes(minutes)
        localNav.value = localNav.value.copy(
            statusBanner = "Таймер автоочищення встановлено: $minutes хв",
        )
    }

    fun connectDemoDb(login: String) {
        securitySessionManager.registerUserActivity()
        val ok = login.isNotBlank()
        localNav.value = localNav.value.copy(
            isDbConnected = ok,
            statusBanner = if (ok) "Підключено до тестової БД (демо-режим Етапу 3)" else "Вкажіть службовий логін",
        )
    }

    fun markOutboxUploadedDemo() {
        securitySessionManager.registerUserActivity()
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val now = Instant.now().toString()
                dao.getPendingOutboxItems().forEach { item ->
                    dao.markOutboxSynced(item.eventId, now)
                }
            }
            localNav.value = localNav.value.copy(
                statusBanner = "Чергу змін позначено як синхронізовану (AWS API — Етап 4)",
            )
        }
    }

    fun updatePersonStatus(personKey: String, status: StatusCode) {
        securitySessionManager.registerUserActivity()
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val now = Instant.now().toString()
                dao.updatePersonStatus(personKey, status.code, status.countsPresent, now)
                recordEvent(
                    personKey = personKey,
                    entityType = "PERSON",
                    entityId = personKey,
                    eventType = "STATUS_CHANGED",
                    payloadPlain = """{"statusCode":"${status.code}","label":"${status.label}"}""",
                    now = now,
                )
            }
            localNav.value = localNav.value.copy(statusBanner = "Статус оновлено: ${status.label}")
        }
    }

    fun updatePersonLocation(personKey: String, location: LocationCode?) {
        securitySessionManager.registerUserActivity()
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val now = Instant.now().toString()
                dao.updatePersonLocation(personKey, location?.name, now)
                recordEvent(
                    personKey = personKey,
                    entityType = "PERSON",
                    entityId = personKey,
                    eventType = "LOCATION_UPDATED",
                    payloadPlain = """{"locationCode":"${location?.name ?: "NONE"}"}""",
                    now = now,
                )
            }
            localNav.value = localNav.value.copy(
                statusBanner = location?.let { "Місце перебування: ${it.label}" } ?: "Місце перебування очищено",
            )
        }
    }

    fun updatePersonProfile(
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
    ) {
        val cleanLast = lastName.trim().uppercase()
        val cleanFirst = firstName.trim()
        if (cleanLast.isEmpty() || cleanFirst.isEmpty()) {
            localNav.value = localNav.value.copy(statusBanner = "Прізвище та ім’я обов’язкові")
            return
        }
        val cleanPatr = patronymic?.trim()?.ifEmpty { null }
        val cleanCallsign = callsign?.trim()?.ifEmpty { null }
        val cleanBirth = birthDate?.trim()?.ifEmpty { null }
        val cleanRank = rankTitle?.trim()?.ifEmpty { null }
        val cleanBlood = bloodType?.trim()?.ifEmpty { null }
        val cleanRh = rhFactor?.trim()?.ifEmpty { null }

        fun jsonEscape(value: String): String =
            value.replace("\\", "\\\\").replace("\"", "\\\"")

        securitySessionManager.registerUserActivity()
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val now = Instant.now().toString()
                dao.updatePersonProfile(
                    personKey = personKey,
                    lastName = cleanLast,
                    firstName = cleanFirst,
                    patronymic = cleanPatr,
                    callsign = cleanCallsign,
                    birthDate = cleanBirth,
                    rankTitle = cleanRank,
                    bloodType = cleanBlood,
                    rhFactor = cleanRh,
                    dogTagIssued = dogTagIssued,
                    onRations = onRations,
                    updatedAt = now,
                )
                val payload = buildString {
                    append("""{"lastName":"${jsonEscape(cleanLast)}","firstName":"${jsonEscape(cleanFirst)}"""")
                    cleanCallsign?.let { append(""","callsign":"${jsonEscape(it)}"""") }
                    cleanRank?.let { append(""","rankTitle":"${jsonEscape(it)}"""") }
                    append(""","dogTagIssued":$dogTagIssued,"onRations":$onRations}""")
                }
                recordEvent(
                    personKey = personKey,
                    entityType = "PERSON",
                    entityId = personKey,
                    eventType = "PERSON_PROFILE_UPDATED",
                    payloadPlain = payload,
                    now = now,
                )
            }
            localNav.value = localNav.value.copy(
                statusBanner = "Дані оновлено: $cleanLast $cleanFirst",
            )
        }
    }

    fun addLeave(
        personKey: String,
        leaveType: LeaveType,
        startDate: LocalDate,
        leaveDays: Int,
        travelDays: Int,
        status: LeaveStatus = LeaveStatus.PLANNED,
    ) {
        securitySessionManager.registerUserActivity()
        val safeLeaveDays = leaveDays.coerceIn(1, leaveType.annualLimitDays)
        val safeTravelDays = travelDays.coerceIn(0, LeaveCalculator.MAX_TRAVEL_DAYS)
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                val now = Instant.now().toString()
                val leaveId = UUID.randomUUID().toString()
                dao.upsertLeave(
                    PersonLeaveEntity(
                        leaveId = leaveId,
                        personKey = personKey,
                        leaveYear = startDate.year,
                        leaveType = leaveType.name,
                        status = status.name,
                        startDate = startDate.toString(),
                        leaveDays = safeLeaveDays,
                        travelDays = safeTravelDays,
                        createdAt = now,
                        updatedAt = now,
                    ),
                )
                recordEvent(
                    personKey = personKey,
                    entityType = "LEAVE",
                    entityId = leaveId,
                    eventType = "LEAVE_PLANNED",
                    payloadPlain = """{"type":"${leaveType.name}","start":"$startDate","days":$safeLeaveDays,"travel":$safeTravelDays}""",
                    now = now,
                )
            }
            localNav.value = localNav.value.copy(
                statusBanner = "Відпустку додано: $safeLeaveDays діб + $safeTravelDays на дорогу",
            )
        }
    }

    fun wipeAll(reason: WipeReason) {
        localNav.value = localNav.value.copy(
            selectedPersonKey = null,
            isDbConnected = false,
            editStructureMode = false,
        )
        securitySessionManager.wipeAllAndDisconnect(reason)
    }

    fun restoreDemoAfterWipe() {
        viewModelScope.launch {
            securitySessionManager.clearWipeState()
            ensureDemoDataIfEmpty()
            localNav.value = LocalNavState(
                statusBanner = "Демо-дані відновлено (синтетичний набір)",
            )
        }
    }

    private suspend fun recordEvent(
        personKey: String?,
        entityType: String,
        entityId: String,
        eventType: String,
        payloadPlain: String,
        now: String,
    ) {
        val eventId = UUID.randomUUID().toString()
        val aad = "${personKey ?: "SYS"}|$entityType|$eventId"
        val payloadEnc = cryptoManager.encryptField(payloadPlain, aad)
        dao.recordEventWithOutbox(
            EventLogEntity(
                eventId = eventId,
                deviceId = "android-mvp-local",
                personKey = personKey,
                entityType = entityType,
                entityId = entityId,
                eventType = eventType,
                payloadEnc = payloadEnc,
                timestampClient = now,
                prevHash = "GENESIS",
                eventHash = eventId.replace("-", ""),
                signatureEd25519 = "pending-stage4-hw-key",
            ),
        )
    }

    private suspend fun ensureDemoDataIfEmpty() {
        withContext(Dispatchers.IO) {
            if (dao.countPersons() > 0) return@withContext
            val now = Instant.now().toString()
            val year = LocalDate.now().year

            dao.upsertMeta(
                PlatoonMetaEntity(
                    platoonId = "platoon-4",
                    platoonTitle = "4 взвод",
                    unitCode = "Т-687",
                    parentUnitTitle = "2 рота (тестовий набір)",
                    updatedAt = now,
                ),
            )

            val groups = listOf(
                UnitGroupEntity("grp-cmd", "platoon-4", "Управління", "COMMAND", 0, false, now),
                UnitGroupEntity("grp-sq1", "platoon-4", "1 відділення", "SQUAD", 1, false, now),
                UnitGroupEntity("grp-sq2", "platoon-4", "2 відділення", "SQUAD", 2, false, now),
            )
            groups.forEach { dao.upsertGroup(it) }

            data class SeedPerson(
                val id: String,
                val last: String,
                val first: String,
                val patr: String,
                val callsign: String,
                val rank: String,
                val status: StatusCode,
                val location: LocationCode?,
                val dob: String,
                val last4: String,
                val blood: String,
                val rh: String,
                val groupId: String,
                val slotId: String,
                val position: String,
                val sortOrder: Int,
            )

            val seeds = listOf(
                SeedPerson("p-1", "Іванов", "Іван", "Іванович", "Кіт", "лейтенант", StatusCode.PRESENT, LocationCode.ASSEMBLY_AREA, "1991-04-12", "1042", "II (A)", "+", "grp-cmd", "s-1", "Командир взводу", 0),
                SeedPerson("p-2", "Коваленко", "Данило", "Юрійович", "Броня", "старший сержант", StatusCode.PRESENT, LocationCode.ON_DUTY, "1988-09-03", "2871", "I (O)", "+", "grp-cmd", "s-2", "Головний сержант взводу", 1),
                SeedPerson("p-3", "Мельник", "Тарас", "Васильович", "Сокіл", "сержант", StatusCode.PRESENT, LocationCode.WORKSHOP, "1993-01-25", "5539", "III (B)", "+", "grp-sq1", "s-3", "Командир відділення", 0),
                SeedPerson("p-4", "Бондаренко", "Олег", "Петрович", "Тихий", "старший солдат", StatusCode.LEAVE, null, "1995-07-18", "6614", "II (A)", "-", "grp-sq1", "s-4", "Старший стрілець", 1),
                SeedPerson("p-5", "Шевченко", "Андрій", "Миколайович", "Дуб", "солдат", StatusCode.PRESENT, LocationCode.ON_DUTY, "1998-11-30", "7420", "I (O)", "-", "grp-sq1", "s-5", "Оператор-навідник", 2),
                SeedPerson("p-6", "Ткаченко", "Віталій", "Сергійович", "Іскра", "молодший сержант", StatusCode.PRESENT, LocationCode.WORKSHOP, "1990-03-08", "8193", "IV (AB)", "+", "grp-sq2", "s-6", "Командир відділення", 0),
                SeedPerson("p-7", "Кравченко", "Максим", "Олександрович", "Вектор", "солдат", StatusCode.BUSINESS_TRIP, LocationCode.ON_DUTY, "1996-06-14", "9305", "II (A)", "+", "grp-sq2", "s-7", "Кулеметник", 1),
            )

            seeds.forEach { sp ->
                val personKey = cryptoManager.derivePersonKey("RNOKPP", "000000${sp.last4}")
                dao.upsertPerson(
                    PersonEntity(
                        personKey = personKey,
                        idType = "RNOKPP",
                        idValueEnc = cryptoManager.encryptField("ТЕСТ-${sp.last4}", "$personKey|id|${sp.id}"),
                        idValueLast4 = sp.last4,
                        lastName = sp.last,
                        firstName = sp.first,
                        patronymic = sp.patr,
                        callsign = sp.callsign,
                        birthDate = sp.dob,
                        currentRankTitle = sp.rank,
                        currentStatusCode = sp.status.code,
                        currentLocationCode = sp.location?.name,
                        onRations = sp.status.countsPresent,
                        bloodType = sp.blood,
                        rhFactor = sp.rh,
                        dogTagIssued = true,
                        createdAt = now,
                        updatedAt = now,
                    ),
                )
                dao.upsertSlot(
                    UnitSlotEntity(
                        slotId = sp.slotId,
                        groupId = sp.groupId,
                        positionTitle = sp.position,
                        assignedPersonKey = personKey,
                        sortOrder = sp.sortOrder,
                        updatedAt = now,
                    ),
                )
            }

            // Sample synthetic leaves for the current year
            val bonKey = cryptoManager.derivePersonKey("RNOKPP", "0000006614")
            val ivaKey = cryptoManager.derivePersonKey("RNOKPP", "0000001042")
            val melKey = cryptoManager.derivePersonKey("RNOKPP", "0000005539")
            dao.upsertLeave(
                PersonLeaveEntity(
                    leaveId = "lv-1",
                    personKey = bonKey,
                    leaveYear = year,
                    leaveType = LeaveType.ANNUAL.name,
                    status = LeaveStatus.ACTIVE.name,
                    startDate = LocalDate.now().minusDays(3).toString(),
                    leaveDays = 15,
                    travelDays = 2,
                    createdAt = now,
                    updatedAt = now,
                ),
            )
            dao.upsertLeave(
                PersonLeaveEntity(
                    leaveId = "lv-2",
                    personKey = ivaKey,
                    leaveYear = year,
                    leaveType = LeaveType.ANNUAL.name,
                    status = LeaveStatus.PLANNED.name,
                    startDate = LocalDate.now().plusDays(25).toString(),
                    leaveDays = 15,
                    travelDays = 2,
                    createdAt = now,
                    updatedAt = now,
                ),
            )
            dao.upsertLeave(
                PersonLeaveEntity(
                    leaveId = "lv-3",
                    personKey = melKey,
                    leaveYear = year,
                    leaveType = LeaveType.FAMILY.name,
                    status = LeaveStatus.COMPLETED.name,
                    startDate = LocalDate.now().minusDays(40).toString(),
                    leaveDays = 7,
                    travelDays = 2,
                    createdAt = now,
                    updatedAt = now,
                ),
            )
        }
    }

    private data class DbSnapshot(
        val meta: PlatoonMetaEntity?,
        val groups: List<UnitGroupEntity>,
        val slots: List<UnitSlotEntity>,
        val persons: List<PersonEntity>,
        val pending: Int,
    )

    private data class SecuritySnapshot(
        val remainingSeconds: Long,
        val timeoutMinutes: Long,
        val blockScreenshots: Boolean,
        val wipedReason: WipeReason?,
    )
}
