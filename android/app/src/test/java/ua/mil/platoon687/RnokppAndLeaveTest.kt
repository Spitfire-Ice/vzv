package ua.mil.platoon687

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import ua.mil.platoon687.core.crypto.RnokppValidator
import ua.mil.platoon687.core.model.LeaveCalculator
import ua.mil.platoon687.core.model.LeaveStatus
import ua.mil.platoon687.core.model.LeaveType
import ua.mil.platoon687.core.model.LocationCode
import java.time.LocalDate

class RnokppAndLeaveTest {

    @Test
    fun rnokppValidator_validatesChecksumAndMetadata() {
        // Synthetic valid 10-digit RNOKPP generated for testing
        val base = "312345678"
        val weights = intArrayOf(-1, 5, 7, 9, 4, 6, 10, 5, 7)
        val sum = base.indices.sumOf { base[it].digitToInt() * weights[it] }
        val control = ((sum % 11) % 10 + 10) % 10
        val valid = "$base$control"

        val result = RnokppValidator.validate(valid)
        assertTrue(result.isValid)
        assertEquals(valid, result.normalized)
        assertNotNull(result.birthDate)
        assertEquals("F", result.sex)
    }

    @Test
    fun rnokppValidator_rejectsInvalidLengthAndChecksum() {
        assertFalse(RnokppValidator.validate("12345").isValid)
        assertFalse(RnokppValidator.validate("3123456789").let {
            val weights = intArrayOf(-1, 5, 7, 9, 4, 6, 10, 5, 7)
            val sum = "312345678".indices.sumOf { i -> "312345678"[i].digitToInt() * weights[i] }
            val control = ((sum % 11) % 10 + 10) % 10
            val badDigit = (control + 1) % 10
            RnokppValidator.validate("312345678$badDigit").isValid
        })
    }

    @Test
    fun locationCode_parsesKnownValuesAndRejectsUnknown() {
        assertEquals(LocationCode.ON_DUTY, LocationCode.fromNameOrNull("ON_DUTY"))
        assertEquals(LocationCode.ASSEMBLY_AREA, LocationCode.fromNameOrNull("ASSEMBLY_AREA"))
        assertEquals(LocationCode.WORKSHOP, LocationCode.fromNameOrNull("WORKSHOP"))
        assertEquals("На виконанні", LocationCode.ON_DUTY.label)
        assertEquals("Район зосередження", LocationCode.ASSEMBLY_AREA.label)
        assertEquals("Майстерня", LocationCode.WORKSHOP.label)
        assertNull(LocationCode.fromNameOrNull("UNKNOWN"))
        assertNull(LocationCode.fromNameOrNull(null))
    }

    @Test
    fun leaveCalculator_computesDatesAndYearlySummaryWithTravelDays() {
        val start = LocalDate.of(2026, 5, 10)
        // 15 days leave + 2 travel days = 17 days total -> inclusive end May 26, return May 27
        assertEquals(LocalDate.of(2026, 5, 26), LeaveCalculator.computeEndDate(start, 15, 2))
        assertEquals(LocalDate.of(2026, 5, 27), LeaveCalculator.computeReturnDate(start, 15, 2))

        val summary = LeaveCalculator.summarizeYear(
            listOf(
                Triple(LeaveType.ANNUAL, LeaveStatus.COMPLETED, 15 to 2),
                Triple(LeaveType.ANNUAL, LeaveStatus.PLANNED, 15 to 2),
                Triple(LeaveType.FAMILY, LeaveStatus.ACTIVE, 5 to 1),
                Triple(LeaveType.FAMILY, LeaveStatus.CANCELLED, 10 to 4),
            ),
        )
        assertEquals(15, summary.annualUsedDays)
        assertEquals(15, summary.annualPlannedDays)
        assertEquals(0, summary.annualRemainingDays)
        assertEquals(2, summary.annualPartsCount)
        assertEquals(5, summary.familyUsedDays)
        assertEquals(0, summary.familyPlannedDays)
        assertEquals(10, summary.familyRemainingDays)
        assertEquals(5, summary.totalTravelDays)
    }
}
