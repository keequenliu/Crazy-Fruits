plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.crazyfruits.tv"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.crazyfruits.tv"
        // 目标电视是 HarmonyOS 4.3（推测兼容 Android 12，API 31），放宽到 API 26。
        minSdk = 26
        targetSdk = 31
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        ndk {
            // 电视的 CPU 架构未确认，32 位和 64 位都打进去。
            abiFilters += listOf("armeabi-v7a", "arm64-v8a")
            // 模拟器测试用：-PemulatorAbi
            if (project.hasProperty("emulatorAbi")) abiFilters += "x86_64"
        }
    }

    androidResources {
        // 模型需要直接映射读取，不能压缩。
        noCompress += "task"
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
    // 0.10.26 只带 64 位库，32 位系统的电视会装不上；升级前先确认新版本仍含 armeabi-v7a。
    implementation("com.google.mediapipe:tasks-vision:0.10.14")
    implementation("androidx.webkit:webkit:1.12.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:core:1.6.1")
    androidTestImplementation("androidx.test:rules:1.6.1")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}

// 网页资源由 npm 构建生成；缺了就提前报错，避免装出一个空壳。
val checkWebAssets by tasks.registering {
    val index = layout.projectDirectory.file("src/main/assets/www/index.html").asFile
    doLast {
        check(index.exists()) { "缺少游戏网页资源，请先在仓库根目录运行：npm ci && npm run build:android-assets" }
    }
}
tasks.named("preBuild") { dependsOn(checkWebAssets) }
