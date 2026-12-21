package ua.mil.platoon687.core.model

import java.time.LocalDate

data class LeaveSummary(
    val annualUsedDays: Int,
    val annualPlannedDays: Int,
    val annualRemainingDays: Int,
    val annualPartsCount: Int,
    val familyUsedDays: Int,
    val familyPlannedDays: Int,
    val familyRemainingDays: Int,
    val totalTravelDays: Int,
)

object LeaveCalculator {
    const val ANNUAL_LIMIT_DAYS = 30
    const val ANNUAL_MAX_PARTS = 2
    const val FAMILY_LIMIT_DAYS = 15
    const val MAX_TRAVEL_DAYS = 4

    fun computeEndDate(startDate: LocalDate, leaveDays: Int, travelDays: Int): LocalDate =
        startDate.plusDays((leaveDays + travelDays - 1).coerceAtLeast(0).toLong())

    fun computeReturnDate(startDate: LocalDate, leaveDays: Int, travelDays: Int): LocalDate =
        startDate.plusDays((leaveDays + travelDays).coerceAtLeast(0).toLong())

    fun summarizeYear(
        leaveDaysByType: List<Triple<LeaveType, LeaveStatus, Pair<Int, Int>>>,
    ): LeaveSummary {
        var annualUsed = 0
        var annualPlanned = 0
        var annualParts = 0
        var familyUsed = 0
        var familyPlanned = 0
        var travelTotal = 0

        for ((type, status, daysAndTravel) in leaveDaysByType) {
            if (status == LeaveStatus.CANCELLED) continue
            val (leaveDays, travelDays) = daysAndTravel
            travelTotal += travelDays
            when (type) {
                LeaveType.ANNUAL -> {
                    annualParts++
                    if (status == LeaveStatus.PLANNED) annualPlanned += leaveDays
                    else annualUsed += leaveDays
                }
                LeaveType.FAMILY -> {
                    if (status == LeaveStatus.PLANNED) familyPlanned += leaveDays
                    else familyUsed += leaveDays
                }
            }
        }

        return LeaveSummary(
            annualUsedDays = annualUsed,
            annualPlannedDays = annualPlanned,
            annualRemainingDays = (ANNUAL_LIMIT_DAYS - annualUsed - annualPlanned).coerceAtLeast(0),
            annualPartsCount = annualParts,
            familyUsedDays = familyUsed,
            familyPlannedDays = familyPlanned,
            familyRemainingDays = (FAMILY_LIMIT_DAYS - familyUsed - familyPlanned).coerceAtLeast(0),
            totalTravelDays = travelTotal,
        )
    }
}
