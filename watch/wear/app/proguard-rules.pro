# kotlinx.serialization keeps its generated serializers by name
-keepclassmembers class com.pathomnemonic.cathology.core.** { *** Companion; }
-keepclasseswithmembers class com.pathomnemonic.cathology.core.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class com.pathomnemonic.cathology.core.**$$serializer { *; }
