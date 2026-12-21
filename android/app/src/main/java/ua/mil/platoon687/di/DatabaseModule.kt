package ua.mil.platoon687.di

import android.content.Context
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton
import ua.mil.platoon687.core.crypto.CryptoManager
import ua.mil.platoon687.core.database.PlatoonDao
import ua.mil.platoon687.core.database.PlatoonDatabase

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {

    @Provides
    @Singleton
    fun providePlatoonDatabase(
        @ApplicationContext context: Context,
        cryptoManager: CryptoManager,
    ): PlatoonDatabase = PlatoonDatabase.create(context, cryptoManager)

    @Provides
    fun providePlatoonDao(db: PlatoonDatabase): PlatoonDao = db.platoonDao()
}
