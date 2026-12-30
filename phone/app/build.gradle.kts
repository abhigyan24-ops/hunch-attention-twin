plugins {
 alias(libs.plugins.android.application)
 alias(libs.plugins.kotlin.compose)
 alias(libs.plugins.ksp)
}
android {
 namespace = "com.dhyan.app"
 compileSdk { version = release(37) { minorApiLevel = 0 } }
 defaultConfig {
  applicationId = "com.dhyan.app"
  minSdk = 26
  targetSdk = 37
  // The release workflow sets both. The defaults are for local builds; change them with tools/set-version.mjs.
  versionCode = System.getenv("VERSION_CODE")?.toInt() ?: 2010099
  versionName = System.getenv("VERSION_NAME") ?: "2.1.0"
  testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
  // Export Room schemas for migration verification
  ksp {
   arg("room.schemaLocation", "$projectDir/schemas")
   arg("room.incremental", "true")
  }
 }
 val releaseKeystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
 signingConfigs {
  if (!releaseKeystorePath.isNullOrBlank()) {
   create("release") {
    storeFile = file(releaseKeystorePath)
    storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
    keyAlias = System.getenv("ANDROID_KEY_ALIAS")
    keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
    enableV1Signing = true
    enableV2Signing = true
    enableV3Signing = true
    enableV4Signing = true
   }
  }
 }
 buildTypes {
  getByName("release") {
   signingConfig = signingConfigs.findByName("release")
  }
 }
 buildFeatures { compose = true; buildConfig = true }
 compileOptions {
  sourceCompatibility = JavaVersion.VERSION_17
  targetCompatibility = JavaVersion.VERSION_17
 }
 sourceSets {
  getByName("androidTest") { assets.directories.add("schemas") }
  getByName("debug") {
   java.srcDirs("src/debug/java")
  }
  getByName("test") {
   resources.srcDirs("src/test/resources")
   resources.srcDir(layout.buildDirectory.dir("generated/wire-resources"))
  }
  getByName("main") { assets.srcDir(layout.buildDirectory.dir("generated/wire-assets")) }
 }
 lint {
  checkReleaseBuilds = true
  abortOnError = true
  disable.add("FullBackupContent")
 }
}
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

val copySyncTestVectors = tasks.register<Copy>("copySyncTestVectors") {
 from("${project.rootDir}/../contracts/sync/test-vectors.json")
 into(file("src/test/resources"))
}
val copyWireSchemas = tasks.register<Copy>("copyWireSchemas") {
 from("${project.rootDir}/../contracts/sync/schemas") { into("wire") }
 from("${project.rootDir}/../core-spec") {
  include("event.schema.json", "context-snapshot.schema.json", "forbidden-fields.json")
  into("wire")
 }
 into(layout.buildDirectory.dir("generated/wire-assets"))
 doLast {
  copy {
   from(layout.buildDirectory.dir("generated/wire-assets"))
   into(layout.buildDirectory.dir("generated/wire-resources"))
  }
 }
}
tasks.named("preBuild") { dependsOn(copyWireSchemas) }
val copyWireFixtures = tasks.register<Copy>("copyWireFixtures") {
 from("${project.rootDir}/../core-spec/fixtures") { into("core") }
 from("${project.rootDir}/../contracts/sync/fixtures") { into("sync") }
 into(layout.buildDirectory.dir("generated/wire-resources/fixtures"))
}
tasks.matching { it.name.contains("UnitTest", ignoreCase = true) }.configureEach {
 dependsOn(copySyncTestVectors)
 dependsOn(copyWireSchemas, copyWireFixtures)
}

dependencies {
 implementation(platform(libs.compose.bom))
 implementation(libs.compose.ui)
 implementation(libs.compose.material3)
 implementation("androidx.compose.ui:ui-tooling-preview")
 debugImplementation("androidx.compose.ui:ui-tooling")
 debugImplementation(libs.compose.ui.test.manifest)
 androidTestImplementation(platform(libs.compose.bom))
 androidTestImplementation(libs.compose.ui.test.junit4)
 androidTestImplementation(libs.android.test.runner)
 implementation(libs.activity.compose)
 implementation(libs.room.runtime)
 implementation(libs.room.ktx)
 ksp(libs.room.compiler)
 implementation(libs.work.runtime)
 implementation(libs.coroutines.android)
 implementation(libs.okhttp)
 implementation(libs.play.code.scanner)
 implementation(libs.koin.android)
 implementation(libs.koin.compose)
 testImplementation(libs.junit)
 testImplementation(libs.coroutines.core)
 testImplementation(libs.coroutines.test)
}
