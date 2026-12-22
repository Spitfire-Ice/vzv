package ua.mil.platoon687.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.EventAvailable
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.LocalDate
import kotlinx.coroutines.launch
import ua.mil.platoon687.core.database.PersonEntity
import ua.mil.platoon687.core.database.PersonLeaveEntity
import ua.mil.platoon687.core.model.LeaveCalculator
import ua.mil.platoon687.core.model.LeaveStatus
import ua.mil.platoon687.core.model.LeaveType
import ua.mil.platoon687.core.model.LocationCode
import ua.mil.platoon687.core.model.StatusCode
import ua.mil.platoon687.core.model.WipeReason
import ua.mil.platoon687.ui.theme.TacticalAmber
import ua.mil.platoon687.ui.theme.TacticalGreen
import ua.mil.platoon687.ui.theme.TacticalOutline
import ua.mil.platoon687.ui.theme.TacticalRed
import ua.mil.platoon687.ui.theme.TacticalSurface
import ua.mil.platoon687.ui.theme.TacticalTextSecondary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlatoonAppRoot(viewModel: PlatoonViewModel = hiltViewModel()) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    if (state.wipedReason != null) {
        WipedScreen(
            reason = state.wipedReason!!,
            onRestoreDemo = { viewModel.restoreDemoAfterWipe() },
        )
        return
    }

    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    var showSettings by remember { mutableStateOf(false) }
    var showDbLogin by remember { mutableStateOf(false) }
    var showSyncUpload by remember { mutableStateOf(false) }
    var showWipeConfirm by remember { mutableStateOf(false) }
    var showExitConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(state.statusBanner) {
        val msg = state.statusBanner ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(msg)
        viewModel.clearBanner()
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(drawerContainerColor = TacticalSurface) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = state.meta?.platoonTitle ?: "4 взвод",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "Android MVP · SQLCipher + Keystore",
                        style = MaterialTheme.typography.bodySmall,
                        color = TacticalTextSecondary,
                    )
                }
                HorizontalDivider(color = TacticalOutline)
                Spacer(Modifier.height(8.dp))

                NavigationDrawerItem(
                    label = { Text("Взвод") },
                    icon = { Icon(Icons.Default.Groups, null) },
                    selected = state.currentScreen == AppScreen.PLATOON,
                    onClick = {
                        viewModel.navigateTo(AppScreen.PLATOON)
                        scope.launch { drawerState.close() }
                    },
                )
                NavigationDrawerItem(
                    label = { Text("О/С") },
                    icon = { Icon(Icons.Default.Person, null) },
                    selected = state.currentScreen == AppScreen.PERSONNEL,
                    onClick = {
                        viewModel.navigateTo(AppScreen.PERSONNEL)
                        scope.launch { drawerState.close() }
                    },
                )
                NavigationDrawerItem(
                    label = { Text("Контроль відпусток") },
                    icon = { Icon(Icons.Default.EventAvailable, null) },
                    selected = state.currentScreen == AppScreen.LEAVES,
                    onClick = {
                        viewModel.navigateTo(AppScreen.LEAVES)
                        scope.launch { drawerState.close() }
                    },
                )

                HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = TacticalOutline)

                NavigationDrawerItem(
                    label = { Text("Налаштування додатку") },
                    icon = { Icon(Icons.Default.Settings, null) },
                    selected = false,
                    onClick = {
                        showSettings = true
                        scope.launch { drawerState.close() }
                    },
                )
                NavigationDrawerItem(
                    label = { Text(if (state.isDbConnected) "Логін до БД (підкл.)" else "Логін до БД") },
                    icon = { Icon(if (state.isDbConnected) Icons.Default.CloudDone else Icons.Default.Lock, null) },
                    selected = false,
                    onClick = {
                        showDbLogin = true
                        scope.launch { drawerState.close() }
                    },
                )
                NavigationDrawerItem(
                    label = { Text("Залити дані в БД (${state.pendingSyncCount})") },
                    icon = { Icon(Icons.Default.CloudUpload, null) },
                    selected = false,
                    onClick = {
                        showSyncUpload = true
                        scope.launch { drawerState.close() }
                    },
                )
                NavigationDrawerItem(
                    label = { Text("Видалити всі дані з телефону", color = TacticalRed) },
                    icon = { Icon(Icons.Default.DeleteForever, null, tint = TacticalRed) },
                    selected = false,
                    onClick = {
                        showWipeConfirm = true
                        scope.launch { drawerState.close() }
                    },
                )
                NavigationDrawerItem(
                    label = { Text("Вихід", color = TacticalAmber) },
                    icon = { Icon(Icons.Default.Logout, null, tint = TacticalAmber) },
                    selected = false,
                    onClick = {
                        showExitConfirm = true
                        scope.launch { drawerState.close() }
                    },
                )
            }
        },
    ) {
        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = TacticalSurface),
                    navigationIcon = {
                        IconButton(onClick = { scope.launch { drawerState.open() } }) {
                            Icon(Icons.Default.Menu, contentDescription = "Меню")
                        }
                    },
                    title = {
                        val title = when (state.currentScreen) {
                            AppScreen.PLATOON -> state.meta?.platoonTitle ?: "4 взвод"
                            AppScreen.PERSONNEL -> "Особовий склад"
                            AppScreen.LEAVES -> "Контроль відпусток"
                        }
                        Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    },
                    actions = {
                        val timerUrgent = state.remainingSeconds <= 120L
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .padding(end = 12.dp)
                                .background(
                                    color = if (timerUrgent) TacticalRed.copy(alpha = 0.16f) else TacticalOutline.copy(alpha = 0.6f),
                                    shape = RoundedCornerShape(6.dp),
                                )
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                        ) {
                            Icon(
                                Icons.Default.Timer,
                                contentDescription = "Таймер активності",
                                modifier = Modifier.size(14.dp),
                                tint = if (timerUrgent) TacticalRed else TacticalAmber,
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(
                                text = state.formattedTimer,
                                fontFamily = FontFamily.Monospace,
                                style = MaterialTheme.typography.labelMedium,
                                color = if (timerUrgent) TacticalRed else MaterialTheme.colorScheme.onSurface,
                            )
                        }
                    },
                )
            },
        ) { padding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
            ) {
                when (state.currentScreen) {
                    AppScreen.PLATOON -> PlatoonScreen(
                        state = state,
                        onToggleEdit = { viewModel.toggleEditStructureMode() },
                        onOpenPerson = { viewModel.openPersonCard(it) },
                    )
                    AppScreen.PERSONNEL -> PersonnelScreen(
                        state = state,
                        onSearchChange = { viewModel.setSearchQuery(it) },
                        onOpenPerson = { viewModel.openPersonCard(it) },
                    )
                    AppScreen.LEAVES -> LeavesScreen(
                        state = state,
                        onTabChange = { viewModel.setLeavesTab(it) },
                        onYearChange = { viewModel.setSelectedYear(it) },
                        onOpenPerson = { viewModel.openPersonCard(it) },
                    )
                }
            }
        }
    }

    state.selectedPerson?.let { person ->
        PersonCardDialog(
            person = person,
            year = state.selectedYear,
            leaves = state.leaves.filter { it.personKey == person.personKey },
            summary = state.leaveSummaryFor(person.personKey, state.selectedYear),
            onDismiss = { viewModel.openPersonCard(null) },
            onStatusChange = { viewModel.updatePersonStatus(person.personKey, it) },
            onLocationChange = { viewModel.updatePersonLocation(person.personKey, it) },
            onAddLeave = { type, start, days, travel ->
                viewModel.addLeave(person.personKey, type, start, days, travel)
            },
            onUpdateProfile = { lastName, firstName, patronymic, callsign, birthDate, rankTitle, bloodType, rhFactor, dogTagIssued, onRations ->
                viewModel.updatePersonProfile(
                    personKey = person.personKey,
                    lastName = lastName,
                    firstName = firstName,
                    patronymic = patronymic,
                    callsign = callsign,
                    birthDate = birthDate,
                    rankTitle = rankTitle,
                    bloodType = bloodType,
                    rhFactor = rhFactor,
                    dogTagIssued = dogTagIssued,
                    onRations = onRations,
                )
            },
        )
    }

    if (showSettings) {
        SettingsDialog(
            blockScreenshots = state.blockScreenshots,
            timeoutMinutes = state.timeoutMinutes,
            onToggleScreenshots = { viewModel.setBlockScreenshots(it) },
            onSelectTimeout = { viewModel.setTimeoutMinutes(it) },
            onDismiss = { showSettings = false },
        )
    }

    if (showDbLogin) {
        DbLoginDialog(
            onSubmit = { login ->
                viewModel.connectDemoDb(login)
                showDbLogin = false
            },
            onDismiss = { showDbLogin = false },
        )
    }

    if (showSyncUpload) {
        AlertDialog(
            onDismissRequest = { showSyncUpload = false },
            title = { Text("Залити дані в БД") },
            text = {
                Text("У черзі очікує ${state.pendingSyncCount} змін. Реальна відправка на AWS API буде підключена на Етапі 4.")
            },
            confirmButton = {
                Button(onClick = {
                    viewModel.markOutboxUploadedDemo()
                    showSyncUpload = false
                }) {
                    Text("Позначити синхронізованими")
                }
            },
            dismissButton = {
                TextButton(onClick = { showSyncUpload = false }) { Text("Скасувати") }
            },
        )
    }

    if (showWipeConfirm) {
        AlertDialog(
            onDismissRequest = { showWipeConfirm = false },
            title = { Text("Видалити всі дані з телефону?") },
            text = {
                Text("Ключі шифрування в Android Keystore, локальна БД SQLCipher та кеш будуть знищені безповоротно.")
            },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = TacticalRed),
                    onClick = {
                        showWipeConfirm = false
                        viewModel.wipeAll(WipeReason.PANIC_WIPE)
                    },
                ) {
                    Text("Знищити дані")
                }
            },
            dismissButton = {
                TextButton(onClick = { showWipeConfirm = false }) { Text("Скасувати") }
            },
        )
    }

    if (showExitConfirm) {
        ExitConfirmDialog(
            pendingSyncCount = state.pendingSyncCount,
            onUploadFirst = {
                viewModel.markOutboxUploadedDemo()
                showExitConfirm = false
            },
            onConfirmExit = {
                showExitConfirm = false
                viewModel.wipeAll(WipeReason.USER_EXIT)
            },
            onDismiss = { showExitConfirm = false },
        )
    }
}

@Composable
private fun PlatoonScreen(
    state: PlatoonUiState,
    onToggleEdit: () -> Unit,
    onOpenPerson: (String) -> Unit,
) {
    val personsByKey = state.personsByKey
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Склад: ${state.persons.size} о/с",
                    style = MaterialTheme.typography.bodyMedium,
                    color = TacticalTextSecondary,
                )
                OutlinedButton(onClick = onToggleEdit) {
                    Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (state.editStructureMode) "Готово" else "Редагувати структуру")
                }
            }
        }

        items(state.groups, key = { it.groupId }) { group ->
            val groupSlots = state.slots.filter { it.groupId == group.groupId }
            Card(
                colors = CardDefaults.cardColors(containerColor = TacticalSurface),
                border = BorderStroke(1.dp, TacticalOutline),
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(
                        text = "${group.title}:",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = TacticalAmber,
                    )
                    Spacer(Modifier.height(8.dp))
                    groupSlots.forEach { slot ->
                        val person = slot.assignedPersonKey?.let { personsByKey[it] }
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp)
                                .clickable(enabled = person != null) {
                                    person?.let { onOpenPerson(it.personKey) }
                                },
                            shape = RoundedCornerShape(8.dp),
                            border = BorderStroke(1.dp, TacticalOutline),
                            color = MaterialTheme.colorScheme.background,
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text(
                                    text = slot.positionTitle,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = TacticalTextSecondary,
                                )
                                Text(
                                    text = person?.fullName ?: "Вакантна посада",
                                    style = MaterialTheme.typography.bodyLarge,
                                    fontWeight = FontWeight.Medium,
                                )
                                if (person != null) {
                                    val status = StatusCode.fromCode(person.currentStatusCode)
                                    val location = LocationCode.fromNameOrNull(person.currentLocationCode)
                                    val statusText = buildString {
                                        append(status.label)
                                        if (location != null) {
                                            append(" · ")
                                            append(location.label)
                                        }
                                    }
                                    Text(
                                        text = statusText,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = if (status.countsPresent) TacticalGreen else TacticalAmber,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PersonnelScreen(
    state: PlatoonUiState,
    onSearchChange: (String) -> Unit,
    onOpenPerson: (String) -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
        OutlinedTextField(
            value = state.searchQuery,
            onValueChange = onSearchChange,
            modifier = Modifier.fillMaxWidth(),
            leadingIcon = { Icon(Icons.Default.Search, null) },
            placeholder = { Text("Пошук за ПІБ, позивним, останніми 4 цифрами РНОКПП, датою народження") },
            singleLine = true,
        )
        Spacer(Modifier.height(12.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(state.filteredPersons, key = { it.personKey }) { person ->
                val status = StatusCode.fromCode(person.currentStatusCode)
                val location = LocationCode.fromNameOrNull(person.currentLocationCode)
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenPerson(person.personKey) },
                    colors = CardDefaults.cardColors(containerColor = TacticalSurface),
                    border = BorderStroke(1.dp, TacticalOutline),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(person.fullName, fontWeight = FontWeight.Medium)
                            Text(
                                text = listOfNotNull(
                                    person.currentRankTitle,
                                    person.callsign?.let { "«$it»" },
                                    person.birthDate,
                                ).joinToString(" · "),
                                style = MaterialTheme.typography.bodySmall,
                                color = TacticalTextSecondary,
                            )
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                text = status.label,
                                style = MaterialTheme.typography.labelMedium,
                                color = if (status.countsPresent) TacticalGreen else TacticalAmber,
                            )
                            if (location != null) {
                                Text(
                                    text = location.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TacticalTextSecondary,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LeavesScreen(
    state: PlatoonUiState,
    onTabChange: (LeavesTab) -> Unit,
    onYearChange: (Int) -> Unit,
    onOpenPerson: (String) -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = state.leavesTab.ordinal) {
            Tab(
                selected = state.leavesTab == LeavesTab.CONTROL,
                onClick = { onTabChange(LeavesTab.CONTROL) },
                text = { Text("Контроль") },
            )
            Tab(
                selected = state.leavesTab == LeavesTab.PLAN,
                onClick = { onTabChange(LeavesTab.PLAN) },
                text = { Text("План") },
            )
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Рік: ${state.selectedYear} · Щорічна 30 діб (2 част.) · Сім. 15 діб · Дорога до 4 діб",
                style = MaterialTheme.typography.labelSmall,
                color = TacticalTextSecondary,
                modifier = Modifier.weight(1f),
            )
            Row {
                TextButton(onClick = { onYearChange(state.selectedYear - 1) }) { Text("<") }
                TextButton(onClick = { onYearChange(state.selectedYear + 1) }) { Text(">") }
            }
        }

        when (state.leavesTab) {
            LeavesTab.CONTROL -> LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(state.persons, key = { it.personKey }) { person ->
                    val s = state.leaveSummaryFor(person.personKey, state.selectedYear)
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenPerson(person.personKey) },
                        colors = CardDefaults.cardColors(containerColor = TacticalSurface),
                        border = BorderStroke(1.dp, TacticalOutline),
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(person.fullName, fontWeight = FontWeight.Medium)
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = "Щорічна: викор. ${s.annualUsedDays} / план ${s.annualPlannedDays} / залиш. ${s.annualRemainingDays} діб (част.: ${s.annualPartsCount}/2)",
                                style = MaterialTheme.typography.bodySmall,
                            )
                            Text(
                                text = "Сімейні: викор. ${s.familyUsedDays} / план ${s.familyPlannedDays} / залиш. ${s.familyRemainingDays} діб · Дорога: ${s.totalTravelDays} діб",
                                style = MaterialTheme.typography.bodySmall,
                                color = TacticalTextSecondary,
                            )
                        }
                    }
                }
            }

            LeavesTab.PLAN -> {
                val personsByKey = state.personsByKey
                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    items(state.leaves.sortedBy { it.startDate }, key = { it.leaveId }) { leave ->
                        val person = personsByKey[leave.personKey]
                        val type = runCatching { LeaveType.valueOf(leave.leaveType) }.getOrDefault(LeaveType.ANNUAL)
                        val start = runCatching { LocalDate.parse(leave.startDate) }.getOrDefault(LocalDate.now())
                        val end = LeaveCalculator.computeEndDate(start, leave.leaveDays, leave.travelDays)
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = person != null) {
                                    person?.let { onOpenPerson(it.personKey) }
                                },
                            colors = CardDefaults.cardColors(containerColor = TacticalSurface),
                            border = BorderStroke(1.dp, TacticalOutline),
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(person?.fullName ?: "Невідомий", fontWeight = FontWeight.Medium)
                                Text(
                                    text = "${type.label}: $start — $end (${leave.leaveDays} діб + ${leave.travelDays} на дорогу)",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TacticalAmber,
                                )
                            }
                        }
                    }
                    if (state.leaves.isEmpty()) {
                        item {
                            Text(
                                text = "На ${state.selectedYear} рік відпустки ще не заплановані.",
                                color = TacticalTextSecondary,
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PersonCardDialog(
    person: PersonEntity,
    year: Int,
    leaves: List<PersonLeaveEntity>,
    summary: ua.mil.platoon687.core.model.LeaveSummary,
    onDismiss: () -> Unit,
    onStatusChange: (StatusCode) -> Unit,
    onLocationChange: (LocationCode?) -> Unit,
    onAddLeave: (LeaveType, LocalDate, Int, Int) -> Unit,
    onUpdateProfile: (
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
    ) -> Unit,
) {
    val currentStatus = StatusCode.fromCode(person.currentStatusCode)
    val currentLocation = LocationCode.fromNameOrNull(person.currentLocationCode)
    var leaveDays by remember { mutableIntStateOf(15) }
    var travelDays by remember { mutableIntStateOf(2) }
    var selectedType by remember { mutableStateOf(LeaveType.ANNUAL) }
    var isEditing by remember(person.personKey) { mutableStateOf(false) }

    var editLastName by remember(person.personKey, person.rowVersion) { mutableStateOf(person.lastName) }
    var editFirstName by remember(person.personKey, person.rowVersion) { mutableStateOf(person.firstName) }
    var editPatronymic by remember(person.personKey, person.rowVersion) { mutableStateOf(person.patronymic.orEmpty()) }
    var editCallsign by remember(person.personKey, person.rowVersion) { mutableStateOf(person.callsign.orEmpty()) }
    var editBirthDate by remember(person.personKey, person.rowVersion) { mutableStateOf(person.birthDate.orEmpty()) }
    var editRankTitle by remember(person.personKey, person.rowVersion) { mutableStateOf(person.currentRankTitle.orEmpty()) }
    var editBloodType by remember(person.personKey, person.rowVersion) { mutableStateOf(person.bloodType.orEmpty()) }
    var editRhFactor by remember(person.personKey, person.rowVersion) { mutableStateOf(person.rhFactor.orEmpty()) }
    var editDogTagIssued by remember(person.personKey, person.rowVersion) { mutableStateOf(person.dogTagIssued) }
    var editOnRations by remember(person.personKey, person.rowVersion) { mutableStateOf(person.onRations) }
    var editError by remember(person.personKey) { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(person.fullName, style = MaterialTheme.typography.titleMedium)
                    Text(
                        text = listOfNotNull(
                            person.currentRankTitle,
                            person.callsign?.let { "«$it»" },
                            person.birthDate,
                        ).joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall,
                        color = TacticalTextSecondary,
                    )
                }
                if (!isEditing) {
                    IconButton(onClick = { isEditing = true }) {
                        Icon(Icons.Default.Edit, contentDescription = "Редагувати дані людини", tint = TacticalAmber)
                    }
                }
            }
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (isEditing) {
                    Text(
                        text = "РНОКПП / ID незмінний (захист історії подій).",
                        style = MaterialTheme.typography.bodySmall,
                        color = TacticalTextSecondary,
                    )
                    editError?.let { err ->
                        Text(err, style = MaterialTheme.typography.bodySmall, color = TacticalRed)
                    }
                    OutlinedTextField(
                        value = editLastName,
                        onValueChange = { editLastName = it },
                        label = { Text("Прізвище *") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = editFirstName,
                        onValueChange = { editFirstName = it },
                        label = { Text("Ім’я *") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = editPatronymic,
                        onValueChange = { editPatronymic = it },
                        label = { Text("По батькові") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = editCallsign,
                        onValueChange = { editCallsign = it },
                        label = { Text("Позивний") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = editBirthDate,
                        onValueChange = { editBirthDate = it },
                        label = { Text("Дата народження (РРРР-ММ-ДД)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = editRankTitle,
                        onValueChange = { editRankTitle = it },
                        label = { Text("Військове звання") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = editBloodType,
                            onValueChange = { editBloodType = it },
                            label = { Text("Група крові") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = editRhFactor,
                            onValueChange = { editRhFactor = it },
                            label = { Text("Резус") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Жетон видано", style = MaterialTheme.typography.bodyMedium)
                        Switch(checked = editDogTagIssued, onCheckedChange = { editDogTagIssued = it })
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("На продзабезпеченні", style = MaterialTheme.typography.bodyMedium)
                        Switch(checked = editOnRations, onCheckedChange = { editOnRations = it })
                    }
                } else {
                Text("Поточний статус", style = MaterialTheme.typography.labelLarge, color = TacticalAmber)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    StatusCode.entries.forEach { st ->
                        FilterChip(
                            selected = st == currentStatus,
                            onClick = { onStatusChange(st) },
                            label = { Text(st.label, style = MaterialTheme.typography.labelSmall) },
                        )
                    }
                }

                Text("Місце перебування", style = MaterialTheme.typography.labelLarge, color = TacticalAmber)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    LocationCode.entries.forEach { loc ->
                        FilterChip(
                            selected = loc == currentLocation,
                            onClick = { onLocationChange(loc) },
                            label = { Text(loc.label, style = MaterialTheme.typography.labelSmall) },
                        )
                    }
                    FilterChip(
                        selected = currentLocation == null,
                        onClick = { onLocationChange(null) },
                        label = { Text("Очистити", style = MaterialTheme.typography.labelSmall) },
                    )
                }

                HorizontalDivider(color = TacticalOutline)

                Text("Відпустки за $year рік", style = MaterialTheme.typography.labelLarge, color = TacticalAmber)
                Text(
                    text = "Щорічна: ${summary.annualUsedDays} викор. / ${summary.annualPlannedDays} план / ${summary.annualRemainingDays} залиш. (${summary.annualPartsCount}/2 част.)\n" +
                        "Сімейні: ${summary.familyUsedDays} викор. / ${summary.familyPlannedDays} план / ${summary.familyRemainingDays} залиш.\n" +
                        "Дні на дорогу: ${summary.totalTravelDays}",
                    style = MaterialTheme.typography.bodySmall,
                )
                leaves.forEach { lv ->
                    val type = runCatching { LeaveType.valueOf(lv.leaveType) }.getOrDefault(LeaveType.ANNUAL)
                    Text(
                        text = "• ${lv.startDate} — ${type.label}: ${lv.leaveDays} + ${lv.travelDays} дор. (${lv.status})",
                        style = MaterialTheme.typography.labelSmall,
                        color = TacticalTextSecondary,
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    LeaveType.entries.forEach { lt ->
                        FilterChip(
                            selected = selectedType == lt,
                            onClick = {
                                selectedType = lt
                                leaveDays = leaveDays.coerceAtMost(lt.annualLimitDays)
                            },
                            label = { Text(if (lt == LeaveType.ANNUAL) "Щорічна" else "Сімейні") },
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { leaveDays = (leaveDays - 1).coerceAtLeast(1) }) { Text("-") }
                    Text("$leaveDays діб", modifier = Modifier.align(Alignment.CenterVertically))
                    OutlinedButton(onClick = { leaveDays = (leaveDays + 1).coerceAtMost(selectedType.annualLimitDays) }) { Text("+") }
                    Spacer(Modifier.width(4.dp))
                    OutlinedButton(onClick = { travelDays = (travelDays + 1) % (LeaveCalculator.MAX_TRAVEL_DAYS + 1) }) {
                        Text("+$travelDays дор.")
                    }
                }
                Button(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = { onAddLeave(selectedType, LocalDate.now().plusDays(14), leaveDays, travelDays) },
                ) {
                    Text("Запланувати відпустку")
                }
                }
            }
        },
        confirmButton = {
            if (isEditing) {
                Button(
                    onClick = {
                        if (editLastName.isBlank() || editFirstName.isBlank()) {
                            editError = "Прізвище та ім’я обов’язкові"
                        } else {
                            editError = null
                            onUpdateProfile(
                                editLastName,
                                editFirstName,
                                editPatronymic.ifBlank { null },
                                editCallsign.ifBlank { null },
                                editBirthDate.ifBlank { null },
                                editRankTitle.ifBlank { null },
                                editBloodType.ifBlank { null },
                                editRhFactor.ifBlank { null },
                                editDogTagIssued,
                                editOnRations,
                            )
                            isEditing = false
                        }
                    },
                ) {
                    Text("Зберегти")
                }
            } else {
                TextButton(onClick = onDismiss) { Text("Закрити") }
            }
        },
        dismissButton = if (isEditing) {
            {
                TextButton(onClick = {
                    editError = null
                    isEditing = false
                }) {
                    Text("Скасувати")
                }
            }
        } else {
            null
        },
    )
}

@Composable
private fun SettingsDialog(
    blockScreenshots: Boolean,
    timeoutMinutes: Long,
    onToggleScreenshots: (Boolean) -> Unit,
    onSelectTimeout: (Long) -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Налаштування безпеки") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Заборона скріншотів", fontWeight = FontWeight.Medium)
                        Text(
                            "Активує системний FLAG_SECURE та приховує екран у списку останніх.",
                            style = MaterialTheme.typography.bodySmall,
                            color = TacticalTextSecondary,
                        )
                    }
                    Switch(checked = blockScreenshots, onCheckedChange = onToggleScreenshots)
                }

                Text("Автоочищення при згортанні / бездіяльності", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(1L, 5L, 12L, 30L).forEach { mins ->
                        FilterChip(
                            selected = timeoutMinutes == mins,
                            onClick = { onSelectTimeout(mins) },
                            label = { Text("$mins хв") },
                        )
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Закрити") }
        },
    )
}

@Composable
private fun DbLoginDialog(
    onSubmit: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    var login by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Логін до БД (Етап 3 демо)") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Реальний Passkey + Device Binding для AWS PostgreSQL підключається на Етапі 4.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TacticalTextSecondary,
                )
                OutlinedTextField(
                    value = login,
                    onValueChange = { login = it },
                    label = { Text("Службовий ідентифікатор") },
                    singleLine = true,
                )
            }
        },
        confirmButton = {
            Button(onClick = { onSubmit(login) }) { Text("Підключити") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Скасувати") }
        },
    )
}

@Composable
private fun ExitConfirmDialog(
    pendingSyncCount: Int,
    onUploadFirst: () -> Unit,
    onConfirmExit: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Вихід із додатку") },
        text = {
            val plural = when {
                pendingSyncCount % 10 == 1 && pendingSyncCount % 100 != 11 -> "несинхронізована зміна"
                pendingSyncCount % 10 in 2..4 && pendingSyncCount % 100 !in 12..14 -> "несинхронізовані зміни"
                else -> "несинхронізованих змін"
            }
            Text(
                "Увага: при виході з додатку локальні дані та ключі на телефоні буде видалено. " +
                    if (pendingSyncCount > 0) "Залийте оновлення в БД ($pendingSyncCount $plural), щоб не втратити їх."
                    else "Несинхронізованих змін немає.",
            )
        },
        confirmButton = {
            Button(
                colors = ButtonDefaults.buttonColors(containerColor = TacticalRed),
                onClick = onConfirmExit,
            ) {
                Text("Вийти та видалити")
            }
        },
        dismissButton = {
            Row {
                if (pendingSyncCount > 0) {
                    TextButton(onClick = onUploadFirst) { Text("Залити в БД") }
                }
                TextButton(onClick = onDismiss) { Text("Скасувати") }
            }
        },
    )
}

@Composable
private fun WipedScreen(
    reason: WipeReason,
    onRestoreDemo: () -> Unit,
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Card(
            colors = CardDefaults.cardColors(containerColor = TacticalSurface),
            border = BorderStroke(1.dp, TacticalRed.copy(alpha = 0.5f)),
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Icon(Icons.Default.Security, null, tint = TacticalRed, modifier = Modifier.size(44.dp))
                Text(reason.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(
                    reason.description,
                    style = MaterialTheme.typography.bodyMedium,
                    color = TacticalTextSecondary,
                )
                Button(onClick = onRestoreDemo) {
                    Text("Відновити демо-дані (тестові)")
                }
            }
        }
    }
}
