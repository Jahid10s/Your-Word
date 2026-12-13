import java.io.FileInputStream
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val yourwordAppUrl: String = (project.findProperty("YOURWORD_APP_URL") as String?)
    ?: "https://ais-pre-e73rls33dnzj5pxdgcqokz-538833166753.asia-east1.run.app"

val googleWebClientId: String = (project.findProperty("GOOGLE_WEB_CLIENT_ID") as String?)
    ?: "144309968286-j4ut48bkv7uvhembevnpvek1b28d6tr2.apps.googleusercontent.com"

val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        FileInputStream(keystorePropertiesFile).use { load(it) }
    }
}

fun signingProp(propKey: String, envKey: String): String? {
    val fromFile = keystoreProperties.getProperty(propKey)?.trim()
    if (!fromFile.isNullOrEmpty()) return fromFile
    val fromEnv = System.getenv(envKey)?.trim()
    return if (fromEnv.isNullOrEmpty()) null else fromEnv
}

val releaseStorePath = signingProp("storeFile", "YOURWORD_KEYSTORE_PATH")
val releaseStorePassword = signingProp("storePassword", "YOURWORD_KEYSTORE_PASSWORD")
val releaseKeyAlias = signingProp("keyAlias", "YOURWORD_KEY_ALIAS")
val releaseKeyPassword = signingProp("keyPassword", "YOURWORD_KEY_PASSWORD")
val hasReleaseSigning = !releaseStorePath.isNullOrEmpty() &&
    !releaseStorePassword.isNullOrEmpty() &&
    !releaseKeyAlias.isNullOrEmpty() &&
    !releaseKeyPassword.isNullOrEmpty() &&
    rootProject.file(releaseStorePath).exists()

android {
    namespace = "com.NenoVex.yourword"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.NenoVex.yourword"
        minSdk = 28
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "YOURWORD_APP_URL", "\"$yourwordAppUrl\"")
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"$googleWebClientId\"")
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = rootProject.file(releaseStorePath!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("com.google.android.material:material:1.12.0")

    // Native Android WebView & Safe Browsing / Document-Start JS Bridge APIs
    implementation("androidx.webkit:webkit:1.13.0")

    // Supported Google Authorization: Chrome Custom Tabs + Android Credential Manager + Google Identity
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")

    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
