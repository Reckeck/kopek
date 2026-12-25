# The plugin class is looked up by name from Rust (register_android_plugin).
-keep class io.kopek.notify.NotifyPlugin { *; }

# WorkManager opens its Room database by reflection (WorkDatabase_Impl's no-arg constructor).
# Room's own rule keeps the class only; R8 full mode then drops the constructor and the app
# crashes at start in androidx.startup.InitializationProvider.
-keep class * extends androidx.room.RoomDatabase {
    <init>();
}
