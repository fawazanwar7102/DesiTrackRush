package com.desitrackrush.game

import android.app.Activity
import android.app.AlertDialog
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.Toast
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback

/** All methods must be called on the UI thread. */
class AdManager(
    private val activity: Activity,
    private val root: FrameLayout,
    private val store: GameStore,
    private val onBannerHeight: (Int) -> Unit
) {
    private var banner: AdView? = null
    private var bannerLoaded = false
    private var bannerWanted = false
    private var interstitial: InterstitialAd? = null
    private var interstitialLoading = false
    private var rewarded: RewardedAd? = null
    private var rewardedLoading = false

    fun start() {
        MobileAds.initialize(activity) {}
        loadRewarded()
        if (!store.isAdFree) {
            createBanner()
            loadInterstitial()
        }
    }

    private fun createBanner() {
        val view = AdView(activity)
        view.adUnitId = AdConfig.bannerId
        view.setAdSize(AdSize.BANNER)
        view.visibility = View.GONE
        view.adListener = object : AdListener() {
            override fun onAdLoaded() {
                bannerLoaded = true
                updateBanner()
            }
        }
        val params = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
        )
        root.addView(view, params)
        view.loadAd(AdRequest.Builder().build())
        banner = view
    }

    fun setBannerVisible(visible: Boolean) {
        bannerWanted = visible
        updateBanner()
    }

    private fun updateBanner() {
        val show = bannerWanted && bannerLoaded && !store.isAdFree
        banner?.visibility = if (show) View.VISIBLE else View.GONE
        // CSS pixels equal dp in the WebView, so the page can reserve this much space.
        onBannerHeight(if (show) AdSize.BANNER.height else 0)
    }

    /** Called once Ad-Free is owned: banner and interstitial are gone for good. */
    fun removeAds() {
        interstitial = null
        banner?.let {
            root.removeView(it)
            it.destroy()
        }
        banner = null
        bannerLoaded = false
        onBannerHeight(0)
    }

    /** Re-enable after a test purchase is reset. */
    fun restoreAds() {
        if (store.isAdFree) return
        if (banner == null) createBanner()
        loadInterstitial()
    }

    private fun loadInterstitial() {
        if (store.isAdFree || interstitial != null || interstitialLoading) return
        interstitialLoading = true
        InterstitialAd.load(activity, AdConfig.interstitialId, AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitialLoading = false
                    interstitial = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    interstitialLoading = false
                }
            })
    }

    fun showInterstitial() {
        val ad = interstitial
        if (store.isAdFree || ad == null) {
            loadInterstitial()
            return
        }
        interstitial = null
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() = loadInterstitial()
            override fun onAdFailedToShowFullScreenContent(error: AdError) = loadInterstitial()
        }
        ad.show(activity)
    }

    private fun loadRewarded() {
        if (rewarded != null || rewardedLoading) return
        rewardedLoading = true
        RewardedAd.load(activity, AdConfig.rewardedId, AdRequest.Builder().build(),
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    rewardedLoading = false
                    rewarded = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    rewardedLoading = false
                }
            })
    }

    /** onResult(true) only if the user earned the reward. */
    fun showRewarded(onResult: (Boolean) -> Unit) {
        val ad = rewarded
        if (ad == null) {
            loadRewarded()
            if (AdConfig.USE_TEST_MODE) {
                simulateRewarded(onResult)
            } else {
                Toast.makeText(activity, "Ad not ready yet. Please try again.", Toast.LENGTH_SHORT).show()
                onResult(false)
            }
            return
        }
        rewarded = null
        var earned = false
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                loadRewarded()
                onResult(earned)
            }

            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                loadRewarded()
                onResult(false)
            }
        }
        ad.show(activity) { earned = true }
    }

    /** Test mode only: keeps every flow testable when no test ad has loaded (e.g. offline). */
    private fun simulateRewarded(onResult: (Boolean) -> Unit) {
        AlertDialog.Builder(activity)
            .setTitle("Test Rewarded Ad")
            .setMessage("The test ad has not loaded (offline?). Simulate watching it?")
            .setPositiveButton("Simulate reward") { _, _ -> onResult(true) }
            .setNegativeButton("Cancel") { _, _ -> onResult(false) }
            .setOnCancelListener { onResult(false) }
            .show()
    }

    fun resume() {
        banner?.resume()
    }

    fun pause() {
        banner?.pause()
    }

    fun destroy() {
        banner?.destroy()
    }
}
