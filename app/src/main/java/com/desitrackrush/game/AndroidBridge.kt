package com.desitrackrush.game

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface

/** Exposed to the game as `window.AndroidBridge`. Calls arrive on a background thread. */
class AndroidBridge(
    private val activity: MainActivity,
    private val store: GameStore
) {
    @JavascriptInterface
    fun showRewarded(requestId: String) = activity.runOnUiThread {
        activity.ads.showRewarded { earned ->
            activity.callJs("window.onRewardResult", "'${requestId.filter(Char::isLetterOrDigit)}', $earned")
        }
    }

    @JavascriptInterface
    fun showInterstitial() = activity.runOnUiThread { activity.ads.showInterstitial() }

    @JavascriptInterface
    fun setBannerVisible(visible: Boolean) = activity.runOnUiThread { activity.ads.setBannerVisible(visible) }

    @JavascriptInterface
    fun purchaseAdFree() = activity.runOnUiThread { activity.billing.buyAdFree() }

    @JavascriptInterface
    fun isAdFree(): Boolean = store.isAdFree

    @JavascriptInterface
    fun isTestMode(): Boolean = AdConfig.USE_TEST_MODE

    @JavascriptInterface
    fun resetTestPurchase() = activity.runOnUiThread {
        if (AdConfig.USE_TEST_MODE) {
            store.setTestAdFree(false)
            activity.ads.restoreAds()
            activity.callJs("window.onAdFreeChanged", "false")
        }
    }

    @JavascriptInterface
    fun saveData(json: String) {
        store.saveJson = json
    }

    @JavascriptInterface
    fun loadData(): String = store.saveJson

    @JavascriptInterface
    fun vibrate(milliseconds: Int) {
        val ms = milliseconds.coerceIn(1, 1000).toLong()
        val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
        if (vibrator == null || !vibrator.hasVibrator()) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(ms)
        }
    }

    @JavascriptInterface
    fun exitApp() = activity.runOnUiThread { activity.finish() }
}
