package com.pathomnemonic.cathology.core

import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import java.io.File

/** Small objects saved as one JSON file each. A damaged or missing file gives the default, never a crash. */
class JsonFileStore<T>(private val file: File, private val serializer: KSerializer<T>) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    fun load(default: T): T = runCatching { json.decodeFromString(serializer, file.readText()) }.getOrDefault(default)

    fun save(value: T) {
        runCatching {
            file.parentFile?.mkdirs()
            val tmp = File(file.path + ".tmp")
            tmp.writeText(json.encodeToString(serializer, value))
            if (!tmp.renameTo(file)) { file.writeText(tmp.readText()); tmp.delete() }
        }
    }
}
