package com.desitrackrush.game

import android.app.Activity
import android.app.AlertDialog
import android.widget.Toast
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams

class BillingManager(
    private val activity: Activity,
    private val store: GameStore,
    private val onAdFreeGranted: () -> Unit
) : PurchasesUpdatedListener {

    private var client: BillingClient? = null

    fun start() {
        if (AdConfig.USE_TEST_MODE) return
        val billing = BillingClient.newBuilder(activity)
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build()
        client = billing
        billing.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) restore()
            }

            override fun onBillingServiceDisconnected() = Unit
        })
    }

    /** Restores a past purchase after reinstall, and finishes any that were pending. */
    fun restore() {
        val billing = client ?: return
        val params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build()
        billing.queryPurchasesAsync(params) { result, purchases ->
            if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                activity.runOnUiThread { purchases.forEach(::handle) }
            }
        }
    }

    fun buyAdFree() {
        if (AdConfig.USE_TEST_MODE) {
            AlertDialog.Builder(activity)
                .setTitle("TEST PURCHASE")
                .setMessage("Go Ad-Free for ₹250 (one-time)\n\nProduct: ${AdConfig.AD_FREE_PRODUCT_ID}\nNo real money is charged in test mode.")
                .setPositiveButton("Pay ₹250 (test)") { _, _ ->
                    store.setTestAdFree(true)
                    onAdFreeGranted()
                }
                .setNegativeButton("Cancel", null)
                .show()
            return
        }

        val billing = client
        if (billing == null || !billing.isReady) {
            toast("Google Play is not available right now.")
            return
        }
        val product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(AdConfig.AD_FREE_PRODUCT_ID)
            .setProductType(BillingClient.ProductType.INAPP)
            .build()
        val query = QueryProductDetailsParams.newBuilder().setProductList(listOf(product)).build()
        billing.queryProductDetailsAsync(query) { result, details ->
            activity.runOnUiThread {
                val item = details.productDetailsList.firstOrNull()
                if (result.responseCode != BillingClient.BillingResponseCode.OK || item == null) {
                    toast("Ad-Free is not available yet.")
                } else {
                    val itemParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(item)
                        .build()
                    billing.launchBillingFlow(
                        activity,
                        BillingFlowParams.newBuilder()
                            .setProductDetailsParamsList(listOf(itemParams))
                            .build()
                    )
                }
            }
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        activity.runOnUiThread {
            when (result.responseCode) {
                BillingClient.BillingResponseCode.OK -> purchases?.forEach(::handle)
                BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> restore()
            }
        }
    }

    private fun handle(purchase: Purchase) {
        if (!purchase.products.contains(AdConfig.AD_FREE_PRODUCT_ID)) return
        if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED) return
        store.grantPlayAdFree()
        onAdFreeGranted()
        if (!purchase.isAcknowledged) {
            // Unacknowledged purchases are refunded by Google after 3 days.
            val params = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.purchaseToken)
                .build()
            client?.acknowledgePurchase(params) { }
        }
    }

    private fun toast(text: String) = Toast.makeText(activity, text, Toast.LENGTH_SHORT).show()

    fun destroy() {
        client?.endConnection()
    }
}
