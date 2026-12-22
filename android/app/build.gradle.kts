plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The app shows the same kassai-offline.html as the desktop version, with hid-bridge.js injected
// so the page's WebHID calls go to Android's USB host API instead.
val webAssetsDir = layout.buildDirectory.dir("generated/webassets")
val prepareWebAssets by tasks.registering {
    val src = rootProject.file("../kassai-offline.html")
    inputs.file(src)
    outputs.dir(webAssetsDir)
    doLast {
        val html = src.readText()
        check(html.contains("<head>")) { "kassai-offline.html has no <head>" }
        val out = webAssetsDir.get().file("kassai-offline.html").asFile
        out.parentFile.mkdirs()
        out.writeText(html.replaceFirst("<head>", "<head>\n<script src=\"hid-bridge.js\"></script>"))
    }
}

val keystorePath: String? = System.getenv("KASSAI_KEYSTORE")

android {
    namespace = "io.github.arajinzz.kassai"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.arajinzz.kassai"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("VERSION_CODE") ?: "1").toInt().coerceAtLeast(1)
        versionName = System.getenv("VERSION_NAME") ?: "dev"
    }

    signingConfigs {
        create("release") {
            if (keystorePath != null) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("KASSAI_KEYSTORE_PASSWORD")
                keyAlias = "kassai"
                keyPassword = System.getenv("KASSAI_KEYSTORE_PASSWORD")
                storeType = "pkcs12"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (keystorePath != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    sourceSets["main"].assets.srcDir(webAssetsDir)
}

tasks.named("preBuild") { dependsOn(prepareWebAssets) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
}
