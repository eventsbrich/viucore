// ViuCore Display – Kiosk-App für Wandtablets (Android, auch Fire OS)
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Version = Build-Nummer von GitHub Actions (lokal 1)
// Versionsnummer = Lauf-Nummer + 100: das öffentliche Repo (seit 18.12.2026) zählt wieder ab 1, das alte kam bis 23
val runNo = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt() + 100
val keystore: String? = System.getenv("VIUCORE_KEYSTORE")

android {
    namespace = "app.viucore.display"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.viucore.display"
        minSdk = 24
        targetSdk = 35
        versionCode = runNo
        versionName = "1.0.$runNo"
    }

    signingConfigs {
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("VIUCORE_KEYSTORE_PASSWORD")
                keyAlias = "walldeck" // Alias im bestehenden Keystore (nicht ändern)
                keyPassword = System.getenv("VIUCORE_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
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
    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

dependencies {
    // Android Auto (Kachelraster mit den Favoriten aus der ViuCore-Verwaltung)
    implementation("androidx.car.app:app:1.7.0")
}
