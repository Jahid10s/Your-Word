package com.NenoVex.yourword

import android.app.DownloadManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.view.View
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.webkit.WebViewFeature
import java.time.Instant
import org.json.JSONArray
import org.json.JSONObject

data class AndroidTabState(
    val slot: Int,
    var url: String = "",
    var domain: String = "",
    var title: String = "Tab $slot",
    var state: String = "empty",
    var errorMessage: String? = null,
    var canGoBack: Boolean = false,
    var canGoForward: Boolean = false,
    var lastActiveAt: Long = System.currentTimeMillis()
)

data class TabBoundsRect(
    val tabSlot: Int,
    val x: Int,
    val y: Int,
    val width: Int,
    val height: Int,
    val visible: Boolean
)

class TabWebViewManager(
    private val context: Context,
    private val overlayContainer: FrameLayout,
    private val onTabStateChanged: (AndroidTabState) -> Unit,
    private val onLaunchCustomTab: (String) -> Unit
) {
    private val webViews = mutableMapOf<Int, WebView>()
    private val savedBundles = mutableMapOf<Int, Bundle>()
    private val tabStates = (1..8).associateWith { AndroidTabState(slot = it) }.toMutableMap()
    private val visibleSlots = mutableSetOf<Int>()
    private var lastBounds: List<TabBoundsRect> = emptyList()
    private var overlayOpen = false

    init {
        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
    }

    fun listTabsJson(): JSONArray {
        val arr = JSONArray()
        for (slot in 1..8) {
            arr.put(tabStateToJson(tabStates.getValue(slot)))
        }
        return arr
    }

    fun tabStateToJson(state: AndroidTabState): JSONObject {
        return JSONObject().apply {
            put("slot", state.slot)
            put("partition", "persist:tab-${state.slot}")
            put("url", state.url)
            put("domain", state.domain)
            put("title", state.title)
            put("state", state.state)
            if (state.errorMessage != null) put("errorMessage", state.errorMessage)
            put("canGoBack", state.canGoBack)
            put("canGoForward", state.canGoForward)
            put("homeUrl", if (state.url.isNotEmpty()) state.url else "yourword://home")
            put("aiAccessEnabled", true)
            put("aiActing", false)
            put("lastActiveAt", Instant.ofEpochMilli(state.lastActiveAt).toString())
        }
    }

    fun navigate(slot: Int, rawUrl: String) {
        if (slot !in 1..8) return
        val trimmed = rawUrl.trim()

        if (trimmed.isEmpty() || trimmed == "yourword://home") {
            webViews[slot]?.visibility = View.GONE
            visibleSlots.remove(slot)
            updateState(slot) {
                url = "yourword://home"
                domain = "yourword.home"
                title = "Home"
                state = "loaded"
                errorMessage = null
                lastActiveAt = System.currentTimeMillis()
            }
            return
        }

        val parsed = runCatching { Uri.parse(trimmed) }.getOrNull()
        val scheme = parsed?.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") {
            updateState(slot) {
                url = trimmed
                domain = ""
                title = "Blocked URL"
                state = "errored"
                errorMessage = "Unsupported URL scheme. Only http:// and https:// pages are supported."
            }
            return
        }

        val host = parsed?.host?.lowercase().orEmpty()
        if (isGoogleInteractiveOAuthUri(parsed)) {
            onLaunchCustomTab(trimmed)
            return
        }

        val wv = ensureWebView(slot)
        updateState(slot) {
            url = trimmed
            domain = host
            title = if (host.isNotEmpty()) "Loading $host..." else "Loading..."
            state = "loading"
            errorMessage = null
            lastActiveAt = System.currentTimeMillis()
        }
        wv.onResume()
        wv.loadUrl(trimmed)
        applyBounds()
    }

    fun goBack(slot: Int) {
        val wv = webViews[slot] ?: return
        if (wv.canGoBack()) {
            wv.goBack()
        }
    }

    fun goForward(slot: Int) {
        val wv = webViews[slot] ?: return
        if (wv.canGoForward()) {
            wv.goForward()
        }
    }

    fun reloadOrStop(slot: Int) {
        val current = tabStates[slot] ?: return
        val wv = webViews[slot]
        if (current.state == "loading" && wv != null) {
            wv.stopLoading()
            updateState(slot) {
                state = if (current.url.isNotEmpty()) "loaded" else "empty"
                canGoBack = wv.canGoBack()
                canGoForward = wv.canGoForward()
            }
            return
        }
        if (current.state == "suspended" && current.url.startsWith("http")) {
            val restored = ensureWebView(slot)
            restored.onResume()
            if (restored.url.isNullOrEmpty()) {
                restored.loadUrl(current.url)
            }
            updateState(slot) {
                state = "loaded"
                lastActiveAt = System.currentTimeMillis()
            }
            applyBounds()
            return
        }
        if (wv != null && !wv.url.isNullOrEmpty()) {
            wv.reload()
        } else if (current.url.startsWith("http")) {
            navigate(slot, current.url)
        }
    }

    fun suspendTab(slot: Int) {
        if (slot !in 1..8) return
        val wv = webViews.remove(slot)
        if (wv != null) {
            val bundle = Bundle()
            wv.saveState(bundle)
            savedBundles[slot] = bundle
            overlayContainer.removeView(wv)
            wv.stopLoading()
            wv.destroy()
        }
        visibleSlots.remove(slot)
        updateState(slot) {
            if (url.isNotEmpty()) {
                state = "suspended"
            }
        }
    }

    fun closeTab(slot: Int) {
        if (slot !in 1..8) return
        savedBundles.remove(slot)
        visibleSlots.remove(slot)
        val wv = webViews.remove(slot)
        if (wv != null) {
            overlayContainer.removeView(wv)
            wv.stopLoading()
            wv.destroy()
        }
        tabStates[slot] = AndroidTabState(slot = slot)
        onTabStateChanged(tabStates.getValue(slot))
    }

    fun setTabBounds(bounds: List<TabBoundsRect>) {
        lastBounds = bounds
        applyBounds()
    }

    fun setOverlayOpen(open: Boolean) {
        overlayOpen = open
        applyBounds()
    }

    fun handleBackPressForSlot(slot: Int): Boolean {
        val wv = webViews[slot] ?: return false
        if (wv.visibility == View.VISIBLE && wv.canGoBack()) {
            wv.goBack()
            return true
        }
        return false
    }

    fun onPause() {
        CookieManager.getInstance().flush()
        webViews.values.forEach { it.onPause() }
    }

    fun onResume() {
        webViews.forEach { (slot, wv) ->
            if (!overlayOpen && visibleSlots.contains(slot)) {
                wv.onResume()
            }
        }
    }

    fun onTrimMemory(level: Int) {
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW ||
            level == ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN
        ) {
            // Suspend least recently active hidden tabs first while keeping active session intact
            val hiddenCandidates = tabStates.values
                .filter { it.slot !in visibleSlots && webViews.containsKey(it.slot) }
                .sortedBy { it.lastActiveAt }
            for (candidate in hiddenCandidates) {
                suspendTab(candidate.slot)
            }
        }
    }

    fun destroyAll() {
        CookieManager.getInstance().flush()
        webViews.values.forEach { wv ->
            overlayContainer.removeView(wv)
            wv.stopLoading()
            wv.destroy()
        }
        webViews.clear()
        savedBundles.clear()
        visibleSlots.clear()
    }

    private fun applyBounds() {
        val density = context.resources.displayMetrics.density
        visibleSlots.clear()

        if (overlayOpen) {
            webViews.values.forEach { it.visibility = View.GONE }
            return
        }

        val boundBySlot = lastBounds.associateBy { it.tabSlot }
        for (slot in 1..8) {
            val rect = boundBySlot[slot]
            val tab = tabStates[slot]
            val shouldShow = rect != null &&
                rect.visible &&
                rect.width > 0 &&
                rect.height > 0 &&
                tab != null &&
                tab.url.startsWith("http") &&
                tab.state != "suspended" &&
                tab.state != "errored"

            if (!shouldShow || rect == null) {
                webViews[slot]?.visibility = View.GONE
                continue
            }

            visibleSlots.add(slot)
            val hadSavedBundle = savedBundles.containsKey(slot)
            val wv = ensureWebView(slot)
            if (!hadSavedBundle && wv.url.isNullOrEmpty() && tab.url.startsWith("http")) {
                wv.loadUrl(tab.url)
            }
            val lp = (wv.layoutParams as? FrameLayout.LayoutParams)
                ?: FrameLayout.LayoutParams(0, 0)
            lp.leftMargin = (rect.x * density).toInt()
            lp.topMargin = (rect.y * density).toInt()
            lp.width = (rect.width * density).toInt()
            lp.height = (rect.height * density).toInt()
            wv.layoutParams = lp
            wv.visibility = View.VISIBLE
            wv.onResume()
        }
    }

    private fun ensureWebView(slot: Int): WebView {
        webViews[slot]?.let { return it }

        val wv = WebView(context).apply {
            visibility = View.GONE
            isFocusable = true
            isFocusableInTouchMode = true

            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                loadsImagesAutomatically = true
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(true)
                builtInZoomControls = true
                displayZoomControls = false
                setSupportMultipleWindows(true)
                javaScriptCanOpenWindowsAutomatically = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                allowFileAccess = false
                allowContentAccess = false
                if (WebViewFeature.isFeatureSupported(WebViewFeature.SAFE_BROWSING_ENABLE)) {
                    safeBrowsingEnabled = true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url ?: return false
                    val scheme = uri.scheme?.lowercase()
                    if (scheme != "http" && scheme != "https") {
                        return true
                    }
                    // Route interactive Google Sign-In OAuth requests out of WebView into Chrome Custom Tabs
                    if (request.isForMainFrame && isGoogleInteractiveOAuthUri(uri)) {
                        onLaunchCustomTab(uri.toString())
                        return true
                    }
                    return false
                }

                override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                    val safeUrl = url ?: return
                    val host = runCatching { Uri.parse(safeUrl).host.orEmpty() }.getOrDefault("")
                    updateState(slot) {
                        this.url = safeUrl
                        domain = host
                        state = "loading"
                        errorMessage = null
                        canGoBack = view.canGoBack()
                        canGoForward = view.canGoForward()
                        lastActiveAt = System.currentTimeMillis()
                    }
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    CookieManager.getInstance().flush()
                    val safeUrl = url ?: tabStates[slot]?.url.orEmpty()
                    val host = runCatching { Uri.parse(safeUrl).host.orEmpty() }.getOrDefault("")
                    updateState(slot) {
                        if (safeUrl.startsWith("http")) {
                            this.url = safeUrl
                            domain = host
                        }
                        if (state != "errored") {
                            state = "loaded"
                        }
                        title = view.title?.takeIf { it.isNotBlank() } ?: host.ifBlank { "Tab $slot" }
                        canGoBack = view.canGoBack()
                        canGoForward = view.canGoForward()
                        lastActiveAt = System.currentTimeMillis()
                    }
                }

                override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                    val safeUrl = url ?: return
                    val host = runCatching { Uri.parse(safeUrl).host.orEmpty() }.getOrDefault("")
                    updateState(slot) {
                        if (safeUrl.startsWith("http")) {
                            this.url = safeUrl
                            domain = host
                        }
                        canGoBack = view.canGoBack()
                        canGoForward = view.canGoForward()
                    }
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceError
                ) {
                    if (!request.isForMainFrame) return
                    val failedUrl = request.url?.toString().orEmpty()
                    val desc = error.description?.toString() ?: "Page failed to load."
                    updateState(slot) {
                        if (failedUrl.startsWith("http")) {
                            url = failedUrl
                            domain = runCatching { Uri.parse(failedUrl).host.orEmpty() }.getOrDefault("")
                        }
                        state = "errored"
                        errorMessage = "WebView error (${error.errorCode}): $desc"
                        canGoBack = view.canGoBack()
                        canGoForward = view.canGoForward()
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onReceivedTitle(view: WebView, title: String?) {
                    if (!title.isNullOrBlank()) {
                        updateState(slot) {
                            this.title = title
                        }
                    }
                }

                override fun onCreateWindow(
                    view: WebView,
                    isDialog: Boolean,
                    isUserGesture: Boolean,
                    resultMsg: Message?
                ): Boolean {
                    val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                    // Load target="_blank" or popup navigation inside a temporary WebView to capture target URL cleanly
                    val temp = WebView(context)
                    temp.webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(
                            v: WebView,
                            req: WebResourceRequest
                        ): Boolean {
                            val target = req.url?.toString().orEmpty()
                            if (target.startsWith("http://") || target.startsWith("https://")) {
                                if (isGoogleInteractiveOAuthUri(req.url)) {
                                    onLaunchCustomTab(target)
                                } else {
                                    view.loadUrl(target)
                                }
                            }
                            v.destroy()
                            return true
                        }
                    }
                    transport.webView = temp
                    resultMsg.sendToTarget()
                    return true
                }
            }

            setDownloadListener { downloadUrl, userAgent, contentDisposition, mimeType, _ ->
                enqueueSafeDownload(downloadUrl, userAgent, contentDisposition, mimeType)
            }
        }

        savedBundles.remove(slot)?.let { restored ->
            wv.restoreState(restored)
        }

        webViews[slot] = wv
        overlayContainer.addView(wv)
        return wv
    }

    private fun enqueueSafeDownload(
        downloadUrl: String?,
        userAgent: String?,
        contentDisposition: String?,
        mimeType: String?
    ) {
        val url = downloadUrl ?: return
        val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return
        val scheme = uri.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") return

        val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
        val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return

        fun buildRequest(usePublicDir: Boolean): DownloadManager.Request {
            return DownloadManager.Request(uri).apply {
                setTitle(fileName)
                setDescription("Downloading from Your Word")
                setMimeType(mimeType)
                if (!userAgent.isNullOrBlank()) {
                    addRequestHeader("User-Agent", userAgent)
                }
                val cookie = CookieManager.getInstance().getCookie(url)
                if (!cookie.isNullOrBlank()) {
                    addRequestHeader("Cookie", cookie)
                }
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                if (usePublicDir) {
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                } else {
                    setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, fileName)
                }
            }
        }

        try {
            dm.enqueue(buildRequest(usePublicDir = true))
        } catch (_: SecurityException) {
            runCatching {
                dm.enqueue(buildRequest(usePublicDir = false))
            }
        }
    }

    private fun isGoogleInteractiveOAuthUri(uri: Uri?): Boolean {
        val host = uri?.host?.lowercase() ?: return false
        if (host != "accounts.google.com" && host != "accounts.youtube.com") return false
        val path = uri.path?.lowercase().orEmpty()
        return path.startsWith("/o/oauth2") ||
            path.startsWith("/v3/signin") ||
            path.startsWith("/signin/oauth") ||
            (path.startsWith("/servicelogin") && !uri.getQueryParameter("continue").isNullOrEmpty())
    }

    private fun updateState(slot: Int, block: AndroidTabState.() -> Unit) {
        val st = tabStates[slot] ?: return
        st.block()
        onTabStateChanged(st.copy())
    }
}
