package ua.mil.platoon687.core.database

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.sqlite.db.SupportSQLiteDatabase
import net.zetetic.database.sqlcipher.SupportOpenHelperFactory
import ua.mil.platoon687.core.crypto.CryptoManager

@Database(
    entities = [
        PlatoonMetaEntity::class,
        PersonEntity::class,
        UnitGroupEntity::class,
        UnitSlotEntity::class,
        PersonLeaveEntity::class,
        EventLogEntity::class,
        SyncOutboxEntity::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class PlatoonDatabase : RoomDatabase() {
    abstract fun platoonDao(): PlatoonDao

    companion object {
        const val DB_NAME = "platoon687_encrypted.db"

        fun create(context: Context, cryptoManager: CryptoManager): PlatoonDatabase {
            System.loadLibrary("sqlcipher")
            val dekBytes = cryptoManager.getOrCreateDatabaseKeyBytes()
            val factory = SupportOpenHelperFactory(dekBytes)

            return Room.databaseBuilder(context, PlatoonDatabase::class.java, DB_NAME)
                .openHelperFactory(factory)
                .addCallback(
                    object : Callback() {
                        override fun onOpen(db: SupportSQLiteDatabase) {
                            super.onOpen(db)
                            db.execSQL("PRAGMA foreign_keys = ON;")
                            db.execSQL("PRAGMA secure_delete = ON;")
                            installImmutabilityTriggers(db)
                        }
                    },
                )
                .build()
        }

        private fun installImmutabilityTriggers(db: SupportSQLiteDatabase) {
            db.execSQL(
                """
                CREATE TRIGGER IF NOT EXISTS trg_persons_no_delete
                BEFORE DELETE ON persons
                BEGIN
                    SELECT RAISE(ABORT, 'Physical DELETE on persons is forbidden.');
                END;
                """.trimIndent(),
            )
            db.execSQL(
                """
                CREATE TRIGGER IF NOT EXISTS trg_event_log_immutable_upd
                BEFORE UPDATE ON event_log
                BEGIN
                    SELECT RAISE(ABORT, 'event_log is append-only.');
                END;
                """.trimIndent(),
            )
            db.execSQL(
                """
                CREATE TRIGGER IF NOT EXISTS trg_event_log_immutable_del
                BEFORE DELETE ON event_log
                BEGIN
                    SELECT RAISE(ABORT, 'event_log is append-only.');
                END;
                """.trimIndent(),
            )
        }
    }
}
