package ua.mil.platoon687.core.model

enum class IdType {
    RNOKPP,
    PASSPORT_REFUSAL,
    FOREIGN,
    TEMP_UNIDENTIFIED,
}

enum class StatusCode(
    val code: String,
    val label: String,
    val countsPresent: Boolean,
    val eventDateOnly: Boolean = false,
) {
    PRESENT("+", "В строю", true),
    BUSINESS_TRIP("вдр", "Відрядження", false),
    LEAVE("від", "Відпустка", false),
    WOUND_LEAVE("ВП", "Відпустка після поранення", false),
    SICK("лік", "Лікування (хвороба)", false),
    WOUND_TREATMENT("ЛП", "Лікування після поранення", false),
    AWOL("СЗЧ", "Самовільне залишення частини", false),
    MIA("ЗБ", "Зниклий безвісти", false),
    POW("пол", "В полоні", false),
    KIA("заг", "Загибель", false, eventDateOnly = true),
    DIED("пом", "Помер", false, eventDateOnly = true);

    companion object {
        fun fromCode(code: String): StatusCode =
            entries.firstOrNull { it.code == code } ?: PRESENT
    }
}

enum class LocationCode(val label: String) {
    ON_DUTY("На виконанні"),
    ASSEMBLY_AREA("Район зосередження"),
    WORKSHOP("Майстерня");

    companion object {
        fun fromNameOrNull(value: String?): LocationCode? =
            entries.firstOrNull { it.name == value }
    }
}

enum class LeaveType(val label: String, val annualLimitDays: Int, val maxParts: Int?) {
    ANNUAL("Щорічна основна", 30, 2),
    FAMILY("За сімейними обставинами", 15, null),
}

enum class LeaveStatus(val label: String) {
    PLANNED("Заплановано"),
    ACTIVE("Триває"),
    COMPLETED("Використано"),
    CANCELLED("Скасовано"),
}

enum class WipeReason(val title: String, val description: String) {
    BACKGROUND_TIMEOUT(
        "Сесію завершено, дані видалено",
        "Додаток був згорнутий понад 12 хв. Підключення до БД розірвано, локальні дані видалено з телефону.",
    ),
    IDLE_TIMEOUT(
        "Час активності вичерпано",
        "Понад 12 хв без активності. Підключення до БД розірвано, локальні дані видалено з телефону.",
    ),
    USER_EXIT(
        "Вихід виконано",
        "Підключення до БД розірвано, локальні дані видалено з телефону.",
    ),
    PANIC_WIPE(
        "Усі дані видалено",
        "Ключі шифрування знищено (Crypto-shredding), локальну БД та кеш видалено.",
    ),
}
