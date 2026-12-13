package com.NenoVex.yourword

import android.app.Activity
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

sealed class GoogleAuthOutcome {
    data class Success(val idToken: String) : GoogleAuthOutcome()
    data object Cancelled : GoogleAuthOutcome()
    data class Error(val message: String) : GoogleAuthOutcome()
}

data class OAuthCallbackPayload(
    val url: String,
    val state: String?,
    val code: String?,
    val error: String?
)

class GoogleAuthManager(private val activity: Activity) {
    private val credentialManager = CredentialManager.create(activity)
    private var pendingOAuthState: String? = null

    suspend fun signInWithCredentialManager(): GoogleAuthOutcome {
        return try {
            val signInWithGoogleOption = GetSignInWithGoogleOption.Builder(
                BuildConfig.GOOGLE_WEB_CLIENT_ID
            ).build()

            val request = GetCredentialRequest.Builder()
                .addCredentialOption(signInWithGoogleOption)
                .build()

            val result = credentialManager.getCredential(
                context = activity,
                request = request
            )

            val credential = result.credential
            if (credential is CustomCredential &&
                credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
            ) {
                val googleCred = GoogleIdTokenCredential.createFrom(credential.data)
                GoogleAuthOutcome.Success(idToken = googleCred.idToken)
            } else {
                GoogleAuthOutcome.Error("Unsupported credential type returned by Android Credential Manager.")
            }
        } catch (_: GetCredentialCancellationException) {
            GoogleAuthOutcome.Cancelled
        } catch (_: NoCredentialException) {
            GoogleAuthOutcome.Error(
                "No Google account is configured on this device or Google Play Services is unavailable."
            )
        } catch (t: Throwable) {
            GoogleAuthOutcome.Error(t.message ?: "Google Sign-In failed via Credential Manager.")
        }
    }

    fun launchCustomTab(url: String, oauthState: String? = null): Boolean {
        val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return false
        val scheme = uri.scheme?.lowercase()
        if (scheme != "https" && scheme != "http") return false

        if (!oauthState.isNullOrBlank()) {
            pendingOAuthState = oauthState
        }

        val customTabsIntent = CustomTabsIntent.Builder()
            .setShowTitle(true)
            .build()
        customTabsIntent.launchUrl(activity, uri)
        return true
    }

    fun verifyAndConsumeCallback(uri: Uri?): OAuthCallbackPayload? {
        if (uri == null) return null
        if (uri.scheme != "yourword" || uri.host != "auth" || uri.path?.startsWith("/callback") != true) {
            return null
        }
        val state = uri.getQueryParameter("state")
        val expectedState = pendingOAuthState
        pendingOAuthState = null

        val error = uri.getQueryParameter("error")
        if (expectedState != null && state != expectedState) {
            return OAuthCallbackPayload(
                url = uri.toString(),
                state = state,
                code = null,
                error = "OAuth state mismatch."
            )
        }

        return OAuthCallbackPayload(
            url = uri.toString(),
            state = state,
            code = uri.getQueryParameter("code"),
            error = error
        )
    }
}
