package com.NenoVex.yourword

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var rootLayout: FrameLayout
    private lateinit var uiWebView: WebView
    private lateinit var nativeTabsContainer: FrameLayout
    private lateinit var tabWebViewManager: TabWebViewManager
    private lateinit var googleAuthManager: GoogleAuthManager

    private val appBaseUri: Uri by lazy { Uri.parse(BuildConfig.YOURWORD_APP_URL) }
    private val bundledAppOrigin = "https://appassets.androidplatform.net"
    private val bundledAppUri: Uri by lazy { Uri.parse(bundledAppOrigin) }
    private var activeSlot: Int = 1

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        rootLayout = FrameLayout(this)
        uiWebView = WebView(this)
        nativeTabsContainer = FrameLayout(this)

        rootLayout.addView(
            uiWebView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        rootLayout.addView(
            nativeTabsContainer,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootLayout)

        // Ensure Android 15/16 edge-to-edge system bars & IME never overlap the workspace UI or native WebView slots
        ViewCompat.setOnApplyWindowInsetsListener(rootLayout) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(
                bars.left,
                bars.top,
                bars.right,
                maxOf(bars.bottom, ime.bottom)
            )
            insets
        }

        googleAuthManager = GoogleAuthManager(this)
        tabWebViewManager = TabWebViewManager(
            context = this,
            overlayContainer = nativeTabsContainer,
            onTabStateChanged = { state ->
                val json = tabWebViewManager.tabStateToJson(state)
                dispatchToAppUi("window.yourwordAndroid && window.yourwordAndroid.__emitTabStateChanged($json);")
            },
            onLaunchCustomTab = { oauthUrl ->
                runOnUiThread {
                    googleAuthManager.launchCustomTab(oauthUrl)
                }
            }
        )

        val rawAssetsHandler = WebViewAssetLoader.AssetsPathHandler(this)
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/") { path ->
                val target = path.trimStart('/').ifEmpty { "index.html" }
                rawAssetsHandler.handle("www/$target")
                    ?: if (!target.contains(".")) rawAssetsHandler.handle("www/index.html") else null
            }
            .build()

        uiWebView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = false
            allowContentAccess = false
        }

        uiWebView.addJavascriptInterface(YourWordNativeBridge(), "YourWordNativeBridge")
        val remoteOrigin = "${appBaseUri.scheme}://${appBaseUri.authority}"
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_JAVASCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(
                uiWebView,
                buildBridgeAdapterScript(),
                setOf(bundledAppOrigin, remoteOrigin)
            )
        }

        uiWebView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url ?: return false
                // Keep Your Word UI WebView strictly confined to the Your Word app origins
                return if (isTrustedAppOrigin(uri)) {
                    false
                } else {
                    googleAuthManager.launchCustomTab(uri.toString())
                    true
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                val uri = runCatching { Uri.parse(url.orEmpty()) }.getOrNull()
                if (isTrustedAppOrigin(uri)) {
                    injectAndroidBridgeAdapter()
                }
            }
        }

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (tabWebViewManager.handleBackPressForSlot(activeSlot)) {
                        return
                    }
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    isEnabled = true
                }
            }
        )

        val hasBundledAssets = runCatching {
            assets.list("www")?.contains("index.html") == true
        }.getOrDefault(false)
        val entryUrl = if (hasBundledAssets) {
            "$bundledAppOrigin/index.html"
        } else {
            BuildConfig.YOURWORD_APP_URL
        }
        uiWebView.loadUrl(entryUrl)
        handleIncomingAuthIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingAuthIntent(intent)
    }

    override fun onPause() {
        super.onPause()
        tabWebViewManager.onPause()
        uiWebView.onPause()
    }

    override fun onResume() {
        super.onResume()
        uiWebView.onResume()
        tabWebViewManager.onResume()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        tabWebViewManager.onTrimMemory(level)
    }

    override fun onDestroy() {
        tabWebViewManager.destroyAll()
        uiWebView.destroy()
        super.onDestroy()
    }

    private fun handleIncomingAuthIntent(intent: Intent?) {
        val callback = googleAuthManager.verifyAndConsumeCallback(intent?.data) ?: return
        val payload = JSONObject().apply {
            put("url", callback.url)
            if (callback.state != null) put("state", callback.state)
            if (callback.code != null) put("code", callback.code)
            if (callback.error != null) put("error", callback.error)
        }
        dispatchToAppUi("window.yourwordAndroid && window.yourwordAndroid.__emitAuthCallback($payload);")
    }

    private fun isTrustedAppOrigin(uri: Uri?): Boolean {
        if (uri == null) return false
        val isBundled = uri.scheme == bundledAppUri.scheme && uri.host == bundledAppUri.host
        val isRemote = uri.scheme == appBaseUri.scheme &&
            uri.host == appBaseUri.host &&
            uri.port == appBaseUri.port
        return isBundled || isRemote
    }

    private fun dispatchToAppUi(script: String) {
        runOnUiThread {
            val currentUri = runCatching { Uri.parse(uiWebView.url.orEmpty()) }.getOrNull()
            if (isTrustedAppOrigin(currentUri)) {
                uiWebView.evaluateJavascript(script, null)
            }
        }
    }

    private fun injectAndroidBridgeAdapter() {
        uiWebView.evaluateJavascript(buildBridgeAdapterScript(), null)
    }

    private fun buildBridgeAdapterScript(): String {
        return """
            (function() {
              if (window.yourwordAndroid && window.yourwordAndroid.__initialized) return;
              const tabListeners = new Set();
              const tabsUpdatedListeners = new Set();
              const authListeners = new Set();
              let pendingSignInResolve = null;

              window.yourwordAndroid = {
                __initialized: true,
                isAndroidWebView: true,
                getCapabilities: function() {
                  return { engine: "android-webview", credentialManager: true, customTabs: true };
                },
                getApiBaseUrl: function() {
                  return String(window.YourWordNativeBridge.getApiBaseUrl() || "");
                },
                listTabs: function() {
                  return Promise.resolve(JSON.parse(window.YourWordNativeBridge.listTabs()));
                },
                navigateTab: function(slot, url) {
                  window.YourWordNativeBridge.navigateTab(Number(slot), String(url));
                  return Promise.resolve();
                },
                goBack: function(slot) {
                  window.YourWordNativeBridge.goBack(Number(slot));
                  return Promise.resolve();
                },
                goForward: function(slot) {
                  window.YourWordNativeBridge.goForward(Number(slot));
                  return Promise.resolve();
                },
                reloadOrStop: function(slot) {
                  window.YourWordNativeBridge.reloadOrStop(Number(slot));
                  return Promise.resolve();
                },
                suspendTab: function(slot) {
                  window.YourWordNativeBridge.suspendTab(Number(slot));
                  return Promise.resolve();
                },
                closeTab: function(slot) {
                  window.YourWordNativeBridge.closeTab(Number(slot));
                  return Promise.resolve();
                },
                setTabBounds: function(bounds) {
                  window.YourWordNativeBridge.setTabBounds(JSON.stringify(bounds || []));
                },
                setOverlayOpen: function(open) {
                  window.YourWordNativeBridge.setOverlayOpen(Boolean(open));
                },
                openExternalUrl: function(url) {
                  window.YourWordNativeBridge.openExternalUrl(String(url));
                  return Promise.resolve();
                },
                requestGoogleSignIn: function() {
                  return new Promise(function(resolve) {
                    pendingSignInResolve = resolve;
                    window.YourWordNativeBridge.requestGoogleSignIn();
                  });
                },
                launchGoogleOAuthCustomTab: function(authUrl, state) {
                  window.YourWordNativeBridge.launchGoogleOAuthCustomTab(String(authUrl), String(state || ""));
                  return Promise.resolve();
                },
                onTabStateChanged: function(cb) {
                  tabListeners.add(cb);
                  return function() { tabListeners.delete(cb); };
                },
                onTabsUpdated: function(cb) {
                  tabsUpdatedListeners.add(cb);
                  return function() { tabsUpdatedListeners.delete(cb); };
                },
                onAuthCallback: function(cb) {
                  authListeners.add(cb);
                  return function() { authListeners.delete(cb); };
                },
                __emitTabStateChanged: function(patch) {
                  tabListeners.forEach(function(cb) { cb(patch); });
                },
                __emitTabsUpdated: function(tabs) {
                  tabsUpdatedListeners.forEach(function(cb) { cb(tabs); });
                },
                __resolveGoogleSignIn: function(res) {
                  if (pendingSignInResolve) {
                    const fn = pendingSignInResolve;
                    pendingSignInResolve = null;
                    fn(res);
                  }
                },
                __emitAuthCallback: function(payload) {
                  authListeners.forEach(function(cb) { cb(payload); });
                }
              };
              window.dispatchEvent(new Event("yourword-android-ready"));
            })();
        """.trimIndent()
    }

    inner class YourWordNativeBridge {
        private fun verifyCallerOnUiThread(block: () -> Unit) {
            runOnUiThread {
                val currentUri = runCatching { Uri.parse(uiWebView.url.orEmpty()) }.getOrNull()
                if (isTrustedAppOrigin(currentUri)) {
                    block()
                }
            }
        }

        @JavascriptInterface
        fun getApiBaseUrl(): String {
            return BuildConfig.YOURWORD_APP_URL
        }

        @JavascriptInterface
        fun listTabs(): String {
            return tabWebViewManager.listTabsJson().toString()
        }

        @JavascriptInterface
        fun navigateTab(slot: Int, url: String) {
            verifyCallerOnUiThread {
                activeSlot = slot
                tabWebViewManager.navigate(slot, url)
            }
        }

        @JavascriptInterface
        fun goBack(slot: Int) {
            verifyCallerOnUiThread { tabWebViewManager.goBack(slot) }
        }

        @JavascriptInterface
        fun goForward(slot: Int) {
            verifyCallerOnUiThread { tabWebViewManager.goForward(slot) }
        }

        @JavascriptInterface
        fun reloadOrStop(slot: Int) {
            verifyCallerOnUiThread { tabWebViewManager.reloadOrStop(slot) }
        }

        @JavascriptInterface
        fun suspendTab(slot: Int) {
            verifyCallerOnUiThread { tabWebViewManager.suspendTab(slot) }
        }

        @JavascriptInterface
        fun closeTab(slot: Int) {
            verifyCallerOnUiThread { tabWebViewManager.closeTab(slot) }
        }

        @JavascriptInterface
        fun setTabBounds(boundsJson: String) {
            verifyCallerOnUiThread {
                val parsed = mutableListOf<TabBoundsRect>()
                val arr = runCatching { JSONArray(boundsJson) }.getOrNull() ?: return@verifyCallerOnUiThread
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val slot = obj.optInt("tabSlot", -1)
                    if (slot !in 1..8) continue
                    val visible = obj.optBoolean("visible", false)
                    if (visible) activeSlot = slot
                    parsed.add(
                        TabBoundsRect(
                            tabSlot = slot,
                            x = obj.optInt("x", 0),
                            y = obj.optInt("y", 0),
                            width = obj.optInt("width", 0),
                            height = obj.optInt("height", 0),
                            visible = visible
                        )
                    )
                }
                tabWebViewManager.setTabBounds(parsed)
            }
        }

        @JavascriptInterface
        fun setOverlayOpen(open: Boolean) {
            verifyCallerOnUiThread { tabWebViewManager.setOverlayOpen(open) }
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            verifyCallerOnUiThread { googleAuthManager.launchCustomTab(url) }
        }

        @JavascriptInterface
        fun launchGoogleOAuthCustomTab(authUrl: String, state: String) {
            verifyCallerOnUiThread { googleAuthManager.launchCustomTab(authUrl, state) }
        }

        @JavascriptInterface
        fun requestGoogleSignIn() {
            verifyCallerOnUiThread {
                lifecycleScope.launch {
                    val outcome = googleAuthManager.signInWithCredentialManager()
                    val json = JSONObject().apply {
                        when (outcome) {
                            is GoogleAuthOutcome.Success -> put("idToken", outcome.idToken)
                            GoogleAuthOutcome.Cancelled -> put("cancelled", true)
                            is GoogleAuthOutcome.Error -> put("error", outcome.message)
                        }
                    }
                    dispatchToAppUi(
                        "window.yourwordAndroid && window.yourwordAndroid.__resolveGoogleSignIn($json);"
                    )
                }
            }
        }
    }
}
