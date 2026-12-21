package ua.mil.platoon687.core.crypto

import java.time.LocalDate

data class RnokppValidationResult(
    val isValid: Boolean,
    val normalized: String,
    val error: String? = null,
    val birthDate: LocalDate? = null,
    val sex: String? = null,
)

object RnokppValidator {
    private val WEIGHTS = intArrayOf(-1, 5, 7, 9, 4, 6, 10, 5, 7)
    private val BASE_DATE: LocalDate = LocalDate.of(1899, 12, 31)

    fun normalize(raw: String): String =
        raw.filter { it.isDigit() }

    fun validate(raw: String): RnokppValidationResult {
        val normalized = normalize(raw)
        if (normalized.length != 10) {
            return RnokppValidationResult(
                isValid = false,
                normalized = normalized,
                error = "РНОКПП має містити рівно 10 цифр",
            )
        }
        var sum = 0
        for (i in 0 until 9) {
            sum += normalized[i].digitToInt() * WEIGHTS[i]
        }
        val control = ((sum % 11) % 10 + 10) % 10
        if (control != normalized[9].digitToInt()) {
            return RnokppValidationResult(
                isValid = false,
                normalized = normalized,
                error = "Невірна контрольна цифра РНОКПП",
            )
        }
        val days = normalized.substring(0, 5).toLong()
        val candidateBirth = BASE_DATE.plusDays(days)
        val birthDate = if (candidateBirth.year in 1920..2015) candidateBirth else null
        val sex = if (normalized[8].digitToInt() % 2 == 1) "M" else "F"
        return RnokppValidationResult(
            isValid = true,
            normalized = normalized,
            birthDate = birthDate,
            sex = sex,
        )
    }
}
