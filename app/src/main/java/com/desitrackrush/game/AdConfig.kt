package com.desitrackrush.game

/**
 * THE ONE FILE TO EDIT FOR ADS AND PURCHASES.
 *
 * USE_TEST_MODE = true  -> Google's official test ads, and a simulated ₹250 purchase.
 * USE_TEST_MODE = false -> your REAL_* IDs below, and real Google Play Billing.
 *
 * Keep each "const val" on a single line: app/build.gradle reads the App ID from this file.
 */
object AdConfig {
    const val USE_TEST_MODE = true

    // Google's official AdMob test IDs. Do not change these.
    const val TEST_APP_ID = "ca-app-pub-3940256099942544~3347511713"
    const val TEST_BANNER_ID = "ca-app-pub-3940256099942544/6300978111"
    const val TEST_INTERSTITIAL_ID = "ca-app-pub-3940256099942544/1033173712"
    const val TEST_REWARDED_ID = "ca-app-pub-3940256099942544/5224354917"

    // Replace with your own AdMob IDs before setting USE_TEST_MODE = false.
    const val REAL_APP_ID = "ca-app-pub-0000000000000000~0000000000"
    const val REAL_BANNER_ID = "ca-app-pub-0000000000000000/0000000000"
    const val REAL_INTERSTITIAL_ID = "ca-app-pub-0000000000000000/0000000000"
    const val REAL_REWARDED_ID = "ca-app-pub-0000000000000000/0000000000"

    // Google Play Console -> Monetize -> In-app products (one-time, price ₹250).
    const val AD_FREE_PRODUCT_ID = "ad_free_250"

    val bannerId get() = if (USE_TEST_MODE) TEST_BANNER_ID else REAL_BANNER_ID
    val interstitialId get() = if (USE_TEST_MODE) TEST_INTERSTITIAL_ID else REAL_INTERSTITIAL_ID
    val rewardedId get() = if (USE_TEST_MODE) TEST_REWARDED_ID else REAL_REWARDED_ID
}
