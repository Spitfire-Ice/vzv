package ua.mil.platoon687.core.crypto

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Envelope Encryption manager backed by Android Keystore (StrongBox / TEE).
 *
 * Hierarchy:
 * - KEK (AES-256-GCM) lives non-exportable inside Android Keystore.
 * - Random 256-bit DEK is generated once, wrapped by KEK, and stored in app-private storage.
 * - SQLCipher opens the database with the hex-encoded DEK.
 * - Sensitive fields (*_enc) are encrypted with AES-256-GCM + AAD (personKey|field|recordId).
 * - Blind index person_key = HMAC-SHA256(pepper, idType:normalizedValue).
 * - Panic wipe deletes the Keystore KEK, wrapped DEK, pepper, and DB files (crypto-shredding).
 */
@Singleton
class CryptoManager @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val keyStore: KeyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    private val secureRandom = SecureRandom()
    private val prefs by lazy {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    @Synchronized
    fun getOrCreateDatabaseKeyBytes(): ByteArray {
        val wrapped = prefs.getString(KEY_WRAPPED_DEK, null)
        if (wrapped != null) {
            return unwrapWithKek(Base64.decode(wrapped, Base64.NO_WRAP))
        }
        val dek = ByteArray(32).also { secureRandom.nextBytes(it) }
        val wrappedDek = wrapWithKek(dek)
        prefs.edit().putString(KEY_WRAPPED_DEK, Base64.encodeToString(wrappedDek, Base64.NO_WRAP)).apply()
        return dek
    }

    @Synchronized
    fun getOrCreatePepperBytes(): ByteArray {
        val wrapped = prefs.getString(KEY_WRAPPED_PEPPER, null)
        if (wrapped != null) {
            return unwrapWithKek(Base64.decode(wrapped, Base64.NO_WRAP))
        }
        val pepper = ByteArray(32).also { secureRandom.nextBytes(it) }
        val wrappedPepper = wrapWithKek(pepper)
        prefs.edit().putString(KEY_WRAPPED_PEPPER, Base64.encodeToString(wrappedPepper, Base64.NO_WRAP)).apply()
        return pepper
    }

    fun derivePersonKey(idType: String, normalizedIdValue: String): String {
        if (idType == "TEMP_UNIDENTIFIED") {
            return "tmp:${normalizedIdValue.lowercase()}"
        }
        val pepper = getOrCreatePepperBytes()
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(pepper, "HmacSHA256"))
        val digest = mac.doFinal("$idType:$normalizedIdValue".toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun encryptField(plaintext: String, aad: String): String {
        val dek = SecretKeySpec(getOrCreateDatabaseKeyBytes(), "AES")
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, dek)
        cipher.updateAAD(aad.toByteArray(Charsets.UTF_8))
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(iv.size + ciphertext.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(ciphertext, 0, combined, iv.size, ciphertext.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    fun decryptField(encoded: String, aad: String): String {
        val combined = Base64.decode(encoded, Base64.NO_WRAP)
        require(combined.size > GCM_IV_LENGTH) { "Invalid encrypted payload" }
        val iv = combined.copyOfRange(0, GCM_IV_LENGTH)
        val ciphertext = combined.copyOfRange(GCM_IV_LENGTH, combined.size)
        val dek = SecretKeySpec(getOrCreateDatabaseKeyBytes(), "AES")
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, dek, GCMParameterSpec(GCM_TAG_BITS, iv))
        cipher.updateAAD(aad.toByteArray(Charsets.UTF_8))
        return String(cipher.doFinal(ciphertext), Charsets.UTF_8)
    }

    /**
     * Crypto-shredding: removes KEK from Keystore, wipes wrapped secrets, removes SQLCipher DB + WAL/SHM.
     */
    @Synchronized
    fun panicWipeDatabaseAndKeys(dbName: String) {
        if (keyStore.containsAlias(KEK_ALIAS)) {
            keyStore.deleteEntry(KEK_ALIAS)
        }
        prefs.edit().clear().commit()
        context.deleteDatabase(dbName)
        listOf("", "-wal", "-shm", "-journal").forEach { suffix ->
            val file = File(context.getDatabasePath(dbName).absolutePath + suffix)
            if (file.exists()) {
                file.delete()
            }
        }
        context.cacheDir?.deleteRecursively()
    }

    private fun getOrCreateKek(): SecretKey {
        val existing = keyStore.getKey(KEK_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val builder = KeyGenParameterSpec.Builder(
            KEK_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)

        return try {
            builder.setIsStrongBoxBacked(true)
            generator.init(builder.build())
            generator.generateKey()
        } catch (_: Exception) {
            // Fallback to TEE-backed Android Keystore when StrongBox hardware is absent.
            val fallback = KeyGenParameterSpec.Builder(
                KEK_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build()
            generator.init(fallback)
            generator.generateKey()
        }
    }

    private fun wrapWithKek(raw: ByteArray): ByteArray {
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKek())
        val iv = cipher.iv
        val ct = cipher.doFinal(raw)
        return ByteArray(iv.size + ct.size).also {
            System.arraycopy(iv, 0, it, 0, iv.size)
            System.arraycopy(ct, 0, it, iv.size, ct.size)
        }
    }

    private fun unwrapWithKek(combined: ByteArray): ByteArray {
        val iv = combined.copyOfRange(0, GCM_IV_LENGTH)
        val ct = combined.copyOfRange(GCM_IV_LENGTH, combined.size)
        val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKek(), GCMParameterSpec(GCM_TAG_BITS, iv))
        return cipher.doFinal(ct)
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEK_ALIAS = "platoon687_kek_v1"
        private const val PREFS_NAME = "platoon687_wrapped_keys"
        private const val KEY_WRAPPED_DEK = "wrapped_dek_b64"
        private const val KEY_WRAPPED_PEPPER = "wrapped_pepper_b64"
        private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_IV_LENGTH = 12
        private const val GCM_TAG_BITS = 128
    }
}
