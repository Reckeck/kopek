# The plugin class is looked up by name from Rust (register_android_plugin).
-keep class io.kopek.insets.InsetsPlugin { *; }

# ML Kit (QR scanner) finds its components by reflection: ComponentDiscovery builds every
# ComponentRegistrar named in the manifest through its no-argument constructor. The rule shipped
# with firebase-components keeps only the class, so R8 full mode removes the constructor, the
# registrar is skipped with a warning and BarcodeScanning.getClient fails with a NullPointerException.
-keep class * implements com.google.firebase.components.ComponentRegistrar {
    <init>();
}
