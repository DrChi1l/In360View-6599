package expo.modules.reportgallery

import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class ReportGalleryModule : Module() {
  private val writeLock = Any()

  override fun definition() = ModuleDefinition {
    Name("ReportGallery")
    AsyncFunction("enable") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }
    AsyncFunction("save") { uri: String, album: String, filename: String ->
      synchronized(writeLock) { save(uri, album, filename) }
    }
  }

  private fun save(uri: String, album: String, filename: String): Boolean {
    check(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
    require(Regex("^In360View [A-Za-z0-9_-]{1,80}$").matches(album))
    require(Regex("^[a-zA-Z0-9-]{1,80}\\.jpg$").matches(filename))
    val context = requireNotNull(appContext.reactContext)
    val sourceUri = Uri.parse(uri)
    require(sourceUri.scheme == "file")
    val source = File(requireNotNull(sourceUri.path)).canonicalFile
    require(source.path.startsWith(context.cacheDir.canonicalPath + File.separator))
    val resolver = context.contentResolver
    val images = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    val relative = "${Environment.DIRECTORY_PICTURES}/$album/"
    // Query by stable filename and path, without requesting access to other apps' photos.
    resolver.query(images, arrayOf(android.provider.BaseColumns._ID),
      "${MediaStore.MediaColumns.RELATIVE_PATH} = ? AND ${MediaStore.MediaColumns.DISPLAY_NAME} = ? AND ${MediaStore.MediaColumns.IS_PENDING} = 0",
      arrayOf(relative, filename), null)?.use { if (it.moveToFirst()) return true }
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, filename)
      put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
      put(MediaStore.MediaColumns.RELATIVE_PATH, relative)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val target = requireNotNull(resolver.insert(images, values))
    try {
      source.inputStream().use { input ->
        requireNotNull(resolver.openOutputStream(target)).use { output -> input.copyTo(output) }
      }
      check(resolver.update(target, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null) == 1)
      return true
    } catch (error: Exception) {
      runCatching { resolver.delete(target, null, null) }
      throw error
    }
  }
}
