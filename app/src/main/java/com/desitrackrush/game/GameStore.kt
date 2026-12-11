package com.desitrackrush.game

import android.content.Context

/** SharedPreferences mirror of the JS save, plus the Ad-Free entitlement. */
class GameStore(context: Context) {
    private val prefs = context.getSharedPreferences("desi_track_rush", Context.MODE_PRIVATE)

    var saveJson: String
        get() = prefs.getString("save", "") ?: ""
        set(value) = prefs.edit().putString("save", value).apply()

    /** Test purchases are stored separately so they never carry over to a production build. */
    val isAdFree: Boolean
        get() = prefs.getBoolean("ad_free_play", false) ||
            (AdConfig.USE_TEST_MODE && prefs.getBoolean("ad_free_test", false))

    fun grantPlayAdFree() = prefs.edit().putBoolean("ad_free_play", true).apply()

    fun setTestAdFree(value: Boolean) = prefs.edit().putBoolean("ad_free_test", value).apply()
}
